import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { bytesMatchHash, sha256Hex } from "../src/lib/rabta/blobBytes.js";

const bytes = new TextEncoder().encode("RABTA1\x01 a sealed blob body");

test("sha256Hex matches a reference SHA-256", async () => {
  const reference = createHash("sha256").update(bytes).digest("hex");
  assert.equal(await sha256Hex(bytes), reference);
});

test("bytesMatchHash accepts the matching address", async () => {
  const hash = await sha256Hex(bytes);
  assert.equal(await bytesMatchHash(bytes, hash), true);
  assert.equal(await bytesMatchHash(bytes, hash.toUpperCase()), true);
});

test("bytesMatchHash rejects truncated or altered bytes", async () => {
  const hash = await sha256Hex(bytes);
  assert.equal(await bytesMatchHash(bytes.subarray(0, bytes.length - 1), hash), false);
  const flipped = Uint8Array.from(bytes);
  flipped[10] ^= 0xff;
  assert.equal(await bytesMatchHash(flipped, hash), false);
  assert.equal(await bytesMatchHash(new Uint8Array(), hash), false);
});

test("bytesMatchHash rejects a malformed address", async () => {
  assert.equal(await bytesMatchHash(bytes, ""), false);
  assert.equal(await bytesMatchHash(bytes, "abc"), false);
  assert.equal(await bytesMatchHash(bytes, "z".repeat(64)), false);
});
