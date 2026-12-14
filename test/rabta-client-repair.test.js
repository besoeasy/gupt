import test from "node:test";
import assert from "node:assert/strict";
import { RabtaClientRepair } from "../src/lib/rabta/clientRepair.js";

const SELF = "1".repeat(64);
const RELAY_A = "https://a.test";
const RELAY_B = "https://b.test";

function makeEvent(idNumber, owner = SELF, createdAt = 1_800_000_000) {
  return {
    id: idNumber.toString(16).padStart(64, "0"),
    owner: `ed25519:${owner}`,
    collection: "gupt/test",
    created_at: createdAt,
    expires_at: createdAt + 60 * 60 * 24,
    labels: [],
    blobs: [],
    data: { value: idNumber },
    sig: "a".repeat(128),
  };
}

function createFakeNetwork(initialStores = {}) {
  const stores = new Map([
    [RELAY_A, new Map((initialStores[RELAY_A] || []).map((event) => [event.id, event]))],
    [RELAY_B, new Map((initialStores[RELAY_B] || []).map((event) => [event.id, event]))],
  ]);
  const requests = [];
  const postFailures = new Map();
  const permanentPostFailures = new Map();
  const listFailures = new Set();

  const fetchImpl = async (input, options = {}) => {
    const url = new URL(input);
    const relay = url.origin;
    const method = options.method || "GET";
    requests.push({ url: url.toString(), method });

    if (!stores.has(relay)) return Response.json({ code: "not_found" }, { status: 404 });

    if (method === "POST" && url.pathname === "/api/v1/events") {
      const event = JSON.parse(options.body);
      const permanentCode = permanentPostFailures.get(`${relay}|${event.id}`);
      if (permanentCode) {
        return Response.json(
          { code: permanentCode, error: "permanent rejection" },
          { status: 401 },
        );
      }
      const failures = postFailures.get(`${relay}|${event.id}`) || 0;
      if (failures > 0) {
        postFailures.set(`${relay}|${event.id}`, failures - 1);
        return Response.json(
          { code: "busy", error: "try later" },
          { status: 429, headers: { "Retry-After": "30" } },
        );
      }
      if (stores.get(relay).has(event.id)) {
        return Response.json({ status: "duplicate", id: event.id }, { status: 200 });
      }
      stores.get(relay).set(event.id, event);
      return Response.json({ status: "stored", id: event.id }, { status: 201 });
    }

    if (url.pathname.startsWith("/api/v1/events/")) {
      const eventId = decodeURIComponent(url.pathname.slice("/api/v1/events/".length));
      const event = stores.get(relay).get(eventId);
      return event ? Response.json(event) : Response.json({ code: "not_found" }, { status: 404 });
    }

    if (url.pathname !== "/api/v1/events") {
      return Response.json({ code: "not_found" }, { status: 404 });
    }
    if (listFailures.has(relay)) {
      return Response.json(
        { code: "internal", error: "temporary listing failure" },
        { status: 500 },
      );
    }

    const since = Number(url.searchParams.get("since") || 0);
    const until = Number(url.searchParams.get("until") || Number.MAX_SAFE_INTEGER);
    const owner = url.searchParams.get("owner");
    const labels = (url.searchParams.get("labels") || "").split(",").filter(Boolean);
    const cursor = Number(url.searchParams.get("cursor") || 0);
    const limit = Number(url.searchParams.get("limit") || 100);
    const events = [...stores.get(relay).values()]
      .filter((event) => {
        if (event.created_at < since || event.created_at >= until) return false;
        if (owner && event.owner.toLowerCase() !== owner.toLowerCase()) return false;
        if (labels.some((label) => !event.labels.includes(label))) return false;
        return true;
      })
      .sort((a, b) => b.created_at - a.created_at || b.id.localeCompare(a.id));
    const page = events.slice(cursor, cursor + limit);
    const hasNext = cursor + limit <= events.length;
    const next_cursor = hasNext ? String(cursor + limit) : null;
    const etag = `"fake-${relay}-${url.searchParams.toString()}-${events.length}"`;
    if (options.headers?.["If-None-Match"] === etag) {
      return new Response(null, { status: 304, headers: { ETag: etag } });
    }
    return Response.json(
      { count: events.length, events: page, next_cursor },
      { headers: { ETag: etag } },
    );
  };

  return { stores, requests, postFailures, permanentPostFailures, listFailures, fetchImpl };
}

function engineWith(network, options = {}) {
  return new RabtaClientRepair({
    fetchImpl: network.fetchImpl,
    pagesPerScanPerCycle: 20,
    repairsPerCycle: 50,
    timeoutMs: 1000,
    ...options,
  });
}

test("repairs different event IDs even when relay counts are equal", async () => {
  const first = makeEvent(1);
  const onlyA = makeEvent(2);
  const onlyB = makeEvent(3);
  const network = createFakeNetwork({
    [RELAY_A]: [first, onlyA],
    [RELAY_B]: [first, onlyB],
  });
  const repair = engineWith(network);

  const result = await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_010,
  });

  assert.equal(network.stores.get(RELAY_A).has(onlyB.id), true);
  assert.equal(network.stores.get(RELAY_B).has(onlyA.id), true);
  assert.equal(result.eventsSynced, 2);
  assert.ok(
    network.requests.some((request) => new URL(request.url).searchParams.has("cursor")) === false,
  );
});

test("follows Rabta cursors and eventually repairs events beyond the first page", async () => {
  const events = Array.from({ length: 101 }, (_, index) => makeEvent(index + 10));
  const network = createFakeNetwork({ [RELAY_A]: events });
  const repair = engineWith(network);

  await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_010,
  });
  await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_011,
  });
  await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_012,
  });

  assert.equal(network.stores.get(RELAY_B).size, 101);
  assert.ok(
    network.requests.some((request) => new URL(request.url).searchParams.get("cursor") === "100"),
  );
});

test("a retryable event failure is deferred without blocking later events", async () => {
  const blocked = makeEvent(21);
  const shouldContinue = makeEvent(22);
  const network = createFakeNetwork({ [RELAY_A]: [blocked, shouldContinue] });
  network.postFailures.set(`${RELAY_B}|${blocked.id}`, 1);
  const repair = engineWith(network);

  const result = await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_010,
  });

  assert.equal(network.stores.get(RELAY_B).has(blocked.id), false);
  assert.equal(network.stores.get(RELAY_B).has(shouldContinue.id), true);
  assert.equal(result.repairsDeferred, 1);
  assert.equal(result.pendingRepairs, 1);
  assert.ok(result.nextRetryAt > Date.now());
});

test("a permanently rejected event is quarantined while later events still repair", async () => {
  const rejected = makeEvent(25);
  const allowed = makeEvent(26);
  const network = createFakeNetwork({ [RELAY_A]: [rejected, allowed] });
  network.permanentPostFailures.set(`${RELAY_B}|${rejected.id}`, "bad_sig");
  const repair = engineWith(network);

  const result = await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_010,
  });

  assert.equal(network.stores.get(RELAY_B).has(rejected.id), false);
  assert.equal(network.stores.get(RELAY_B).has(allowed.id), true);
  assert.equal(result.permanentFailures, 1);
  assert.equal(result.pendingRepairs, 0);
});

test("an incomplete relay listing is not mistaken for an empty inventory", async () => {
  const event = makeEvent(31);
  const network = createFakeNetwork({ [RELAY_A]: [event] });
  network.listFailures.add(RELAY_B);
  const repair = engineWith(network);

  const result = await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_010,
  });

  assert.equal(network.stores.get(RELAY_B).has(event.id), false);
  assert.equal(
    network.requests.some(
      (request) => request.method === "POST" && request.url.startsWith(RELAY_B),
    ),
    false,
  );
  assert.ok(result.incompleteRelays > 0);
});

test("incomplete ranges are deferred and re-audited when the relay recovers", async () => {
  const event = makeEvent(35);
  const network = createFakeNetwork({ [RELAY_A]: [event] });
  network.listFailures.add(RELAY_B);
  const repair = engineWith(network);

  await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_010,
  });
  assert.equal(network.stores.get(RELAY_B).has(event.id), false);
  assert.ok(repair.deferredAudits.size > 0);

  network.listFailures.delete(RELAY_B);
  for (const audit of repair.deferredAudits.values()) audit.nextAt = 0;
  await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_011,
  });

  assert.equal(network.stores.get(RELAY_B).has(event.id), true);
});

test("a due deferred audit does not pin nextRetryAt in the past with one relay online", async () => {
  const event = makeEvent(36);
  const network = createFakeNetwork({ [RELAY_A]: [event] });
  network.listFailures.add(RELAY_B);
  const repair = engineWith(network);

  await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_010,
  });
  assert.ok(repair.deferredAudits.size > 0);
  for (const audit of repair.deferredAudits.values()) audit.nextAt = 0;

  // With only one relay online the deferred audit can never be consumed,
  // so it must not report a past-due retry time (that collapsed the
  // worker cadence to its 1s floor, running rounds back-to-back forever).
  const result = await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A],
    pubkeyHex: SELF,
    nowSec: 1_800_000_011,
  });
  assert.equal(result.nextRetryAt, null);
});

test("repair scopes exclude other users' events and expired events", async () => {
  const ours = makeEvent(41);
  const expired = { ...makeEvent(42), expires_at: 1_800_000_000 };
  const stranger = makeEvent(43, "2".repeat(64));
  const network = createFakeNetwork({ [RELAY_A]: [ours, expired, stranger] });
  const repair = engineWith(network);

  await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_010,
  });

  assert.equal(network.stores.get(RELAY_B).has(ours.id), true);
  assert.equal(network.stores.get(RELAY_B).has(expired.id), false);
  assert.equal(network.stores.get(RELAY_B).has(stranger.id), false);
});

test("a relay blip does not rewind the historical rotation", async () => {
  const network = createFakeNetwork({ [RELAY_A]: [], [RELAY_B]: [] });
  const repair = engineWith(network);
  const run = (onlineRelays, nowSec) =>
    repair.runCycle({
      relays: [RELAY_A, RELAY_B],
      onlineRelays,
      pubkeyHex: SELF,
      nowSec,
    });

  await run([RELAY_A, RELAY_B], 1_800_000_000);
  await run([RELAY_A, RELAY_B], 1_800_000_010);
  const completedBuckets = repair.historyBucket;
  assert.equal(completedBuckets, 2);

  const blip = await run([RELAY_A], 1_800_000_020);
  assert.equal(blip.hasCompletedAudit, true, "a blip must not discard completed coverage");
  assert.equal(repair.historyBucket, completedBuckets, "a blip must not rewind the rotation");

  await run([RELAY_A, RELAY_B], 1_800_000_030);
  assert.equal(repair.historyBucket, completedBuckets + 1, "rotation must resume where it stopped");
});

test("a self-addressed event is counted once even when both scopes match it", async () => {
  const selfAddressed = { ...makeEvent(51), labels: [SELF] };
  const network = createFakeNetwork({
    [RELAY_A]: [selfAddressed],
    [RELAY_B]: [selfAddressed],
  });
  const repair = engineWith(network);

  const stats = await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_010,
  });

  // The event matches `owner=us` and `labels=us`, and lives on two relays:
  // every overlapping count would say four. The ID index says one.
  assert.equal(stats.distinctEvents, 1);
  assert.equal(stats.outboundEvents, 1);
  assert.equal(stats.inboundEvents, 0);
  assert.equal(stats.relayCounts[RELAY_A].total, 1);
  assert.equal(stats.relayCounts[RELAY_B].total, 1);
  assert.equal(stats.relayCounts[RELAY_A].outbound, 1);
});

test("telemetry separates events we sent from events addressed to us", async () => {
  const sent = { ...makeEvent(52), labels: [SELF] };
  const inbound = { ...makeEvent(53, "2".repeat(64)), labels: [SELF] };
  const network = createFakeNetwork({ [RELAY_A]: [sent, inbound] });
  const repair = engineWith(network);

  const stats = await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_010,
  });

  assert.equal(stats.distinctEvents, 2);
  assert.equal(stats.outboundEvents, 1);
  assert.equal(stats.inboundEvents, 1);
  assert.equal(stats.relayCounts[RELAY_A].total, 2);
  assert.equal(stats.relayCounts[RELAY_A].outbound, 1);
  assert.equal(stats.relayCounts[RELAY_A].inbound, 1);

  await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_020,
  });
  const afterRepair = await repair.runCycle({
    relays: [RELAY_A, RELAY_B],
    onlineRelays: [RELAY_A, RELAY_B],
    pubkeyHex: SELF,
    nowSec: 1_800_000_030,
  });

  assert.equal(afterRepair.distinctEvents, 2, "repairing a copy must not add an event");
  assert.equal(afterRepair.relayCounts[RELAY_B].total, 2);
  assert.equal(afterRepair.relayCounts[RELAY_B].inbound, 1);
});

test("telemetry tracks copies the audit observes and drops removed relays", async () => {
  const event = makeEvent(54);
  const network = createFakeNetwork({ [RELAY_A]: [event], [RELAY_B]: [event] });
  const repair = engineWith(network);
  const run = (relays) =>
    repair.runCycle({
      relays,
      onlineRelays: relays,
      pubkeyHex: SELF,
      nowSec: 1_800_000_010,
    });

  const both = await run([RELAY_A, RELAY_B]);
  assert.equal(both.distinctEvents, 1);
  assert.deepEqual(Object.keys(both.relayCounts).sort(), [RELAY_A, RELAY_B]);

  const single = await run([RELAY_A]);
  assert.equal(single.distinctEvents, 1, "an event stays counted while a copy is known");
  assert.deepEqual(Object.keys(single.relayCounts), [RELAY_A]);
});

test("one relay audits its inventory and settles instead of spinning", async () => {
  const event = makeEvent(61);
  const network = createFakeNetwork({ [RELAY_A]: [event] });
  const repair = engineWith(network);

  const stats = await repair.runCycle({
    relays: [RELAY_A],
    onlineRelays: [RELAY_A],
    pubkeyHex: SELF,
    nowSec: 1_800_000_010,
  });

  assert.equal(stats.singleRelay, true);
  assert.equal(
    stats.hasCompletedAudit,
    true,
    "a single relay has nothing to compare, so it settles",
  );
  assert.equal(stats.auditInProgress, false);
  assert.equal(stats.distinctEvents, 1);
  assert.equal(stats.relayCounts[RELAY_A].total, 1);
  assert.equal(
    network.requests.filter((request) => request.method === "POST").length,
    0,
    "a lone relay cannot be missing its own copy",
  );
});

test("quarantine and retry delays follow the cycle clock", async () => {
  const base = makeEvent(62);
  const event = { ...base, expires_at: base.created_at + 400 * 86400 };
  const network = createFakeNetwork({ [RELAY_A]: [event] });
  network.permanentPostFailures.set(`${RELAY_B}|${event.id}`, "bad_sig");
  const repair = engineWith(network);
  const t0 = 1_800_000_000;
  const run = (nowSec) =>
    repair.runCycle({
      relays: [RELAY_A, RELAY_B],
      onlineRelays: [RELAY_A, RELAY_B],
      pubkeyHex: SELF,
      nowSec,
    });

  const first = await run(t0);
  assert.equal(first.permanentFailures, 1);
  const key = `${event.id}\u0000${RELAY_B}`;
  assert.equal(repair.terminalFailures.get(key).retryAt, t0 * 1000 + 24 * 3600 * 1000);

  const posts = network.requests.filter((request) => request.method === "POST").length;
  const insideQuarantine = await run(t0 + 60);
  assert.equal(insideQuarantine.permanentFailures, 0);
  assert.equal(
    network.requests.filter((request) => request.method === "POST").length,
    posts,
    "a quarantined target is not retried before its deadline",
  );

  const afterQuarantine = await run(t0 + 25 * 3600);
  assert.equal(afterQuarantine.permanentFailures, 1, "the deadline is on the cycle clock");
});

test("the historical rotation walks back one day per cycle across the horizon", async () => {
  const nowSec = 1_800_000_000;
  const oldEvent = {
    ...makeEvent(70, SELF, nowSec - 100 * 86400 + 3600),
    expires_at: nowSec + 30 * 86400,
  };
  const network = createFakeNetwork({ [RELAY_A]: [oldEvent] });
  const repair = engineWith(network);

  let cycles = 0;
  for (; cycles < 140 && !network.stores.get(RELAY_B).has(oldEvent.id); cycles++) {
    await repair.runCycle({
      relays: [RELAY_A, RELAY_B],
      onlineRelays: [RELAY_A, RELAY_B],
      pubkeyHex: SELF,
      nowSec,
    });
  }

  assert.equal(network.stores.get(RELAY_B).has(oldEvent.id), true, "the sweep must reach history");
  assert.ok(cycles > 90 && cycles < 120, `expected ~98 day-sized ranges, took ${cycles}`);

  const windows = new Map();
  for (const request of network.requests) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/v1/events" || request.method !== "GET") continue;
    const since = Number(url.searchParams.get("since"));
    const until = Number(url.searchParams.get("until"));
    if (!(until <= nowSec - 2 * 86400)) continue;
    windows.set(`${since}:${until}`, { since, until });
  }
  const ordered = [...windows.values()].sort((a, b) => b.until - a.until);
  assert.ok(ordered.length > 90, "every completed bucket must be listed");
  assert.equal(ordered[0].until, nowSec - 2 * 86400, "the sweep starts at the hot-window edge");
  for (let index = 1; index < ordered.length; index++) {
    assert.equal(ordered[index - 1].until - ordered[index].until, 86400);
  }
  assert.ok(
    ordered.every((window) => window.since >= nowSec - 366 * 86400),
    "the sweep never lists beyond the retention horizon",
  );
});
