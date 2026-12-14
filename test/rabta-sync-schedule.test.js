import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const RELAY_A = "https://sched-a.test";
const RELAY_B = "https://sched-b.test";
const PUBKEY = "a".repeat(64);

const BODY = new TextEncoder().encode("RABTA1 sealed attachment body for the schedule cap test");
const BLOB_HASH = createHash("sha256").update(BODY).digest("hex");

function makeEvent(id = "b".repeat(64), extra = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    id,
    owner: `ed25519:${PUBKEY}`,
    collection: "gupt/test",
    created_at: now - 5,
    expires_at: now + 3600,
    labels: [],
    blobs: [],
    data: { value: 1 },
    sig: "c".repeat(128),
    ...extra,
  };
}

function createHarness({
  missingOnB = 0,
  baseOnBoth = true,
  withBlob = false,
  lieBlobHeadBytes = null,
} = {}) {
  const baseEvent = withBlob ? makeEvent("b".repeat(64), { blobs: [BLOB_HASH] }) : makeEvent();
  const events = new Map([
    [RELAY_A, new Map([[baseEvent.id, baseEvent]])],
    [RELAY_B, new Map(baseOnBoth && !withBlob ? [[baseEvent.id, baseEvent]] : [])],
  ]);
  for (let i = 0; i < missingOnB; i++) {
    const missing = makeEvent(String(i + 2).padStart(64, "0"), { data: { value: i + 2 } });
    events.get(RELAY_A).set(missing.id, missing);
  }
  const blobs = new Map([
    [RELAY_A, new Map(withBlob ? [[BLOB_HASH, BODY]] : [])],
    [RELAY_B, new Map()],
  ]);
  const requests = [];

  const fetchImpl = async (input, options = {}) => {
    const url = new URL(input);
    const relay = url.origin;
    const method = options.method || "GET";
    requests.push({ url: url.toString(), method });

    if (url.pathname === "/api/v1/health") return Response.json({ status: "ok", node_id: relay });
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
      blobs.get(relay).set(createHash("sha256").update(bytes).digest("hex"), bytes);
      return Response.json({ hash: createHash("sha256").update(bytes).digest("hex") });
    }
    if (url.pathname.startsWith("/api/v1/blobs/")) {
      const hash = url.pathname.slice("/api/v1/blobs/".length);
      const stored = blobs.get(relay).get(hash);
      if (!stored) return Response.json({ code: "not_found" }, { status: 404 });
      if (method === "HEAD") {
        return new Response(null, {
          status: 200,
          headers: {
            "content-length": String(
              relay === RELAY_A && lieBlobHeadBytes !== null ? lieBlobHeadBytes : stored.length,
            ),
          },
        });
      }
      return new Response(stored, { status: 200 });
    }
    return Response.json({ code: "not_found" }, { status: 404 });
  };

  return { baseEvent, events, blobs, requests, fetchImpl };
}

let importCounter = 0;

async function startWorker(
  harness,
  { relays = [RELAY_A, RELAY_B], autoSync = false, selfPubkey = PUBKEY } = {},
) {
  const previousSelf = globalThis.self;
  const previousFetch = globalThis.fetch;
  const summaries = [];
  const scheduled = [];
  let waiter = null;

  globalThis.self = {
    postMessage(message) {
      if (message.type === "summary") summaries.push(message);
      else if (message.type === "scheduled") scheduled.push(message);
      waiter?.();
    },
  };
  globalThis.fetch = harness.fetchImpl;

  await import(
    new URL(`../src/workers/rabta-sync.worker.js?sched-test=${++importCounter}`, import.meta.url)
  );
  const send = (data) => globalThis.self.onmessage({ data });
  send({ type: "config", config: { relays, autoSync, selfPubkey } });

  const waitFor = (predicate, label, timeoutMs = 5000) =>
    new Promise((resolve, reject) => {
      const timerId = setTimeout(() => {
        waiter = null;
        reject(new Error(`timed out waiting for ${label}`));
      }, timeoutMs);
      waiter = () => {
        if (!predicate()) return;
        clearTimeout(timerId);
        waiter = null;
        resolve();
      };
      waiter();
    });

  const stop = () => {
    send({ type: "stop" });
    globalThis.fetch = previousFetch;
    if (previousSelf === undefined) delete globalThis.self;
    else globalThis.self = previousSelf;
  };

  return {
    summaries,
    scheduled,
    waitFor,
    stop,
    syncNow: () => send({ type: "sync-now", forceAll: true }),
    config: (config) => send({ type: "config", config }),
    visibility: (hidden) => send({ type: "visibility", hidden }),
  };
}

test(
  "a repair backlog larger than one round does not collapse the wait to 1s",
  { timeout: 15_000 },
  async () => {
    const worker = await startWorker(createHarness({ missingOnB: 60 }), { autoSync: true });
    try {
      await worker.waitFor(() => worker.summaries.length >= 1, "first round");
      worker.syncNow();
      await worker.waitFor(
        () => worker.summaries.length >= 2 && worker.scheduled.length >= 2,
        "second round + schedule",
      );
      assert.equal(
        worker.summaries[1].repair.pendingRepairs,
        10,
        "the over-budget remainder stays queued",
      );
      const secondWait = worker.scheduled[1].nextWaitMs;
      assert.ok(secondWait >= 10_000, `wait stays at or above the 10s floor, got ${secondWait}ms`);
    } finally {
      worker.stop();
    }
  },
);

test(
  "adding a relay audits the new mesh immediately, in a single round",
  { timeout: 15_000 },
  async () => {
    const harness = createHarness({ baseOnBoth: false });
    const worker = await startWorker(harness, { relays: [RELAY_A], autoSync: true });
    try {
      await worker.waitFor(
        () => worker.summaries.length >= 1 && worker.scheduled.length >= 1,
        "initial single-relay round",
      );
      worker.config({ relays: [RELAY_A, RELAY_B], autoSync: true, selfPubkey: PUBKEY });
      // The changed relay list starts a round right away instead of waiting
      // out the armed 60-120s cadence (the waitFor timeout is 5s).
      await worker.waitFor(() => worker.summaries.length >= 2, "round after relay change");
      worker.syncNow();
      // Wait for the round's summary (not just the repair's log line) so
      // the worker is fully idle before stop() restores the globals.
      await worker.waitFor(
        () => worker.summaries.length >= 3 && harness.events.get(RELAY_B).has(harness.baseEvent.id),
        "repair round completes",
      );
    } finally {
      worker.stop();
    }
  },
);

test("hidden tab re-arms the long clean cadence", { timeout: 15_000 }, async () => {
  const worker = await startWorker(createHarness(), { autoSync: true });
  try {
    await worker.waitFor(() => worker.scheduled.length >= 1, "first schedule");
    worker.visibility(true);
    await worker.waitFor(() => worker.scheduled.length >= 2, "hidden schedule");
    assert.ok(
      worker.scheduled[1].nextWaitMs >= 60_000,
      `hidden wait uses the 60-120s clean cadence, got ${worker.scheduled[1].nextWaitMs}ms`,
    );
  } finally {
    worker.stop();
  }
});

test(
  "rabta worker refuses a blob download larger than its HEAD-advertised size",
  { timeout: 20_000 },
  async () => {
    const harness = createHarness({ withBlob: true, lieBlobHeadBytes: 10 });
    const worker = await startWorker(harness, { autoSync: false });
    try {
      for (let round = 1; round <= 4; round++) {
        worker.syncNow();
        await worker.waitFor(() => worker.summaries.length >= round, `round ${round}`);
      }
      assert.equal(harness.blobs.get(RELAY_B).size, 0, "oversized download is never stored");
      assert.equal(
        harness.requests.some((r) => r.method === "PUT" && r.url === `${RELAY_B}/api/v1/blobs`),
        false,
        "no blob PUT is attempted for the capped download",
      );
    } finally {
      worker.stop();
    }
  },
);

test(
  "rabta worker replicates a blob whose size matches its HEAD advertisement",
  { timeout: 20_000 },
  async () => {
    const harness = createHarness({ withBlob: true });
    const worker = await startWorker(harness, { autoSync: false });
    try {
      for (let round = 1; round <= 6; round++) {
        worker.syncNow();
        await worker.waitFor(() => worker.summaries.length >= round, `round ${round}`);
        if (harness.blobs.get(RELAY_B).size > 0) break;
      }
      const stored = harness.blobs.get(RELAY_B).get(BLOB_HASH);
      assert.ok(stored, "the target relay receives the blob");
      assert.deepEqual([...stored], [...BODY]);
    } finally {
      worker.stop();
    }
  },
);

test("replication watchdog busy-kill requires a progress stall, not just a long cycle", async () => {
  const content = await readFile(new URL("../src/lib/engine/bridge.js", import.meta.url), "utf8");
  assert.ok(
    content.includes("now - lastProgressAt >= WATCHDOG_BUSY_MS"),
    "a progressing long cycle must not be terminated and restarted from scratch",
  );
  assert.ok(
    content.includes('if (type !== "heartbeat") lastProgressAt = Date.now();'),
    "any non-heartbeat worker message counts as progress",
  );
});

test("downloader caps chunk streams at the declared content length", async () => {
  const content = await readFile(new URL("../src/lib/downloader.js", import.meta.url), "utf8");
  assert.ok(
    content.includes("Blob exceeds ${cap}-byte download cap"),
    "fetchBlobChunk enforces its computed cap mid-stream",
  );
  assert.ok(
    content.includes("totalExpected > 0"),
    "the cap defaults to the relay-declared Content-Length",
  );
});
