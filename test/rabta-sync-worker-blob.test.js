import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fetchBlobResumable } from "../src/lib/rabta/blobBytes.js";

const text = new TextEncoder();
const BODY = text.encode("RABTA1\u0001 sealed attachment body used by the blob repair test");
const HASH = createHash("sha256").update(BODY).digest("hex");

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function createHarness({ sourceBytes = BODY, withBlob = true } = {}) {
  const relayA = "https://blob-a.test";
  const relayB = "https://blob-b.test";
  const pubkey = "a".repeat(64);
  const now = Math.floor(Date.now() / 1000);
  const event = {
    id: "b".repeat(64),
    owner: `ed25519:${pubkey}`,
    collection: "gupt/test",
    created_at: now - 5,
    expires_at: now + 3600,
    labels: [],
    blobs: withBlob ? [HASH] : [],
    data: { ciphertext: "opaque" },
    sig: "c".repeat(128),
  };
  const events = new Map([
    [relayA, new Map([[event.id, event]])],
    [relayB, new Map()],
  ]);
  const blobs = new Map([
    [relayA, withBlob ? new Map([[HASH, sourceBytes]]) : new Map()],
    [relayB, new Map()],
  ]);
  const requests = [];
  const summaries = [];
  const scheduled = [];

  const fetchImpl = async (input, options = {}) => {
    const url = new URL(input);
    const relay = url.origin;
    const method = options.method || "GET";
    requests.push({ url: url.toString(), method });

    if (url.pathname === "/api/v1/health") {
      return Response.json({ status: "ok", node_id: relay });
    }
    if (url.pathname === "/api/v1/node") {
      return Response.json({
        node_id: relay,
        limits: { max_ttl_s: 400 * 86400 },
        storage: { budget_bytes: 10_000_000, used_bytes: 0, free_bytes: 10_000_000 },
        upload: { max_single_bytes: 1_000_000 },
        peers: { battery: { mode: "readwrite" } },
        blobs: { enabled: true },
      });
    }
    if (url.pathname === "/api/v1/events/count") {
      return Response.json({ code: "not_found" }, { status: 404 });
    }
    if (url.pathname === "/api/v1/events" && method === "GET") {
      const owner = url.searchParams.get("owner");
      const labels = url.searchParams.get("labels");
      const listed = [...events.get(relay).values()].filter((item) =>
        owner ? item.owner === owner : labels ? item.labels.includes(labels) : false,
      );
      return Response.json({ events: listed, next_cursor: null, count: listed.length });
    }
    if (url.pathname === "/api/v1/events" && method === "POST") {
      const body = JSON.parse(options.body);
      events.get(relay).set(body.id, body);
      return Response.json({ status: "stored", id: body.id }, { status: 201 });
    }
    if (url.pathname.startsWith("/api/v1/events/")) {
      const id = decodeURIComponent(url.pathname.slice("/api/v1/events/".length));
      const found = events.get(relay).get(id);
      return found ? Response.json(found) : Response.json({ code: "not_found" }, { status: 404 });
    }
    if (url.pathname === "/api/v1/blobs" && method === "PUT") {
      const bytes =
        options.body instanceof Uint8Array
          ? options.body
          : new Uint8Array(await new Response(options.body).arrayBuffer());
      const storedHash = digest(bytes);
      blobs.get(relay).set(storedHash, bytes);
      return Response.json({ hash: storedHash });
    }
    if (url.pathname.startsWith("/api/v1/blobs/")) {
      const id = url.pathname.slice("/api/v1/blobs/".length);
      const stored = blobs.get(relay).get(id);
      if (!stored) return Response.json({ code: "not_found" }, { status: 404 });
      if (method === "HEAD") {
        return new Response(null, {
          status: 200,
          headers: { "content-length": String(stored.length) },
        });
      }
      return new Response(stored, { status: 200 });
    }
    return Response.json({ code: "not_found" }, { status: 404 });
  };

  return {
    relayA,
    relayB,
    pubkey,
    event,
    events,
    blobs,
    requests,
    summaries,
    scheduled,
    fetchImpl,
  };
}

async function runWorker(harness, cycles, { autoSync = false } = {}) {
  const { relayA, relayB, pubkey, harnessFetch } = harness;
  const previousSelf = globalThis.self;
  const previousFetch = globalThis.fetch;
  let resolveSummary = null;
  globalThis.self = {
    postMessage(message) {
      if (message.type === "summary") {
        harness.summaries.push(message);
        resolveSummary?.(message);
      } else if (message.type === "scheduled") {
        harness.scheduled.push(message);
      }
    },
  };
  globalThis.fetch = harness.fetchImpl;
  try {
    await import(
      new URL(`../src/workers/rabta-sync.worker.js?blob-test=${Date.now()}`, import.meta.url)
    );
    globalThis.self.onmessage({
      data: {
        type: "config",
        config: { relays: [relayA, relayB], autoSync, selfPubkey: pubkey },
      },
    });
    for (let cycle = 0; cycle < cycles; cycle++) {
      const summaryPromise = new Promise((resolve) => {
        resolveSummary = resolve;
      });
      globalThis.self.onmessage({ data: { type: "sync-now", forceAll: true } });
      await summaryPromise;
      resolveSummary = null;
      if (harness.blobs.get(relayB).size > 0) break;
    }
    globalThis.self.onmessage({ data: { type: "stop" } });
  } finally {
    globalThis.fetch = previousFetch;
    if (previousSelf === undefined) delete globalThis.self;
    else globalThis.self = previousSelf;
  }
}

test(
  "the worker replicates a referenced blob to the relay missing the event",
  { timeout: 15_000 },
  async () => {
    const harness = createHarness();
    await runWorker(harness, 6);

    const stored = harness.blobs.get(harness.relayB).get(HASH);
    assert.ok(stored, "the target relay receives the blob");
    assert.deepEqual([...stored], [...BODY], "the stored bytes are the source bytes");
    assert.ok(
      harness.requests.some(
        (request) =>
          request.method === "GET" && request.url === `${harness.relayA}/api/v1/blobs/${HASH}`,
      ),
      "the blob is downloaded from the relay that holds it",
    );
    assert.ok(
      harness.requests.some(
        (request) => request.method === "PUT" && request.url === `${harness.relayB}/api/v1/blobs`,
      ),
      "the blob is uploaded to the relay that lacked it",
    );

    const allowed = new Set(["/api/v1/health", "/api/v1/node", "/api/v1/events", "/api/v1/blobs"]);
    for (const request of harness.requests) {
      const url = new URL(request.url);
      const isEventRead = url.pathname.startsWith("/api/v1/events/");
      const isBlobRead = url.pathname.startsWith("/api/v1/blobs/");
      assert.ok(
        allowed.has(url.pathname) || isEventRead || isBlobRead,
        `unexpected route ${url.pathname}`,
      );
    }
    assert.equal(
      harness.requests.some((request) => request.url.includes("/api/v1/sync")),
      false,
      "the client never touches relay-node sync",
    );
  },
);

test(
  "corrupt source bytes are rejected instead of stored as a repaired copy",
  { timeout: 15_000 },
  async () => {
    const corrupt = Uint8Array.from(BODY);
    corrupt[12] ^= 0xff;
    const harness = createHarness({ sourceBytes: corrupt });
    await runWorker(harness, 5);

    assert.equal(harness.blobs.get(harness.relayB).size, 0, "no blob is uploaded");
    assert.equal(
      harness.requests.some((request) => request.method === "PUT"),
      false,
      "the hash check runs before the upload",
    );
    assert.equal(
      harness.summaries.reduce((total, summary) => total + (summary.blobsSynced || 0), 0),
      0,
      "the corrupt copy is never reported as synced",
    );
  },
);

test("blob download aborts an endless relay stream at the byte cap", async () => {
  const previousFetch = globalThis.fetch;
  let pulls = 0;
  globalThis.fetch = async () =>
    new Response(
      new ReadableStream({
        pull(controller) {
          pulls++;
          controller.enqueue(new Uint8Array(1024));
        },
      }),
      { status: 200 },
    );
  try {
    const result = await fetchBlobResumable("https://lying.test/api/v1/blobs/" + HASH, {
      maxRetries: 0,
      timeoutMs: 5000,
      maxBytes: 4096,
    });
    assert.equal(result.ok, false);
    assert.equal(result.tooLarge, true);
    assert.match(result.error, /download cap/);
    assert.ok(pulls <= 6, `stream cancelled promptly (pulls=${pulls})`);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("blob download at exactly the cap returns the assembled bytes", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(BODY, { status: 200 });
  try {
    const result = await fetchBlobResumable("https://honest.test/api/v1/blobs/" + HASH, {
      maxRetries: 0,
      timeoutMs: 5000,
      maxBytes: BODY.length,
    });
    assert.equal(result.ok, true);
    assert.deepEqual([...result.bytes], [...BODY]);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
