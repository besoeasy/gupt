import assert from "node:assert/strict";
import test from "node:test";

import { pubkeyMatrixCells } from "../src/lib/pubkeyMatrix.js";

const SAMPLE = "9f3ac21bd47e08f15c9a6e3d720b4f8a1c5e9d02364b7f8a9c0d1e2f30415263";

test("each cell colour comes from its two pubkey characters", () => {
  const cells = pubkeyMatrixCells(SAMPLE);
  assert.equal(cells.length, 9);
  assert.deepEqual(
    cells.map((c) => c.pair),
    ["9f", "3a", "c2", "1b", "d4", "7e", "08", "f1", "5c"],
  );
  assert.deepEqual(
    cells.map((c) => c.byte),
    [159, 58, 194, 27, 212, 126, 8, 241, 92],
  );
  assert.deepEqual(
    cells.map((c) => c.hue),
    [224, 82, 273, 38, 298, 177, 11, 339, 129],
  );
  assert.equal(cells[0].color, "hsl(224 70% 55%)");
  assert.equal(cells[8].color, "hsl(129 70% 55%)");
});

test("the same key always draws the same matrix, case-insensitively", () => {
  assert.deepEqual(pubkeyMatrixCells(SAMPLE), pubkeyMatrixCells(SAMPLE.toUpperCase()));
});

test("a different key draws a different matrix", () => {
  const other = SAMPLE.replace(/^9f/, "00");
  assert.notDeepEqual(pubkeyMatrixCells(other), pubkeyMatrixCells(SAMPLE));
});

test("hue wraps the full byte range without reaching 360", () => {
  const cells = pubkeyMatrixCells("ff".repeat(9));
  assert.ok(cells.every((c) => c.byte === 255 && c.hue === 359));
});

test("short or missing keys pad deterministically instead of breaking", () => {
  const short = pubkeyMatrixCells("ab");
  assert.equal(short[0].pair, "ab");
  assert.ok(short.slice(1).every((c) => c.pair === "00" && c.hue === 0));
  assert.ok(pubkeyMatrixCells("").every((c) => c.pair === "00"));
  assert.ok(pubkeyMatrixCells(undefined).every((c) => c.hue === 0));
});
