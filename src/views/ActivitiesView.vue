<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import {
  Activity,
  Bath,
  Briefcase,
  Clock,
  Droplets,
  Dumbbell,
  Footprints,
  Lotus,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Square,
  Trash2,
  Utensils,
  X,
} from "@/icons";
import AppAlertBanner from "@/components/AppAlertBanner.vue";
import AppConfirmDialog from "@/components/AppConfirmDialog.vue";
import PageHeader from "@/components/PageHeader.vue";
import { useIdentityStore } from "@/stores/identity";
import { splitRoutineItems } from "@/lib/routine";
import {
  getRoutineCached,
  fetchRoutine,
  saveRoutineEntry,
  finishRoutineSession,
  deleteRoutineItem,
  saveRoutineTracker,
  visibleTrackers,
  routineTrackers,
  entriesForDay,
  dayTotal,
  dayGoalMet,
  routineStreak,
  routineAverage,
  routineWeeklyChart,
  routineChartMaxPercent,
  routineMonthTicks,
  routineWeekTitle,
  routineWeekHeight,
  startOfRoutineDay,
  toRoutineDateTimeLocalValue,
  formatRoutineValue,
  routineSearchText,
} from "@/lib/routine";

const identity = useIdentityStore();

const PRESET_ICONS = {
  "preset:bath": Bath,
  "preset:water": Droplets,
  "preset:food": Utensils,
  "preset:walking": Footprints,
  "preset:exercise": Dumbbell,
  "preset:meditation": Lotus,
  "preset:work": Briefcase,
};

const TYPE_LABELS = {
  count: "Count per day",
  duration: "Minutes per day",
  scale: "Score, 1 to 5",
  boolean: "Done or not done",
  window: "Start and end time",
  text: "Note only",
};

const isLoading = ref(true);
const isRefreshing = ref(false);
const items = ref([]);
const error = ref("");
const searchQuery = ref("");
const selectedDay = ref(startOfRoutineDay(Date.now()));
const busyTracker = ref("");
const pendingDeleteEntry = ref(null);
const pendingDeleteTracker = ref(null);

const expandedTrackerId = ref("");

const draftOpen = ref(false);
const draftTracker = ref(null);
const draftValue = ref("");
const draftNote = ref("");
const draftStart = ref("");
const draftEnd = ref("");
const draftError = ref("");

// Timed sessions: Start is local-only; Stop publishes one finished entry.
const activeSessions = ref({});
const sessionTick = ref(0);
const finishingTrackerId = ref("");
const finishPrompt = ref(null);
const finishNote = ref("");
let sessionTimer = null;

const trackerFormOpen = ref(false);
const editingTracker = ref(null);
const trackerForm = ref({ name: "", type: "count", unit: "", goal: "" });
const trackerFormError = ref("");

const definitions = computed(() => splitItems.value.trackers);
const allTrackers = computed(() => routineTrackers(definitions.value));
const visible = computed(() => visibleTrackers(definitions.value));

const splitItems = computed(() => splitRoutineItems(items.value));
const entries = computed(() => splitItems.value.entries);

const filteredTrackers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return visible.value;
  return visible.value.filter((t) => routineSearchText(t, entries.value).includes(q));
});

// ---- 100-day chart section (multi-tracker, goal-relative) ----

const chartSeries = computed(() => {
  const list = visible.value;
  const weeks = 15;
  return list.map((tracker) => {
    const buckets = routineWeeklyChart(entries.value, tracker, { weeks });
    const goal = Number(tracker.goal) || 0;
    const bestWeek = Math.max(...buckets.map((b) => b.average), 0);
    const scale = goal > 0 ? goal : bestWeek > 0 ? bestWeek : 1;
    return {
      tracker,
      buckets: buckets.map((b) => ({
        ...b,
        percent: b.hasData ? Math.min(150, Math.round((b.average / scale) * 100)) : null,
      })),
      rawBest: bestWeek,
      goal,
    };
  });
});

/** Shared vertical scale: 100% = daily goal; cap headroom at 150%. */
function chartMaxPercent() {
  return routineChartMaxPercent(chartSeries.value);
}

const goalLineBottom = computed(() => `${Math.round((100 / chartMaxPercent()) * 100)}%`);

function barBottom(percent) {
  return `${Math.round((percent / chartMaxPercent()) * 100)}%`;
}

const CHART_TOKENS = [
  "var(--app-success)",
  "var(--app-primary)",
  "var(--app-warning)",
  "var(--app-accent-share)",
  "var(--app-accent-heart)",
  "var(--app-info)",
  "var(--app-text-soft)",
];

function chartColor(index) {
  return CHART_TOKENS[index % CHART_TOKENS.length];
}

function weeklyChart(tracker) {
  return routineWeeklyChart(entries.value, tracker, { weeks: 15 });
}

function trackerIcon(tracker) {
  return PRESET_ICONS[tracker?.id] || Activity;
}

function isTodaySelected() {
  return selectedDay.value === startOfRoutineDay(Date.now());
}

function dayLabel(dayMs) {
  const today = startOfRoutineDay(Date.now());
  if (dayMs === today) return "Today";
  if (dayMs === today - 86400000) return "Yesterday";
  return new Date(dayMs).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function shiftDay(delta) {
  selectedDay.value = startOfRoutineDay(selectedDay.value + delta * 86400000);
}

function progress(tracker) {
  const goal = Number(tracker?.goal) || 0;
  if (!goal) return entriesForDay(entries.value, tracker.id, selectedDay.value).length ? 1 : 0;
  const total = dayTotal(entries.value, tracker.id, selectedDay.value);
  return Math.min(1, total / goal);
}

/** Monday-first strip for the selected week; dot = any entry that day. */
const weekDays = computed(() => {
  const dow = (new Date(selectedDay.value).getDay() + 6) % 7;
  const monday = startOfRoutineDay(selectedDay.value - dow * 86400000);
  const letters = ["M", "T", "W", "T", "F", "S", "S"];
  return Array.from({ length: 7 }, (_, i) => {
    const date = monday + i * 86400000;
    return {
      date,
      letter: letters[i],
      num: new Date(date).getDate(),
      selected: date === selectedDay.value,
      has: entries.value.some((e) => startOfRoutineDay(Number(e.occurredAt || 0)) === date),
    };
  });
});

/** Trackers with a live session, for the pinned timer bar under the day strip. */
const activeSessionTrackers = computed(() => {
  void sessionTick.value;
  return visible.value.filter((t) => activeSessions.value[t.id]);
});

/** Short one-glance figure for a row (the full sentence lives in the detail). */
function rowSummary(tracker) {
  const list = entriesForDay(entries.value, tracker.id, selectedDay.value);
  const goal = Number(tracker.goal) || 0;
  const unit = tracker.unit ? ` ${tracker.unit}` : "";
  if (tracker.type === "boolean") return list.length ? "Done" : "Not yet";
  if (tracker.type === "scale")
    return list.length ? `${list[list.length - 1].value} / 5` : "No score yet";
  if (tracker.type === "window")
    return list.length ? formatRoutineValue(tracker, list[list.length - 1]) : "No session yet";
  if (tracker.type === "text") {
    const note = list.map((e) => e.note).filter(Boolean).join(" · ");
    return note ? note.slice(0, 32) : "No note yet";
  }
  if (!list.length) return goal ? `0 / ${goal}${unit}` : "Nothing yet";
  const total = dayTotal(entries.value, tracker.id, selectedDay.value);
  return goal ? `${total} / ${goal}${unit}` : `${total}${unit}`;
}

function toggleExpanded(trackerId) {
  expandedTrackerId.value = expandedTrackerId.value === trackerId ? "" : trackerId;
}

function todaySummary(tracker) {
  const list = entriesForDay(entries.value, tracker.id, selectedDay.value);
  if (!list.length) return tracker.goal ? `Your goal is ${tracker.goal}${tracker.unit ? ` ${tracker.unit}` : ""} a day` : "Nothing logged yet today";
  const total = dayTotal(entries.value, tracker.id, selectedDay.value);
  if (tracker.type === "text") return list.map((e) => e.note).filter(Boolean).join(" · ") || "Saved";
  if (tracker.type === "window") {
    const last = list[list.length - 1];
    return `${formatRoutineValue(tracker, last)}${tracker.goal ? ` of ${tracker.goal} min` : ""}`;
  }
  if (tracker.type === "scale") return `Your last score was ${list[list.length - 1].value} out of 5`;
  if (tracker.goal) return `${total} / ${tracker.goal}${tracker.unit ? ` ${tracker.unit}` : ""}`;
  return `${total}${tracker.unit ? ` ${tracker.unit}` : ""}`;
}

function streakLabel(tracker) {
  const streak = routineStreak(entries.value, tracker.id);
  if (!streak) return "";
  return streak === 1 ? "Logged for 1 day in a row" : `${streak} days in a row`;
}

function averageLabel(tracker) {
  const avg = routineAverage(entries.value, tracker.id);
  if (avg == null) return "";
  return `Average ${avg}${tracker.unit ? ` ${tracker.unit}` : ""} a day`;
}

function activeSession(tracker) {
  void sessionTick.value;
  return activeSessions.value[tracker.id] || null;
}

function sessionElapsedMs(tracker) {
  const session = activeSession(tracker);
  return session ? Math.max(0, Date.now() - session.startAt) : 0;
}

function formatElapsed(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function liveSummary(tracker, session) {
  const elapsed = Date.now() - session.startAt;
  const mins = Math.max(1, Math.round(elapsed / 60000));
  const total = dayTotal(entries.value, tracker.id, selectedDay.value) + mins;
  const goal = Number(tracker.goal) || 0;
  return goal ? `${total} of ${goal}${tracker.unit ? ` ${tracker.unit}` : ""} (with this session)` : formatElapsed(elapsed);
}

function startSession(tracker) {
  if (activeSessions.value[tracker.id] || finishingTrackerId.value === tracker.id) return;
  activeSessions.value = {
    ...activeSessions.value,
    [tracker.id]: { trackerId: tracker.id, startAt: Date.now() },
  };
  if (!sessionTimer) {
    sessionTimer = setInterval(() => { sessionTick.value++; }, 1000);
  }
}

function stopSession(tracker) {
  if (!tracker || finishingTrackerId.value === tracker.id) return;
  const session = activeSessions.value[tracker.id];
  if (!session) return;
  const prompt = String(tracker.prompt || "").trim();
  if (prompt) {
    finishPrompt.value = { tracker, startAt: session.startAt, endAt: Date.now() };
    finishNote.value = "";
    return;
  }
  finishSession(tracker, session.startAt, Date.now(), "");
}

async function finishSession(tracker, startAt, endAt, note) {
  if (!tracker?.id || finishingTrackerId.value === tracker.id) return;
  finishingTrackerId.value = tracker.id;
  try {
    error.value = "";
    const saved = await finishRoutineSession(identity.privkeyHex, identity.pubkeyHex, {
      trackerId: tracker.id,
      startAt,
      endAt,
      note,
    });
    upsertItem({ ...saved, kind: "entry", entry: saved.entry });
    const next = { ...activeSessions.value };
    delete next[tracker.id];
    activeSessions.value = next;
    if (!Object.keys(next).length && sessionTimer) {
      clearInterval(sessionTimer);
      sessionTimer = null;
    }
    finishPrompt.value = null;
    finishNote.value = "";
  } catch (err) {
    error.value = err?.message || "We could not save this session. Please try again.";
  } finally {
    finishingTrackerId.value = "";
  }
}

function confirmFinishPrompt() {
  const pending = finishPrompt.value;
  if (!pending) return;
  finishSession(pending.tracker, pending.startAt, pending.endAt, finishNote.value.trim());
}

function discardSession(tracker) {
  if (!tracker?.id) return;
  const next = { ...activeSessions.value };
  delete next[tracker.id];
  activeSessions.value = next;
  if (!Object.keys(next).length && sessionTimer) {
    clearInterval(sessionTimer);
    sessionTimer = null;
  }
}

onUnmounted(() => {
  if (sessionTimer) clearInterval(sessionTimer);
  sessionTimer = null;
});

function goalLabel(tracker) {
  const goal = Number(tracker?.goal) || 0;
  if (!goal) return "Set a daily goal";
  return `Daily goal: ${goal}${tracker.unit ? ` ${tracker.unit}` : ""}`;
}


onMounted(loadItems);

async function loadItems() {
  const cached = await getRoutineCached(identity.privkeyHex, identity.pubkeyHex);
  if (cached) {
    items.value = cached.items;
    isLoading.value = false;
    if (!cached.fresh) refreshFromRelay();
    return;
  }
  isLoading.value = true;
  await refreshFromRelay();
}

async function refreshFromRelay() {
  isRefreshing.value = true;
  try {
    items.value = await fetchRoutine(identity.privkeyHex, identity.pubkeyHex);
  } catch (err) {
    error.value = err?.message || "We could not load your activities. Please try again.";
  } finally {
    isLoading.value = false;
    isRefreshing.value = false;
  }
}

function upsertItem(item) {
  if (!item?.id) return;
  const rest = items.value.filter((i) => i.id !== item.id);
  items.value = [...rest, item];
}

async function quickLog(tracker) {
  if (!tracker || busyTracker.value === tracker.id) return;
  busyTracker.value = tracker.id;
  try {
    error.value = "";
    const base = { trackerId: tracker.id, type: tracker.type, occurredAt: selectedDay.value + 12 * 3600000 };
    let entryInput;
    if (tracker.type === "count") entryInput = { ...base, value: 1 };
    else if (tracker.type === "boolean") entryInput = { ...base, value: 1 };
    else if (tracker.type === "duration") entryInput = { ...base, value: tracker.id === "preset:work" ? 480 : tracker.id === "preset:walking" ? 30 : tracker.id === "preset:exercise" ? 30 : tracker.id === "preset:meditation" ? 10 : 5 };
    else if (tracker.timed) {
      openDraft(tracker);
      return;
    } else {
      openDraft(tracker);
      return;
    }
    const saved = await saveRoutineEntry(identity.privkeyHex, identity.pubkeyHex, entryInput);
    upsertItem({ ...saved, kind: "entry", entry: saved.entry });
  } catch (err) {
    error.value = err?.message || "We could not save this. Please try again.";
  } finally {
    busyTracker.value = "";
  }
}

function openDraft(tracker) {
  draftTracker.value = tracker;
  draftError.value = "";
  draftNote.value = "";
  if (tracker.type === "window") {
    draftStart.value = toRoutineDateTimeLocalValue(selectedDay.value + 9 * 3600000);
    draftEnd.value = toRoutineDateTimeLocalValue(selectedDay.value + 10 * 3600000);
    draftValue.value = "";
  } else if (tracker.type === "scale") {
    draftValue.value = "";
  } else if (tracker.type === "text") {
    draftValue.value = "";
  } else {
    draftValue.value = tracker.type === "duration" && tracker.id === "preset:meditation" ? "10" : "";
  }
  draftOpen.value = true;
}

function closeDraft() {
  draftOpen.value = false;
  draftTracker.value = null;
}

async function submitDraft() {
  const tracker = draftTracker.value;
  if (!tracker) return;
  draftError.value = "";
  try {
    error.value = "";
    let raw;
    if (tracker.type === "window") {
      const startAt = new Date(draftStart.value).getTime();
      const endAt = new Date(draftEnd.value).getTime();
      if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) {
        draftError.value = "The end time must be after the start time.";
        return;
      }
      raw = { trackerId: tracker.id, type: "window", occurredAt: endAt, startAt, endAt, note: draftNote.value };
    } else if (tracker.type === "text") {
      if (!draftNote.value.trim()) {
        draftError.value = "Please write what you ate first.";
        return;
      }
      raw = { trackerId: tracker.id, type: "text", occurredAt: selectedDay.value + 12 * 3600000, note: draftNote.value };
    } else if (tracker.type === "scale") {
      const value = Number(draftValue.value);
      if (!value) {
        draftError.value = "Please choose a score from 1 to 5.";
        return;
      }
      raw = { trackerId: tracker.id, type: "scale", occurredAt: selectedDay.value + 12 * 3600000, value, note: draftNote.value };
    } else if (tracker.type === "boolean") {
      raw = { trackerId: tracker.id, type: "boolean", occurredAt: selectedDay.value + 12 * 3600000, value: 1, note: draftNote.value };
    } else {
      const value = Number(draftValue.value);
      if (!(value > 0)) {
        draftError.value = tracker.type === "duration" ? "Minutes must be more than zero." : "The amount must be more than zero.";
        return;
      }
      raw = { trackerId: tracker.id, type: tracker.type, occurredAt: selectedDay.value + 12 * 3600000, value, note: draftNote.value };
    }
    const saved = await saveRoutineEntry(identity.privkeyHex, identity.pubkeyHex, raw);
    upsertItem({ ...saved, kind: "entry", entry: saved.entry });
    closeDraft();
  } catch (err) {
    draftError.value = err?.message || "We could not save this. Please try again.";
  }
}

async function confirmDeleteEntry() {
  const item = pendingDeleteEntry.value;
  if (!item) return;
  pendingDeleteEntry.value = null;
  try {
    await deleteRoutineItem(identity.privkeyHex, identity.pubkeyHex, item);
    items.value = items.value.filter((i) => i.id !== item.id);
  } catch (err) {
    error.value = err?.message || "We could not delete this. Please try again.";
  }
}

function openTrackerForm(tracker = null) {
  editingTracker.value = tracker;
  trackerFormError.value = "";
  trackerForm.value = tracker
    ? { name: tracker.name, type: tracker.type, unit: tracker.unit || "", goal: tracker.goal ? String(tracker.goal) : "" }
    : { name: "", type: "count", unit: "", goal: "" };
  trackerFormOpen.value = true;
}

async function submitTrackerForm() {
  trackerFormError.value = "";
  try {
    const payload = {
      name: trackerForm.value.name,
      type: editingTracker.value?.type || trackerForm.value.type,
      unit: trackerForm.value.unit,
      goal: trackerForm.value.goal === "" ? 0 : Number(trackerForm.value.goal),
    };
    const saved = await saveRoutineTracker(identity.privkeyHex, identity.pubkeyHex, payload, {
      id: editingTracker.value?.id,
      existingItems: items.value,
    });
    upsertItem({ ...saved, kind: "definition", tracker: saved.tracker });
    trackerFormOpen.value = false;
    editingTracker.value = null;
  } catch (err) {
    trackerFormError.value = err?.message || "We could not save this tracker. Please try again.";
  }
}

async function confirmDeleteTracker() {
  const tracker = pendingDeleteTracker.value;
  if (!tracker) return;
  pendingDeleteTracker.value = null;
  try {
    const target = items.value.find((i) => i.kind === "definition" && i.id === tracker.id) || tracker;
    await deleteRoutineItem(identity.privkeyHex, identity.pubkeyHex, {
      id: tracker.id,
      kind: "definition",
      eventId: target.eventId || tracker.eventId,
      createdAt: tracker.createdAt,
    });
    items.value = items.value.filter((i) => i.id !== tracker.id);
  } catch (err) {
    error.value = err?.message || "We could not delete this tracker. Please try again.";
  }
}

function entryTitle(entry) {
  const tracker = allTrackers.value.find((t) => t.id === entry.trackerId);
  return tracker ? formatRoutineValue(tracker, entry) || (entry.note || tracker.name) : entry.note || "Entry";
}

function entryTime(entry) {
  return new Date(entry.occurredAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
</script>

<template>
  <div class="activities-view">
    <main class="activities-view__main">
      <PageHeader eyebrow="Your private data" title="Activities" :count="entries.length">
        <p class="activities-view__sub">
          Start a timer, do the activity, then stop it. Entries are encrypted and deleted after 100 days; goals stay saved.
        </p>
        <template #actions>
          <button type="button" :disabled="isRefreshing" class="activities-view__btn" @click="refreshFromRelay">
            <RefreshCw :class="{ spin: isRefreshing }" />
            <span>Refresh</span>
          </button>
        </template>
      </PageHeader>

      <AppAlertBanner v-if="error" :message="error" />

      <div class="activities-view__daybar">
        <button type="button" class="activities-view__daybtn" aria-label="Previous day" @click="shiftDay(-1)">←</button>
        <div class="activities-view__daylabel">
          <p class="activities-view__daytitle">{{ dayLabel(selectedDay) }}</p>
          <p class="activities-view__daydate">{{ new Date(selectedDay).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) }}</p>
        </div>
        <button type="button" class="activities-view__daybtn" aria-label="Today" :disabled="isTodaySelected" @click="selectedDay = startOfRoutineDay(Date.now())">
          Today
        </button>
        <button type="button" class="activities-view__daybtn" aria-label="Next day" :disabled="isTodaySelected" @click="shiftDay(1)">→</button>
      </div>

      <div class="activities-week" role="group" aria-label="Days this week">
        <button
          v-for="day in weekDays"
          :key="day.date"
          type="button"
          class="activities-week__day"
          :class="{ 'activities-week__day--selected': day.selected }"
          :aria-label="dayLabel(day.date)"
          :aria-pressed="day.selected"
          @click="selectedDay = day.date"
        >
          <span class="activities-week__letter">{{ day.letter }}</span>
          <span class="activities-week__num">{{ day.num }}<span v-if="day.has" class="activities-week__dot" aria-hidden="true" /></span>
        </button>
      </div>

      <div
        v-for="tracker in activeSessionTrackers"
        :key="`live-${tracker.id}`"
        class="activities-livebar"
        role="status"
      >
        <span class="activities-livebar__dot" aria-hidden="true" />
        <span class="activities-livebar__elapsed">{{ formatElapsed(sessionElapsedMs(tracker)) }}</span>
        <span class="activities-livebar__summary">{{ tracker.name }} · {{ liveSummary(tracker, activeSession(tracker)) }}</span>
        <button type="button" class="activities-view__btn activities-livebar__cancel" @click="discardSession(tracker)">
          <X /><span>Cancel</span>
        </button>
        <button
          type="button"
          class="activities-view__btn activities-view__btn--stop activities-livebar__stop"
          :disabled="finishingTrackerId === tracker.id"
          @click="stopSession(tracker)"
        >
          <Square /><span>{{ finishingTrackerId === tracker.id ? "Saving…" : "Stop" }}</span>
        </button>
      </div>

      <div class="activities-view__search">
        <Search class="activities-view__search-icon" />
        <input v-model="searchQuery" type="text" placeholder="Search activities or notes…" class="activities-view__input" />
        <button v-if="searchQuery" type="button" class="activities-view__clear" aria-label="Clear search" @click="searchQuery = ''">
          <X />
        </button>
      </div>

      <div v-if="isLoading" class="activities-view__empty" role="status">
        <p class="activities-view__empty-eyebrow">Loading</p>
        <p>Loading your activities…</p>
      </div>

      <div v-else-if="!filteredTrackers.length" class="activities-view__empty">
        <p class="activities-view__empty-eyebrow">Nothing here yet</p>
        <h2>{{ searchQuery ? "No activities match your search" : "No activities are shown" }}</h2>
        <p>{{ searchQuery ? `No activity or note matches “${searchQuery}”.` : "Add a new activity below." }}</p>
      </div>

      <div v-else class="activities-rows">
        <template v-for="tracker in filteredTrackers" :key="tracker.id">
          <article class="activities-row" :style="{ '--activities-delay': `${filteredTrackers.indexOf(tracker) * 45}ms` }">
            <span class="activities-row__icon"><component :is="trackerIcon(tracker)" /></span>
            <div class="activities-row__main">
              <div class="activities-row__name-line">
                <h2 class="activities-row__name">{{ tracker.name }}</h2>
                <span class="activities-row__big">{{ rowSummary(tracker) }}</span>
              </div>
              <p class="activities-row__meta">
                <span v-if="streakLabel(tracker)">{{ streakLabel(tracker) }}</span>
                <span v-if="averageLabel(tracker)">· {{ averageLabel(tracker) }}</span>
                <span>· {{ TYPE_LABELS[tracker.type] || tracker.type }}</span>
              </p>
              <div v-if="tracker.goal" class="activities-row__bar" aria-hidden="true">
                <i :class="{ 'activities-row__bar-fill--met': progress(tracker) >= 1 }" :style="{ width: `${Math.round(progress(tracker) * 100)}%` }" />
              </div>
            </div>
            <template v-if="tracker.timed">
              <button
                v-if="!activeSession(tracker)"
                type="button"
                class="activities-view__btn activities-row__act"
                @click="startSession(tracker)"
              >
                <Play /><span>Start timer</span>
              </button>
              <span v-else class="activities-row__running" role="status">Running</span>
            </template>
            <template v-else-if="tracker.type === 'count' || tracker.type === 'boolean'">
              <button
                type="button"
                class="activities-view__btn activities-view__btn--primary activities-row__act"
                :disabled="busyTracker === tracker.id"
                @click="quickLog(tracker)"
              >
                <Plus /><span>{{ tracker.type === 'boolean' ? 'Mark done' : 'Add 1' }}</span>
              </button>
            </template>
            <template v-else>
              <button
                type="button"
                class="activities-view__btn activities-row__act"
                :disabled="busyTracker === tracker.id"
                @click="openDraft(tracker)"
              >
                <span>{{ tracker.type === 'text' ? 'Add a note' : tracker.type === 'scale' ? 'Add a score' : 'Add' }}</span>
              </button>
            </template>
            <button
              type="button"
              class="activities-row__toggle"
              :aria-expanded="expandedTrackerId === tracker.id"
              :aria-label="`${expandedTrackerId === tracker.id ? 'Hide' : 'Show'} ${tracker.name} details`"
              @click="toggleExpanded(tracker.id)"
            >
              <span class="activities-row__chev" :class="{ 'activities-row__chev--open': expandedTrackerId === tracker.id }" aria-hidden="true">›</span>
            </button>
          </article>

          <div v-if="expandedTrackerId === tracker.id" class="activities-detail">
            <div class="activities-chart" role="img" :aria-label="`${tracker.name} — amount per week for the last 100 days`">
              <div class="activities-chart__plot">
                <span
                  v-for="(bucket, index) in weeklyChart(tracker)"
                  :key="bucket.startDay"
                  :class="[
                    'activities-chart__bar',
                    {
                      'activities-chart__bar--met': bucket.metGoal,
                      'activities-chart__bar--empty': !bucket.hasData,
                      'activities-chart__bar--current': bucket.isCurrentWeek,
                    },
                  ]"
                  :style="{ height: `${routineWeekHeight(bucket)}%`, '--activities-bar-delay': `${index * 18}ms` }"
                  :title="routineWeekTitle(tracker, bucket)"
                />
                <span v-if="tracker.goal" class="activities-chart__goalline" aria-hidden="true" />
              </div>
              <div class="activities-chart__axis" aria-hidden="true">
                <span>100 days ago</span>
                <span>Today</span>
              </div>
            </div>

            <p class="activities-detail__summary">{{ todaySummary(tracker) }}</p>

            <div class="activities-detail__actions">
              <button
                type="button"
                class="activities-card__goal"
                :aria-label="`Set daily goal for ${tracker.name}`"
                @click="openTrackerForm(tracker)"
              >
                <span class="activities-card__goal-dot" aria-hidden="true" />
                <span>{{ goalLabel(tracker) }}</span>
                <Pencil class="activities-card__goal-icon" aria-hidden="true" />
              </button>
              <button type="button" class="activities-view__btn activities-detail__manual" :disabled="busyTracker === tracker.id" @click="openDraft(tracker)">
                <Clock />
                <span>{{ tracker.timed ? "Add without timer" : tracker.type === 'window' ? 'Add start and end times' : 'Add entry' }}</span>
              </button>
            </div>

            <TransitionGroup
              v-if="entriesForDay(entries, tracker.id, selectedDay).length"
              tag="ul"
              name="app-list"
              class="activities-card__entries app-list-host"
            >
              <li v-for="entry in entriesForDay(entries, tracker.id, selectedDay)" :key="entry.id" class="activities-card__entry">
                <span class="activities-card__entry-main">
                  <span class="activities-card__entry-value">{{ entryTitle(entry) }}</span>
                  <span v-if="entry.note && tracker.type !== 'text'" class="activities-card__entry-note">{{ entry.note }}</span>
                </span>
                <span class="activities-card__entry-time">{{ entryTime(entry) }}</span>
                <button type="button" class="activities-view__icon-btn activities-view__icon-btn--danger" aria-label="Delete this entry" @click="pendingDeleteEntry = entry">
                  <Trash2 />
                </button>
              </li>
            </TransitionGroup>
            <p v-else class="activities-detail__none">Nothing logged this day yet.</p>
          </div>
        </template>
      </div>

      <section v-if="visible.length" class="activities-insights" aria-label="Chart for the last 100 days">
        <div class="activities-insights__head">
          <div>
            <p class="activities-insights__eyebrow">Last 100 days</p>
            <h2 class="activities-insights__title">All activities compared with your goals</h2>
          </div>
        </div>

        <div class="activities-insights__chart" role="img" aria-label="Each week compared with your daily goal, for the last 100 days">
          <div class="activities-insights__plot">
            <span
              v-if="chartSeries.some((s) => s.goal > 0)"
              class="activities-insights__goalline"
              :style="{ bottom: goalLineBottom }"
              aria-hidden="true"
            />
            <span class="activities-insights__goal-label" aria-hidden="true">Your daily goal</span>
            <template v-for="series in chartSeries" :key="series.tracker.id">
              <span
                v-for="(bucket, index) in series.buckets"
                :key="`${series.tracker.id}-${bucket.startDay}`"
                class="activities-insights__mbar"
                :class="{
                  'activities-insights__mbar--current': bucket.isCurrentWeek,
                  'activities-insights__mbar--empty': !bucket.hasData,
                }"
                :style="{
                  left: `${(index / 15) * 100}%`,
                  height: bucket.percent != null ? barBottom(bucket.percent) : '0%',
                  '--activities-mcolor': chartColor(visible.indexOf(series.tracker)),
                  '--activities-bar-delay': `${index * 22}ms`,
                }"
                :title="`${series.tracker.name} — ${routineWeekTitle(series.tracker, bucket)}${bucket.percent != null ? ` · ${bucket.percent}% of your daily goal` : ''}`"
              />
            </template>
          </div>
          <div class="activities-insights__months" aria-hidden="true">
            <span
              v-for="tick in routineMonthTicks(chartSeries[0]?.buckets || [])"
              :key="`${tick.index}-${tick.label}`"
              class="activities-insights__month"
              :style="{ left: `${(tick.index / 14) * 100}%` }"
            >{{ tick.label }}</span>
          </div>
          <div class="activities-insights__axis" aria-hidden="true">
            <span>100 days ago</span>
            <span>Today</span>
          </div>
        </div>

        <ul class="activities-insights__legend">
          <li v-for="(series, index) in chartSeries" :key="series.tracker.id">
            <span class="activities-insights__legend-dot" :style="{ background: chartColor(visible.indexOf(series.tracker)) }" aria-hidden="true" />
            <span class="activities-insights__legend-name">{{ series.tracker.name }}</span>
            <span class="activities-insights__legend-meta">
              <template v-if="series.rawBest">Best week: {{ series.rawBest }}{{ series.tracker.unit ? ` ${series.tracker.unit}` : "" }} a day</template>
              <template v-else>Nothing saved yet</template>
            </span>
          </li>
        </ul>

        <p class="activities-insights__note">
          Each bar shows one week. Its height shows your average for that week compared with your daily goal. The dashed line is your goal. If an activity has no goal, we compare it with its best week. Old weeks disappear after 100 days. Your goals stay saved.
        </p>
      </section>

      <section class="activities-manager">
        <div class="activities-manager__head">
          <div>
            <h2>Your activities</h2>
            <p class="activities-view__hint">Rename an activity, set its goal, or add a new one. Entries stay for 100 days; goals stay saved for longer.</p>
          </div>
          <button type="button" class="activities-view__btn activities-view__btn--primary" @click="openTrackerForm()">
            <Plus /><span>New activity</span>
          </button>
        </div>
        <TransitionGroup
          tag="ul"
          name="app-list"
          class="activities-manager__list app-list-host"
        >
          <li v-for="tracker in allTrackers" :key="tracker.id" class="activities-manager__row">
            <span class="activities-manager__icon"><component :is="trackerIcon(tracker)" /></span>
            <span class="activities-manager__main">
              <span class="activities-manager__name">{{ tracker.name }}</span>
              <span class="activities-manager__meta">{{ TYPE_LABELS[tracker.type] || tracker.type }}<template v-if="tracker.goal"> · daily goal {{ tracker.goal }}{{ tracker.unit ? ` ${tracker.unit}` : "" }}</template></span>
            </span>
            <span class="activities-manager__actions">
              <button type="button" class="activities-view__icon-btn" aria-label="Edit this activity and its goal" @click="openTrackerForm(tracker)">
                <Pencil />
              </button>
              <button v-if="!tracker.preset" type="button" class="activities-view__icon-btn activities-view__icon-btn--danger" aria-label="Delete this activity" @click="pendingDeleteTracker = tracker">
                <Trash2 />
              </button>
            </span>
          </li>
        </TransitionGroup>
      </section>
    </main>

    <div v-if="draftOpen && draftTracker" class="activities-sheet" role="dialog" aria-modal="true" :aria-label="`Add ${draftTracker.name}`">
      <div class="activities-sheet__panel">
        <div class="activities-sheet__head">
          <h2>Add {{ draftTracker.name.toLowerCase() }}</h2>
          <button type="button" class="activities-view__icon-btn" aria-label="Close" @click="closeDraft"><X /></button>
        </div>

        <template v-if="draftTracker.type === 'window'">
          <label class="activities-sheet__field"><span>Start time</span><input v-model="draftStart" type="datetime-local" class="activities-sheet__input" /></label>
          <label class="activities-sheet__field"><span>End time</span><input v-model="draftEnd" type="datetime-local" class="activities-sheet__input" /></label>
        </template>
        <template v-else-if="draftTracker.type === 'scale'">
          <div class="activities-sheet__scale" role="radiogroup" aria-label="Choose a score">
            <button v-for="n in 5" :key="n" type="button" :class="['activities-sheet__score', { 'activities-sheet__score--on': Number(draftValue) === n }]" :aria-pressed="Number(draftValue) === n" @click="draftValue = String(n)">{{ n }}</button>
          </div>
        </template>
        <template v-else-if="draftTracker.type === 'text'">
          <label class="activities-sheet__field"><span>What did you eat or drink?</span><textarea v-model="draftNote" rows="3" class="activities-sheet__input activities-sheet__textarea" placeholder="For example: oatmeal, toast and tea" /></label>
        </template>
        <template v-else-if="draftTracker.type !== 'boolean'">
          <label class="activities-sheet__field">
            <span>{{ draftTracker.type === 'duration' ? 'How many minutes?' : 'How many?' }}</span>
            <input v-model="draftValue" type="number" min="0" step="any" inputmode="decimal" class="activities-sheet__input" :placeholder="draftTracker.type === 'duration' ? '10' : '1'" />
          </label>
        </template>

        <label v-if="draftTracker.type !== 'text'" class="activities-sheet__field">
          <span>Note <em>(you can leave this empty)</em></span>
          <input v-model="draftNote" type="text" maxlength="500" class="activities-sheet__input" placeholder="Write a short note (optional)" />
        </label>

        <AppAlertBanner v-if="draftError" :message="draftError" />
        <div class="activities-sheet__foot">
          <button type="button" class="activities-view__btn" @click="closeDraft">Cancel</button>
          <button type="button" class="activities-view__btn activities-view__btn--primary" @click="submitDraft">Save</button>
        </div>
      </div>
    </div>

    <div v-if="trackerFormOpen" class="activities-sheet" role="dialog" aria-modal="true" aria-label="Activity settings">
      <div class="activities-sheet__panel">
        <div class="activities-sheet__head">
          <h2>{{ editingTracker ? "Activity and daily goal" : "New activity" }}</h2>
          <button type="button" class="activities-view__icon-btn" aria-label="Close" @click="trackerFormOpen = false"><X /></button>
        </div>
        <label class="activities-sheet__field"><span>Name of the activity</span><input v-model="trackerForm.name" type="text" maxlength="60" class="activities-sheet__input" placeholder="For example: Vitamin D" /></label>
        <label v-if="!editingTracker" class="activities-sheet__field">
          <span>What will you count?</span>
          <select v-model="trackerForm.type" class="activities-sheet__input">
            <option value="count">Count (for example, glasses of water)</option>
            <option value="duration">Minutes (for example, time spent walking)</option>
            <option value="scale">Score from 1 to 5</option>
            <option value="boolean">Done or not done</option>
            <option value="window">Start and end time</option>
            <option value="text">Note only (no number)</option>
          </select>
        </label>
        <label class="activities-sheet__field"><span>Unit <em>(optional)</em></span><input v-model="trackerForm.unit" type="text" maxlength="16" class="activities-sheet__input" placeholder="For example: glasses, minutes, km" /></label>
        <label class="activities-sheet__field"><span>Your daily goal <em>(optional)</em></span><input v-model="trackerForm.goal" type="number" min="0" step="any" inputmode="decimal" class="activities-sheet__input" placeholder="8" /></label>
        <p class="activities-sheet__note">Your goal is saved privately and stays saved. You only need to set it once. Entries you save each day are deleted after 100 days.</p>
        <AppAlertBanner v-if="trackerFormError" :message="trackerFormError" />
        <div class="activities-sheet__foot">
          <button type="button" class="activities-view__btn" @click="trackerFormOpen = false">Cancel</button>
          <button type="button" class="activities-view__btn activities-view__btn--primary" @click="submitTrackerForm">Save activity</button>
        </div>
      </div>
    </div>

    <div v-if="finishPrompt" class="activities-sheet" role="dialog" aria-modal="true" :aria-label="finishPrompt.tracker.prompt">
      <div class="activities-sheet__panel">
        <p class="activities-sheet__question">{{ finishPrompt.tracker.prompt }}</p>
        <p class="activities-sheet__elapsed">{{ formatElapsed(finishPrompt.endAt - finishPrompt.startAt) }} saved</p>
        <label class="activities-sheet__field">
          <span>What did you eat or drink?</span>
          <textarea v-model="finishNote" rows="3" maxlength="500" class="activities-sheet__input activities-sheet__textarea" placeholder="For example: eggs, toast and tea" />
        </label>
        <div class="activities-sheet__foot">
          <button type="button" class="activities-view__btn" :disabled="finishingTrackerId === finishPrompt.tracker.id" @click="finishPrompt = null; finishNote = ''">Keep the timer running</button>
          <button type="button" class="activities-view__btn activities-view__btn--primary" :disabled="finishingTrackerId === finishPrompt.tracker.id" @click="confirmFinishPrompt">
            {{ finishingTrackerId === finishPrompt.tracker.id ? "Saving…" : "Save" }}
          </button>
        </div>
      </div>
    </div>

    <AppConfirmDialog
      :open="Boolean(pendingDeleteEntry)"
      title="Delete this entry?"
      message="This entry will be deleted from all your devices. This cannot be undone."
      confirm-label="Delete"
      @confirm="confirmDeleteEntry"
      @cancel="pendingDeleteEntry = null"
    />
    <AppConfirmDialog
      :open="Boolean(pendingDeleteTracker)"
      title="Delete this activity?"
      :message="`Delete “${pendingDeleteTracker?.name || 'this activity'}”? Entries you already saved will stay, but they will no longer have a name.`"
      confirm-label="Delete"
      @confirm="confirmDeleteTracker"
      @cancel="pendingDeleteTracker = null"
    />
  </div>
</template>

<style scoped>
.activities-view {
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: activities-fade 260ms var(--app-ease-standard) both;
}

.activities-view__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-gutter);
}

.activities-view__sub {
  max-width: 56ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.6;
  color: var(--app-muted);
}

.activities-view__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 36px;
  padding-inline: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  text-decoration: none;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.activities-view__btn svg { width: 13px; height: 13px; }
.activities-view__btn:active { transform: translateY(1px); }
.activities-view__btn:disabled { opacity: 0.5; cursor: default; }

.activities-view__btn--primary {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}

.activities-view__btn--stop {
  border-color: var(--app-danger);
  background: var(--app-danger);
  color: var(--app-text);
}

.activities-view__daybar {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding: var(--app-space-3) 2px;
  border-top: 1px solid var(--app-border);
  border-bottom: 1px solid var(--app-border);
  animation: activities-rise 360ms var(--app-ease-emphasized) both;
}

.activities-view__daybtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--app-touch-h);
  height: var(--app-touch-h);
  padding-inline: 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: 10px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard);
}

.activities-view__daybtn:disabled { opacity: 0.45; cursor: default; }
.activities-view__daylabel { flex: 1; min-width: 0; text-align: center; }
.activities-view__daytitle { margin: 0; font-size: var(--app-text-heading); font-weight: 600; color: var(--app-text); }
.activities-view__daydate { margin: 2px 0 0; font-size: var(--app-text-meta); color: var(--app-muted); }

.activities-view__search { position: relative; }
.activities-view__search-icon {
  position: absolute; top: 50%; left: 14px; width: 14px; height: 14px;
  transform: translateY(-50%); color: var(--app-muted-2); pointer-events: none;
}
.activities-view__input {
  width: 100%; height: 40px; padding: 0 42px 0 38px;
  border: 1px solid var(--app-border); border-radius: var(--app-radius-md);
  background: transparent; font: inherit; font-size: var(--app-text-body); color: var(--app-text);
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), box-shadow var(--app-dur-fast) var(--app-ease-standard);
}
.activities-view__input::placeholder { color: var(--app-muted-2); }
.activities-view__input:focus-visible { outline: 2px solid transparent; border-color: var(--app-border-strong); box-shadow: var(--app-focus-ring); }
.activities-view__clear {
  position: absolute; top: 50%; right: 6px; display: flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; transform: translateY(-50%); border: 0; border-radius: var(--app-radius-sm);
  background: transparent; color: var(--app-muted-2); cursor: pointer;
}
.activities-view__clear svg { width: 13px; height: 13px; }

.activities-view__empty {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--app-space-3);
  padding: var(--app-space-8) var(--app-space-5); border: 0;
  border-radius: 0; background: transparent; text-align: center;
  animation: activities-rise 420ms var(--app-ease-emphasized) both;
}
.activities-view__empty-eyebrow {
  margin: 0; font-family: var(--font-sans); font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label); text-transform: uppercase; color: var(--app-muted-2);
}
.activities-view__empty p { margin: 0; font-size: var(--app-text-meta); line-height: 1.6; color: var(--app-muted); }
.activities-view__empty h2 { margin: 0; font-size: var(--app-text-heading); font-weight: 600; color: var(--app-text); }

/* Ledger rows: one activity per flat row, detail expands in place. */
.activities-rows { display: flex; flex-direction: column; }

.activities-week {
  display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px;
  padding: var(--app-space-3) 2px 0;
}
.activities-week__day {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
  min-height: var(--app-touch-h); border: 1px solid transparent; border-radius: var(--app-radius-md);
  background: transparent; color: var(--app-muted); cursor: pointer;
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard), background-color var(--app-dur-fast) var(--app-ease-standard);
}
.activities-week__letter { font-family: var(--font-sans); font-size: 10px; letter-spacing: var(--app-tracking-label); text-transform: uppercase; }
.activities-week__num { display: inline-flex; align-items: center; gap: 3px; font-size: var(--app-text-body); font-weight: 600; font-variant-numeric: tabular-nums; }
.activities-week__dot { width: 4px; height: 4px; border-radius: 50%; background: var(--app-success); }
.activities-week__day--selected { border-color: var(--app-success); color: var(--app-success); background: var(--app-success-soft); }

.activities-livebar {
  display: flex; align-items: center; gap: var(--app-space-3); flex-wrap: wrap;
  padding: var(--app-space-3) var(--app-space-4);
  border: 1px solid var(--app-border-strong); border-radius: var(--app-radius-md);
  background: var(--app-surface-raised);
  animation: activities-rise 320ms var(--app-ease-emphasized) both;
}
.activities-livebar__dot {
  width: 9px; height: 9px; border-radius: 50%; background: var(--app-danger); flex-shrink: 0;
  animation: activities-live-pulse 1.1s var(--app-ease-standard) infinite;
}
.activities-livebar__elapsed { font-family: var(--font-mono); font-size: 18px; font-weight: 600; color: var(--app-text); font-variant-numeric: tabular-nums; }
.activities-livebar__summary { flex: 1; min-width: 12rem; font-size: var(--app-text-meta); color: var(--app-muted); }
.activities-livebar__cancel, .activities-livebar__stop { min-height: var(--app-touch-h); padding-inline: 16px; }

.activities-row {
  display: flex; align-items: center; gap: var(--app-space-4);
  padding: var(--app-space-4) 2px;
  border-bottom: 1px solid var(--app-border);
  animation: activities-rise 420ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--activities-delay, 0ms);
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}
.activities-row__icon {
  display: inline-flex; align-items: center; justify-content: center;
  width: 44px; height: 44px; flex-shrink: 0;
  border: 1px solid var(--app-border); border-radius: var(--app-radius-md);
  color: var(--app-text-soft); background: var(--app-surface);
}
.activities-row__icon svg { width: 20px; height: 20px; }
.activities-row__main { flex: 1; min-width: 0; }
.activities-row__name-line { display: flex; align-items: baseline; gap: var(--app-space-3); flex-wrap: wrap; }
.activities-row__name { margin: 0; font-size: 16px; font-weight: 600; color: var(--app-text); overflow-wrap: anywhere; }
.activities-row__big { font-family: var(--font-mono); font-size: 15px; color: var(--app-text-soft); font-variant-numeric: tabular-nums; }
.activities-row__meta { margin: 2px 0 0; font-size: var(--app-text-meta); color: var(--app-muted); }
.activities-row__bar { height: 4px; max-width: 280px; margin-top: 8px; border-radius: 2px; background: var(--app-surface-soft); overflow: hidden; }
.activities-row__bar i { display: block; height: 100%; border-radius: 2px; background: var(--app-primary); transition: width var(--app-dur-slow) var(--app-ease-emphasized); }
.activities-row__bar i.activities-row__bar-fill--met { background: var(--app-success); }
.activities-row__act { min-height: var(--app-touch-h); padding-inline: 16px; }
.activities-row__running {
  display: inline-flex; align-items: center; min-height: var(--app-touch-h); padding-inline: 4px;
  font-family: var(--font-sans); font-size: 11px; letter-spacing: var(--app-tracking-label);
  text-transform: uppercase; color: var(--app-danger); white-space: nowrap;
}
.activities-row__toggle {
  display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
  width: var(--app-touch-h); height: var(--app-touch-h);
  border: 0; border-radius: var(--app-radius-sm); background: transparent;
  color: var(--app-muted); cursor: pointer;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard);
}
.activities-row__chev { font-size: 20px; line-height: 1; transition: transform var(--app-dur-fast) var(--app-ease-standard); }
.activities-row__chev--open { transform: rotate(90deg); }

.activities-detail {
  padding: var(--app-space-3) 2px var(--app-space-5) calc(2px + 44px + var(--app-space-4));
  border-bottom: 1px solid var(--app-border);
  animation: activities-rise 320ms var(--app-ease-emphasized) both;
}
.activities-detail__summary { margin: var(--app-space-3) 0 0; font-size: var(--app-text-body); color: var(--app-text-soft); }
.activities-detail__actions { display: flex; align-items: center; gap: var(--app-space-3); flex-wrap: wrap; margin-top: var(--app-space-3); }
.activities-detail__manual { min-height: var(--app-touch-h); }
.activities-detail__none { margin: var(--app-space-3) 0 0; font-size: var(--app-text-meta); color: var(--app-muted-2); }
@media (max-width: 40rem) {
  .activities-detail { padding-left: 2px; }
}

.activities-card__goal {
  display: inline-flex; align-items: center; gap: 7px; align-self: flex-start;
  min-height: 28px; padding: 4px 10px;
  border: 1px dashed var(--app-border-strong); border-radius: 999px;
  background: transparent; font-family: var(--font-sans); font-size: 9.5px;
  letter-spacing: 0.02em; text-transform: uppercase; color: var(--app-text-soft);
  cursor: pointer;
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard), background-color var(--app-dur-fast) var(--app-ease-standard), transform var(--app-dur-fast) var(--app-ease-standard);
}
.activities-card__goal:active { transform: translateY(1px); }
.activities-card__goal-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--app-success); flex-shrink: 0; }
.activities-card__goal-icon { width: 11px; height: 11px; color: var(--app-muted-2); }

.activities-chart { display: flex; flex-direction: column; gap: 4px; padding-top: 2px; }
.activities-chart__plot {
  position: relative; display: flex; align-items: flex-end; gap: 3px;
  height: 56px; padding: 4px 2px 0; border-bottom: 1px solid var(--app-border);
}
.activities-chart__bar {
  flex: 1; min-width: 0; min-height: 3px; border-radius: 2px 2px 0 0;
  background: color-mix(in oklab, var(--app-success) 55%, transparent);
  transform-origin: bottom;
  animation: activities-bar-grow 520ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--activities-bar-delay, 0ms);
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}
.activities-chart__bar--met { background: var(--app-success); }
.activities-chart__bar--empty { background: transparent; min-height: 3px; }
.activities-chart__bar--current { outline: 1px dashed var(--app-border-strong); outline-offset: -1px; }
.activities-chart__goalline {
  position: absolute; left: 0; right: 0; top: 4px; height: 0;
  border-top: 1px dashed color-mix(in oklab, var(--app-text) 45%, transparent);
  pointer-events: none;
}
.activities-chart__axis {
  display: flex; justify-content: space-between;
  font-family: var(--font-sans); font-size: 8.5px; letter-spacing: 0.04em;
  text-transform: uppercase; color: var(--app-muted-2);
}

.activities-card__entries { list-style: none; margin: 4px 0 0; padding: 8px 0 0; border-top: 1px solid var(--app-border); display: flex; flex-direction: column; gap: 2px; }
.activities-card__entry { display: flex; align-items: center; gap: 8px; padding: 4px 0; animation: activities-rise 280ms var(--app-ease-standard) both; }
.activities-card__entry-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.activities-card__entry-value { font-size: var(--app-text-meta); color: var(--app-text); overflow-wrap: anywhere; }
.activities-card__entry-note { font-size: 11px; color: var(--app-muted); overflow-wrap: anywhere; }
.activities-card__entry-time { font-family: var(--font-mono); font-size: 9.5px; color: var(--app-muted-2); font-variant-numeric: tabular-nums; white-space: nowrap; }

.activities-view__icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: var(--app-touch-h); height: var(--app-touch-h); border: 0; border-radius: 4px; background: transparent;
  color: var(--app-muted-2); cursor: pointer; flex-shrink: 0;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard);
}
.activities-view__icon-btn svg { width: 13px; height: 13px; }
.activities-view__icon-btn--danger { color: color-mix(in oklab, var(--app-danger) 70%, var(--app-muted)); }

.activities-view__hint { margin: 4px 0 0; font-size: var(--app-text-meta); line-height: 1.6; color: var(--app-muted); max-width: 62ch; }

.activities-insights {
  display: flex; flex-direction: column; gap: var(--app-space-4);
  padding-top: var(--app-space-5); border-top: 1px solid var(--app-border);
  animation: activities-rise 420ms var(--app-ease-emphasized) both;
}
.activities-insights__head { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--app-space-4); flex-wrap: wrap; }
.activities-insights__eyebrow {
  margin: 0 0 4px; font-family: var(--font-sans); font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label); text-transform: uppercase; color: var(--app-muted-2);
}
.activities-insights__title { margin: 0; font-size: var(--app-text-heading); font-weight: 600; color: var(--app-text); }
.activities-insights__picker { display: flex; flex-direction: column; gap: 6px; font-family: var(--font-sans); font-size: 10px; letter-spacing: var(--app-tracking-label); text-transform: uppercase; color: var(--app-muted); }
.activities-insights__chart { display: flex; flex-direction: column; gap: 6px; }
.activities-insights__plot {
  position: relative;
  height: 190px; padding: 14px 4px 0; border-bottom: 1px solid var(--app-border);
}
.activities-insights__mbar {
  position: absolute; bottom: 0; width: 4px; max-width: 5px;
  border-radius: 2px 2px 0 0;
  background: var(--activities-mcolor, var(--app-success));
  opacity: 0.88;
  transform-origin: bottom;
  animation: activities-bar-grow 560ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--activities-bar-delay, 0ms);
  transition: height var(--app-dur-slow) var(--app-ease-emphasized), transform var(--app-dur-fast) var(--app-ease-standard);
}
.activities-insights__mbar--empty { background: transparent; min-height: 0; }
.activities-insights__mbar--current { outline: 1px dashed var(--app-border-strong); outline-offset: -1px; }
.activities-insights__goalline {
  position: absolute; left: 0; right: 0; height: 0;
  border-top: 1px dashed color-mix(in oklab, var(--app-text) 55%, transparent);
  pointer-events: none;
}
.activities-insights__goal-label {
  position: absolute; right: 0; transform: translateY(-130%);
  font-family: var(--font-sans); font-size: 9px; letter-spacing: 0.04em; text-transform: uppercase;
  color: var(--app-muted); pointer-events: none;
}
.activities-insights__months { position: relative; height: 14px; }
.activities-insights__month {
  position: absolute; transform: translateX(-50%); white-space: nowrap;
  font-family: var(--font-sans); font-size: 9px; letter-spacing: 0.04em;
  text-transform: uppercase; color: var(--app-muted-2);
}
.activities-insights__axis {
  display: flex; justify-content: space-between;
  font-family: var(--font-sans); font-size: 9px; letter-spacing: 0.04em;
  text-transform: uppercase; color: var(--app-muted-2);
}

.activities-insights__legend {
  list-style: none; margin: 0; padding: var(--app-space-3) 0 0; border-top: 1px solid var(--app-border);
  display: flex; flex-direction: column; gap: 6px;
}
.activities-insights__legend li { display: flex; align-items: baseline; gap: 8px; font-size: var(--app-text-meta); }
.activities-insights__legend-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; align-self: center; }
.activities-insights__legend-name { color: var(--app-text); font-weight: 500; }
.activities-insights__legend-meta { color: var(--app-muted); font-variant-numeric: tabular-nums; }
.activities-insights__note { margin: 0; font-size: var(--app-text-meta); line-height: 1.6; color: var(--app-muted); max-width: 62ch; }

.activities-manager {
  border-top: 1px solid var(--app-border); padding-top: var(--app-space-5);
  animation: activities-rise 320ms var(--app-ease-emphasized) both;
}
.activities-manager__head { display: flex; align-items: center; justify-content: space-between; gap: var(--app-space-3); margin-bottom: var(--app-space-3); }
.activities-manager__head h2 { margin: 0; font-size: var(--app-text-heading); font-weight: 600; color: var(--app-text); }
.activities-manager__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.activities-manager__row { display: flex; align-items: center; gap: 10px; padding: 10px 0; }
.activities-manager__row + .activities-manager__row { border-top: 1px solid var(--app-border); }
.activities-manager__icon { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 1px solid var(--app-border); border-radius: 50%; color: var(--app-muted); flex-shrink: 0; }
.activities-manager__icon svg { width: 15px; height: 15px; }
.activities-manager__main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.activities-manager__name { font-size: var(--app-text-body); font-weight: 500; color: var(--app-text); }
.activities-manager__meta { font-size: 11px; color: var(--app-muted); }
.activities-manager__actions { display: flex; gap: 2px; }

.activities-sheet {
  position: fixed; inset: 0; z-index: 40; display: flex; align-items: flex-end; justify-content: center;
  background: color-mix(in oklab, var(--app-bg) 70%, transparent); padding: var(--app-space-3) var(--app-space-3) calc(var(--app-space-3) + env(safe-area-inset-bottom, 0px));
  animation: activities-fade 200ms var(--app-ease-standard) both;
}
.activities-sheet__panel {
  width: 100%; max-width: 30rem; display: flex; flex-direction: column; gap: var(--app-space-3);
  padding: var(--app-space-5); border: 1px solid var(--app-border); border-radius: var(--app-radius-lg);
  background: var(--app-surface); color: var(--app-text);
  animation: activities-sheet-in 320ms var(--app-ease-spring) both;
}
@media (min-width: 40rem) { .activities-sheet { align-items: center; padding: var(--app-gutter); } }
.activities-sheet__head { display: flex; align-items: center; justify-content: space-between; }
.activities-sheet__head h2 { margin: 0; font-size: var(--app-text-heading); font-weight: 600; }
.activities-sheet__field { display: flex; flex-direction: column; gap: 6px; font-family: var(--font-sans); font-size: 10px; letter-spacing: var(--app-tracking-label); text-transform: uppercase; color: var(--app-muted); }
.activities-sheet__field em { font-style: normal; color: var(--app-muted-2); }
.activities-sheet__input {
  height: 40px; padding: 0 12px; border: 1px solid var(--app-border); border-radius: var(--app-radius-md);
  background: transparent; font: inherit; font-size: var(--app-text-body); color: var(--app-text); text-transform: none; letter-spacing: normal;
}
.activities-sheet__textarea { height: auto; padding-block: 10px; resize: vertical; }
.activities-sheet__input:focus-visible { outline: 2px solid transparent; border-color: var(--app-border-strong); box-shadow: var(--app-focus-ring); }
.activities-sheet__note { margin: 0; font-size: var(--app-text-meta); line-height: 1.6; color: var(--app-muted); }
.activities-sheet__scale { display: flex; gap: 8px; }
.activities-sheet__score {
  flex: 1; height: var(--app-touch-h); border: 1px solid var(--app-border); border-radius: var(--app-radius-md);
  background: transparent; font-family: var(--font-mono); font-size: 14px; color: var(--app-muted); cursor: pointer;
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), background-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard), transform var(--app-dur-fast) var(--app-ease-standard);
}
.activities-sheet__score--on { border-color: var(--app-success); background: var(--app-success-soft); color: var(--app-text); transform: translateY(-1px); }
.activities-sheet__foot { display: flex; gap: 8px; justify-content: flex-end; }
.activities-sheet__question { margin: 0; font-size: var(--app-text-heading); font-weight: 600; color: var(--app-text); }
.activities-sheet__elapsed { margin: -4px 0 0; font-family: var(--font-mono); font-size: var(--app-text-meta); color: var(--app-muted); font-variant-numeric: tabular-nums; }

.spin { animation: spin 1s linear infinite; }

@keyframes activities-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes activities-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
@keyframes activities-sheet-in { from { opacity: 0; transform: translateY(16px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes activities-bar-grow { from { transform: scaleY(0.2); opacity: 0.4; } to { transform: scaleY(1); opacity: 1; } }
@keyframes activities-live-pulse { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.35); opacity: 0.55; } }

@media (hover: hover) {
  .activities-view__btn:hover { border-color: var(--app-border-strong); color: var(--app-text); }
  .activities-view__btn--primary:hover { border-color: var(--app-text); background: color-mix(in oklab, var(--app-text) 86%, transparent); color: var(--app-bg); }
  .activities-view__btn--stop:hover { border-color: var(--app-danger); background: color-mix(in oklab, var(--app-danger) 86%, transparent); color: var(--app-text); }
  .activities-view__daybtn:hover:not(:disabled) { border-color: var(--app-border-strong); color: var(--app-text); }
  .activities-row:hover { background: var(--app-surface-soft); }
  .activities-week__day:hover:not(.activities-week__day--selected) { border-color: var(--app-border); color: var(--app-text); }
  .activities-row__toggle:hover { background: var(--app-surface-soft); color: var(--app-text); }
  .activities-chart__bar:hover, .activities-insights__mbar:hover { transform: translateY(-1px); }
  .activities-card__goal:hover { border-color: var(--app-success); color: var(--app-text); background: var(--app-success-soft); }
  .activities-view__icon-btn:hover { background: var(--app-surface-soft); color: var(--app-text); }
  .activities-view__icon-btn--danger:hover { background: var(--app-danger-soft); color: var(--app-danger); }
  .activities-view__clear:hover { background: var(--app-surface-soft); color: var(--app-text); }
  .activities-sheet__score:hover { border-color: var(--app-border-strong); color: var(--app-text); }
}

@media (pointer: coarse) {
  .activities-view__btn, .activities-view__clear, .activities-view__daybtn { min-height: var(--app-touch-h); }
  .activities-view__icon-btn { width: var(--app-touch-h); height: var(--app-touch-h); }
}

@media (prefers-reduced-motion: reduce) {
  .activities-view, .activities-view__empty, .activities-row, .activities-detail, .activities-card__entry,
  .activities-chart__bar, .activities-insights__mbar, .activities-insights, .activities-sheet, .activities-sheet__panel, .activities-manager, .activities-view__daybar, .activities-livebar, .activities-livebar__dot {
    animation: none;
  }
  .activities-view__btn, .activities-row, .activities-chart__bar, .activities-view__icon-btn,
  .activities-row__bar i, .activities-row__chev, .activities-week__day, .activities-row__toggle, .activities-card__goal, .activities-sheet__score, .activities-view__input {
    transition: none;
  }
}
</style>
