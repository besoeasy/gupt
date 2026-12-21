import test from "node:test";
import assert from "node:assert/strict";
import { computeFundingState, currentMonthKey } from "../src/lib/fundingState.js";

const DEC_05 = new Date(2026, 11, 5, 12, 0, 0).getTime();
const DEC_15 = new Date(2026, 11, 15, 12, 0, 0).getTime();

test("currentMonthKey returns local YYYY-MM", () => {
  assert.equal(currentMonthKey(DEC_05), "2026-12");
  assert.equal(currentMonthKey(new Date(2027, 0, 2).getTime()), "2027-01");
});

test("unknown when stats are missing or unverified", () => {
  assert.equal(computeFundingState({ stats: null, nowMs: DEC_15 }).mode, "unknown");
  assert.equal(
    computeFundingState({
      stats: { receivedSat: 0, goalSat: 500_000, verified: false },
      nowMs: DEC_15,
    }).mode,
    "unknown",
  );
  assert.equal(
    computeFundingState({
      stats: { receivedSat: 0, goalSat: 500_000 },
      nowMs: DEC_15,
    }).mode,
    "unknown",
  );
});

test("met when verified progress reaches or exceeds 100%", () => {
  const exact = computeFundingState({
    stats: { receivedSat: 500_000, goalSat: 500_000, verified: true },
    nowMs: DEC_15,
  });
  assert.equal(exact.mode, "met");
  assert.equal(exact.pct, 100);
  assert.equal(exact.remainingSat, 0);

  const over = computeFundingState({
    stats: { receivedSat: 750_000, goalSat: 500_000, verified: true },
    nowMs: DEC_05,
  });
  assert.equal(over.mode, "met");
  assert.equal(over.pct, 100);
  assert.equal(over.rawPct, 150);
});

test("stays normal early in the month even when progress is low", () => {
  const state = computeFundingState({
    stats: { receivedSat: 10_000, goalSat: 500_000, verified: true },
    nowMs: DEC_05,
  });
  assert.equal(state.mode, "normal");
  assert.equal(state.remainingSat, 490_000);
});

test("escalates to needs-help on/after the 10th when below 50%", () => {
  const state = computeFundingState({
    stats: { receivedSat: 100_000, goalSat: 500_000, verified: true },
    nowMs: DEC_15,
  });
  assert.equal(state.mode, "needs-help");
  assert.equal(state.pct, 20);
  assert.equal(state.remainingSat, 400_000);
});

test("stays normal when between 50% and 99%", () => {
  const state = computeFundingState({
    stats: { receivedSat: 250_000, goalSat: 500_000, verified: true },
    nowMs: DEC_15,
  });
  assert.equal(state.mode, "normal");
  assert.equal(state.pct, 50);
});

test("respects per-month dismissal and re-shows next month", () => {
  const dismissedNow = computeFundingState({
    stats: { receivedSat: 50_000, goalSat: 500_000, verified: true },
    nowMs: DEC_15,
    dismissedMonth: "2026-12",
  });
  assert.equal(dismissedNow.mode, "normal");

  const dismissedPrev = computeFundingState({
    stats: { receivedSat: 50_000, goalSat: 500_000, verified: true },
    nowMs: DEC_15,
    dismissedMonth: "2026-11",
  });
  assert.equal(dismissedPrev.mode, "needs-help");
});
