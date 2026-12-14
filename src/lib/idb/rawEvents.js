import { readConfiguredRetentionMs } from "../../config/retention.js";
import { APP_CACHE_DB_NAME, db, normalizeOwner, now, resolveDbOwner, toNumber } from "./core.js";
import { OUTBOX_DONE_AT, OUTBOX_FAILED_IDS_MAX, queueOutboxEvent } from "./outbox.js";
import { summarizeTable } from "./entries.js";

export async function getCacheSummary() {
  const [media, roomMeta, groups, rawEvents, blobs] = await Promise.all([
    summarizeTable("mediaCache"),
    summarizeTable("roomMeta"),
    summarizeTable("groups"),
    summarizeTable("rawEvents"),
    summarizeTable("engineBlobs"),
  ]);

  const stores = [media, roomMeta, groups, rawEvents, blobs].filter(Boolean);
  const totalEntries = stores.reduce((sum, s) => sum + s.entries, 0);
  const totalEstimatedBytes = stores.reduce((sum, s) => sum + s.estimatedBytes, 0);

  return {
    dbName: APP_CACHE_DB_NAME,
    totalEntries,
    totalEstimatedBytes,
    stores,
  };
}

export async function getRawEventsBreakdown() {
  const rows = await db.rawEvents.toArray();
  const byOrigin = new Map();
  const byKind = new Map();
  const byGuptTag = new Map();

  for (const row of rows) {
    const origin = row.origin || "unknown";
    byOrigin.set(origin, (byOrigin.get(origin) || 0) + 1);
    const kind = row.kind ?? "unknown";
    byKind.set(kind, (byKind.get(kind) || 0) + 1);
  }

  const formatEntries = (map) =>
    Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

  return {
    total: rows.length,
    byOrigin: formatEntries(byOrigin),
    byKind: formatEntries(byKind),
    byGuptTag: formatEntries(byGuptTag),
  };
}

export async function putRawEvent(event, origin, denorm = {}) {
  if (!event?.id) return;
  const createdAt = toNumber(event.created_at, 0) * 1000;
  const expiryTag = event.tags?.find((t) => t[0] === "expiration");
  const tagExpirySec = expiryTag ? Number(expiryTag[1]) : NaN;
  const envelopeExpirySec = Number(event.expires_at);

  // Local retention follows the relay's own expiry for the event: relays
  // only serve live events, so a row kept past its envelope expiry (the
  // old MAX_SAFE_INTEGER vault branch) could never be deleted and every
  // edit/renewal accumulated forever. Vault publishers stamp expires_at
  // (100d live items, 200d tombstones) and renewal republishes heads
  // well before either passes, so aligning locally is lossless for
  // well-formed events; tagless fallbacks land on created+retention.
  // The candidate is then clamped to now + 4x retention: expires_at and
  // created_at are signer-controlled, and an unclamped far-future date
  // (or a NaN tag) would make the row purge-immortal. 4x retention (400d)
  // equals the protocol max TTL, so well-formed events are unaffected.
  let expiresAt;
  if (Number.isFinite(envelopeExpirySec) && envelopeExpirySec > 0) {
    expiresAt = envelopeExpirySec * 1000;
  } else if (Number.isFinite(tagExpirySec) && tagExpirySec > 0) {
    expiresAt = tagExpirySec * 1000;
  } else {
    expiresAt = createdAt + readConfiguredRetentionMs();
  }
  expiresAt = Math.min(expiresAt, now() + readConfiguredRetentionMs() * 4);

  const existing = await db.rawEvents.get(event.id).catch(() => null);

  const row = {
    id: event.id,
    pubkey: event.pubkey,
    kind: event.kind,
    origin,
    peerPubkey: denorm.peerPubkey || null,
    roomId: denorm.roomId || null,
    groupId: denorm.groupId || null,
    type: denorm.type || null,
    createdAt,
    expiresAt,
    lastReplicatedAt: existing?.lastReplicatedAt || 0,
    syncAttempts: existing?.syncAttempts || 0,
    lastAttemptAt: existing?.lastAttemptAt || 0,
    lastAckedAt: existing?.lastAckedAt || 0,
    lastSyncError: existing?.lastSyncError || null,
    appliedAt: existing?.appliedAt || null,
    event,
  };

  await db.rawEvents.put(row);

  // Self-authored rows are the only ones relays cannot rebuild, so an unsent
  // one is queued until a relay acks it. One blind append — never a rewrite
  // of the whole queue.
  const owner = resolveDbOwner();
  if (owner && normalizeOwner(event.pubkey) === owner && toNumber(row.lastReplicatedAt, 0) === 0) {
    await queueOutboxEvent(row).catch(() => {});
  }
}

export async function getRawEventsByOrigin(origin, { minCreatedAt = 0 } = {}) {
  const rows = await db.rawEvents.where("origin").equals(String(origin)).toArray();
  if (!minCreatedAt) return rows;
  return rows.filter((row) => toNumber(row.createdAt, 0) >= minCreatedAt);
}

/** Queue-only status: reads ≤200 small rows, never the mailbox. A row is
 * terminal only when its nextDue is OUTBOX_DONE_AT; the attempt count just
 * says how long it has been retrying. */
export async function getOutboxSnapshot({ origins = null, filter = null } = {}) {
  const rows = await db.outbox.toArray().catch(() => []);
  const nowMs = now();
  const include = Array.isArray(origins) ? new Set(origins) : null;

  let inFlight = 0;
  let retryPending = 0;
  let failed = 0;
  const failedIds = [];

  for (const row of rows) {
    if (include && !include.has(row.origin)) continue;
    if (typeof filter === "function" && !filter(row)) continue;
    const attempts = Number(row.attempts) || 0;
    if (row.nextDue === OUTBOX_DONE_AT) {
      // Terminal rows stay visible even after the event's own expiry: that is
      // the state Message Info needs to explain why it stopped retrying.
      failed++;
      if (failedIds.length < OUTBOX_FAILED_IDS_MAX) failedIds.push(row.id);
      continue;
    }
    const expiresAt = Number(row?.event?.expires_at) || 0;
    if (expiresAt > 0 && expiresAt * 1000 <= nowMs) continue;
    if (attempts > 0) {
      retryPending++;
    } else {
      inFlight++;
    }
  }

  return { inFlight, retryPending, failed, failedIds };
}

export async function markRawEventsApplied(ids) {
  if (!ids?.length) return;
  const ts = now();
  await db.rawEvents.bulkUpdate(ids.map((id) => ({ key: id, changes: { appliedAt: ts } })));
}

export async function listUnappliedRawEvents({ origin = "dm", limit = 300 } = {}) {
  const rows = await db.rawEvents.where("origin").equals(origin).toArray();
  return rows.filter((r) => !r.appliedAt).slice(0, limit);
}

export async function getEngineCursor(key) {
  const row = await db.meta.get(`cursor:${key}`);
  return row?.value || null;
}

export async function putEngineCursor(key, cursor) {
  await db.meta.put({
    key: `cursor:${key}`,
    value: cursor,
    updatedAt: now(),
  });
}

export async function getEngineWatermark(key) {
  const row = await db.meta.get(`watermark:${key}`);
  return Number(row?.value || 0);
}

export async function setEngineWatermark(key, watermarkSec) {
  await db.meta.put({
    key: `watermark:${key}`,
    value: Math.floor(Number(watermarkSec) || 0),
    updatedAt: now(),
  });
}

/**
 * Local event count for range reconciliation. Accepts the windows the engine
 * actually sends (`startSec`/`endSec` seconds, `owner` pubkey, `label`
 * pubkey); the legacy `collection`/`since`/`until` aliases still work.
 *
 * Reads through the most selective index instead of the whole table: an
 * owner's rows for the outbound channel, `peerPubkey` rows otherwise. The
 * label side (inbound channel) matches on event labels, since neither
 * self-authored nor received rows denormalize the recipient there.
 */
export async function countLocalRawEvents({
  collection = null,
  owner = null,
  since = null,
  until = null,
  label = null,
  startSec = null,
  endSec = null,
} = {}) {
  const startMs = (startSec ?? since ?? null) != null ? Number(startSec ?? since) * 1000 : 0;
  const endMs = (endSec ?? until ?? null) != null ? Number(endSec ?? until) * 1000 : null;
  const hi = endMs ?? Number.MAX_SAFE_INTEGER;
  const inRange = (row) => {
    const at = toNumber(row.createdAt, 0);
    if (at < startMs) return false;
    if (endMs !== null && at > endMs) return false;
    return true;
  };

  if (!owner && label == null && collection == null && startMs === 0 && endMs === null) {
    return db.rawEvents.count().catch(() => 0);
  }

  // Index counts resolve without reading any values.
  if (owner && label == null && collection == null) {
    return db.rawEvents
      .where("[pubkey+createdAt]")
      .between([String(owner), startMs], [String(owner), hi])
      .fastCount()
      .catch(() => 0);
  }
  if (!owner && label == null && collection == null) {
    return db.rawEvents
      .where("createdAt")
      .between(startMs, hi)
      .fastCount()
      .catch(() => 0);
  }

  // Label windows (inbound channel) match recipient labels; only matching
  // rows are read, then filtered by time.
  if (label != null && !owner && collection == null) {
    const rows = await db.rawEvents
      .where("eventLabels")
      .equals(String(label))
      .toArray()
      .catch(() => []);
    return rows.filter(inRange).length;
  }

  let candidates;
  if (owner) {
    candidates = await db.rawEvents.where("pubkey").equals(String(owner)).toArray();
  } else if (collection != null) {
    candidates = await db.rawEvents.where("origin").equals(String(collection)).toArray();
  } else {
    candidates = await db.rawEvents
      .where("peerPubkey")
      .equals(String(label))
      .toArray()
      .catch(() => []);
  }
  return candidates.filter(inRange).length;
}

export async function getLatestRawEventCreatedAt({ origin = null } = {}) {
  const rows = origin
    ? await db.rawEvents.where("origin").equals(origin).toArray()
    : await db.rawEvents.toArray();
  if (!rows.length) return 0;
  return rows.reduce((latest, r) => Math.max(latest, toNumber(r.createdAt, 0)), 0);
}

export async function mergeRawEventsByOrigin(origin, events) {
  const list = Array.isArray(events) ? events : [];
  for (const ev of list) {
    await putRawEvent(ev, origin);
  }
  return getRawEventsByOrigin(origin);
}

export async function listRoomEventsBefore(roomId, beforeMs, limit = 100) {
  const id = String(roomId || "");
  if (!id) return [];
  const currentTime = now();
  const before = Math.max(0, toNumber(beforeMs, currentTime));
  const rows = await db.rawEvents
    .where("[roomId+createdAt]")
    .between([id, 0], [id, before], true, false)
    .reverse()
    .limit(Math.max(1, limit))
    .toArray();
  return rows.filter((row) => row.origin === "dm" && toNumber(row.expiresAt, 0) > currentTime);
}

export async function listGroupEventsBefore(groupId, beforeMs, limit = 100) {
  const id = String(groupId || "");
  if (!id) return [];
  const currentTime = now();
  const before = Math.max(0, toNumber(beforeMs, currentTime));
  const rows = await db.rawEvents
    .where("[groupId+createdAt]")
    .between([id, 0], [id, before], true, false)
    .reverse()
    .limit(Math.max(1, limit))
    .toArray();
  return rows.filter((row) => row.origin === "group" && toNumber(row.expiresAt, 0) > currentTime);
}

export async function listRoomEvents(roomId) {
  const currentTime = now();
  const allForRoom = await db.rawEvents.where("roomId").equals(String(roomId)).toArray();
  return allForRoom.filter(
    (row) => row.origin === "dm" && toNumber(row.expiresAt, 0) > currentTime,
  );
}

export async function listGroupEvents(groupId) {
  const currentTime = now();
  const allForGroup = await db.rawEvents.where("groupId").equals(String(groupId)).toArray();
  return allForGroup.filter(
    (row) => row.origin === "group" && toNumber(row.expiresAt, 0) > currentTime,
  );
}
