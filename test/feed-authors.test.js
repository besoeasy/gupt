import test from "node:test";
import assert from "node:assert/strict";
import { normalizeFeedAuthors } from "../src/lib/feedAuthors.js";

const A = "a".repeat(64);
const B = "b".repeat(64);

test("normalizeFeedAuthors keeps unique valid contact keys", () => {
  assert.deepEqual(
    normalizeFeedAuthors([A, A.toUpperCase(), `ed25519:${B}`, "not-a-key", "", null]),
    [A, B],
  );
});

test("normalizeFeedAuthors drops self and non-arrays", () => {
  assert.deepEqual(normalizeFeedAuthors([A, B], A), [B]);
  assert.deepEqual(normalizeFeedAuthors(null), []);
  assert.deepEqual(normalizeFeedAuthors("not-an-array"), []);
});
