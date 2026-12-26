import test from "node:test";
import assert from "node:assert/strict";
import { relativeTime } from "../src/lib/relativeTime.js";

const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);

test("recent timestamps read in minutes, hours and days", () => {
  assert.equal(relativeTime(NOW - 10_000, NOW), "just now");
  assert.equal(relativeTime(NOW - 5 * 60_000, NOW), "5m ago");
  assert.equal(relativeTime(NOW - 3 * 3_600_000, NOW), "3h ago");
  assert.equal(relativeTime(NOW - 2 * 86_400_000, NOW), "2d ago");
});

test("older than a month falls back to a date, not a growing day count", () => {
  const label = relativeTime(NOW - 60 * 86_400_000, NOW);
  assert.ok(label.length > 0);
  assert.ok(!label.endsWith("ago"));
});

test("missing or invalid timestamps render nothing", () => {
  assert.equal(relativeTime(0, NOW), "");
  assert.equal(relativeTime(null, NOW), "");
  assert.equal(relativeTime("not-a-date", NOW), "");
  assert.equal(relativeTime(-5, NOW), "");
});
