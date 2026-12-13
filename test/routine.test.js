import test from "node:test";
import assert from "node:assert/strict";
import { selectStreamRenewals } from "../src/lib/streamRenewal.js";
import {
  ROUTINE_COLLECTION,
  ROUTINE_TAG,
  ROUTINE_PRESETS,
  normalizeRoutineType,
  normalizeRoutineGoal,
  normalizeTracker,
  routineTrackers,
  visibleTrackers,
  normalizeRoutineEntry,
  normalizeRoutineSession,
  entriesForDay,
  dayTotal,
  dayGoalMet,
  routineStreak,
  routineAverage,
  recentDays,
  routineWeeklyChart,
  reduceRoutineItems,
  splitRoutineItems,
  formatRoutineValue,
  startOfRoutineDay,
} from "../src/lib/routineFields.js";

const NOW = new Date(2026, 4, 20, 12, 0, 0).getTime(); // 20 May 2026, local noon
const at = (dayOffset, hour = 9) => new Date(2026, 4, 20 + dayOffset, hour, 0, 0).getTime();

test("routine collection constants", () => {
  assert.equal(ROUTINE_COLLECTION, "gupt/vault/routine");
  assert.equal(ROUTINE_TAG, "gupt_routine");
});

test("the seven timed presets exist, sleep is retired", () => {
  const keys = ROUTINE_PRESETS.map((p) => p.key);
  assert.deepEqual(keys, ["bath", "water", "food", "meditation", "work", "walking", "exercise"]);
  assert.equal(keys.includes("sleep"), false);
  const byKey = Object.fromEntries(ROUTINE_PRESETS.map((p) => [p.key, p]));
  assert.equal(byKey.bath.type, "duration");
  assert.equal(byKey.bath.timed, true);
  assert.equal(byKey.bath.goal, 20);
  assert.equal(byKey.water.type, "count");
  assert.equal(byKey.water.goal, 8);
  assert.equal(byKey.water.timed, undefined);
  assert.equal(byKey.food.type, "duration");
  assert.equal(byKey.food.timed, true);
  assert.equal(byKey.food.prompt, "What are you eating?");
  assert.equal(byKey.meditation.timed, true);
  assert.equal(byKey.work.goal, 480);
  assert.equal(byKey.walking.goal, 30);
  assert.equal(byKey.exercise.goal, 30);
});

test("normalizeRoutineType falls back to count", () => {
  assert.equal(normalizeRoutineType("Duration"), "duration");
  assert.equal(normalizeRoutineType("bogus"), "count");
  assert.equal(normalizeRoutineType(null), "count");
  assert.equal(normalizeRoutineGoal("8"), 8);
  assert.equal(normalizeRoutineGoal(-3), 0);
});

test("normalizeTracker requires an id and caps fields", () => {
  assert.equal(normalizeTracker({ name: "No id" }), null);
  const t = normalizeTracker({ id: "custom:1", name: "  Vitamins  ", type: "boolean", unit: " pills ", goal: 2 });
  assert.equal(t.name, "Vitamins");
  assert.equal(t.type, "boolean");
  assert.equal(t.unit, "pills");
  assert.equal(t.goal, 2);
  assert.equal(t.preset, false);
});

test("routineTrackers merges definitions over presets and appends customs", () => {
  const all = routineTrackers([
    { id: "preset:water", name: "H2O", type: "count", unit: "glasses", goal: 6 },
    { id: "custom:x", name: "Read", type: "duration", unit: "min", goal: 20 },
  ]);
  assert.equal(all.length, 8);
  assert.equal(all[1].name, "H2O");
  assert.equal(all[1].goal, 6);
  assert.equal(all[7].name, "Read");
  const vis = visibleTrackers([
    { id: "preset:bath", name: "Bath", type: "duration", unit: "min", goal: 20, hidden: true },
    { id: "preset:sleep", name: "Sleep", type: "window", unit: "min", goal: 480 },
  ]);
  // Activities are always shown: a legacy `hidden: true` no longer filters.
  assert.equal(vis.some((t) => t.id === "preset:bath"), true);
  assert.equal(vis.some((t) => t.id === "preset:sleep"), false);
  assert.equal(vis.length, 7);
});

test("normalizeRoutineEntry handles count, window, text, scale and junk", () => {
  const count = normalizeRoutineEntry({ trackerId: "preset:water", type: "count", value: 2, occurredAt: at(0, 10) });
  assert.equal(count.value, 2);
  assert.equal(count.day, startOfRoutineDay(at(0)));

  const win = normalizeRoutineEntry({
    trackerId: "preset:sleep",
    type: "window",
    startAt: at(-1, 23),
    endAt: at(0, 7),
    occurredAt: at(0, 7),
  });
  assert.equal(win.value, 8 * 60);

  const badWindow = normalizeRoutineEntry({ trackerId: "preset:sleep", type: "window", startAt: at(0), endAt: at(-1), occurredAt: at(0) });
  assert.equal(badWindow, null);

  const text = normalizeRoutineEntry({ trackerId: "preset:food", type: "text", note: "  eggs and toast ", occurredAt: at(0, 8) });
  assert.equal(text.note, "eggs and toast");

  const scale = normalizeRoutineEntry({ trackerId: "custom:mood", type: "scale", value: 9, occurredAt: at(0) });
  assert.equal(scale.value, 0);

  assert.equal(normalizeRoutineEntry(null), null);
  assert.equal(normalizeRoutineEntry({ type: "count", value: 1, occurredAt: at(0) }), null);
});

test("day totals, goal checks and streaks over local days", () => {
  const entries = [
    normalizeRoutineEntry({ trackerId: "preset:water", type: "count", value: 3, occurredAt: at(-2, 9) }),
    normalizeRoutineEntry({ trackerId: "preset:water", type: "count", value: 5, occurredAt: at(-2, 15) }),
    normalizeRoutineEntry({ trackerId: "preset:water", type: "count", value: 8, occurredAt: at(-1, 9) }),
    normalizeRoutineEntry({ trackerId: "preset:water", type: "count", value: 2, occurredAt: at(0, 9) }),
  ].map((e, i) => ({ ...e, id: `e${i}` }));
  const water = ROUTINE_PRESETS.find((p) => p.key === "water");

  assert.equal(entriesForDay(entries, "preset:water", at(-2)).length, 2);
  assert.equal(dayTotal(entries, "preset:water", at(-2)), 8);
  assert.equal(dayGoalMet(water, entries, at(-2)), true);
  assert.equal(dayGoalMet(water, entries, at(0)), false);
  assert.equal(routineStreak(entries, "preset:water", NOW), 3);
  assert.equal(routineAverage(entries, "preset:water"), 6);
});

test("recentDays ends today and runs oldest first", () => {
  const days = recentDays(NOW, 3);
  assert.equal(days.length, 3);
  assert.equal(days[2], startOfRoutineDay(NOW));
  assert.equal(days[0], startOfRoutineDay(NOW) - 2 * 86400000);
});

test("reduceRoutineItems tombstone wins, newest update wins", () => {
  const out = reduceRoutineItems([
    { id: "a", updatedAt: 1, kind: "entry" },
    { id: "a", updatedAt: 2, kind: "entry", entry: { trackerId: "preset:water", type: "count", value: 1, occurredAt: at(0) } },
    { id: "b", updatedAt: 3, deleted: true },
    { id: "b", updatedAt: 1, kind: "entry" },
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, "a");
});

test("splitRoutineItems separates definitions from entries", () => {
  const items = [
    {
      id: "custom:1",
      kind: "definition",
      eventId: "ev1",
      tracker: { id: "custom:1", name: "Read", type: "duration", unit: "min", goal: 20 },
    },
    {
      id: "entry:1",
      kind: "entry",
      eventId: "ev2",
      updatedAt: 5,
      entry: { trackerId: "custom:1", type: "duration", value: 15, occurredAt: at(0, 21) },
    },
    { id: "entry:gone", kind: "entry", deleted: true, updatedAt: 9 },
  ];
  const { trackers, entries } = splitRoutineItems(items);
  assert.equal(trackers.length, 1);
  assert.equal(trackers[0].name, "Read");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].value, 15);
});

test("routineWeeklyChart folds 100 days into weekly buckets scaled to goal", () => {
  const water = ROUTINE_PRESETS.find((p) => p.key === "water");
  const entries = [
    // current week: 8 glasses today -> daily average 8/7
    normalizeRoutineEntry({ trackerId: "preset:water", type: "count", value: 8, occurredAt: at(0, 18) }),
    // last week: 8 glasses every day -> average 8 = goal
    ...Array.from({ length: 7 }, (_, i) =>
      normalizeRoutineEntry({ trackerId: "preset:water", type: "count", value: 8, occurredAt: at(-1 - i, 9) }),
    ),
  ].map((e, i) => ({ ...e, id: `w${i}` }));
  const chart = routineWeeklyChart(entries, water, { weeks: 15, nowMs: NOW });
  assert.equal(chart.length, 15);
  assert.equal(chart[14].isCurrentWeek, true);
  // Rolling 7-day blocks ending today: the current block holds today plus
  // the previous six days (all at goal), the prior block holds one day.
  assert.equal(chart[14].average, 8);
  assert.equal(chart[14].metGoal, true);
  assert.equal(chart[14].height, 100);
  assert.equal(chart[13].average, 1.1);
  assert.equal(chart[0].hasData, false);
  assert.equal(chart[0].height, 0);
});

test("definition renewal policy: aged definitions renew, entries never do", () => {
  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  // Exactly what renewExpiringRoutineDefinitions passes to the shared
  // policy: kind === "definition" && !deleted. Entries are filtered out
  // before selection, so they can never be picked for renewal.
  const items = [
    { id: "preset:water", kind: "definition", eventId: "a".repeat(64), expiresAt: now + DAY, updatedAt: now - 60 * DAY },
    { id: "entry:1", kind: "entry", eventId: "b".repeat(64), expiresAt: now + DAY, updatedAt: now - 60 * DAY },
    { id: "custom:x", kind: "definition", eventId: "c".repeat(64), expiresAt: now + DAY, updatedAt: now - 2 * DAY },
  ];
  const definitions = items.filter((i) => i.kind === "definition" && !i.deleted);
  const picked = selectStreamRenewals(definitions, { now });
  assert.deepEqual(picked.map((p) => p.id), ["preset:water"]);
  assert.equal(picked.some((p) => p.kind === "entry"), false);
});

test("normalizeRoutineSession measures the span and keeps the prompt answer", () => {
  const session = normalizeRoutineSession({
    trackerId: "preset:food",
    startAt: at(0, 12),
    endAt: at(0, 12) + 25 * 60000,
    note: "  rice and dal ",
  });
  assert.equal(session.type, "duration");
  assert.equal(session.value, 25);
  assert.equal(session.session, true);
  assert.equal(session.note, "rice and dal");
  assert.equal(session.day, startOfRoutineDay(at(0)));
  assert.equal(normalizeRoutineSession({ trackerId: "preset:food", startAt: at(0), endAt: at(-1) }), null);
  assert.equal(normalizeRoutineSession({ startAt: at(0), endAt: at(0) + 60000 }), null);
});

test("formatRoutineValue words timed sessions, counts and text", () => {
  const work = ROUTINE_PRESETS.find((p) => p.key === "work");
  assert.equal(formatRoutineValue(work, { value: 465, session: true }), "7h 45m");
  assert.equal(formatRoutineValue(work, { value: 45, session: true }), "45m");
  const water = ROUTINE_PRESETS.find((p) => p.key === "water");
  assert.equal(formatRoutineValue(water, { value: 3 }), "3 glasses");
  const bath = ROUTINE_PRESETS.find((p) => p.key === "bath");
  assert.equal(formatRoutineValue(bath, { value: 20, session: true }), "20m");
});
