import test from "node:test";
import assert from "node:assert/strict";
import { pullMonotonicStream, runPullSweep } from "../src/lib/engine/pull.js";
import { syncCycle } from "../src/lib/engine/sync.js";
import { ENGINE_SWEEP_INTERVAL_MS } from "../src/lib/engine/constants.js";

const PUBKEY = "a".repeat(64);
const RELAY = "https://relay.test";

function makeEvent(index, createdAt) {
  return {
    id: (BigInt(index) + 1n).toString(16).padStart(64, "0"),
    owner: `ed25519:${PUBKEY}`,
    collection: "gupt/vault/bookmarks",
    created_at: createdAt,
    expires_at: createdAt + 86400,
    labels: ["gupt_bookmark", PUBKEY],
    blobs: [],
    data: { v: 1, ciphertext: `item-${index}` },
  };
}

function makeRelay(events) {
  const requests = [];
  const fetchImpl = async (input) => {
    const url = new URL(input);
    const cursor = url.searchParams.get("cursor");
    const offset = cursor ? Number(cursor) : 0;
    const limit = Number(url.searchParams.get("limit") || 20);
    const owner = url.searchParams.get("owner");
    const labels = (url.searchParams.get("labels") || "").split(",").filter(Boolean);
    const since = Number(url.searchParams.get("since") ?? -Infinity);
    const until = Number(url.searchParams.get("until") ?? Infinity);
    requests.push({ cursor, owner, labels, since, until, url: url.toString() });

    const matching = events
      .filter((event) => !owner || event.owner === owner)
      .filter((event) => !labels.length || labels.every((label) => event.labels.includes(label)))
      .filter((event) => event.created_at >= since && event.created_at < until)
      .sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));

    const page = matching.slice(offset, offset + limit);
    const nextCursor = page.length === limit ? String(offset + limit) : null;
    return Response.json({ events: page, next_cursor: nextCursor });
  };
  return { requests, fetchImpl };
}

function makeStore() {
  const local = new Map();
  const states = new Map();
  return {
    local,
    states,
    store: {
      async getPullCursor(key) {
        return states.get(key) || null;
      },
      async putPullCursor(key, value) {
        states.set(key, value);
      },
      async hasEventIds(ids) {
        return new Set(ids.filter((id) => local.has(id)));
      },
      async putInboundEvent(event) {
        if (local.has(event.id)) return false;
        local.set(event.id, event);
        return true;
      },
    },
  };
}

async function drain({ store, events, relay, pagesBudget = 2, force = false, maxCycles = 40 }) {
  let pages = 0;
  let pulled = 0;
  let cycles = 0;
  while (cycles < maxCycles) {
    cycles++;
    const result = await runPullSweep({
      store,
      pubkeyHex: PUBKEY,
      relays: [RELAY],
      force,
      pagesBudget,
      timeBudgetMs: 10_000,
    });
    pages += result.pages;
    pulled += result.pulledEvents;
    if (!result.pending) return { pages, pulled, cycles };
  }
  throw new Error("sweep did not finish");
}

test("a large same-second burst drains across budgeted sweep cycles", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const events = Array.from({ length: 230 }, (_, i) => makeEvent(i, nowSec - 60));
  const relay = makeRelay(events);
  const previousFetch = globalThis.fetch;
  globalThis.fetch = relay.fetchImpl;
  try {
    const { store, local } = makeStore();
    const result = await drain({ store, events, relay, pagesBudget: 2 });

    assert.equal(local.size, events.length);
    assert.equal(result.pulled, events.length);
    // Two lanes (inbound + outbound), three pages each, no empty tail page.
    assert.equal(result.pages, 6);
    assert.equal(relay.requests.length, 6);
    assert.equal(
      relay.requests.filter((request) => request.cursor === null).length,
      2,
      "each lane starts from the newest page once",
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("a restarted sweep resumes from the persisted cursor", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const events = Array.from({ length: 230 }, (_, i) => makeEvent(i, nowSec - 60));
  const relay = makeRelay(events);
  const previousFetch = globalThis.fetch;
  globalThis.fetch = relay.fetchImpl;
  try {
    const first = makeStore();
    const part = await runPullSweep({
      store: first.store,
      pubkeyHex: PUBKEY,
      relays: [RELAY],
      pagesBudget: 1,
      timeBudgetMs: 10_000,
    });
    assert.equal(part.pending, true);
    assert.equal(first.local.size, 100);
    const inboundState = [...first.states.values()].find((state) => state.cursor === "100");
    assert.ok(inboundState, "first lane persisted an advanced cursor");

    // Same IndexedDB contents, fresh worker store instance.
    const second = makeStore();
    second.local.clear();
    for (const [id, event] of first.local) second.local.set(id, event);
    for (const [key, value] of first.states) second.states.set(key, value);

    const result = await drain({
      store: second.store,
      events,
      relay,
      pagesBudget: 2,
    });
    assert.equal(second.local.size, events.length);
    assert.equal(result.pulled, events.length - 100);
    assert.equal(
      relay.requests.filter((request) => request.cursor === null).length,
      2,
      "the interrupted lane did not restart from the newest page",
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("syncCycle reports pending backfill across budgeted cycles until the burst drains", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const events = Array.from({ length: 2800 }, (_, i) => makeEvent(i, nowSec - 60));
  const relay = makeRelay(events);
  const previousFetch = globalThis.fetch;
  globalThis.fetch = relay.fetchImpl;
  try {
    const { store, local, states } = makeStore();
    const watermarks = new Map();
    const cycleStore = {
      ...store,
      async listUnsyncedEvents() {
        return [];
      },
      async getOutboxStatus() {
        return { pending: 0, stuck: 0, failed: 0 };
      },
      async getWatermark(key) {
        return watermarks.get(key) || 0;
      },
      async setWatermark(key, value) {
        watermarks.set(key, value);
      },
    };
    const opts = {
      store: cycleStore,
      pubkeyHex: PUBKEY,
      relays: [RELAY],
      log: () => {},
      pushOutbox: true,
    };
    const first = await syncCycle(opts);
    assert.equal(first.backfillPending, true);
    let last = first;
    let guard = 0;
    while (last.backfillPending && guard < 10) {
      guard++;
      last = await syncCycle(opts);
    }
    assert.equal(last.backfillPending, false);
    assert.equal(local.size, events.length);
    assert.ok(guard <= 3, `drained in ${guard + 1} cycles`);
    assert.equal(
      [...states.values()].every((state) => !state.since && state.lastSweepAt > 0),
      true,
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("head pull flags a truncated all-new burst and advances on wall-clock overlap", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const events = Array.from({ length: 230 }, (_, i) => makeEvent(i, nowSec - 30));
  const relay = makeRelay(events);
  const previousFetch = globalThis.fetch;
  globalThis.fetch = relay.fetchImpl;
  try {
    const { store } = makeStore();
    const watermarks = new Map();
    const headStore = {
      ...store,
      async getWatermark(key) {
        return watermarks.get(key) || 0;
      },
      async setWatermark(key, value) {
        watermarks.set(key, value);
      },
    };
    const first = await pullMonotonicStream({
      store: headStore,
      pubkeyHex: PUBKEY,
      relays: [RELAY],
    });
    assert.equal(first.hasBacklog, true);
    assert.equal(first.storedEvents.length, 150);
    for (const watermark of watermarks.values()) {
      assert.ok(watermark >= nowSec - 5);
    }

    const before = relay.requests.length;
    const second = await pullMonotonicStream({
      store: headStore,
      pubkeyHex: PUBKEY,
      relays: [RELAY],
    });
    assert.equal(second.hasBacklog, false);
    assert.equal(second.pulledEvents, 0);
    const secondRequests = relay.requests.slice(before);
    assert.ok(secondRequests.every((request) => request.since >= nowSec - 130));
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("completed sweeps stay idle until the interval or a forced sweep", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const events = Array.from({ length: 150 }, (_, i) => makeEvent(i, nowSec - 60));
  const relay = makeRelay(events);
  const previousFetch = globalThis.fetch;
  globalThis.fetch = relay.fetchImpl;
  try {
    const { store, local, states } = makeStore();
    await drain({ store, events, relay, pagesBudget: 8 });

    // Published after the first sweep finished, inside its old time window.
    const publishedLater = makeEvent(1000, nowSec);
    events.push(publishedLater);
    const before = relay.requests.length;
    const idle = await runPullSweep({
      store,
      pubkeyHex: PUBKEY,
      relays: [RELAY],
      force: false,
      pagesBudget: 8,
      timeBudgetMs: 10_000,
    });
    assert.equal(idle.pages, 0);
    assert.equal(idle.pending, false);
    assert.equal(relay.requests.length, before);
    assert.equal(local.has(publishedLater.id), false);

    await drain({ store, events, relay, pagesBudget: 8, force: true });
    assert.ok(local.has(publishedLater.id));

    // Events beyond the relay's future-skew tolerance stay outside a sweep
    // window until a later sweep naturally includes them.
    const farFuture = makeEvent(1001, nowSec + 120);
    events.push(farFuture);
    await drain({ store, events, relay, pagesBudget: 8, force: true });
    assert.equal(local.has(farFuture.id), false);

    const done = [...states.values()].every(
      (state) => !state.since && Date.now() - state.lastSweepAt < ENGINE_SWEEP_INTERVAL_MS,
    );
    assert.equal(done, true);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
