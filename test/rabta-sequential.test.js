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
  for (const banned of [
    "Promise.all",
    "Promise.allSettled",
    "Promise.any",
    "Promise.race",
  ]) {
    assert.ok(!content.includes(banned), `worker must not contain ${banned}`);
  }
});

test("rabta sync worker reconciles tail-first and full-scans hourly", async () => {
  const content = await fs.readFile(workerPath, "utf8");
  assert.ok(content.includes("TAIL_WINDOW_SEC"), "must declare TAIL_WINDOW_SEC");
  assert.ok(content.includes("FULL_SCAN_INTERVAL_MS"), "must declare FULL_SCAN_INTERVAL_MS");
  assert.ok(content.includes("tailStartSec"), "must bisect the tail window first");
  assert.ok(content.includes("fullScanDue"), "must gate the full-window scan");
  assert.ok(content.includes("lastFullScanAt = Date.now()"), "must record full scans");
});

test("rabta sync worker verifies count-equal ranges with head samples", async () => {
  const content = await fs.readFile(workerPath, "utf8");
  assert.ok(content.includes("verifyRangeHeadsEqual"), "must verify count-equal ranges");
  assert.ok(content.includes("skipHeadVerify"), "must avoid recursive re-verification");
});

test("rabta sync worker reuses probe counts and caches storage limits", async () => {
  const content = await fs.readFile(workerPath, "utf8");
  assert.ok(
    content.includes("getServerStorageLimits(url, false)"),
    "must respect the storage-limits TTL cache",
  );
  assert.ok(
    content.includes("if (roundEventsSynced > 0)"),
    "must skip the consistency recount when the round was clean",
  );
});

test("rabta sync worker caps serial blobs and idles when clean", async () => {
  const content = await fs.readFile(workerPath, "utf8");
  assert.ok(content.includes("MAX_BLOBS_PER_RUN"), "must cap serial blob replication");
  assert.ok(content.includes("CLEAN_WAIT_MIN_SEC"), "must idle longer when clean");
});
