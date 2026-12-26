import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { installLocalStorage } from "./helpers/env.js";

installLocalStorage();

const {
  CACHE_DB_REGISTRY_KEY,
  SCHEMA_FINGERPRINT,
  putEngineBlob,
  purgeExpiredCache,
  getCacheSummary,
  putRawEvent,
  putStoredProfile,
  getStoredProfile,
  setOutboxOwner,
  clearOutboxQueue,
  ensureDbOwner,
  sweepOldCacheDbs,
} = await import("../src/lib/idb.js");
const { db, setDbOwnerPubkey } = await import("../src/lib/idb/core.js");

const CURRENT = `gupt_cache_${SCHEMA_FINGERPRINT}`;
const OLD_A = "gupt_cache_1a2b3c4d";

test("engine blobs stored without an expiry still expire instead of living forever", async () => {
  const hash = "e".repeat(64);
  await putEngineBlob(hash, new Uint8Array([1, 2, 3]));
  const stored = await db.engineBlobs.get(hash);
  assert.ok(
    Number.isFinite(stored.expiresAt) && stored.expiresAt > Date.now(),
    "a finite retention expiry is stored",
  );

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

test("cache summary physically deletes stale engine blobs", async () => {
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
  assert.equal(await db.engineBlobs.get(hash), null);
});

test("raw events expire at signed expires_at, including vault origins", async () => {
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
  assert.equal(tagless.expiresAt, nowSec * 1000 + 100 * 24 * 60 * 60 * 1000);
  await db.rawEvents.delete(stampedId);
  await db.rawEvents.delete(taglessId);
  await db.outbox.delete(stampedId);
  await db.outbox.delete(taglessId);
});

test("purge heals legacy never-expire rawEvents rows once envelope expiry passes", async () => {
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
  assert.equal(await db.rawEvents.get(deadId), null);
  assert.ok(await db.rawEvents.get(liveId));
  await db.rawEvents.delete(liveId);
});

test("purge deletes dead outbox rows but keeps live and recently failed ones", async () => {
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
  assert.equal(await db.outbox.get("ghost"), null);
  assert.equal(await db.outbox.get("terminal-old"), null);
  assert.ok(await db.outbox.get("live"));
  assert.ok(await db.outbox.get("terminal-new"));
  await clearOutboxQueue();
});

test("stored profiles get the intended 12h TTL", async () => {
  const pubkey = "b".repeat(64);
  await putStoredProfile(pubkey, { name: "Ada" });
  const row = await db.profiles.get(pubkey);
  const twelveHours = 12 * 60 * 60 * 1000;
  assert.ok(Math.abs(row.expiresAt - row.fetchedAt - twelveHours) < 5000);
  assert.equal((await getStoredProfile(pubkey))?.name, "Ada");
  await db.profiles.delete(pubkey);
});

test("purge drops idle meta and stale syncCursors rows", async () => {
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

test("a cold-start account switch cannot inherit the previous owner's outbox", async () => {
  const ownerA = "a".repeat(64);
  const ownerB = "b".repeat(64);
  await db.meta.put({ key: "db_owner", pubkey: ownerA, createdAt: Date.now() });
  await db.outbox.put({
    id: "leak-1",
    event: { id: "leak-1", pubkey: ownerA, kind: 1, created_at: 1_800_000_000, content: "secret" },
    origin: "dm",
    attempts: 0,
    nextDue: 0,
    createdAt: Date.now(),
  });
  setDbOwnerPubkey(null);
  await ensureDbOwner(ownerB);
  assert.equal(await db.outbox.get("leak-1"), null);
  assert.equal((await db.meta.get("db_owner"))?.pubkey, ownerB);

  await db.outbox.put({
    id: "keep-1",
    event: { id: "keep-1", pubkey: ownerB, kind: 1, created_at: 1_800_000_000, content: "mine" },
    origin: "dm",
    attempts: 0,
    nextDue: 0,
    createdAt: Date.now(),
  });
  setDbOwnerPubkey(null);
  await ensureDbOwner(ownerB, { wipe: true });
  assert.ok(await db.outbox.get("keep-1"));
  await clearOutboxQueue();
});

test("raw event expiry is clamped and NaN tags fall back", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const farFutureId = "5".repeat(64);
  await putRawEvent(
    {
      id: farFutureId,
      pubkey: "aa",
      kind: 1,
      created_at: nowSec,
      expires_at: nowSec + 10 * 365 * 24 * 60 * 60,
      tags: [],
      data: {},
    },
    "dm",
  );
  const farFuture = await db.rawEvents.get(farFutureId);
  assert.ok(farFuture.expiresAt <= Date.now() + 400 * 24 * 60 * 60 * 1000 + 5000);

  const nanTagId = "4".repeat(64);
  await putRawEvent(
    {
      id: nanTagId,
      pubkey: "aa",
      kind: 1,
      created_at: nowSec,
      tags: [["expiration", "not-a-number"]],
      data: {},
    },
    "dm",
  );
  const nanTag = await db.rawEvents.get(nanTagId);
  assert.equal(nanTag.expiresAt, nowSec * 1000 + 100 * 24 * 60 * 60 * 1000);
  await db.rawEvents.delete(farFutureId);
  await db.rawEvents.delete(nanTagId);
  await db.outbox.delete(farFutureId).catch(() => {});
  await db.outbox.delete(nanTagId).catch(() => {});
});

test("sweep waits out briefly blocked deletes and keeps failed names registered", async () => {
  localStorage.setItem(CACHE_DB_REGISTRY_KEY, JSON.stringify([OLD_A, CURRENT]));

  let behavior = "blocked-then-success";
  const realIndexedDB = globalThis.indexedDB;
  globalThis.indexedDB = {
    async databases() {
      return [{ name: OLD_A }, { name: CURRENT }];
    },
    deleteDatabase() {
      const req = {};
      if (behavior === "blocked-then-success") {
        queueMicrotask(() => req.onblocked?.());
        setTimeout(() => req.onsuccess?.(), 10);
      } else {
        queueMicrotask(() => req[behavior]?.());
      }
      return req;
    },
  };
  try {
    assert.deepEqual(await sweepOldCacheDbs(CURRENT), [OLD_A]);
    assert.deepEqual(JSON.parse(localStorage.getItem(CACHE_DB_REGISTRY_KEY)), [CURRENT]);

    localStorage.setItem(CACHE_DB_REGISTRY_KEY, JSON.stringify([OLD_A, CURRENT]));
    behavior = "onerror";
    assert.deepEqual(await sweepOldCacheDbs(CURRENT), []);
    assert.deepEqual(JSON.parse(localStorage.getItem(CACHE_DB_REGISTRY_KEY)), [OLD_A, CURRENT]);

    behavior = "onsuccess";
    assert.deepEqual(await sweepOldCacheDbs(CURRENT), [OLD_A]);
    assert.deepEqual(JSON.parse(localStorage.getItem(CACHE_DB_REGISTRY_KEY)), [CURRENT]);

    globalThis.indexedDB = {
      deleteDatabase() {
        throw new Error("denied");
      },
      databases: async () => [{ name: "gupt_cache_9f8e7d6c" }],
    };
    assert.deepEqual(await sweepOldCacheDbs(CURRENT), []);
  } finally {
    globalThis.indexedDB = realIndexedDB;
  }
});
