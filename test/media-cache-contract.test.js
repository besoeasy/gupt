import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import "fake-indexeddb/auto";
import { installLocalStorage } from "./helpers/env.js";
import { sealBlob, sealParts } from "../src/lib/rabta/index.js";
import { bytesToBase64 } from "../src/lib/chatUtils.js";

installLocalStorage();

const { clearDecCached, deleteEngineBlob, putEngineBlob } = await import("../src/lib/idb.js");
const { db } = await import("../src/lib/idb/core.js");
const { decryptMediaAttachment, MEDIA_PHASE } = await import("../src/lib/mediaDecrypt.js");

const sha256Hex = (bytes) => createHash("sha256").update(bytes).digest("hex");

function plainBytes(length) {
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) bytes[i] = (i * 31 + 7) % 256;
  return bytes;
}

async function withNoFetch(run) {
  const previousFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls++;
    throw new Error("network fetch was not expected");
  };
  try {
    return await run(() => fetchCalls);
  } finally {
    globalThis.fetch = previousFetch;
  }
}

test("cached encrypted engine blob takes the decrypt shortcut without duplicating into mediaCache", async () => {
  const plain = plainBytes(256);
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const encrypted = sealBlob(plain, secret);
  const hash = sha256Hex(encrypted);
  const cacheKey = "msg-single-shortcut";

  await deleteEngineBlob(hash);
  await clearDecCached(cacheKey);
  await putEngineBlob(hash, encrypted);

  await withNoFetch(async (fetchCalls) => {
    const phases = [];
    const result = await decryptMediaAttachment({
      cacheKey,
      keyB64: bytesToBase64(secret),
      nonceB64: "",
      mime: "application/octet-stream",
      mediaOrMessage: {
        id: cacheKey,
        type: "media",
        media: { hash, size: plain.length, mime: "application/octet-stream" },
      },
      onProgress: (progress) => phases.push(progress.phase),
    });

    assert.deepEqual([...result.plain], [...plain]);
    assert.equal(result.fromCache, false);
    assert.ok(
      !phases.includes(MEDIA_PHASE.FETCH),
      "local encrypted bytes skip the fetch pipeline instead of falling through",
    );
    assert.equal(fetchCalls(), 0);
    assert.equal(
      await db.mediaCache.get(`blob:${hash}`),
      null,
      "encrypted hash blob is not mirrored into mediaCache",
    );

    const second = await decryptMediaAttachment({
      cacheKey,
      keyB64: bytesToBase64(secret),
      nonceB64: "",
      mime: "application/octet-stream",
      mediaOrMessage: {
        id: cacheKey,
        type: "media",
        media: { hash, size: plain.length, mime: "application/octet-stream" },
      },
    });
    assert.equal(second.fromCache, true);
    assert.equal(second.progress.phase, MEDIA_PHASE.CACHED);
    assert.equal(fetchCalls(), 0);
  });

  await clearDecCached(cacheKey);
  await deleteEngineBlob(hash);
});

test("split attachment decrypt keeps encrypted parts only in engineBlobs", async () => {
  const plain = plainBytes(240);
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const parts = sealParts(plain, secret, 2);
  const hashes = parts.map(sha256Hex);
  const cacheKey = "msg-parts-cache";

  await clearDecCached(cacheKey);
  for (const [index, hash] of hashes.entries()) {
    await deleteEngineBlob(hash);
    await putEngineBlob(hash, parts[index]);
  }

  await withNoFetch(async (fetchCalls) => {
    const result = await decryptMediaAttachment({
      cacheKey,
      keyB64: bytesToBase64(secret),
      nonceB64: "",
      mime: "application/octet-stream",
      mediaOrMessage: {
        id: cacheKey,
        type: "media",
        media: {
          parts: hashes,
          hash: hashes[0],
          size: plain.length,
          mime: "application/octet-stream",
        },
      },
    });

    assert.deepEqual([...result.plain], [...plain]);
    assert.equal(fetchCalls(), 0);
    for (const hash of hashes) {
      assert.ok(await db.engineBlobs.get(hash), "part stays in engineBlobs");
      assert.equal(
        await db.mediaCache.get(`blob:${hash}`),
        null,
        "part is not duplicated into mediaCache",
      );
    }
  });

  await clearDecCached(cacheKey);
  for (const hash of hashes) await deleteEngineBlob(hash);
});
