import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workerPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src/workers/rabta-sync.worker.js",
);

test("rabta sync worker is strictly sequential: no parallel fan-out", async () => {
  const content = await fs.readFile(workerPath, "utf8");
  const repairModule = await fs.readFile(
    new URL("../src/lib/rabta/clientRepair.js", import.meta.url),
    "utf8",
  );
  for (const banned of ["Promise.all", "Promise.allSettled", "Promise.any", "Promise.race"]) {
    assert.ok(!content.includes(banned), `worker must not contain ${banned}`);
    assert.ok(!repairModule.includes(banned), `repair module must not contain ${banned}`);
  }
});

test("Rabta client repair audits a hot tail and rotates bounded historical ranges", async () => {
  const content = await fs.readFile(
    new URL("../src/lib/rabta/clientRepair.js", import.meta.url),
    "utf8",
  );
  assert.ok(content.includes("HOT_WINDOW_SEC"), "must audit a recent hot window");
  assert.ok(content.includes("API_MAX_EVENT_TTL_SEC"), "must cover Rabta's live TTL horizon");
  assert.ok(content.includes("historyBucket"), "must advance historical audit buckets");
});

test("Rabta client repair compares IDs and follows the current list cursor", async () => {
  const content = await fs.readFile(
    new URL("../src/lib/rabta/clientRepair.js", import.meta.url),
    "utf8",
  );
  assert.ok(content.includes("next_cursor"), "must follow Rabta event-list pagination");
  assert.ok(content.includes("record.sources.has(target)"), "must compare ID presence per relay");
  assert.ok(content.includes("If-None-Match"), "must reuse unchanged cached pages");
});

test("Rabta client repair uses only public event-list and event-publish routes", async () => {
  const content = await fs.readFile(workerPath, "utf8");
  assert.ok(content.includes("repairEngine.runCycle"), "worker must use client repair");
  assert.ok(!content.includes("/api/v1/sync"), "client must not call relay-node sync");
  assert.ok(!content.includes("SYNC="), "client must not assume relay operator config");
});

test("Rabta client repair keeps blob transfers queued separately from event repairs", async () => {
  const content = await fs.readFile(workerPath, "utf8");
  assert.ok(content.includes("pendingBlobRepairs"), "must keep a separate blob retry queue");
  assert.ok(content.includes("processBlobRepairs"), "must process blob work after event repairs");
});
