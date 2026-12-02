import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workerPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src/workers/rabta-sync.worker.js",
);

// The project forbids fan-out across requests. That is a rule about the shape
// of the code, so it is checked as text; every behavioural claim about repair
// lives in the fake-network tests instead.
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
