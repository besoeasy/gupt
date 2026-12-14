import test from "node:test";
import assert from "node:assert/strict";
import {
  routineChartMaxPercent,
  routineMonthTicks,
  routineWeekHeight,
  routineWeekTitle,
} from "../src/lib/routineFields.js";

const day = (y, m, d) => new Date(y, m, d).getTime();

test("chart scale floors at the goal line and caps headroom at 150%", () => {
  assert.equal(routineChartMaxPercent([]), 100);
  assert.equal(routineChartMaxPercent([{ buckets: [{ percent: null }, { percent: 40 }] }]), 100);
  assert.equal(
    routineChartMaxPercent([
      { buckets: [{ percent: 80 }] },
      { buckets: [{ percent: 120 }, { percent: null }] },
    ]),
    120,
  );
  assert.equal(routineChartMaxPercent([{ buckets: [{ percent: 900 }] }]), 150);
});

test("month ticks mark the first bucket of each month only", () => {
  const buckets = [
    { startDay: day(2026, 0, 5) },
    { startDay: day(2026, 0, 12) },
    { startDay: day(2026, 1, 2) },
    { startDay: day(2026, 1, 9) },
    { startDay: day(2026, 2, 2) },
  ];
  const ticks = routineMonthTicks(buckets);
  assert.deepEqual(
    ticks.map((t) => t.index),
    [0, 2, 4],
  );
  assert.ok(ticks.every((t) => typeof t.label === "string" && t.label.length > 0));
  assert.deepEqual(routineMonthTicks([]), []);
});

test("week title reports the daily average and logged days, or no entry", () => {
  const bucket = {
    startDay: day(2026, 0, 5),
    endDay: day(2026, 0, 11),
    average: 2.5,
    loggedDays: 3,
    hasData: true,
  };
  assert.match(routineWeekTitle({ unit: "reps" }, bucket), /2\.5 reps\/day \(3\/7 days\)$/);
  assert.match(routineWeekTitle({}, bucket), /2\.5\/day \(3\/7 days\)$/);
  assert.match(routineWeekTitle({ unit: "reps" }, { ...bucket, hasData: false }), /no entry$/);
});

test("week height keeps a logged zero week visible and never goes negative", () => {
  assert.equal(routineWeekHeight({ hasData: true, height: 0 }), 4);
  assert.equal(routineWeekHeight({ hasData: false, height: 0 }), 0);
  assert.equal(routineWeekHeight({ hasData: true, height: 42 }), 42);
  assert.equal(routineWeekHeight({ hasData: true, height: -5 }), 0);
});
