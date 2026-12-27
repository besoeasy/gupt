import { decCachedKey, usableDecCachedRow } from "../mediaDecCache.js";
import {
  CACHE_BUDGET_BYTES,
  STAGED_UPLOAD_MAX_AGE_MS,
  createExpiry,
  db,
  getMaxCacheAgeMs,
  normalizeOwner,
  now,
  toNumber,
} from "./core.js";
import { clearOutboxQueue, purgeDeadOutboxRows, setOutboxOwner } from "./outbox.js";
import { getFresh, purgeExpiredEntriesForTable } from "./entries.js";

let maintenanceStarted = false;

export function planLruEviction(entries, budget = CACHE_BUDGET_BYTES) {
  const list = (Array.isArray(entries) ? entries : [])
    .map((entry) => ({
      ...entry,
      size: Math.max(0, Number(entry?.size) || 0),
      lastAccessedAt: Number(entry?.lastAccessedAt) || 0,
    }))
    .sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
  let total = list.reduce((sum, entry) => sum + entry.size, 0);
  const evicted = [];
  for (const entry of list) {
    if (total <= budget) break;
    evicted.push(entry);
    total -= entry.size;
  }
  return evicted;
}

export async function purgeExpiredCache() {
  await Promise.all([
    purgeExpiredEntriesForTable("mediaCache"),
    purgeExpiredEntriesForTable("roomMeta"),
    purgeExpiredEntriesForTable("groups"),
    purgeExpiredEntriesForTable("profiles"),
    purgeExpiredEntriesForTable("messageSearch"),
    purgeExpiredEntriesForTable("relayStats"),
    purgeExpiredEntriesForTable("rawEvents"),
  ]);
  await purgeExpiredEntriesForTable("engineBlobs").catch(() => {});
  await evictEngineBlobs().catch(() => {});
  // syncCursors has no expiresAt (and no writers left); stale rows from
  // older builds expire by inactivity on their updatedAt index.
  const staleBefore = now() - getMaxCacheAgeMs();
  await db.syncCursors
    .where("updatedAt")
    .belowOrEqual(staleBefore)
    .delete()
    .catch(() => {});
  // meta cursor:/watermark: rows are keyed per relay and never pruned when
  // a relay goes away; drop the ones idle past retention. db_owner stays.
  const staleMetaKeys = [];
  await db.meta
    .each((row) => {
      const key = String(row?.key || "");
      const updatedAt = toNumber(row?.updatedAt, 0);
      if (
        updatedAt > 0 &&
        updatedAt <= staleBefore &&
        (key.startsWith("cursor:") || key.startsWith("watermark:"))
      ) {
        staleMetaKeys.push(key);
      }
    })
    .catch(() => {});
  if (staleMetaKeys.length) {
    await db.meta.bulkDelete(staleMetaKeys).catch(() => {});
  }
  // Dead outbox rows (envelope-expired ghosts, aged terminal failures).
  await purgeDeadOutboxRows().catch(() => {});
}

const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000;

function mediaRowSize(row) {
  return Math.max(0, Number(row?.size) || 0, row?.buf?.byteLength || 0, row?.buf?.length || 0);
}

let evictionInFlight = null;

/**
 * Trim media + engine blobs together to CACHE_BUDGET_BYTES, oldest first.
 * Every blob put fires this; concurrent puts (multi-part downloads) share
 * one in-flight scan instead of each loading both stores whole.
 */
export async function evictCacheLru() {
  if (evictionInFlight) return evictionInFlight;
  evictionInFlight = evictCacheLruNow().finally(() => {
    evictionInFlight = null;
  });
  return evictionInFlight;
}

async function evictCacheLruNow() {
  const [mediaRows, blobRows] = await Promise.all([
    db.mediaCache.toArray().catch(() => []),
    db.engineBlobs.toArray().catch(() => []),
  ]);
  const entries = [
    ...mediaRows.map((row) => ({
      key: row.key,
      table: "mediaCache",
      size: mediaRowSize(row),
      lastAccessedAt: toNumber(row.lastAccessedAt, toNumber(row.createdAt, 0)),
    })),
    ...blobRows.map((row) => ({
      key: row.hash,
      table: "engineBlobs",
      size: toNumber(row.size, row?.buf?.byteLength || 0),
      lastAccessedAt: toNumber(row.lastAccessedAt, toNumber(row.createdAt, 0)),
    })),
  ];
  const victims = planLruEviction(entries);
  let freed = 0;
  for (const victim of victims) {
    await db
      .table(victim.table)
      .delete(victim.key)
      .catch(() => {});
    freed += victim.size;
  }
  return freed;
}

export async function putEngineBlob(hash, buf, { expiresAt = null } = {}) {
  const key = String(hash || "")
    .trim()
    .toLowerCase();
  if (!key || !buf) return false;
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const touchedAt = now();

  await db.engineBlobs.put({
    hash: key,
    buf: bytes,
    size: bytes.byteLength,
    createdAt: touchedAt,
    // Expiry is ms since epoch. A null expiry never enters the expiresAt
    // index (invalid key), so the TTL purge could never see the row and
    // blobs lived forever; default to the retention window instead.
    // (Legacy null rows are reclaimed by the computed-expiry sweep in
    // purgeExpiredEntriesForTable.)
    expiresAt:
      Number.isFinite(expiresAt) && expiresAt > 0 ? expiresAt : createExpiry(touchedAt).expiresAt,
    lastAccessedAt: touchedAt,
  });

  void evictCacheLru().catch(() => {});
  return true;
}

export async function getEngineBlob(hash) {
  const key = String(hash || "")
    .trim()
    .toLowerCase();
  if (!key) return null;
  const row = await db.engineBlobs.get(key);
  if (!row) return null;
  if (row.expiresAt && Number(row.expiresAt) < now()) {
    await db.engineBlobs.delete(key).catch(() => {});
    return null;
  }

  await db.engineBlobs.update(key, { lastAccessedAt: now() }).catch(() => {});
  if (!row.buf) return null;
  return row.buf instanceof Uint8Array ? row.buf : new Uint8Array(row.buf);
}

export async function hasEngineBlob(hash) {
  return Boolean(await getEngineBlob(hash));
}

export async function deleteEngineBlob(hash) {
  return db.engineBlobs.delete(String(hash || "").toLowerCase());
}

/** Bytes currently cached in the native engine blob table. */
export async function engineBlobCacheBytes() {
  let total = 0;
  await db.engineBlobs.each((row) => {
    total += Number(row.size) || 0;
  });
  return total;
}

/** Kept for existing callers: the byte budget is now shared with media. */
export async function evictEngineBlobs() {
  return evictCacheLru();
}

export async function getRawEventsByIds(ids) {
  if (!ids?.length) return [];
  const rows = await db.rawEvents.bulkGet(ids);
  return rows.filter(Boolean);
}

/**
 * Blobs and media only: the part of the cache that is cheap to rebuild and
 * usually the only part worth reclaiming. Messages, rooms and cursors stay.
 */
export async function clearMediaCache() {
  await Promise.all([db.mediaCache.clear(), db.engineBlobs.clear()]);
}

export async function clearAllCaches() {
  await Promise.all([
    db.mediaCache.clear(),
    db.roomMeta.clear(),
    db.groups.clear(),
    db.profiles.clear(),
    db.syncCursors.clear(),
    db.messageSearch.clear(),
    db.relayStats.clear(),
    db.rawEvents.clear(),
    db.engineBlobs.clear(),
    db.meta.clear(),
  ]);
}

export async function ensureDbOwner(pubkeyHex, { wipe = false } = {}) {
  const key = normalizeOwner(pubkeyHex);
  if (!key) return;
  const existing = await db.meta.get("db_owner");
  const stamped = normalizeOwner(existing?.pubkey) || null;
  const ownerChanged = Boolean(stamped && stamped !== key);
  // No stamp means ownership of any existing rows is unprovable (fresh
  // install, legacy DB, or a crash between clearing meta and re-stamping).
  // Treat it as changed: clearing empty stores costs nothing, inheriting a
  // stranger's rows costs a cross-account leak.
  const unclaimed = !stamped;
  await setOutboxOwner(key);
  if (wipe || ownerChanged || unclaimed) {
    // The outbox decision follows the PERSISTED stamp, not volatile
    // memory: on a cold page load the in-memory owner is null even when
    // the account switched, which used to let the previous owner's
    // queued events be pushed under the new owner's session. Same-owner
    // re-login keeps its unsent queue; anyone else's is dropped.
    if (ownerChanged || unclaimed) {
      await clearOutboxQueue().catch(() => {});
    }
    await clearAllCaches();
  }
  if (!existing || wipe || ownerChanged || unclaimed) {
    await db.meta.put({ key: "db_owner", pubkey: key, createdAt: now() });
  }
}

export function startCacheMaintenance() {
  if (maintenanceStarted) return;
  maintenanceStarted = true;
  void purgeExpiredCache();
  setInterval(() => {
    void purgeExpiredCache();
  }, PURGE_INTERVAL_MS);
}

async function touchMediaCacheRow(key) {
  const touchedAt = now();
  const ttl = getMaxCacheAgeMs();
  return db.mediaCache
    .mutate(key, (row) => {
      if (!row || row.type === "staged") return { result: false };
      const storedExpiry = toNumber(row.expiresAt, 0);
      if (storedExpiry > 0 && storedExpiry <= touchedAt) return { result: false };
      return {
        put: {
          ...row,
          lastAccessedAt: touchedAt,
          expiresAt: Math.max(storedExpiry, touchedAt + ttl),
        },
        result: true,
      };
    })
    .catch(() => false);
}

export async function getEncCached(key) {
  const cacheKey = String(key);
  const row = await getFresh(db.mediaCache, cacheKey);
  if (!row?.buf) return null;
  await touchMediaCacheRow(cacheKey);
  return row.buf instanceof Uint8Array ? row.buf : new Uint8Array(row.buf);
}

export async function putEncCached(key, buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const currentTs = now();
  const expiry = createExpiry(currentTs);
  await db.mediaCache.put({
    key: String(key),
    type: "enc",
    buf: bytes,
    size: bytes.byteLength,
    createdAt: currentTs,
    expiresAt: expiry.expiresAt,
    lastAccessedAt: currentTs,
  });
  void evictCacheLru().catch(() => {});
}

export async function touchEncCached(url) {
  return touchMediaCacheRow(String(url));
}

export async function touchDecCached(msgId) {
  return touchMediaCacheRow(decCachedKey(msgId));
}

export async function getDecCached(msgId) {
  const key = decCachedKey(msgId);
  const row = await getFresh(db.mediaCache, key);
  // A stored row with no bytes is worse than no row: it would render as a
  // broken picture instead of falling back to a fresh download.
  const usable = usableDecCachedRow(row);
  if (row && !usable) void db.mediaCache.delete(key).catch(() => {});
  if (!usable) return null;
  // Reading is a cache hit: refresh the LRU stamp and rolling expiry in one
  // transaction so eviction and freshness agree with the purge sweep.
  await touchMediaCacheRow(key);
  return usable;
}

export async function putDecCached(msgId, buf, mime, { previewable = true } = {}) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  // Never let a failed or malformed decrypt poison the cache.
  if (!bytes.byteLength) return;
  const currentTs = now();
  const expiry = createExpiry(currentTs);
  await db.mediaCache.put({
    key: decCachedKey(msgId),
    type: "dec",
    buf: bytes,
    size: bytes.byteLength,
    mime: mime || "application/octet-stream",
    previewable: previewable !== false,
    createdAt: currentTs,
    expiresAt: expiry.expiresAt,
    lastAccessedAt: currentTs,
  });
  void evictCacheLru().catch(() => {});
}

/** Forget one decrypted copy so the next render downloads it again. */
export async function clearDecCached(msgId) {
  await db.mediaCache.delete(decCachedKey(msgId));
}

export async function clearEncCached(url) {
  await db.mediaCache.delete(String(url));
}

export async function stageUpload(tempKey, buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const currentTs = now();
  await db.mediaCache.put({
    key: `staged:${tempKey}`,
    type: "staged",
    buf: bytes,
    size: bytes.byteLength,
    createdAt: currentTs,
    expiresAt: currentTs + STAGED_UPLOAD_MAX_AGE_MS,
    lastAccessedAt: currentTs,
  });
  void evictCacheLru().catch(() => {});
}

export async function getStagedUpload(tempKey) {
  const row = await getFresh(db.mediaCache, `staged:${tempKey}`);
  return row?.buf ? (row.buf instanceof Uint8Array ? row.buf : new Uint8Array(row.buf)) : null;
}

export async function clearStagedUpload(tempKey) {
  await db.mediaCache.delete(`staged:${tempKey}`);
}
