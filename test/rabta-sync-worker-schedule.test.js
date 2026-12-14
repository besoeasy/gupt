import test from "node:test";
import assert from "node:assert/strict";

const RELAY_A = "https://sched-a.test";
const RELAY_B = "https://sched-b.test";
const PUBKEY = "a".repeat(64);

function makeEvent() {
  const now = Math.floor(Date.now() / 1000);
  return {
    id: "b".repeat(64),
    owner: `ed25519:${PUBKEY}`,
    collection: "gupt/test",
    created_at: now - 5,
    expires_at: now + 3600,
    labels: [],
    blobs: [],
    data: { value: 1 },
    sig: "c".repeat(128),
  };
}

function createHarness({ missingOnB = 0 } = {}) {
  const event = makeEvent();
  const events = new Map([
    [RELAY_A, new Map([[event.id, event]])],
    [RELAY_B, new Map([[event.id, event]])],
  ]);
  for (let i = 0; i < missingOnB; i++) {
    const missing = {
      ...makeEvent(),
      id: String(i + 2).padStart(64, "0"),
      data: { value: i + 2 },
    };
    events.get(RELAY_A).set(missing.id, missing);
  }
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(input);
    const relay = url.origin;
    const method = options.method || "GET";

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
    return Response.json({ code: "not_found" }, { status: 404 });
  };
  return { event, events, fetchImpl };
}

async function startWorker(harness, { autoSync = false } = {}) {
  const previousSelf = globalThis.self;
  const previousFetch = globalThis.fetch;
  const summaries = [];
  const scheduled = [];
  const queued = [];
  let waiter = null;

  globalThis.self = {
    postMessage(message) {
      if (message.type === "summary") summaries.push(message);
      else if (message.type === "scheduled") scheduled.push(message);
      else if (message.type === "status" && message.queued) queued.push(message);
      waiter?.();
    },
  };
  globalThis.fetch = harness.fetchImpl;

  await import(
    new URL(`../src/workers/rabta-sync.worker.js?sched-test=${Date.now()}`, import.meta.url)
  );
  globalThis.self.onmessage({
    data: {
      type: "config",
      config: { relays: [RELAY_A, RELAY_B], autoSync, selfPubkey: PUBKEY },
    },
  });

  const waitFor = (predicate, label) =>
    new Promise((resolve, reject) => {
      const timerId = setTimeout(() => {
        waiter = null;
        reject(new Error(`timed out waiting for ${label}`));
      }, 3000);
      waiter = () => {
        if (!predicate()) return;
        clearTimeout(timerId);
        waiter = null;
        resolve();
      };
      waiter();
    });

  const stop = () => {
    globalThis.self.onmessage({ data: { type: "stop" } });
    globalThis.fetch = previousFetch;
    if (previousSelf === undefined) delete globalThis.self;
    else globalThis.self = previousSelf;
  };

  return {
    summaries,
    scheduled,
    queued,
    waitFor,
    stop,
    syncNow: () => {
      globalThis.self.onmessage({ data: { type: "sync-now", forceAll: true } });
    },
  };
}

test(
  "sync-now during a round queues the next round instead of dropping it",
  { timeout: 15_000 },
  async () => {
    const worker = await startWorker(createHarness());
    try {
      worker.syncNow();
      worker.syncNow();
      await worker.waitFor(() => worker.summaries.length >= 2, "two rounds");

      assert.deepEqual(
        worker.summaries.map((summary) => summary.round),
        [1, 2],
        "the queued request runs immediately after the current round",
      );
      assert.equal(
        typeof worker.summaries[0].servers[0].latencyMs,
        "number",
        "probe results carry latencyMs, the field the server table renders",
      );
      assert.ok(worker.queued.length >= 1, "the queued request is acknowledged");
    } finally {
      worker.stop();
    }
  },
);

test(
  "a repair backlog larger than one round does not collapse the wait to 1s",
  { timeout: 15_000 },
  async () => {
    // 60 events exist only on RELAY_A; one round repairs at most 50 weighted
    // units, leaving 10 due tasks at nextAt=0. That past-due queue used to
    // clamp every wait to DUE_TASK_MIN_WAIT_MS (1s), so the worker ran
    // rounds back-to-back forever and flooded the page with summaries.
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

test("replication watchdog busy-kill requires a progress stall, not just a long cycle", async () => {
  const fs = await import("node:fs/promises");
  const content = await fs.readFile(
    new URL("../src/lib/engine/bridge.js", import.meta.url),
    "utf8",
  );
  assert.ok(
    content.includes("now - lastProgressAt >= WATCHDOG_BUSY_MS"),
    "a progressing long cycle must not be terminated and restarted from scratch",
  );
  assert.ok(
    content.includes('if (type !== "heartbeat") lastProgressAt = Date.now();'),
    "any non-heartbeat worker message counts as progress",
  );
});
