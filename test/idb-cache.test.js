import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import "fake-indexeddb/auto";

// Minimal localStorage so the cache module can be imported in Node.
globalThis.localStorage = (() => {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(String(key), String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
    key: (index) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  };
})();

const {
  selectStaleCacheDbNames,
  trimCacheDbRegistry,
  planLruEviction,
  sweepOldCacheDbs,
  queueOutboxEvent,
  dequeueOutboxEvents,
  clearOutboxQueue,
  outboxQueueSize,
  setOutboxOwner,
  listOutboxEvents,
  completeOutboxEvent,
  scheduleOutboxRetry,
  getOutboxSnapshot,
  putRawEvent,
  ensureDbOwner,
  putEngineBlob,
  purgeExpiredCache,
  getCacheSummary,
  SCHEMA_FINGERPRINT,
} = await import("../src/lib/idb.js");
const { db } = await import("../src/lib/idb/core.js");

// Sweep tests below swap in mock indexedDB factories; the queue tests need the
// real (fake) one back.
const realIndexedDB = globalThis.indexedDB;
function useRealIndexedDb() {
  globalThis.indexedDB = realIndexedDB;
}

const OUTBOX_KEY = "gupt_outbox_v1";

function outboxRow(id, pubkey = "aa") {
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    id,
    pubkey,
    kind: 1,
    origin: "dm",
    createdAt: Date.now(),
    expiresAt: Number.MAX_SAFE_INTEGER,
    lastReplicatedAt: 0,
    syncAttempts: 0,
    event: { id, pubkey, kind: 1, created_at: nowSec, content: `payload-${id}` },
  };
}

// Names are layout hashes (`gupt_cache_<8 hex>`), not epochs: a date-shaped
// fixture here would suggest an ordering the naming scheme does not have. The
// current one is the real derived name, so it can never go stale.
const CURRENT = `gupt_cache_${SCHEMA_FINGERPRINT}`;
const OLD_A = "gupt_cache_1a2b3c4d";
const OLD_B = "gupt_cache_9f8e7d6c";

test("selectStaleCacheDbNames keeps the current cache and ignores other databases", () => {
  const names = [CURRENT, OLD_A, OLD_B, "other_app_db", null, 42];
  assert.deepEqual(selectStaleCacheDbNames(names, CURRENT), [OLD_A, OLD_B]);
  assert.deepEqual(selectStaleCacheDbNames([], CURRENT), []);
});

test("sweepOldCacheDbs deletes every gupt_cache_* database except the current one", async () => {
  const deleted = [];
  globalThis.indexedDB = {
    async databases() {
      return [{ name: CURRENT }, { name: OLD_A }, { name: OLD_B }, { name: "unrelated_db" }];
    },
    deleteDatabase(name) {
      deleted.push(name);
      const req = {};
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  };

  const removed = await sweepOldCacheDbs(CURRENT);
  assert.deepEqual(removed.sort(), [OLD_A, OLD_B]);
  assert.deepEqual(deleted.sort(), [OLD_A, OLD_B]);
});

test("the cache database registry keeps only the newest four layouts", () => {
  const names = [
    "gupt_cache_11111111",
    "gupt_cache_22222222",
    "gupt_cache_33333333",
    "gupt_cache_44444444",
    "gupt_cache_55555555",
    "gupt_cache_66666666",
  ];
  assert.deepEqual(trimCacheDbRegistry(names, "gupt_cache_66666666"), [
    "gupt_cache_33333333",
    "gupt_cache_44444444",
    "gupt_cache_55555555",
    "gupt_cache_66666666",
  ]);

  // The current name survives even when it is not among the newest entries.
  const kept = trimCacheDbRegistry(names, "gupt_cache_11111111");
  assert.equal(kept.length, 4);
  assert.ok(kept.includes("gupt_cache_11111111"));

  assert.deepEqual(trimCacheDbRegistry([], CURRENT), []);
  assert.deepEqual(trimCacheDbRegistry([CURRENT], CURRENT), [CURRENT]);
});

test("a sweep prunes the registry instead of letting it accumulate", async () => {
  globalThis.indexedDB = {
    async databases() {
      return [];
    },
    deleteDatabase() {
      const req = {};
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  };
  const { CACHE_DB_REGISTRY_KEY } = await import("../src/lib/idb.js");
  const old = ["gupt_cache_aaaa1111", "gupt_cache_bbbb2222", "gupt_cache_cccc3333"];
  localStorage.setItem(CACHE_DB_REGISTRY_KEY, JSON.stringify([...old, CURRENT]));

  await sweepOldCacheDbs(CURRENT);

  assert.deepEqual(JSON.parse(localStorage.getItem(CACHE_DB_REGISTRY_KEY)), [CURRENT]);
});

test("planLruEviction trims the oldest entries until the shared budget fits", () => {
  const entries = [
    { key: "new", table: "mediaCache", size: 40, lastAccessedAt: 300 },
    { key: "old", table: "engineBlobs", size: 50, lastAccessedAt: 100 },
    { key: "mid", table: "mediaCache", size: 30, lastAccessedAt: 200 },
  ];

  assert.deepEqual(
    planLruEviction(entries, 100).map((entry) => entry.key),
    ["old"],
  );
  assert.deepEqual(
    planLruEviction(entries, 60).map((entry) => entry.key),
    ["old", "mid"],
  );
  assert.deepEqual(planLruEviction(entries, 1000), []);
  // The source list is not mutated.
  assert.deepEqual(
    entries.map((entry) => entry.key),
    ["new", "old", "mid"],
  );
});

test("outbox queue is capped, newest-first, and dedupes by event id", async () => {
  useRealIndexedDb();
  await setOutboxOwner("aa");
  await clearOutboxQueue();
  for (let i = 0; i < 260; i += 1) await queueOutboxEvent(outboxRow(`e${i}`));

  const size = await outboxQueueSize();
  assert.equal(size.entries, 200);

  const ids = (await listOutboxEvents(200)).map((entry) => entry.id);
  assert.equal(ids.length, 200);
  // Strictly increasing stamps make eviction exact: the first 60 are gone.
  for (let i = 0; i < 60; i += 1) assert.ok(!ids.includes(`e${i}`), `e${i} evicted`);
  for (let i = 60; i < 260; i += 1) assert.ok(ids.includes(`e${i}`), `e${i} kept`);

  await queueOutboxEvent(outboxRow("e259"));
  assert.equal((await outboxQueueSize()).entries, 200);
  const again = (await listOutboxEvents(200)).map((entry) => entry.id);
  assert.equal(again.filter((id) => id === "e259").length, 1);
});

test("dequeueOutboxEvents removes acked events and leaves the rest queued", async () => {
  useRealIndexedDb();
  await setOutboxOwner("aa");
  await clearOutboxQueue();
  await queueOutboxEvent(outboxRow("a"));
  await queueOutboxEvent(outboxRow("b"));
  await queueOutboxEvent(outboxRow("c"));

  await dequeueOutboxEvents(["b", "missing"]);
  const ids = (await listOutboxEvents(200)).map((entry) => entry.id).sort();
  assert.deepEqual(ids, ["a", "c"]);
});

test("queued outbox entries are dropped when the account changes", async () => {
  useRealIndexedDb();
  await clearOutboxQueue();
  await setOutboxOwner("aa");
  await queueOutboxEvent(outboxRow("a", "aa"));
  assert.equal((await outboxQueueSize()).entries, 1);
  assert.equal((await outboxQueueSize()).owner, "aa");

  await setOutboxOwner("bb");
  const size = await outboxQueueSize();
  assert.equal(size.entries, 0);
  assert.equal(size.owner, "bb");
});

test("a stale pre-queue localStorage box is ignored, never resurrected", async () => {
  useRealIndexedDb();
  await setOutboxOwner("aa");
  await clearOutboxQueue();
  localStorage.setItem(
    OUTBOX_KEY,
    JSON.stringify({
      owner: "aa",
      entries: [{ id: "ghost", pubkey: "aa", event: { id: "ghost" } }],
    }),
  );
  await queueOutboxEvent(outboxRow("live"));

  const ids = (await listOutboxEvents(200)).map((entry) => entry.id);
  assert.deepEqual(ids, ["live"]);
  // Untouched: no migration owns this key anymore.
  assert.ok(JSON.parse(localStorage.getItem(OUTBOX_KEY)).entries.length === 1);
  localStorage.removeItem(OUTBOX_KEY);
});

test("outbox due filtering, retries and completion", async () => {
  useRealIndexedDb();
  await setOutboxOwner("cc");
  await clearOutboxQueue();
  await queueOutboxEvent(outboxRow("q1"));
  await queueOutboxEvent(outboxRow("q2"));

  assert.deepEqual((await listOutboxEvents(10)).map((row) => row.id).sort(), ["q1", "q2"]);

  // Deferred rows leave the drain cursor until they are due.
  await scheduleOutboxRetry("q1", { nextDue: Date.now() + 60_000 });
  assert.deepEqual(
    (await listOutboxEvents(10)).map((row) => row.id),
    ["q2"],
  );

  let snap = await getOutboxSnapshot({});
  assert.equal(snap.inFlight, 1, "q2 has not been attempted");
  assert.equal(snap.retryPending, 1, "q1 is waiting for its next pass");
  assert.equal(snap.failed, 0);

  await scheduleOutboxRetry("q2", { nextDue: Date.now() + 60_000, error: "no relay ack" });
  snap = await getOutboxSnapshot({});
  assert.equal(snap.inFlight, 0);
  assert.equal(snap.retryPending, 2);
  assert.equal(snap.failed, 0);

  // Completing one row removes it and leaves the other retrying.
  await completeOutboxEvent("q1");
  snap = await getOutboxSnapshot({});
  assert.equal(snap.retryPending, 1);
  assert.deepEqual(
    (await listOutboxEvents(10)).map((row) => row.id),
    [],
    "both rows are deferred until their next due time",
  );
});

test("putRawEvent queues self-authored rows; inbound rows stay out", async () => {
  useRealIndexedDb();
  await ensureDbOwner("dd");
  await clearOutboxQueue();
  const nowSec = Math.floor(Date.now() / 1000);
  await putRawEvent(
    {
      id: "self1",
      pubkey: "dd",
      kind: 4,
      created_at: nowSec,
      tags: [["expiration", String(nowSec + 3600)]],
      data: {},
    },
    "dm",
    { peerPubkey: "ee", roomId: "room-de", type: "text" },
  );
  await putRawEvent(
    {
      id: "in1",
      pubkey: "ee",
      kind: 4,
      created_at: nowSec,
      tags: [["expiration", String(nowSec + 3600)]],
      data: {},
    },
    "dm",
    { peerPubkey: "dd", roomId: "room-de", type: "text" },
  );

  const due = await listOutboxEvents(10, { origins: ["dm"] });
  assert.deepEqual(
    due.map((row) => row.id),
    ["self1"],
  );
  assert.deepEqual(await listOutboxEvents(10, { origins: ["group"] }), []);
});

test("clearLocalCache keeps the theme and cache registry; the outbox lives in IndexedDB now", async () => {
  const { clearLocalCache } = await import("../src/lib/cacheWipe.js");
  localStorage.clear();
  localStorage.setItem("gupt-theme", "dark");
  localStorage.setItem("gupt_cache_db_names", `["${CURRENT}"]`);
  localStorage.setItem("unrelated", "1");

  clearLocalCache();

  assert.equal(localStorage.getItem("gupt-theme"), "dark");
  assert.equal(localStorage.getItem("gupt_cache_db_names"), `["${CURRENT}"]`);
  assert.equal(localStorage.getItem("unrelated"), null);
});

test("sweep keeps registry entries for blocked deletes and retries them next boot", async () => {
  const { CACHE_DB_REGISTRY_KEY } = await import("../src/lib/idb.js");
  const { sweepOldCacheDbs: sweep } = await import("../src/lib/idb.js");
  localStorage.setItem(CACHE_DB_REGISTRY_KEY, JSON.stringify([OLD_A, CURRENT]));

  let finish = "onblocked";
  globalThis.indexedDB = {
    async databases() {
      return [{ name: OLD_A }, { name: CURRENT }];
    },
    deleteDatabase() {
      const req = {};
      queueMicrotask(() => req[finish]?.());
      return req;
    },
  };
  assert.deepEqual(await sweep(CURRENT), [], "a blocked delete reports nothing deleted");
  assert.deepEqual(
    JSON.parse(localStorage.getItem(CACHE_DB_REGISTRY_KEY)),
    [OLD_A, CURRENT],
    "the blocked name stays registered instead of being forgotten",
  );

  finish = "onerror";
  assert.deepEqual(await sweep(CURRENT), [], "a failed delete never rejects");
  assert.deepEqual(JSON.parse(localStorage.getItem(CACHE_DB_REGISTRY_KEY)), [OLD_A, CURRENT]);

  finish = "onsuccess";
  assert.deepEqual(await sweep(CURRENT), [OLD_A], "the next boot retries and deletes it");
  assert.deepEqual(JSON.parse(localStorage.getItem(CACHE_DB_REGISTRY_KEY)), [CURRENT]);

  globalThis.indexedDB = {
    deleteDatabase() {
      throw new Error("denied");
    },
    databases: async () => [{ name: OLD_B }],
  };
  assert.deepEqual(await sweep(CURRENT), [], "a throwing deleteDatabase never rejects");
});

test("engine blobs stored without an expiry still expire instead of living forever", async () => {
  useRealIndexedDb();
  const hash = "e".repeat(64);
  await putEngineBlob(hash, new Uint8Array([1, 2, 3]));
  const stored = await db.engineBlobs.get(hash);
  assert.ok(
    Number.isFinite(stored.expiresAt) && stored.expiresAt > Date.now(),
    "a finite retention expiry is stored (null never enters the expiresAt index)",
  );

  // Legacy row written with expiresAt=null two retention windows ago: the
  // index purge cannot see it, the computed-expiry sweep must reclaim it.
  const legacyHash = "f".repeat(64);
  const longAgo = Date.now() - 200 * 24 * 60 * 60 * 1000;
  await db.engineBlobs.put({
    hash: legacyHash,
    buf: new Uint8Array([9]),
    size: 1,
    createdAt: longAgo,
    expiresAt: null,
    lastAccessedAt: longAgo,
  });
  await purgeExpiredCache();
  assert.equal(await db.engineBlobs.get(legacyHash), null, "legacy null-expiry blob is purged");
  assert.ok(await db.engineBlobs.get(hash), "fresh blob survives the purge");
  await db.engineBlobs.delete(hash);
});

test("cache summary physically deletes stale engine blobs (hash key, not key/id)", async () => {
  useRealIndexedDb();
  const hash = "d".repeat(64);
  const past = Date.now() - 1000;
  await db.engineBlobs.put({
    hash,
    buf: new Uint8Array([7]),
    size: 1,
    createdAt: past - 1000,
    expiresAt: past,
    lastAccessedAt: past - 1000,
  });
  await getCacheSummary();
  assert.equal(
    await db.engineBlobs.get(hash),
    null,
    "stale blob row is deleted, not merely excluded from the report",
  );
});

test("raw events expire at the signed expires_at, including vault origins", async () => {
  useRealIndexedDb();
  const nowSec = Math.floor(Date.now() / 1000);
  const stampedId = "9".repeat(64);
  await putRawEvent(
    {
      id: stampedId,
      pubkey: "aa",
      kind: 1,
      created_at: nowSec,
      expires_at: nowSec + 3600,
      tags: [],
      data: {},
    },
    "bookmarks",
  );
  const stamped = await db.rawEvents.get(stampedId);
  assert.equal(stamped.expiresAt, (nowSec + 3600) * 1000);

  const taglessId = "6".repeat(64);
  await putRawEvent(
    { id: taglessId, pubkey: "aa", kind: 1, created_at: nowSec, tags: [], data: {} },
    "notes",
  );
  const tagless = await db.rawEvents.get(taglessId);
  assert.equal(
    tagless.expiresAt,
    nowSec * 1000 + 100 * 24 * 60 * 60 * 1000,
    "tagless vault rows bound at created+retention, never MAX_SAFE_INTEGER",
  );
  await db.rawEvents.delete(stampedId);
  await db.rawEvents.delete(taglessId);
  await db.outbox.delete(stampedId);
  await db.outbox.delete(taglessId);
});

test("purge heals legacy never-expire rawEvents rows once envelope expiry passes", async () => {
  useRealIndexedDb();
  const nowSec = Math.floor(Date.now() / 1000);
  const createdSec = nowSec - 200 * 24 * 60 * 60;
  const deadId = "8".repeat(64);
  const liveId = "7".repeat(64);
  const legacyRow = (id, expiresAtSec) => ({
    id,
    pubkey: "aa",
    kind: 1,
    origin: "bookmarks",
    createdAt: createdSec * 1000,
    expiresAt: Number.MAX_SAFE_INTEGER,
    event: {
      id,
      pubkey: "aa",
      kind: 1,
      created_at: createdSec,
      expires_at: expiresAtSec,
      tags: [],
      data: {},
    },
  });
  await db.rawEvents.put(legacyRow(deadId, nowSec - 86400));
  await db.rawEvents.put(legacyRow(liveId, nowSec + 86400));
  await purgeExpiredCache();
  assert.equal(await db.rawEvents.get(deadId), null, "envelope-expired legacy row is deleted");
  assert.ok(await db.rawEvents.get(liveId), "envelope-live legacy row is kept");
  await db.rawEvents.delete(liveId);
});

test("purge deletes dead outbox rows but keeps live and recently-failed ones", async () => {
  useRealIndexedDb();
  await setOutboxOwner("aa");
  await clearOutboxQueue();
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const row = (id, eventExpiresAtSec, extra = {}) => ({
    id,
    event: {
      id,
      pubkey: "aa",
      kind: 1,
      created_at: nowSec,
      expires_at: eventExpiresAtSec,
      content: id,
    },
    origin: "dm",
    attempts: 1,
    nextDue: 0,
    createdAt: nowMs,
    ...extra,
  });
  await db.outbox.put(row("ghost", nowSec - 10));
  await db.outbox.put(row("live", nowSec + 3600));
  await db.outbox.put(
    row("terminal-old", nowSec + 3600, {
      nextDue: Number.MAX_SAFE_INTEGER,
      failedAt: nowMs - 8 * 24 * 60 * 60 * 1000,
    }),
  );
  await db.outbox.put(
    row("terminal-new", nowSec + 3600, {
      nextDue: Number.MAX_SAFE_INTEGER,
      failedAt: nowMs - 24 * 60 * 60 * 1000,
    }),
  );
  await purgeExpiredCache();
  assert.equal(await db.outbox.get("ghost"), null, "envelope-expired ghost row is deleted");
  assert.equal(await db.outbox.get("terminal-old"), null, "aged terminal failure is deleted");
  assert.ok(await db.outbox.get("live"), "live row survives");
  assert.ok(await db.outbox.get("terminal-new"), "recent failure stays visible in Message Info");
  await clearOutboxQueue();
});

test("stored profiles get the intended 12h TTL instead of expiring on write", async () => {
  useRealIndexedDb();
  const { putStoredProfile, getStoredProfile } = await import("../src/lib/idb.js");
  const pubkey = "b".repeat(64);
  await putStoredProfile(pubkey, { name: "Ada" });
  const row = await db.profiles.get(pubkey);
  const twelveHours = 12 * 60 * 60 * 1000;
  assert.ok(Math.abs(row.expiresAt - row.fetchedAt - twelveHours) < 5000);
  assert.equal((await getStoredProfile(pubkey))?.name, "Ada");
  await db.profiles.delete(pubkey);
});

test("purge drops idle cursor/watermark meta rows and stale syncCursors", async () => {
  useRealIndexedDb();
  const old = Date.now() - 200 * 24 * 60 * 60 * 1000;
  await db.syncCursors.put({ peerPubkey: "peer-old", lastSyncMs: old, updatedAt: old });
  await db.syncCursors.put({
    peerPubkey: "peer-new",
    lastSyncMs: Date.now(),
    updatedAt: Date.now(),
  });
  await db.meta.put({
    key: "watermark:engine:wm:owner:https://dead.example:inbound",
    value: 123,
    updatedAt: old,
  });
  await db.meta.put({
    key: "watermark:engine:wm:owner:https://live.example:inbound",
    value: 456,
    updatedAt: Date.now(),
  });
  await purgeExpiredCache();
  assert.equal(await db.syncCursors.get("peer-old"), null);
  assert.ok(await db.syncCursors.get("peer-new"));
  assert.equal(await db.meta.get("watermark:engine:wm:owner:https://dead.example:inbound"), null);
  assert.ok(await db.meta.get("watermark:engine:wm:owner:https://live.example:inbound"));
  await db.syncCursors.delete("peer-new");
  await db.meta.delete("watermark:engine:wm:owner:https://live.example:inbound");
});

test("idb core has no DB_VERSION or migration code left", async () => {
  const source = await readFile(new URL("../src/lib/idb/core.js", import.meta.url), "utf8");
  assert.ok(source.includes("schemaFingerprintOf(STORE_SPECS)"));
  assert.ok(source.includes("idb.open(APP_CACHE_DB_NAME)"));
  assert.ok(source.includes("database.onversionchange"));
  assert.equal(source.includes("DB_VERSION"), false);
  // Creation only: no reconciliation against an existing schema.
  assert.equal(source.includes("objectStoreNames.contains"), false);
});
