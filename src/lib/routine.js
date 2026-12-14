import { finalizeEvent } from "./crypto.js";
import { hexToBytes } from "@noble/hashes/utils.js";
import { encryptDm, decryptDm, normalizePubkey } from "./crypto.js";
import { getRawEventsByOrigin, deleteRawEvent } from "./idb";
import { publishLocal, requestEngineSync } from "./engine";
import { renewStreamItems } from "./streamRenewal.js";
import {
  STREAM_EXPIRY_SECONDS,
  STREAM_DELETE_EXPIRY_SECONDS,
  getExpiryTimestampSec,
} from "@/config/retention";
import {
  ROUTINE_COLLECTION,
  ROUTINE_TAG,
  normalizeRoutineType,
  normalizeRoutineName,
  normalizeRoutineUnit,
  normalizeRoutineNote,
  normalizeRoutineGoal,
  normalizeRoutineEntry,
  normalizeRoutineSession,
  normalizeTracker,
  startOfRoutineDay,
  splitRoutineItems,
  reduceRoutineItems,
} from "./routineFields.js";

export {
  ROUTINE_COLLECTION,
  ROUTINE_TAG,
  ROUTINE_TYPES as ROUTINE_TRACKER_TYPES,
  ROUTINE_PRESETS,
  normalizeRoutineType,
  normalizeRoutineName,
  normalizeRoutineUnit,
  normalizeRoutineNote,
  normalizeRoutineGoal,
  normalizeRoutineEntry,
  normalizeRoutineSession,
  startOfRoutineDay,
  toRoutineDateTimeLocalValue,
  routineTrackers,
  visibleTrackers,
  entriesForDay,
  dayTotal,
  dayGoalMet,
  routineStreak,
  routineAverage,
  recentDays,
  routineWeeklyChart,
  routineChartMaxPercent,
  routineMonthTicks,
  routineWeekTitle,
  routineWeekHeight,
  routineDayKey,
  reduceRoutineItems,
  splitRoutineItems,
  formatRoutineValue,
  routineSearchText,
} from "./routineFields.js";

const ROUTINE_KIND = 1;
const ROUTINE_ORIGIN = "routine";

/**
 * Routine has two lifecycles sharing one collection:
 *
 * - Entries (daily logs) are health data: published once with the default
 *   100-day expiry and NEVER renewed. The replication sweep only ever sees
 *   definitions (see renewExpiringRoutineDefinitions), so a log line lives
 *   for one retention window and then fades, exactly like chat history.
 * - Definitions (tracker setup incl. the user's own goals) are
 *   configuration: edited through saveRoutineTracker with prevEventId
 *   chaining and renewed per-item by the same policy as every vault
 *   stream (aged >= RETENTION_DAYS/2, or audited missing on all relays),
 *   so a goal the user set once survives indefinitely while they stay
 *   active — no re-creation after 100 days of silence.
 */

function newId() {
  return typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function publishRoutineEvent(privkeyHex, pubkeyHex, payload, expirySeconds) {
  const encryptedPayload = await encryptDm(privkeyHex, pubkeyHex, JSON.stringify(payload));
  const expiryTimestamp = Math.floor(Date.now() / 1000) + expirySeconds;
  const event = finalizeEvent(
    {
      collection: ROUTINE_COLLECTION,
      labels: [ROUTINE_TAG, pubkeyHex],
      data: {
        v: 1,
        nonce: encryptedPayload.nonce,
        ciphertext: encryptedPayload.ciphertext,
      },
      created_at: Math.floor(Date.now() / 1000),
      expires_at: expiryTimestamp,
      kind: ROUTINE_KIND,
      tags: [
        ["p", pubkeyHex],
        ["t", ROUTINE_TAG],
        [ROUTINE_TAG, String(encryptedPayload)],
        ["expiration", String(expiryTimestamp)],
      ],
      content: "Routine : https://github.com/besoeasy/gupt",
    },
    hexToBytes(privkeyHex),
  );

  await publishLocal(event, { origin: ROUTINE_ORIGIN });
  return { ...payload, eventId: event.id, expiresAt: expiryTimestamp * 1000 };
}

async function decryptRoutineEvents(privkeyHex, pubkeyHex, events) {
  const items = [];
  for (const event of events) {
    const encrypted = event.data?.ciphertext
      ? event.data
      : event.tags?.find((t) => t[0] === ROUTINE_TAG)?.[1] || event.data?.content || event.content;
    if (!encrypted) continue;
    try {
      const plaintext = await decryptDm(privkeyHex, pubkeyHex, encrypted);
      const item = JSON.parse(plaintext);
      if (!item?.id) continue;
      item.eventId = event.id;
      const expiryTag = event.tags?.find((t) => t[0] === "expiration");
      // Tagless legacy events still carry the signed expires_at; without
      // this fallback such heads get no item.expiresAt, are never selected
      // for renewal, and would silently vanish at envelope expiry.
      const envelopeExpirySec = Number(event.expires_at);
      const expiresAtMs = expiryTag
        ? Number(expiryTag[1]) * 1000
        : Number.isFinite(envelopeExpirySec) && envelopeExpirySec > 0
          ? envelopeExpirySec * 1000
          : 0;
      if (expiresAtMs) {
        item.expiresAt = expiresAtMs;
        if (item.expiresAt < Date.now()) continue;
      }
      items.push(item);
    } catch (err) {
      console.warn("Failed to decrypt a routine item", err);
    }
  }
  return items;
}

export async function getRoutineCached(privkeyHex, pubkeyHex) {
  const rows = await getRawEventsByOrigin(ROUTINE_ORIGIN).catch(() => []);
  if (!rows.length) return null;
  const events = rows.map((r) => r.event);
  const decrypted = await decryptRoutineEvents(privkeyHex, pubkeyHex, events);
  return { items: reduceRoutineItems(decrypted), fresh: false };
}

export async function fetchRoutine(privkeyHex, pubkeyHex) {
  const pubkey = normalizePubkey(pubkeyHex);
  if (!pubkey) throw new Error("Invalid pubkey");

  await requestEngineSync();
  const cached = await getRoutineCached(privkeyHex, pubkeyHex);
  return cached?.items || [];
}

function sanitizeTrackerFields(fields, existing = null) {
  const name = normalizeRoutineName(fields.name ?? existing?.name);
  const type = normalizeRoutineType(fields.type ?? existing?.type);
  const unit = normalizeRoutineUnit(fields.unit ?? existing?.unit);
  const goal = normalizeRoutineGoal(fields.goal ?? existing?.goal);
  if (!name) throw new Error("Please give this tracker a name.");
  return {
    name,
    type,
    unit,
    goal,
    hidden: fields.hidden !== undefined ? Boolean(fields.hidden) : Boolean(existing?.hidden),
  };
}

/**
 * Create or update a tracker definition — name, type, unit, and the user's
 * own daily goal. Definitions are renewed per-item by the replication
 * sweep (see renewExpiringRoutineDefinitions), so a goal set once
 * survives indefinitely; editing chains prevEventId like every vault item.
 */
export async function saveRoutineTracker(
  privkeyHex,
  pubkeyHex,
  fields,
  { id, existingItems } = {},
) {
  const items =
    existingItems || (await getRoutineCached(privkeyHex, pubkeyHex).catch(() => null))?.items || [];
  const { trackers } = splitRoutineItems(items);
  const existing = id ? trackers.find((t) => t.id === id) : null;
  if (id && !existing) throw new Error("We could not find this tracker. It may have been deleted.");

  const now = Date.now();
  const live = sanitizeTrackerFields(fields, existing);
  const trackerId = existing?.id || `custom:${newId()}`;
  const tracker = {
    id: trackerId,
    ...live,
    preset: Boolean(existing?.preset),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  const payload = {
    v: 1,
    kind: "definition",
    id: trackerId,
    tracker,
    createdAt: tracker.createdAt,
    updatedAt: now,
    prevEventId: existing?.eventId || null,
  };
  return publishRoutineEvent(privkeyHex, pubkeyHex, payload, STREAM_EXPIRY_SECONDS);
}

/** Log one entry. Entries are immutable: a correction is a new entry. */
export async function saveRoutineEntry(privkeyHex, pubkeyHex, rawEntry) {
  const entry = normalizeRoutineEntry({
    ...rawEntry,
    occurredAt: rawEntry?.occurredAt ?? Date.now(),
  });
  if (!entry) throw new Error("We could not read this entry. Please try again.");
  if (entry.type === "count" && !(entry.value > 0)) {
    throw new Error("The amount must be more than zero.");
  }
  if (entry.type === "duration" && !(entry.value > 0)) {
    throw new Error("Minutes must be more than zero.");
  }
  if (entry.type === "scale" && !(entry.value >= 1)) {
    throw new Error("Please choose a score from 1 to 5.");
  }

  const now = Date.now();
  const payload = {
    v: 1,
    kind: "entry",
    id: `entry:${newId()}`,
    entry,
    createdAt: now,
    updatedAt: now,
  };
  return publishRoutineEvent(privkeyHex, pubkeyHex, payload, STREAM_EXPIRY_SECONDS);
}

/**
 * Finish a timed session: publish ONE entry carrying the measured span.
 * Start is local-only (no event); Stop is the only write. `note` answers
 * the tracker's prompt (e.g. Food: "what are you eating?").
 */
export async function finishRoutineSession(
  privkeyHex,
  pubkeyHex,
  { trackerId, startAt, endAt, note } = {},
) {
  const entry = normalizeRoutineSession({ trackerId, startAt, endAt, note });
  if (!entry) throw new Error("This session has no start time. Please start it again.");
  const now = Date.now();
  const payload = {
    v: 1,
    kind: "entry",
    id: `entry:${newId()}`,
    entry,
    createdAt: now,
    updatedAt: now,
  };
  return publishRoutineEvent(privkeyHex, pubkeyHex, payload, STREAM_EXPIRY_SECONDS);
}

/** Delete via never-renewed tombstone (no Kind 5). */
export async function deleteRoutineItem(privkeyHex, pubkeyHex, item) {
  if (!item?.id) throw new Error("This item is not valid. Please try again.");
  const now = Date.now();
  const payload = {
    v: 1,
    kind: item.kind || "entry",
    id: item.id,
    deleted: true,
    createdAt: item.createdAt || now,
    updatedAt: now,
    prevEventId: item.eventId || null,
  };
  const result = await publishRoutineEvent(
    privkeyHex,
    pubkeyHex,
    payload,
    STREAM_DELETE_EXPIRY_SECONDS,
  );
  if (item.eventId) {
    await deleteRawEvent(item.eventId).catch(() => {});
  }
  return result;
}

/** Renew one live definition (same id, new expiry, prevEventId chain). */
export async function renewRoutineDefinition(privkeyHex, pubkeyHex, item) {
  const tracker = item?.tracker ? normalizeTracker(item.tracker, item.id) : null;
  if (!tracker?.id) throw new Error("This tracker is not valid. Please try again.");
  const now = Date.now();
  const renewed = {
    ...tracker,
    updatedAt: now,
  };
  const payload = {
    v: 1,
    kind: "definition",
    id: tracker.id,
    tracker: renewed,
    createdAt: tracker.createdAt || now,
    updatedAt: now,
    prevEventId: item.eventId || null,
  };
  return publishRoutineEvent(privkeyHex, pubkeyHex, payload, STREAM_EXPIRY_SECONDS);
}

/**
 * Renew expiring definitions via the shared vault policy — aged items and
 * audited-missing items first, budget-capped. Entries are never passed in,
 * so they can never be renewed by accident.
 */
export async function renewExpiringRoutineDefinitions(privkeyHex, pubkeyHex, items, opts = {}) {
  const definitions = (items || []).filter((i) => i?.kind === "definition" && !i?.deleted);
  return renewStreamItems(
    definitions,
    (item) => renewRoutineDefinition(privkeyHex, pubkeyHex, item),
    opts,
  );
}

/** Local day start for a timestamp — re-exported for the view's convenience. */
export function routineDayStart(ms) {
  return startOfRoutineDay(ms);
}

/** The expiry a new routine event is stamped with (seconds). */
export function routineExpiryTimestampSec() {
  return getExpiryTimestampSec();
}
