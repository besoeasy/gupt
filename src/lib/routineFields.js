export const ROUTINE_COLLECTION = "gupt/vault/routine";
export const ROUTINE_TAG = "gupt_routine";

export const ROUTINE_TYPES = ["count", "duration", "scale", "boolean", "window", "text"];
export const ROUTINE_MAX_NAME_CHARS = 60;
export const ROUTINE_MAX_NOTE_CHARS = 500;
export const ROUTINE_MAX_UNIT_CHARS = 16;

const DAY_MS = 24 * 60 * 60 * 1000;

function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Local midnight, so "today" means the user's day, not UTC's. */
export function startOfRoutineDay(ms) {
  const d = new Date(Number(ms) || 0);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Tracker kind; unknown kinds read as "count" instead of throwing. */
export function normalizeRoutineType(value) {
  const v = String(value || "")
    .trim()
    .toLowerCase();
  return ROUTINE_TYPES.includes(v) ? v : "count";
}

export function normalizeRoutineName(value) {
  return String(value || "")
    .trim()
    .slice(0, ROUTINE_MAX_NAME_CHARS);
}

export function normalizeRoutineUnit(value) {
  return String(value || "")
    .trim()
    .slice(0, ROUTINE_MAX_UNIT_CHARS);
}

export function normalizeRoutineNote(value) {
  return String(value || "")
    .trim()
    .slice(0, ROUTINE_MAX_NOTE_CHARS);
}

/** Daily goal for a tracker; 0 means "no goal set". */
export function normalizeRoutineGoal(value) {
  const n = finiteOr(value, 0);
  return n > 0 ? Math.round(n * 100) / 100 : 0;
}

/**
 * The starter trackers. `timed: true` means the card runs a real timer:
 * Start begins a session on this device, Stop publishes one finished
 * entry carrying the measured minutes (plus start/end). Water stays a
 * tap counter — there is nothing to time in a glass of water.
 */
export const ROUTINE_PRESETS = [
  {
    id: "preset:bath",
    key: "bath",
    name: "Bath",
    type: "duration",
    unit: "min",
    goal: 20,
    timed: true,
  },
  { id: "preset:water", key: "water", name: "Water", type: "count", unit: "glasses", goal: 8 },
  {
    id: "preset:food",
    key: "food",
    name: "Food",
    type: "duration",
    unit: "min",
    goal: 0,
    timed: true,
    prompt: "What are you eating?",
  },
  {
    id: "preset:meditation",
    key: "meditation",
    name: "Meditate",
    type: "duration",
    unit: "min",
    goal: 10,
    timed: true,
  },
  {
    id: "preset:work",
    key: "work",
    name: "Work",
    type: "duration",
    unit: "min",
    goal: 480,
    timed: true,
  },
  {
    id: "preset:walking",
    key: "walking",
    name: "Walking",
    type: "duration",
    unit: "min",
    goal: 30,
    timed: true,
  },
  {
    id: "preset:exercise",
    key: "exercise",
    name: "Exercise",
    type: "duration",
    unit: "min",
    goal: 30,
    timed: true,
  },
];

/** Retired presets never render again, even if an old build stored one. */
export const ROUTINE_RETIRED_PRESET_IDS = new Set(["preset:sleep"]);

export const ROUTINE_PRESET_IDS = new Set(ROUTINE_PRESETS.map((p) => p.id));

/** Normalize a tracker definition from storage or user input. */
export function normalizeTracker(raw, fallbackId = "") {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || fallbackId || "").trim();
  if (!id) return null;
  const name = normalizeRoutineName(raw.name) || "Tracker";
  return {
    id,
    name,
    type: normalizeRoutineType(raw.type),
    unit: normalizeRoutineUnit(raw.unit),
    goal: normalizeRoutineGoal(raw.goal),
    hidden: Boolean(raw.hidden),
    timed: Boolean(raw.timed),
    prompt: String(raw.prompt || "")
      .trim()
      .slice(0, 120),
    preset: Boolean(raw.preset) || ROUTINE_PRESET_IDS.has(id),
    createdAt: finiteOr(raw.createdAt, 0) || null,
    updatedAt: finiteOr(raw.updatedAt, 0) || null,
  };
}

/** Merge stored definitions over presets: presets first, then customs by name. */
export function routineTrackers(definitions) {
  const byId = new Map();
  for (const preset of ROUTINE_PRESETS) byId.set(preset.id, normalizeTracker(preset));
  for (const def of definitions || []) {
    const tracker = normalizeTracker(def);
    if (tracker) byId.set(tracker.id, tracker);
  }
  const presets = ROUTINE_PRESETS.map((p) => byId.get(p.id)).filter(Boolean);
  const customs = [...byId.values()]
    .filter((t) => !ROUTINE_PRESET_IDS.has(t.id) && !ROUTINE_RETIRED_PRESET_IDS.has(t.id))
    .sort((a, b) => {
      const byName = a.name.localeCompare(b.name);
      return byName || (a.createdAt || 0) - (b.createdAt || 0);
    });
  return [...presets, ...customs];
}

/**
 * Every tracker, always shown. The `hidden` flag on definitions written by
 * older builds is parsed for compat but deliberately ignored here.
 */
export function visibleTrackers(definitions) {
  return routineTrackers(definitions);
}

function clampValue(type, value) {
  if (type === "count" || type === "duration") {
    const n = finiteOr(value, 0);
    return n > 0 ? Math.round(n * 100) / 100 : 0;
  }
  if (type === "scale") {
    const n = Math.round(finiteOr(value, 0));
    return n >= 1 && n <= 5 ? n : 0;
  }
  if (type === "boolean") return value === true || value === 1 || value === "1" ? 1 : 0;
  return 0;
}

/**
 * Normalize a finished timed session into a duration entry. The session is
 * the only routine entry that carries both `startAt` and `endAt`; its value
 * is the measured span in minutes.
 */
export function normalizeRoutineSession(raw) {
  if (!raw || typeof raw !== "object") return null;
  const trackerId = String(raw.trackerId || "").trim();
  if (!trackerId) return null;
  const startAt = finiteOr(raw.startAt, 0);
  const endAt = finiteOr(raw.endAt, 0);
  if (!startAt || !endAt || endAt <= startAt) return null;
  const minutes = Math.max(1, Math.round((endAt - startAt) / 60000));
  return {
    trackerId,
    type: "duration",
    day: startOfRoutineDay(startAt),
    occurredAt: Math.round(endAt),
    value: minutes,
    startAt: Math.round(startAt),
    endAt: Math.round(endAt),
    note: normalizeRoutineNote(raw.note),
    session: true,
  };
}

/**
 * Normalize a single day-entry. Returns null for junk. `window` entries keep
 * `startAt`/`endAt` (ms) and derive their value from the span; `text` keeps a
 * short free-form note.
 */
export function normalizeRoutineEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const trackerId = String(raw.trackerId || "").trim();
  if (!trackerId) return null;
  const type = normalizeRoutineType(raw.type);
  const occurredAt = finiteOr(raw.occurredAt ?? raw.dayStart, 0);
  if (!occurredAt) return null;
  const day = startOfRoutineDay(occurredAt);

  if (type === "window") {
    const startAt = finiteOr(raw.startAt, 0);
    const endAt = finiteOr(raw.endAt, 0);
    if (!startAt || !endAt || endAt <= startAt) return null;
    return {
      trackerId,
      type,
      day: startOfRoutineDay(startAt),
      occurredAt: Math.round(occurredAt),
      value: Math.round((endAt - startAt) / 60000),
      startAt: Math.round(startAt),
      endAt: Math.round(endAt),
      note: normalizeRoutineNote(raw.note),
      session: Boolean(raw.session),
    };
  }

  if (type === "text") {
    const note = normalizeRoutineNote(raw.note ?? raw.text);
    if (!note) return null;
    return {
      trackerId,
      type,
      day,
      occurredAt: Math.round(occurredAt),
      value: 0,
      note,
    };
  }

  return {
    trackerId,
    type,
    day,
    occurredAt: Math.round(occurredAt),
    value: clampValue(type, raw.value),
    note: normalizeRoutineNote(raw.note),
  };
}

/** Entries for one tracker on one local day, oldest first. */
export function entriesForDay(entries, trackerId, dayMs) {
  const day = startOfRoutineDay(dayMs);
  return (entries || [])
    .filter((e) => e && e.trackerId === trackerId && Number(e.day) === day)
    .sort((a, b) => (a.occurredAt || 0) - (b.occurredAt || 0));
}

/** Sum of numeric values on a day; scale/boolean read as hit-or-not. */
export function dayTotal(entries, trackerId, dayMs) {
  return entriesForDay(entries, trackerId, dayMs).reduce(
    (sum, e) => sum + (Number(e.value) || 0),
    0,
  );
}

/** Did the day reach the tracker goal? A goal of 0 means "any entry counts". */
export function dayGoalMet(tracker, entries, dayMs) {
  const list = entriesForDay(entries, tracker?.id, dayMs);
  if (!list.length) return false;
  const goal = Number(tracker?.goal) || 0;
  if (!goal) return true;
  return dayTotal(entries, tracker.id, dayMs) >= goal;
}

/** Consecutive days (ending today or yesterday) with an entry. */
export function routineStreak(entries, trackerId, nowMs = Date.now()) {
  const days = new Set(
    (entries || []).filter((e) => e?.trackerId === trackerId).map((e) => Number(e.day)),
  );
  let cursor = startOfRoutineDay(nowMs);
  if (!days.has(cursor)) cursor -= DAY_MS;
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor -= DAY_MS;
  }
  return streak;
}

/** Average daily total over the retained window; null when nothing logged. */
export function routineAverage(entries, trackerId) {
  const mine = (entries || []).filter((e) => e?.trackerId === trackerId && Number(e.value) > 0);
  if (!mine.length) return null;
  const days = new Set(mine.map((e) => Number(e.day)));
  const total = mine.reduce((sum, e) => sum + (Number(e.value) || 0), 0);
  return Math.round((total / Math.max(1, days.size)) * 10) / 10;
}

/** Last `days` local days ending today, for the heatmap. */
export function recentDays(nowMs = Date.now(), days = 14) {
  const today = startOfRoutineDay(nowMs);
  return Array.from({ length: days }, (_, i) => today - (days - 1 - i) * DAY_MS);
}

/**
 * Weekly chart buckets over the retention window: the last 100 days folded
 * into whole weeks ending today. Each bucket carries the daily average and
 * how many days had an entry, plus the goal-scaled height the view draws.
 * The current (partial) week is flagged so the chart can mark it in-progress.
 */
export function routineWeeklyChart(entries, tracker, { weeks = 15, nowMs = Date.now() } = {}) {
  const today = startOfRoutineDay(nowMs);
  const goal = Number(tracker?.goal) || 0;
  const mine = (entries || []).filter((e) => e?.trackerId === tracker?.id);

  const buckets = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const endDay = today - w * 7 * DAY_MS;
    const days = Array.from({ length: 7 }, (_, i) => endDay - (6 - i) * DAY_MS);
    let total = 0;
    let loggedDays = 0;
    for (const day of days) {
      const dayTotalMs = mine
        .filter((e) => Number(e.day) === day)
        .reduce((sum, e) => sum + (Number(e.value) || 0), 0);
      const hasEntry = mine.some((e) => Number(e.day) === day);
      total += dayTotalMs;
      if (hasEntry) loggedDays++;
    }
    buckets.push({
      startDay: days[0],
      endDay,
      total,
      loggedDays,
      average: Math.round((total / 7) * 10) / 10,
      isCurrentWeek: w === 0,
    });
  }

  const best = Math.max(goal, ...buckets.map((b) => b.average), 0);
  return buckets.map((b) => ({
    ...b,
    height: best > 0 ? Math.round((b.average / best) * 100) : 0,
    metGoal: goal > 0 && b.average >= goal,
    hasData: b.loggedDays > 0,
  }));
}

/**
 * Shared vertical scale for the 100-day multi-tracker chart: at least
 * the daily-goal line (100%), with headroom capped at 150%.
 */
export function routineChartMaxPercent(series) {
  let max = 100;
  for (const s of series || []) {
    for (const b of s?.buckets || []) {
      if (b.percent != null && b.percent > max) max = b.percent;
    }
  }
  return Math.min(150, Math.max(100, max));
}

/** First bucket of each month in a weekly series, for axis ticks. */
export function routineMonthTicks(buckets) {
  const ticks = [];
  let lastMonth = null;
  (buckets || []).forEach((bucket, index) => {
    const month = new Date(bucket.startDay).getMonth();
    if (month !== lastMonth) {
      ticks.push({
        index,
        label: new Date(bucket.startDay).toLocaleDateString(undefined, { month: "short" }),
      });
      lastMonth = month;
    }
  });
  return ticks;
}

/** Tooltip line for one weekly bucket: range, daily average, logged days. */
export function routineWeekTitle(tracker, bucket) {
  const start = new Date(bucket.startDay).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  const end = new Date(bucket.endDay).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  const avg = `${bucket.average}${tracker.unit ? ` ${tracker.unit}` : ""}/day`;
  return bucket.hasData
    ? `${start} – ${end}: ${avg} (${bucket.loggedDays}/7 days)`
    : `${start} – ${end}: no entry`;
}

/** Bar height for a bucket; a logged-but-zero week still draws a sliver. */
export function routineWeekHeight(bucket) {
  return Math.max(bucket.hasData && bucket.height === 0 ? 4 : bucket.height, 0);
}

/** Local `YYYY-MM-DD` key, for grouping and labels. */
export function routineDayKey(dayMs) {
  const d = new Date(Number(dayMs) || 0);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `datetime-local` value for an input, in the user's timezone. */
export function toRoutineDateTimeLocalValue(ms) {
  const value = Number(ms) || 0;
  if (!value) return "";
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Collapse stream: tombstone wins; else newest live by updatedAt. */
export function reduceRoutineItems(items) {
  const deletedIds = new Set();
  const liveById = new Map();

  for (const item of items || []) {
    if (!item?.id) continue;
    if (item.deleted === true) {
      deletedIds.add(item.id);
      liveById.delete(item.id);
      continue;
    }
    if (deletedIds.has(item.id)) continue;
    const prev = liveById.get(item.id);
    if (!prev || (item.updatedAt || 0) >= (prev.updatedAt || 0)) {
      liveById.set(item.id, item);
    }
  }

  return [...liveById.values()];
}

/** Split the stream into tracker definitions and day entries. */
export function splitRoutineItems(items) {
  const trackers = [];
  const entries = [];
  for (const item of reduceRoutineItems(items)) {
    if (item.kind === "definition") {
      const tracker = normalizeTracker(item.tracker, item.id);
      if (tracker)
        trackers.push({
          ...tracker,
          id: tracker.id,
          eventId: item.eventId,
          expiresAt: item.expiresAt,
        });
    } else if (item.kind === "entry") {
      const entry = normalizeRoutineEntry(item.entry);
      if (entry)
        entries.push({
          ...entry,
          id: item.id,
          eventId: item.eventId,
          expiresAt: item.expiresAt,
          updatedAt: item.updatedAt || 0,
        });
    }
  }
  return { trackers, entries };
}

/** Human label for a logged value. */
export function formatRoutineValue(tracker, entry) {
  if (!entry) return "";
  if (entry.session || tracker?.type === "window" || tracker?.timed) {
    const mins = Number(entry.value) || 0;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
  }
  if (tracker?.type === "window") {
    const mins = Number(entry.value) || 0;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
  }
  if (tracker?.type === "text") return entry.note || "";
  if (tracker?.type === "boolean") return Number(entry.value) ? "Done" : "";
  const v = Number(entry.value) || 0;
  const unit = tracker?.unit || "";
  return unit ? `${v} ${unit}` : `${v}`;
}

/** Lowercase haystack across tracker names and entry notes. */
export function routineSearchText(tracker, entries) {
  const notes = (entries || [])
    .filter((e) => e?.trackerId === tracker?.id)
    .map((e) => e.note)
    .filter(Boolean);
  return [tracker?.name, tracker?.type, tracker?.unit, ...notes]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}
