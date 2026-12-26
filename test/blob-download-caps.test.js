import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { fetchBlobBytes } from "../src/lib/blobFetch.js";
import { getBlobVerified } from "../src/lib/engine/blobRelay.js";
import { fetchBlobFromPool, queryRabtaPool } from "../src/lib/rabta/pool.js";
import { bytesMatchHash, fetchBlobResumable, sha256Hex } from "../src/lib/rabta/blobBytes.js";

const HASH = "a".repeat(64);

function endlessStream(counter) {
  return new ReadableStream({
    pull(controller) {
      counter.pulls++;
      controller.enqueue(new Uint8Array(1024));
    },
  });
}

async function withMockFetch(impl, fn) {
  const previous = globalThis.fetch;
  globalThis.fetch = impl;
  try {
    return await fn();
  } finally {
    globalThis.fetch = previous;
  }
}

test("fetchBlobBytes aborts an endless stream at the byte cap without retrying", async () => {
  const counter = { pulls: 0 };
  let fetchCalls = 0;
  await withMockFetch(
    async () => {
      fetchCalls++;
      return new Response(endlessStream(counter), { status: 200 });
    },
    async () => {
      await assert.rejects(
        fetchBlobBytes(`https://lying.test/api/v1/blobs/${HASH}`, {
          retries: 3,
          timeoutMs: 5000,
          maxBytes: 4096,
        }),
        (err) => err.tooLarge === true && /download cap/.test(err.message),
      );
    },
  );
  assert.equal(fetchCalls, 1, "a cap breach is deterministic and must not be retried");
  assert.ok(counter.pulls <= 8, `stream cancelled promptly (pulls=${counter.pulls})`);
});

test("fetchBlobBytes at exactly the cap returns the bytes", async () => {
  const body = new TextEncoder().encode("capped blob body");
  await withMockFetch(
    async () => new Response(body, { status: 200 }),
    async () => {
      const bytes = await fetchBlobBytes(`https://honest.test/api/v1/blobs/${HASH}`, {
        retries: 0,
        maxBytes: body.length,
      });
      assert.deepEqual([...bytes], [...body]);
    },
  );
});

test("getBlobVerified returns null instead of buffering an endless relay stream", async () => {
  const counter = { pulls: 0 };
  await withMockFetch(
    async () => new Response(endlessStream(counter), { status: 200 }),
    async () => {
      const result = await getBlobVerified("https://lying.test", HASH, {
        maxBytes: 4096,
        retries: 1,
        timeoutMs: 5000,
      });
      assert.equal(result, null);
    },
  );
  assert.ok(counter.pulls <= 8, `stream cancelled promptly (pulls=${counter.pulls})`);
});

test("getBlobVerified returns verified bytes under the cap", async () => {
  const body = new TextEncoder().encode("verified blob body");
  const hash = createHash("sha256").update(body).digest("hex");
  await withMockFetch(
    async () => new Response(body, { status: 200 }),
    async () => {
      const bytes = await getBlobVerified("https://honest.test", hash, {
        maxBytes: body.length,
        retries: 1,
      });
      assert.deepEqual([...bytes], [...body]);
    },
  );
});

test("fetchBlobFromPool surfaces the download cap instead of hanging on an endless stream", async () => {
  const counter = { pulls: 0 };
  await withMockFetch(
    async () => new Response(endlessStream(counter), { status: 200 }),
    async () => {
      await assert.rejects(
        fetchBlobFromPool(HASH, ["https://lying.test"], { maxBytes: 4096, retries: 0 }),
        /download cap/,
      );
    },
  );
  assert.ok(counter.pulls <= 8, `stream cancelled promptly (pulls=${counter.pulls})`);
});

test("queryRabtaPool refuses a page whose declared length exceeds the cap", async () => {
  const page = JSON.stringify({ events: [{ id: "x".repeat(64) }], next_cursor: null });
  await withMockFetch(
    async () =>
      new Response(page, {
        status: 200,
        headers: { "content-type": "application/json", "content-length": "99999999" },
      }),
    async () => {
      const result = await queryRabtaPool({ limit: 50 }, ["https://lying.test"]);
      assert.equal(result.events.length, 0);
      assert.equal(result.relayOutcomes[0].ok, false);
      assert.match(result.relayOutcomes[0].error, /cap/);
    },
  );
});

test("resumable blob download caps endless streams and verifies hashes", async () => {
  const body = new TextEncoder().encode("resumable blob");
  const hash = await sha256Hex(body);
  assert.equal(await bytesMatchHash(body, hash), true);
  assert.equal(await bytesMatchHash(body, "not-a-hash"), false);

  await withMockFetch(
    async () => new Response(body, { status: 200 }),
    async () => {
      const result = await fetchBlobResumable("https://honest.test/api/v1/blobs/x", {
        maxBytes: body.length,
      });
      assert.equal(result.ok, true);
      assert.deepEqual([...result.bytes], [...body]);
    },
  );

  const counter = { pulls: 0 };
  await withMockFetch(
    async () => new Response(endlessStream(counter), { status: 200 }),
    async () => {
      const result = await fetchBlobResumable("https://lying.test/api/v1/blobs/x", {
        maxRetries: 0,
        maxBytes: 4096,
      });
      assert.equal(result.tooLarge, true);
    },
  );
  assert.ok(counter.pulls <= 8, `stream cancelled promptly (pulls=${counter.pulls})`);
});
