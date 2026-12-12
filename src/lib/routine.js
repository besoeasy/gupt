import { finalizeEvent } from "./crypto.js";
import { hexToBytes } from "@noble/hashes/utils.js";
import { encryptDm, decryptDm, normalizePubkey } from "./crypto.js";
import { getRawEventsByOrigin, deleteRawEvent } from "./idb";
import { publishLocal, requestEngineSync } from "./engine";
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
  routineDayKey,
  reduceRoutineItems,
  splitRoutineItems,
  formatRoutineValue,
  routineSearchText,
} from "./routineFields.js";

const ROUTINE_KIND = 1;
const ROUTINE_ORIGIN = "routine";

/**
 * Routine never renews. Vault items (passwords, notes, bookmarks, tasks,
 * contacts) republish themselves before their 100-day expiry; routine
 * entries are deliberately excluded from that sweep in the replication
 * store, so a log line lives for one retention window from the moment it
 * was written and then fades. Tracker *definitions* are configuration, not
 * health data, and follow the same rule — simple, uniform, expiry-only.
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
      if (expiryTag) {
        item.expiresAt = Number(expiryTag[1]) * 1000;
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
  if (!name) throw new Error("Tracker name is required.");
  return {
    name,
    type,
    unit,
    goal,
    hidden: fields.hidden !== undefined ? Boolean(fields.hidden) : Boolean(existing?.hidden),
  };
}

/**
 * Create or update a tracker definition. Definitions do not renew either —
 * editing one writes a new event with a fresh 100-day expiry, which is the
 * only way a routine item's clock ever resets.
 */
export async function saveRoutineTracker(privkeyHex, pubkeyHex, fields, { id, existingItems } = {}) {
  const items =
    existingItems || (await getRoutineCached(privkeyHex, pubkeyHex).catch(() => null))?.items || [];
  const { trackers } = splitRoutineItems(items);
  const existing = id ? trackers.find((t) => t.id === id) : null;
  if (id && !existing) throw new Error("Tracker not found.");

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

/** Hide/show a tracker without deleting its history. */
export async function setRoutineTrackerHidden(privkeyHex, pubkeyHex, tracker, hidden) {
  if (!tracker?.id) throw new Error("Invalid tracker.");
  return saveRoutineTracker(
    privkeyHex,
    pubkeyHex,
    { hidden },
    { id: tracker.id, existingItems: [{ kind: "definition", id: tracker.id, tracker, eventId: tracker.eventId, updatedAt: tracker.updatedAt || Date.now() }] },
  );
}

/** Log one entry. Entries are immutable: a correction is a new entry. */
export async function saveRoutineEntry(privkeyHex, pubkeyHex, rawEntry) {
  const entry = normalizeRoutineEntry({
    ...rawEntry,
    occurredAt: rawEntry?.occurredAt ?? Date.now(),
  });
  if (!entry) throw new Error("Could not read that routine entry.");
  if (entry.type === "count" && !(entry.value > 0)) {
    throw new Error("Count entries need a value above zero.");
  }
  if (entry.type === "duration" && !(entry.value > 0)) {
    throw new Error("Duration entries need minutes above zero.");
  }
  if (entry.type === "scale" && !(entry.value >= 1)) {
    throw new Error("Pick a score from 1 to 5.");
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

/** Delete via never-renewed tombstone (no Kind 5). */
export async function deleteRoutineItem(privkeyHex, pubkeyHex, item) {
  if (!item?.id) throw new Error("Invalid routine item.");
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

/** Local day start for a timestamp — re-exported for the view's convenience. */
export function routineDayStart(ms) {
  return startOfRoutineDay(ms);
}

/** The expiry a new routine event is stamped with (seconds). */
export function routineExpiryTimestampSec() {
  return getExpiryTimestampSec();
}
