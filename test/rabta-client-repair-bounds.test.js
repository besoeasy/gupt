import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { RabtaClientRepair, RABTA_CLIENT_REPAIR_LIMITS } from "../src/lib/rabta/clientRepair.js";

const SELF = "1".repeat(64);
const RELAY_A = "https://a.test";
const RELAY_B = "https://b.test";
const NOW_SEC = 1_800_000_000;

function record(expiresAt = 0) {
  return {
    metadata: { expiresAt, outbound: true, blobHashes: [] },
    sources: new Map([[RELAY_A, {}]]),
  };
}

test("inventory entries without envelope expiry are pruned past the horizon", () => {
  const repair = new RabtaClientRepair({});
  repair.configure([RELAY_A, RELAY_B], SELF);
  const id = "a".repeat(64);
  repair.rememberInventory(new Map([[id, record(0)]]), [RELAY_A], NOW_SEC);
  assert.equal(repair.inventoryTelemetry(NOW_SEC).distinctEvents, 1);

  const later = NOW_SEC + repair.eventHorizonSec + 1;
  assert.equal(
    repair.inventoryTelemetry(later).distinctEvents,
    0,
    "expiresAt=0 entries do not live forever",
  );
});

test("inventory index is capped, evicting oldest first", () => {
  const repair = new RabtaClientRepair({});
  repair.configure([RELAY_A, RELAY_B], SELF);
  const max = RABTA_CLIENT_REPAIR_LIMITS.inventoryIndexMax;
  const records = new Map();
  for (let i = 0; i < max + 5; i++) {
    records.set(i.toString(16).padStart(64, "0"), record(NOW_SEC + 86400));
  }
  repair.rememberInventory(records, [RELAY_A], NOW_SEC);
  assert.equal(repair.inventoryIndex.size, max);
  assert.equal(
    repair.inventoryIndex.has((0).toString(16).padStart(64, "0")),
    false,
    "oldest entry evicted",
  );
});

test("terminal failures past the grace window are swept", async () => {
  const repair = new RabtaClientRepair({
    fetchImpl: async () => {
      throw new Error("unused");
    },
  });
  repair.configure([RELAY_A, RELAY_B], SELF);
  const nowMs = Date.now();
  const staleKey = `${"a".repeat(64)}\u0000${RELAY_B}`;
  const freshKey = `${"b".repeat(64)}\u0000${RELAY_B}`;
  repair.terminalFailures.set(staleKey, {
    error: "old",
    code: "bad_sig",
    retryAt: nowMs - RABTA_CLIENT_REPAIR_LIMITS.terminalFailureGraceMs - 1000,
  });
  repair.terminalFailures.set(freshKey, {
    error: "new",
    code: "bad_sig",
    retryAt: nowMs + 3600_000,
  });
  await repair.processRepairs([RELAY_B], nowMs, { permanentFailures: 0 });
  assert.equal(repair.terminalFailures.has(staleKey), false);
  assert.equal(repair.terminalFailures.has(freshKey), true);
});

test("repairs retire to quarantine after max attempts instead of retrying forever", async () => {
  const repair = new RabtaClientRepair({
    fetchImpl: async () => Response.json({ code: "not_found" }, { status: 404 }),
  });
  repair.configure([RELAY_A, RELAY_B], SELF);
  const id = "c".repeat(64);
  const key = `${id}\u0000${RELAY_B}`;
  const task = {
    id,
    relay: RELAY_B,
    sources: [RELAY_A],
    metadata: { expiresAt: NOW_SEC + 3600, blobHashes: [] },
    attempts: RABTA_CLIENT_REPAIR_LIMITS.repairMaxAttempts,
    nextAt: 0,
    generation: repair.generation,
  };
  repair.repairQueue.set(key, task);
  const stats = { repairsAttempted: 0, repairsDeferred: 0, permanentFailures: 0 };
  await repair.postRepair(task, NOW_SEC * 1000, stats);
  assert.equal(repair.repairQueue.has(key), false, "task leaves the queue at the attempt cap");
  assert.equal(repair.terminalFailures.get(key)?.code, "max_attempts");
  assert.equal(stats.permanentFailures, 1);
});

test("repair queue evicts the furthest-due task when full", () => {
  const repair = new RabtaClientRepair({});
  repair.configure([RELAY_A, RELAY_B], SELF);
  const max = RABTA_CLIENT_REPAIR_LIMITS.repairQueueMax;
  const nowMs = NOW_SEC * 1000;
  for (let i = 0; i < max; i++) {
    const id = i.toString(16).padStart(64, "0");
    repair.repairQueue.set(`${id}\u0000${RELAY_B}`, {
      id,
      relay: RELAY_B,
      sources: [RELAY_A],
      metadata: { expiresAt: NOW_SEC + 3600, blobHashes: [] },
      attempts: 0,
      nextAt: nowMs + (i === 0 ? 1000 : 60_000),
      generation: repair.generation,
    });
  }
  const newId = "f".repeat(64);
  const meta = { expiresAt: NOW_SEC + 3600, outbound: true, blobHashes: [] };
  const audit = {
    kind: "recent",
    generation: repair.generation,
    relays: [RELAY_A, RELAY_B],
    inventories: new Map([
      [RELAY_A, new Map([[newId, meta]])],
      [RELAY_B, new Map()],
    ]),
    failedRelays: new Set(),
    startSec: 0,
    endSec: NOW_SEC,
  };
  repair.completeAudit(audit, {}, NOW_SEC, nowMs);
  assert.equal(repair.repairQueue.size, max);
  assert.ok(repair.repairQueue.has(`${newId}\u0000${RELAY_B}`), "new task admitted");
  assert.ok(
    repair.repairQueue.has(`${(0).toString(16).padStart(64, "0")}\u0000${RELAY_B}`),
    "nearest-due task kept",
  );
  assert.equal(
    repair.repairQueue.has(`${(1).toString(16).padStart(64, "0")}\u0000${RELAY_B}`),
    false,
    "furthest-due task evicted",
  );
});

test("sync worker bounds its pending blob repair queue", async () => {
  const content = await readFile(
    new URL("../src/workers/rabta-sync.worker.js", import.meta.url),
    "utf8",
  );
  assert.match(content, /PENDING_BLOB_REPAIRS_MAX = 4096/);
  assert.match(content, /MAX_BLOB_TASK_ATTEMPTS = 30/);
  assert.ok(
    content.indexOf("Sweep expired first") < content.indexOf("MAX_BLOB_ATTEMPTS_PER_RUN) break"),
    "expired blob tasks are swept before the per-run attempt cap applies",
  );
});
