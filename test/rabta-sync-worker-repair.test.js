import test from "node:test";
import assert from "node:assert/strict";

test(
  "Rabta sync worker repairs a missing ID through public list and publish routes",
  { timeout: 10_000 },
  async () => {
    const previousSelf = globalThis.self;
    const previousFetch = globalThis.fetch;
    const relayA = "https://worker-a.test";
    const relayB = "https://worker-b.test";
    const pubkey = "a".repeat(64);
    const event = {
      id: "b".repeat(64),
      owner: `ed25519:${pubkey}`,
      collection: "gupt/test",
      created_at: Math.floor(Date.now() / 1000) - 5,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      labels: [],
      blobs: [],
      data: { ciphertext: "opaque" },
      sig: "c".repeat(128),
    };
    // Addressed to us, authored by someone else, and present on both relays:
    // it matches the label scope only, so it is one inbound event, not copies.
    const inboundEvent = {
      ...event,
      id: "d".repeat(64),
      owner: `ed25519:${"e".repeat(64)}`,
      labels: [pubkey],
    };
    const stores = new Map([
      [
        relayA,
        new Map([
          [event.id, event],
          [inboundEvent.id, inboundEvent],
        ]),
      ],
      [relayB, new Map([[inboundEvent.id, inboundEvent]])],
    ]);
    const requests = [];
    let resolveSummary;
    globalThis.self = {
      postMessage(message) {
        if (message.type === "summary") resolveSummary?.(message);
      },
    };
    globalThis.fetch = async (input, options = {}) => {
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
        const owner = url.searchParams.get("owner");
        const labels = url.searchParams.get("labels");
        const count = [...stores.get(relay).values()].filter((item) =>
          owner ? item.owner === owner : labels ? item.labels.includes(labels) : false,
        ).length;
        return Response.json({ count });
      }
      if (url.pathname === "/api/v1/events" && method === "GET") {
        const owner = url.searchParams.get("owner");
        const labels = url.searchParams.get("labels");
        const events = [...stores.get(relay).values()].filter((item) =>
          owner ? item.owner === owner : labels ? item.labels.includes(labels) : false,
        );
        return Response.json({ events, next_cursor: null, count: events.length });
      }
      if (url.pathname === "/api/v1/events" && method === "POST") {
        const body = JSON.parse(options.body);
        stores.get(relay).set(body.id, body);
        return Response.json({ status: "stored", id: body.id }, { status: 201 });
      }
      if (url.pathname.startsWith("/api/v1/events/")) {
        const eventId = decodeURIComponent(url.pathname.slice("/api/v1/events/".length));
        const body = stores.get(relay).get(eventId);
        return body ? Response.json(body) : Response.json({ code: "not_found" }, { status: 404 });
      }
      return Response.json({ code: "not_found" }, { status: 404 });
    };

    try {
      await import(
        new URL(`../src/workers/rabta-sync.worker.js?repair-test=${Date.now()}`, import.meta.url)
      );
      globalThis.self.onmessage({
        data: {
          type: "config",
          config: { relays: [relayA, relayB], autoSync: false, selfPubkey: pubkey },
        },
      });
      let summaryMessage = null;
      const syncOnce = async () => {
        const summaryPromise = new Promise((resolve) => {
          resolveSummary = resolve;
        });
        globalThis.self.onmessage({ data: { type: "sync-now", forceAll: true } });
        const summary = await summaryPromise;
        resolveSummary = null;
        return summary;
      };
      let repairSummary = null;
      for (let cycle = 0; cycle < 4 && !stores.get(relayB).has(event.id); cycle++) {
        repairSummary = await syncOnce();
      }
      // Two more rounds let the hot audit observe the repaired copy on relayB.
      for (let cycle = 0; cycle < 2; cycle++) summaryMessage = await syncOnce();

      assert.equal(stores.get(relayB).has(event.id), true);
      assert.equal(repairSummary.eventsSynced, 1);
      // Counts come from the audited ID inventory, not /events/count.
      assert.equal(summaryMessage.ourTotalEvents, 2);
      assert.equal(summaryMessage.ourOutboundEvents, 1);
      assert.equal(summaryMessage.ourInboundEvents, 1);
      assert.equal(summaryMessage.totalDistinctEvents, 2);
      assert.deepEqual(
        summaryMessage.servers.map((server) => server.userEvents),
        [2, 2],
      );
      assert.deepEqual(
        summaryMessage.servers.map((server) => [server.userOurs, server.userInbound]),
        [
          [1, 1],
          [1, 1],
        ],
      );
      assert.equal(
        requests.some((request) => request.url.includes("/api/v1/events/count")),
        false,
        "the audit inventory replaces uncached count queries",
      );
      assert.ok(
        requests.some(
          (request) => request.method === "GET" && request.url.includes("/api/v1/events?"),
        ),
      );
      assert.ok(
        requests.some(
          (request) => request.method === "POST" && request.url === `${relayB}/api/v1/events`,
        ),
      );
      assert.equal(
        requests.some((request) => request.url.includes("/api/v1/sync")),
        false,
      );
    } finally {
      globalThis.fetch = previousFetch;
      if (previousSelf === undefined) delete globalThis.self;
      else globalThis.self = previousSelf;
    }
  },
);
