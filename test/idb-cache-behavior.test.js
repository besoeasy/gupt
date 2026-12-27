import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { installLocalStorage } from "./helpers/env.js";

installLocalStorage();

const {
  clearDecCached,
  clearOutboxQueue,
  evictCacheLru,
  getDecCached,
  getRoomMeta,
  getStoredGroup,
  putRoomMeta,
  putStoredGroup,
  recordOutboxRelayState,
} = await import("../src/lib/idb.js");
const { db, getMaxCacheAgeMs } = await import("../src/lib/idb/core.js");

test("concurrent room meta updates merge instead of overwriting each other", async () => {
  const roomId = "room-race";
  await db.roomMeta.delete(roomId);
  const baseTs = Date.now();

  await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      putRoomMeta(roomId, {
        peerPubkey: "b".repeat(64),
        lastMessageTs: baseTs + i,
        lastMessageText: `msg-${i}`,
        lastMessageMine: false,
        unreadDelta: 1,
      }),
    ),
  );

  const row = await getRoomMeta(roomId);
  assert.ok(row);
  assert.equal(row.unreadCount, 12);
  assert.equal(row.lastMessageTs, baseTs + 11);
  assert.equal(row.lastMessageText, "msg-11");
  await db.roomMeta.delete(roomId);
});

test("concurrent group updates preserve every unread bump", async () => {
  const groupId = "group-race";
  await db.groups.delete(groupId);
  const baseTs = Date.now();

  await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      putStoredGroup({
        groupId,
        members: ["a".repeat(64)],
        admins: [],
        createdAt: baseTs,
        updatedAt: baseTs + i,
        lastMessageTs: baseTs + i,
        unreadDelta: 1,
      }),
    ),
  );

  const row = await getStoredGroup(groupId);
  assert.ok(row);
  assert.equal(row.unreadCount, 10);
  assert.equal(row.lastMessageTs, baseTs + 9);
  await db.groups.delete(groupId);
});

test("concurrent relay state writes keep every relay's outcome", async () => {
  const id = "outbox-race";
  await clearOutboxQueue();
  const nowMs = Date.now();
  await db.outbox.put({
    id,
    event: {
      id,
      pubkey: "a".repeat(64),
      kind: 1,
      created_at: Math.floor(nowMs / 1000),
      expires_at: Math.floor(nowMs / 1000) + 3600,
      content: "race",
    },
    origin: "dm",
    attempts: 1,
    nextDue: 0,
    createdAt: nowMs,
  });
  const relays = Array.from({ length: 8 }, (_, i) => `https://relay-${i}.test`);

  await Promise.all(
    relays.map((relay, i) =>
      recordOutboxRelayState(id, relay, {
        state: "ok",
        latencyMs: 10 + i,
        blobsOk: true,
      }),
    ),
  );

  const row = await db.outbox.get(id);
  assert.ok(row);
  for (const [i, relay] of relays.entries()) {
    assert.equal(row.relayStates[relay]?.state, "ok");
    assert.equal(row.relayStates[relay]?.latencyMs, 10 + i);
  }
  assert.ok(row.firstAckAt > 0);
  assert.ok(row.lastAckRelay);
  await clearOutboxQueue();
});

test("getDecCached refreshes the LRU stamp and rolling expiry on read", async () => {
  const messageId = "dec-touch";
  const key = `dec:${messageId}`;
  const retention = getMaxCacheAgeMs();
  const old = Date.now() - 5 * 24 * 60 * 60 * 1000;
  await db.mediaCache.put({
    key,
    type: "dec",
    buf: new Uint8Array([1, 2, 3]),
    size: 3,
    mime: "image/png",
    previewable: true,
    createdAt: old,
    expiresAt: old + retention,
    lastAccessedAt: old,
  });
  const before = await db.mediaCache.get(key);
  const readStartedAt = Date.now();

  const cached = await getDecCached(messageId);
  assert.deepEqual([...cached.buf], [1, 2, 3]);

  const after = await db.mediaCache.get(key);
  assert.ok(after.lastAccessedAt >= readStartedAt);
  assert.ok(after.lastAccessedAt > before.lastAccessedAt);
  assert.ok(after.expiresAt > before.expiresAt);
  assert.ok(Math.abs(after.expiresAt - (after.lastAccessedAt + retention)) < 10);
  await clearDecCached(messageId);
});

test("eviction keeps decrypted media that was read most recently", async () => {
  const nowMs = Date.now();
  const retention = getMaxCacheAgeMs();
  // Two 200 MB rows cross the shared 300 MB budget without allocating bytes.
  const bigSize = 200 * 1024 * 1024;
  await clearDecCached("lru-a");
  await clearDecCached("lru-b");
  await db.mediaCache.put({
    key: "dec:lru-a",
    type: "dec",
    buf: new Uint8Array([1]),
    size: bigSize,
    createdAt: nowMs - 10_000,
    expiresAt: nowMs + retention,
    lastAccessedAt: nowMs - 10_000,
  });
  await db.mediaCache.put({
    key: "dec:lru-b",
    type: "dec",
    buf: new Uint8Array([2]),
    size: bigSize,
    createdAt: nowMs - 5_000,
    expiresAt: nowMs + retention,
    lastAccessedAt: nowMs - 5_000,
  });

  // A is older on disk but the hit promotes it; B becomes the eviction victim.
  await getDecCached("lru-a");
  await evictCacheLru();

  assert.ok(await db.mediaCache.get("dec:lru-a"), "recently read entry survives");
  assert.equal(await db.mediaCache.get("dec:lru-b"), null, "colder entry is evicted");
  await clearDecCached("lru-a");
});
