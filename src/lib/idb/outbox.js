import { readConfiguredRetentionMs } from "../../config/retention.js";
import {
  db,
  dbOwnerPubkey,
  estimateValueBytes,
  normalizeOwner,
  normalizeRelay,
  now,
  setDbOwnerPubkey,
  toNumber,
  uniqueIds,
} from "./core.js";

export const OUTBOX_FAILED_IDS_MAX = 20;

export const OUTBOX_DONE_AT = Number.MAX_SAFE_INTEGER;

// Unsent, self-authored events are the only rows relays cannot rebuild, so
// they live in the durable `outbox` store — never in localStorage (a rewrite
// of the whole queue per send) and never scanned as part of the cache.
const OUTBOX_MAX_ENTRIES = 200;

//
// The outbox is a real queue, not a box: sends blind-append one row (a single
// put, no read-modify-write, no serialization of the whole queue), and the
// replication worker alone drains it through the `nextDue` index. Retry state
// (`attempts`, `nextDue`) lives on the queue row so retries never rewrite the
// history rows in `rawEvents`. Status and drain reads touch only these ≤200
// small rows — never a scan of the mailbox — which is what makes send latency
// independent of mailbox size and of whatever the worker is doing.

export async function setOutboxOwner(pubkeyHex) {
  const owner = normalizeOwner(pubkeyHex);
  if (!owner) return;
  if (dbOwnerPubkey && dbOwnerPubkey !== owner) {
    await clearOutboxQueue();
  }
  setDbOwnerPubkey(owner);
}

let lastEnqueuedAt = 0;

function outboxEntryOf(row, existing = null, stampedAt = now()) {
  return {
    id: row.id,
    event: row.event,
    origin: row.origin || "dm",
    peerPubkey: row.peerPubkey || null,
    roomId: row.roomId || null,
    groupId: row.groupId || null,
    type: row.type || null,
    owner: normalizeOwner(row.pubkey) || null,
    attempts: Math.max(0, Number(existing?.attempts) || 0),
    nextDue: Number(existing?.nextDue) || 0,
    createdAt: Number(existing?.createdAt) || stampedAt,
    sizeBytes: estimateValueBytes(row.event),
    // Per-relay delivery truth survives reloads and worker restarts. A relay
    // that already stored the event is never asked to store it again.
    relayStates:
      existing?.relayStates && typeof existing.relayStates === "object" ? existing.relayStates : {},
    firstAckAt: Number(existing?.firstAckAt) || 0,
    lastAckRelay: existing?.lastAckRelay || null,
    lastSyncError: existing?.lastSyncError || null,
    lastAttemptAt: Number(existing?.lastAttemptAt) || 0,
    failedAt: Number(existing?.failedAt) || 0,
    updatedAt: now(),
  };
}

/** Remember an unsent, self-authored event. One put; never reads the queue. */
export async function queueOutboxEvent(row) {
  if (!row?.id || !row?.event) return false;
  const existing = await db.outbox.get(row.id).catch(() => null);
  // Strictly increasing stamps keep "newest wins" exact even when many sends
  // land in the same millisecond.
  lastEnqueuedAt = Math.max(now(), lastEnqueuedAt + 1);
  await db.outbox.put(outboxEntryOf(row, existing, lastEnqueuedAt)).catch(() => null);
  // Newest entries win when the queue is over budget; eviction reads only the
  // oldest ids, never the queued payloads.
  const count = await db.outbox.count().catch(() => 0);
  if (count > OUTBOX_MAX_ENTRIES) {
    const victims = await db.outbox
      .where("createdAt")
      .belowOrEqual(Number.MAX_SAFE_INTEGER)
      .limit(count - OUTBOX_MAX_ENTRIES)
      .toArray()
      .catch(() => []);
    // `limit` resolves in index order (oldest first), so these are the losers.
    if (victims.length) {
      await db.outbox.bulkDelete(victims.map((entry) => entry.id)).catch(() => {});
    }
  }
  return true;
}

export async function dequeueOutboxEvents(ids) {
  const drop = uniqueIds(ids);
  if (!drop.length) return false;
  await db.outbox.bulkDelete(drop).catch(() => {});
  return true;
}

export async function clearOutboxQueue() {
  await db.outbox.clear().catch(() => {});
}

export async function outboxQueueSize() {
  let entries = 0;
  let bytes = 0;
  await db.outbox
    .each((row) => {
      entries += 1;
      bytes += Number(row?.sizeBytes) || 0;
    })
    .catch(() => {});
  return { entries, bytes, owner: dbOwnerPubkey };
}

/** Rows due for a push, oldest-due first. The worker's drain cursor. */
export async function listOutboxEvents(limit = 25, { origins = null } = {}) {
  const include = Array.isArray(origins) ? new Set(origins) : null;
  const rows = await db.outbox
    .where("nextDue")
    .belowOrEqual(now())
    .filter((row) => {
      const expiresAt = Number(row?.event?.expires_at) || 0;
      if (expiresAt > 0 && expiresAt * 1000 <= now()) return false;
      if (include && !include.has(row.origin)) return false;
      return true;
    })
    .limit(Math.max(1, Math.min(200, Math.floor(Number(limit)) || 25)))
    .toArray()
    .catch(() => []);
  return rows.map((row) => ({
    id: row.id,
    event: row.event,
    origin: row.origin,
    peerPubkey: row.peerPubkey,
    roomId: row.roomId,
    groupId: row.groupId,
    type: row.type,
    syncAttempts: Number(row.attempts) || 0,
    nextDue: Number(row.nextDue) || 0,
    relayStates: row.relayStates && typeof row.relayStates === "object" ? row.relayStates : {},
    firstAckAt: Number(row.firstAckAt) || 0,
    lastAckRelay: row.lastAckRelay || null,
    lastSyncError: row.lastSyncError || null,
    failedAt: Number(row.failedAt) || 0,
  }));
}

/**
 * Small read for Message Info: the queue row behind one event id, without
 * loading the event payload. Returns null once the relay set has acked it.
 */
export async function getOutboxEntry(id) {
  const key = String(id || "");
  if (!key) return null;
  const row = await db.outbox.get(key).catch(() => null);
  if (!row) return null;
  return {
    id: row.id,
    attempts: Number(row.attempts) || 0,
    nextDue: Number(row.nextDue) || 0,
    lastSyncError: row.lastSyncError || null,
    lastAttemptAt: Number(row.lastAttemptAt) || 0,
    createdAt: Number(row.createdAt) || 0,
    relayStates: row.relayStates && typeof row.relayStates === "object" ? row.relayStates : {},
    firstAckAt: Number(row.firstAckAt) || 0,
    lastAckRelay: row.lastAckRelay || null,
    failedAt: Number(row.failedAt) || 0,
  };
}

export async function isEventReplicated(id) {
  const key = String(id || "");
  if (!key) return false;
  const row = await db.rawEvents.get(key).catch(() => null);
  return Number(row?.lastReplicatedAt) >= OUTBOX_DONE_AT;
}

export async function listOutboxEntries() {
  const rows = await db.outbox.toArray().catch(() => []);
  return rows.map((row) => ({
    id: row.id,
    attempts: Number(row.attempts) || 0,
    nextDue: Number(row.nextDue) || 0,
    lastSyncError: row.lastSyncError || null,
    lastAttemptAt: Number(row.lastAttemptAt) || 0,
    createdAt: Number(row.createdAt) || 0,
    relayStates: row.relayStates && typeof row.relayStates === "object" ? row.relayStates : {},
    firstAckAt: Number(row.firstAckAt) || 0,
    lastAckRelay: row.lastAckRelay || null,
    failedAt: Number(row.failedAt) || 0,
  }));
}

function relayStateEntry(previous, patch, ts) {
  const prev = previous || {};
  const next = {
    relay: prev.relay || patch.relay || null,
    state: String(patch.state || prev.state || "pending"),
    attempts: Math.max(0, toNumber(patch.attempts ?? prev.attempts, 0)),
    latencyMs: Math.max(0, toNumber(patch.latencyMs ?? prev.latencyMs, 0)),
    blobsOk: patch.blobsOk === undefined ? prev.blobsOk !== false : Boolean(patch.blobsOk),
    error:
      patch.error === undefined
        ? prev.error || null
        : patch.error
          ? String(patch.error).slice(0, 240)
          : null,
    at: toNumber(patch.at, ts),
  };
  return next;
}

/**
 * Persist one relay's outcome for one event. This is the truth the sender
 * reads on the next pass and the UI reads in Message Info, so a restart never
 * re-asks a relay that already stored the event.
 */
export async function recordOutboxRelayState(eventId, relay, patch = {}) {
  const key = String(eventId || "");
  const url = normalizeRelay(relay);
  if (!key || !url) return null;
  const ts = now();
  return db.outbox
    .mutate(key, (row) => {
      if (!row) return { result: null };
      const states = { ...(row.relayStates || {}) };
      const next = relayStateEntry(states[url], { ...patch, relay: url }, ts);
      states[url] = next;
      const changes = { relayStates: states, updatedAt: ts };
      if (next.state === "ok" && !row.firstAckAt) {
        changes.firstAckAt = ts;
        changes.lastAckRelay = url;
      }
      return { put: { ...row, ...changes }, result: next };
    })
    .catch(() => null);
}

/**
 * Schedule the next pass and bump the attempt counter in one write. Expired
 * events become terminal here; nothing else is allowed to stop retrying early.
 */
export async function scheduleOutboxRetry(
  eventId,
  { nextDue = now(), error = null, partial = false } = {},
) {
  const key = String(eventId || "");
  if (!key) return null;
  const ts = now();
  const row = await db.outbox.get(key).catch(() => null);
  if (!row) return null;
  const createdSec = Number(row.event?.created_at) || 0;
  const retentionAt = createdSec > 0 ? createdSec * 1000 + readConfiguredRetentionMs() : 0;
  const declaredExpiry = (Number(row.event?.expires_at) || 0) * 1000;
  const deadline = declaredExpiry > 0 ? declaredExpiry : retentionAt;
  const expired = deadline > 0 && deadline <= ts;
  const attempts = Math.max(0, Number(row.attempts) || 0) + 1;
  const due = expired ? OUTBOX_DONE_AT : Math.max(ts, Number(nextDue) || ts);
  await db.outbox
    .update(key, {
      attempts,
      nextDue: due,
      lastSyncError: error ? String(error).slice(0, 240) : row.lastSyncError || null,
      lastAttemptAt: ts,
      failedAt: expired ? ts : 0,
      updatedAt: ts,
    })
    .catch(() => {});
  return { eventId: key, attempts, nextDue: due, expired, partial: Boolean(partial) };
}

/** All eligible relays have it: leave the queue and stamp the history row. */
export async function completeOutboxEvent(eventId) {
  const key = String(eventId || "");
  if (!key) return false;
  const row = await db.outbox.get(key).catch(() => null);
  if (!row) return false;
  await db.outbox.delete(key).catch(() => {});
  await db.rawEvents
    .update(key, {
      lastReplicatedAt: OUTBOX_DONE_AT,
      syncAttempts: 0,
      lastAckedAt: now(),
    })
    .catch(() => {});
  return true;
}

const OUTBOX_TERMINAL_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Delete queue rows that can never be sent again, so the durable store
 * does not accumulate them forever: envelope-expired rows (the drain
 * already filters them out unread) and terminal failures past a grace
 * window (recent failures stay visible in Message Info). Live rows are
 * never touched here; the 200-entry cap remains the backstop.
 */
export async function purgeDeadOutboxRows() {
  const rows = await db.outbox.toArray().catch(() => []);
  const ts = now();
  const retentionMs = readConfiguredRetentionMs();
  const dead = rows.filter((row) => {
    if (row.nextDue === OUTBOX_DONE_AT) {
      const failedAt = Number(row.failedAt) || Number(row.updatedAt) || Number(row.createdAt) || 0;
      return failedAt > 0 && failedAt + OUTBOX_TERMINAL_GRACE_MS <= ts;
    }
    // Non-terminal: dead once its send deadline passes — the envelope
    // expiry when stamped, else created_at + retention (the same deadline
    // scheduleOutboxRetry uses to mark rows terminal). Tagless rows the
    // drain never attempted must not linger past it either.
    const envelopeExpiryMs = (Number(row?.event?.expires_at) || 0) * 1000;
    const createdMs = (Number(row?.event?.created_at) || 0) * 1000 || Number(row.createdAt) || 0;
    const deadline = envelopeExpiryMs > 0 ? envelopeExpiryMs : createdMs + retentionMs;
    return deadline > 0 && deadline <= ts;
  });
  if (dead.length) {
    await db.outbox.bulkDelete(dead.map((row) => row.id)).catch(() => {});
  }
  return dead.length;
}

/** Manual retry from Message Info; keeps relays that already acked. */
export async function retryOutboxEvent(eventId) {
  const key = String(eventId || "");
  if (!key) return false;
  const ts = now();
  const row = await db.outbox.get(key).catch(() => null);
  if (!row) return false;
  await db.outbox
    .update(key, {
      attempts: 0,
      nextDue: ts,
      failedAt: 0,
      lastSyncError: null,
      updatedAt: ts,
    })
    .catch(() => {});
  return true;
}

export async function getOutboxAckRelays(eventId) {
  const row = await getOutboxEntry(eventId);
  if (!row) return [];
  return Object.entries(row.relayStates || {})
    .filter(([, state]) => state?.state === "ok")
    .map(([relay]) => relay);
}
