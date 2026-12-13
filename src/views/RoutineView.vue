<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import {
  Activity,
  Bath,
  Briefcase,
  Clock,
  Droplets,
  Dumbbell,
  EyeOff,
  Eye,
  Footprints,
  Lotus,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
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

const showManager = ref(false);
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

const chartHiddenIds = ref(new Set());

const chartSeries = computed(() => {
  const list = visible.value;
  const weeks = 15;
  return list
    .filter((t) => !chartHiddenIds.value.has(t.id))
    .map((tracker) => {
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
  let max = 100;
  for (const s of chartSeries.value) {
    for (const b of s.buckets) {
      if (b.percent != null && b.percent > max) max = b.percent;
    }
  }
  return Math.min(150, Math.max(100, max));
}

const goalLineBottom = computed(() => `${Math.round((100 / chartMaxPercent()) * 100)}%`);

function barBottom(percent) {
  return `${Math.round((percent / chartMaxPercent()) * 100)}%`;
}

function toggleChartTracker(id) {
  const next = new Set(chartHiddenIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  chartHiddenIds.value = next;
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

function bigWeekTitle(tracker, bucket) {
  return weekTitle(tracker, bucket);
}

function monthTicks(buckets) {
  const ticks = [];
  let lastMonth = null;
  buckets.forEach((bucket, index) => {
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

function weeklyChart(tracker) {
  return routineWeeklyChart(entries.value, tracker, { weeks: 15 });
}

function weekTitle(tracker, bucket) {
  const start = new Date(bucket.startDay).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const end = new Date(bucket.endDay).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const avg = `${bucket.average}${tracker.unit ? ` ${tracker.unit}` : ""}/day`;
  return bucket.hasData ? `${start} – ${end}: ${avg} (${bucket.loggedDays}/7 days)` : `${start} – ${end}: no entry`;
}

function weekHeight(bucket) {
  return Math.max(bucket.hasData && bucket.height === 0 ? 4 : bucket.height, 0);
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

function ringOffset(tracker) {
  const circumference = 2 * Math.PI * 15.5;
  return circumference * (1 - progress(tracker));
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

async function toggleHidden(tracker) {
  try {
    const saved = await saveRoutineTracker(
      identity.privkeyHex,
      identity.pubkeyHex,
      { hidden: !tracker.hidden },
      { id: tracker.id, existingItems: items.value },
    );
    upsertItem({ ...saved, kind: "definition", tracker: saved.tracker });
  } catch (err) {
    error.value = err?.message || "We could not update this tracker. Please try again.";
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
  <div class="routine-view">
    <main class="routine-view__main">
      <PageHeader eyebrow="Your private data" title="Activities" :count="entries.length">
        <p class="routine-view__sub">
          Press Start, do the activity, then press Stop. We save how long you spent. Entries are encrypted and are deleted after 100 days. Your goals stay saved.
        </p>
        <template #actions>
          <button type="button" :disabled="isRefreshing" class="routine-view__btn" @click="refreshFromRelay">
            <RefreshCw :class="{ spin: isRefreshing }" />
            <span>Refresh</span>
          </button>
          <button type="button" class="routine-view__btn routine-view__btn--primary" @click="showManager = !showManager">
            <Sparkles />
            <span>{{ showManager ? "Hide activities" : "Activities" }}</span>
          </button>
        </template>
      </PageHeader>

      <AppAlertBanner v-if="error" :message="error" />

      <div class="routine-view__daybar">
        <button type="button" class="routine-view__daybtn" aria-label="Previous day" @click="shiftDay(-1)">←</button>
        <div class="routine-view__daylabel">
          <p class="routine-view__daytitle">{{ dayLabel(selectedDay) }}</p>
          <p class="routine-view__daydate">{{ new Date(selectedDay).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) }}</p>
        </div>
        <button type="button" class="routine-view__daybtn" aria-label="Today" :disabled="isTodaySelected" @click="selectedDay = startOfRoutineDay(Date.now())">
          Today
        </button>
        <button type="button" class="routine-view__daybtn" aria-label="Next day" :disabled="isTodaySelected" @click="shiftDay(1)">→</button>
      </div>

      <div class="routine-view__search">
        <Search class="routine-view__search-icon" />
        <input v-model="searchQuery" type="text" placeholder="Search activities or notes…" class="routine-view__input" />
        <button v-if="searchQuery" type="button" class="routine-view__clear" aria-label="Clear search" @click="searchQuery = ''">
          <X />
        </button>
      </div>

      <div v-if="isLoading" class="routine-view__empty" role="status">
        <p class="routine-view__empty-eyebrow">Loading</p>
        <p>Loading your activities…</p>
      </div>

      <div v-else-if="!filteredTrackers.length" class="routine-view__empty">
        <p class="routine-view__empty-eyebrow">Nothing here yet</p>
        <h2>{{ searchQuery ? "No activities match your search" : "No activities are shown" }}</h2>
        <p>{{ searchQuery ? `No activity or note matches “${searchQuery}”.` : "Show an activity again, or add a new one." }}</p>
        <button type="button" class="routine-view__btn routine-view__btn--primary" @click="showManager = true">
          <Plus /><span>Choose activities</span>
        </button>
      </div>

      <div v-else class="routine-view__grid">
        <article v-for="tracker in filteredTrackers" :key="tracker.id" class="routine-card" :style="{ '--routine-delay': `${filteredTrackers.indexOf(tracker) * 45}ms` }">
          <div class="routine-card__top">
            <span class="routine-card__icon"><component :is="trackerIcon(tracker)" /></span>
            <div class="routine-card__ring" aria-hidden="true">
              <svg viewBox="0 0 36 36">
                <circle class="routine-card__ring-track" cx="18" cy="18" r="15.5" />
                <circle class="routine-card__ring-fill" cx="18" cy="18" r="15.5" :stroke-dashoffset="ringOffset(tracker)" />
              </svg>
              <span class="routine-card__ring-label">{{ Math.round(progress(tracker) * 100) }}%</span>
            </div>
          </div>
          <h2 class="routine-card__name">{{ tracker.name }}</h2>
          <p v-if="activeSession(tracker)" class="routine-card__live" role="status">
            <span class="routine-card__live-dot" aria-hidden="true" />
            <span class="routine-card__live-elapsed">{{ formatElapsed(sessionElapsedMs(tracker)) }}</span>
            <span class="routine-card__live-summary">{{ liveSummary(tracker, activeSession(tracker)) }}</span>
          </p>
          <p v-else class="routine-card__summary">{{ todaySummary(tracker) }}</p>
          <p class="routine-card__meta">
            <span v-if="streakLabel(tracker)">{{ streakLabel(tracker) }}</span>
            <span v-if="averageLabel(tracker)">{{ averageLabel(tracker) }}</span>
            <span>{{ TYPE_LABELS[tracker.type] || tracker.type }}</span>
          </p>
          <button
            type="button"
            class="routine-card__goal"
            :aria-label="`Set daily goal for ${tracker.name}`"
            @click="openTrackerForm(tracker)"
          >
            <span class="routine-card__goal-dot" aria-hidden="true" />
            <span>{{ goalLabel(tracker) }}</span>
            <Pencil class="routine-card__goal-icon" aria-hidden="true" />
          </button>

          <div class="routine-chart" role="img" :aria-label="`${tracker.name} — amount per week for the last 100 days`">
            <div class="routine-chart__plot">
              <span
                v-for="(bucket, index) in weeklyChart(tracker)"
                :key="bucket.startDay"
                :class="[
                  'routine-chart__bar',
                  {
                    'routine-chart__bar--met': bucket.metGoal,
                    'routine-chart__bar--empty': !bucket.hasData,
                    'routine-chart__bar--current': bucket.isCurrentWeek,
                  },
                ]"
                :style="{ height: `${weekHeight(bucket)}%`, '--routine-bar-delay': `${index * 18}ms` }"
                :title="weekTitle(tracker, bucket)"
              />
              <span v-if="tracker.goal" class="routine-chart__goalline" aria-hidden="true" />
            </div>
            <div class="routine-chart__axis" aria-hidden="true">
              <span>100 days ago</span>
              <span>Today</span>
            </div>
          </div>

          <div class="routine-card__actions">
            <template v-if="tracker.timed">
              <button
                v-if="!activeSession(tracker)"
                type="button"
                class="routine-view__btn routine-view__btn--primary routine-card__log"
                @click="startSession(tracker)"
              >
                <Play />
                <span>Start timer</span>
              </button>
              <template v-else>
                <button
                  type="button"
                  class="routine-view__btn routine-view__btn--stop routine-card__log"
                  :disabled="finishingTrackerId === tracker.id"
                  @click="stopSession(tracker)"
                >
                  <Square />
                  <span>{{ finishingTrackerId === tracker.id ? "Saving…" : "Stop timer" }}</span>
                </button>
                <button type="button" class="routine-view__btn routine-card__discard" @click="discardSession(tracker)">
                  <X />
                  <span>Cancel</span>
                </button>
              </template>
            </template>
            <template v-else>
              <button
                v-if="tracker.type === 'count' || tracker.type === 'boolean'"
                type="button"
                class="routine-view__btn routine-view__btn--primary routine-card__log"
                :disabled="busyTracker === tracker.id"
                @click="quickLog(tracker)"
              >
                <Plus />
                <span>{{ tracker.type === 'boolean' ? 'Mark as done' : 'Add 1' }}</span>
              </button>
            </template>
            <button type="button" class="routine-view__btn routine-card__more" :disabled="busyTracker === tracker.id" @click="openDraft(tracker)">
              <Clock />
              <span>{{ tracker.timed ? "Add without timer" : tracker.type === 'text' ? 'Add a note' : tracker.type === 'scale' ? 'Add a score' : tracker.type === 'window' ? 'Add start and end times' : 'Add' }}</span>
            </button>
          </div>

          <ul v-if="entriesForDay(entries, tracker.id, selectedDay).length" class="routine-card__entries">
            <li v-for="entry in entriesForDay(entries, tracker.id, selectedDay)" :key="entry.id" class="routine-card__entry">
              <span class="routine-card__entry-main">
                <span class="routine-card__entry-value">{{ entryTitle(entry) }}</span>
                <span v-if="entry.note && tracker.type !== 'text'" class="routine-card__entry-note">{{ entry.note }}</span>
              </span>
              <span class="routine-card__entry-time">{{ entryTime(entry) }}</span>
              <button type="button" class="routine-view__icon-btn routine-view__icon-btn--danger" aria-label="Delete this entry" @click="pendingDeleteEntry = entry">
                <Trash2 />
              </button>
            </li>
          </ul>
        </article>
      </div>

      <section v-if="visible.length" class="routine-insights" aria-label="Chart for the last 100 days">
        <div class="routine-insights__head">
          <div>
            <p class="routine-insights__eyebrow">Last 100 days</p>
            <h2 class="routine-insights__title">All activities compared with your goals</h2>
          </div>
          <p class="routine-insights__hint">Tap a name to show or hide that activity.</p>
        </div>

        <div class="routine-insights__chips" role="group" aria-label="Activities in the chart">
          <button
            v-for="(tracker, index) in visible"
            :key="tracker.id"
            type="button"
            :class="['routine-insights__chip', { 'routine-insights__chip--off': chartHiddenIds.has(tracker.id) }]"
            :aria-pressed="!chartHiddenIds.has(tracker.id)"
            @click="toggleChartTracker(tracker.id)"
          >
            <span class="routine-insights__chip-dot" :style="{ background: chartColor(index) }" aria-hidden="true" />
            <span>{{ tracker.name }}</span>
          </button>
        </div>

        <div v-if="chartSeries.length" class="routine-insights__chart" role="img" aria-label="Each week compared with your daily goal, for the last 100 days">
          <div class="routine-insights__plot">
            <span
              v-if="chartSeries.some((s) => s.goal > 0)"
              class="routine-insights__goalline"
              :style="{ bottom: goalLineBottom }"
              aria-hidden="true"
            />
            <span class="routine-insights__goal-label" aria-hidden="true">Your daily goal</span>
            <template v-for="series in chartSeries" :key="series.tracker.id">
              <span
                v-for="(bucket, index) in series.buckets"
                :key="`${series.tracker.id}-${bucket.startDay}`"
                class="routine-insights__mbar"
                :class="{
                  'routine-insights__mbar--current': bucket.isCurrentWeek,
                  'routine-insights__mbar--empty': !bucket.hasData,
                }"
                :style="{
                  left: `${(index / 15) * 100}%`,
                  height: bucket.percent != null ? barBottom(bucket.percent) : '0%',
                  '--routine-mcolor': chartColor(visible.indexOf(series.tracker)),
                  '--routine-bar-delay': `${index * 22}ms`,
                }"
                :title="`${series.tracker.name} — ${bigWeekTitle(series.tracker, bucket)}${bucket.percent != null ? ` · ${bucket.percent}% of your daily goal` : ''}`"
              />
            </template>
          </div>
          <div class="routine-insights__months" aria-hidden="true">
            <span
              v-for="tick in monthTicks(chartSeries[0]?.buckets || [])"
              :key="`${tick.index}-${tick.label}`"
              class="routine-insights__month"
              :style="{ left: `${(tick.index / 14) * 100}%` }"
            >{{ tick.label }}</span>
          </div>
          <div class="routine-insights__axis" aria-hidden="true">
            <span>100 days ago</span>
            <span>Today</span>
          </div>
        </div>
        <p v-else class="routine-insights__note">You have hidden every activity. Tap a name above to show one again.</p>

        <ul v-if="chartSeries.length" class="routine-insights__legend">
          <li v-for="(series, index) in chartSeries" :key="series.tracker.id">
            <span class="routine-insights__legend-dot" :style="{ background: chartColor(visible.indexOf(series.tracker)) }" aria-hidden="true" />
            <span class="routine-insights__legend-name">{{ series.tracker.name }}</span>
            <span class="routine-insights__legend-meta">
              <template v-if="series.rawBest">Best week: {{ series.rawBest }}{{ series.tracker.unit ? ` ${series.tracker.unit}` : "" }} a day</template>
              <template v-else>Nothing saved yet</template>
            </span>
          </li>
        </ul>

        <p class="routine-insights__note">
          Each bar shows one week. Its height shows your average for that week compared with your daily goal. The dashed line is your goal. If an activity has no goal, we compare it with its best week. Old weeks disappear after 100 days. Your goals stay saved.
        </p>
      </section>

      <p class="routine-view__hint">
        Saved entries stay for 100 days, then they are deleted. Goals stay saved for longer. Tap Activities to rename an activity, hide it, set its goal, or add a new one.
      </p>

      <section v-if="showManager" class="routine-manager">
        <div class="routine-manager__head">
          <h2>Your activities</h2>
          <button type="button" class="routine-view__btn routine-view__btn--primary" @click="openTrackerForm()">
            <Plus /><span>New activity</span>
          </button>
        </div>
        <ul class="routine-manager__list">
          <li v-for="tracker in allTrackers" :key="tracker.id" class="routine-manager__row">
            <span class="routine-manager__icon"><component :is="trackerIcon(tracker)" /></span>
            <span class="routine-manager__main">
              <span class="routine-manager__name">{{ tracker.name }}</span>
              <span class="routine-manager__meta">{{ TYPE_LABELS[tracker.type] || tracker.type }}<template v-if="tracker.goal"> · daily goal {{ tracker.goal }}{{ tracker.unit ? ` ${tracker.unit}` : "" }}</template><template v-if="tracker.hidden"> · hidden</template></span>
            </span>
            <span class="routine-manager__actions">
              <button type="button" class="routine-view__icon-btn" :aria-label="tracker.hidden ? 'Show this activity' : 'Hide this activity'" @click="toggleHidden(tracker)">
                <EyeOff v-if="!tracker.hidden" /><Eye v-else />
              </button>
              <button type="button" class="routine-view__icon-btn" aria-label="Edit this activity and its goal" @click="openTrackerForm(tracker)">
                <Pencil />
              </button>
              <button v-if="!tracker.preset" type="button" class="routine-view__icon-btn routine-view__icon-btn--danger" aria-label="Delete this activity" @click="pendingDeleteTracker = tracker">
                <Trash2 />
              </button>
            </span>
          </li>
        </ul>
      </section>
    </main>

    <div v-if="draftOpen && draftTracker" class="routine-sheet" role="dialog" aria-modal="true" :aria-label="`Add ${draftTracker.name}`">
      <div class="routine-sheet__panel">
        <div class="routine-sheet__head">
          <h2>Add {{ draftTracker.name.toLowerCase() }}</h2>
          <button type="button" class="routine-view__icon-btn" aria-label="Close" @click="closeDraft"><X /></button>
        </div>

        <template v-if="draftTracker.type === 'window'">
          <label class="routine-sheet__field"><span>Start time</span><input v-model="draftStart" type="datetime-local" class="routine-sheet__input" /></label>
          <label class="routine-sheet__field"><span>End time</span><input v-model="draftEnd" type="datetime-local" class="routine-sheet__input" /></label>
        </template>
        <template v-else-if="draftTracker.type === 'scale'">
          <div class="routine-sheet__scale" role="radiogroup" aria-label="Choose a score">
            <button v-for="n in 5" :key="n" type="button" :class="['routine-sheet__score', { 'routine-sheet__score--on': Number(draftValue) === n }]" :aria-pressed="Number(draftValue) === n" @click="draftValue = String(n)">{{ n }}</button>
          </div>
        </template>
        <template v-else-if="draftTracker.type === 'text'">
          <label class="routine-sheet__field"><span>What did you eat or drink?</span><textarea v-model="draftNote" rows="3" class="routine-sheet__input routine-sheet__textarea" placeholder="For example: oatmeal, toast and tea" /></label>
        </template>
        <template v-else-if="draftTracker.type !== 'boolean'">
          <label class="routine-sheet__field">
            <span>{{ draftTracker.type === 'duration' ? 'How many minutes?' : 'How many?' }}</span>
            <input v-model="draftValue" type="number" min="0" step="any" inputmode="decimal" class="routine-sheet__input" :placeholder="draftTracker.type === 'duration' ? '10' : '1'" />
          </label>
        </template>

        <label v-if="draftTracker.type !== 'text'" class="routine-sheet__field">
          <span>Note <em>(you can leave this empty)</em></span>
          <input v-model="draftNote" type="text" maxlength="500" class="routine-sheet__input" placeholder="Write a short note (optional)" />
        </label>

        <AppAlertBanner v-if="draftError" :message="draftError" />
        <div class="routine-sheet__foot">
          <button type="button" class="routine-view__btn" @click="closeDraft">Cancel</button>
          <button type="button" class="routine-view__btn routine-view__btn--primary" @click="submitDraft">Save</button>
        </div>
      </div>
    </div>

    <div v-if="trackerFormOpen" class="routine-sheet" role="dialog" aria-modal="true" aria-label="Activity settings">
      <div class="routine-sheet__panel">
        <div class="routine-sheet__head">
          <h2>{{ editingTracker ? "Activity and daily goal" : "New activity" }}</h2>
          <button type="button" class="routine-view__icon-btn" aria-label="Close" @click="trackerFormOpen = false"><X /></button>
        </div>
        <label class="routine-sheet__field"><span>Name of the activity</span><input v-model="trackerForm.name" type="text" maxlength="60" class="routine-sheet__input" placeholder="For example: Vitamin D" /></label>
        <label v-if="!editingTracker" class="routine-sheet__field">
          <span>What will you count?</span>
          <select v-model="trackerForm.type" class="routine-sheet__input">
            <option value="count">Count (for example, glasses of water)</option>
            <option value="duration">Minutes (for example, time spent walking)</option>
            <option value="scale">Score from 1 to 5</option>
            <option value="boolean">Done or not done</option>
            <option value="window">Start and end time</option>
            <option value="text">Note only (no number)</option>
          </select>
        </label>
        <label class="routine-sheet__field"><span>Unit <em>(optional)</em></span><input v-model="trackerForm.unit" type="text" maxlength="16" class="routine-sheet__input" placeholder="For example: glasses, minutes, km" /></label>
        <label class="routine-sheet__field"><span>Your daily goal <em>(optional)</em></span><input v-model="trackerForm.goal" type="number" min="0" step="any" inputmode="decimal" class="routine-sheet__input" placeholder="8" /></label>
        <p class="routine-sheet__note">Your goal is saved privately and stays saved. You only need to set it once. Entries you save each day are deleted after 100 days.</p>
        <AppAlertBanner v-if="trackerFormError" :message="trackerFormError" />
        <div class="routine-sheet__foot">
          <button type="button" class="routine-view__btn" @click="trackerFormOpen = false">Cancel</button>
          <button type="button" class="routine-view__btn routine-view__btn--primary" @click="submitTrackerForm">Save activity</button>
        </div>
      </div>
    </div>

    <div v-if="finishPrompt" class="routine-sheet" role="dialog" aria-modal="true" :aria-label="finishPrompt.tracker.prompt">
      <div class="routine-sheet__panel">
        <p class="routine-sheet__question">{{ finishPrompt.tracker.prompt }}</p>
        <p class="routine-sheet__elapsed">{{ formatElapsed(finishPrompt.endAt - finishPrompt.startAt) }} saved</p>
        <label class="routine-sheet__field">
          <span>What did you eat or drink?</span>
          <textarea v-model="finishNote" rows="3" maxlength="500" class="routine-sheet__input routine-sheet__textarea" placeholder="For example: eggs, toast and tea" />
        </label>
        <div class="routine-sheet__foot">
          <button type="button" class="routine-view__btn" :disabled="finishingTrackerId === finishPrompt.tracker.id" @click="finishPrompt = null; finishNote = ''">Keep the timer running</button>
          <button type="button" class="routine-view__btn routine-view__btn--primary" :disabled="finishingTrackerId === finishPrompt.tracker.id" @click="confirmFinishPrompt">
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
.routine-view {
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: routine-fade 260ms var(--app-ease-standard) both;
}

.routine-view__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
}

.routine-view__sub {
  max-width: 56ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.6;
  color: var(--app-muted);
}

.routine-view__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 32px;
  padding-inline: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-mono);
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

.routine-view__btn svg { width: 13px; height: 13px; }
.routine-view__btn:active { transform: translateY(1px); }
.routine-view__btn:disabled { opacity: 0.5; cursor: default; }

.routine-view__btn--primary {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}

.routine-view__btn--stop {
  border-color: var(--app-danger);
  background: var(--app-danger);
  color: var(--app-text);
}

.routine-view__daybar {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding: var(--app-space-3) var(--app-space-4);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: routine-rise 360ms var(--app-ease-emphasized) both;
}

.routine-view__daybtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--app-touch-h);
  height: var(--app-touch-h);
  padding-inline: 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard);
}

.routine-view__daybtn:disabled { opacity: 0.45; cursor: default; }
.routine-view__daylabel { flex: 1; min-width: 0; text-align: center; }
.routine-view__daytitle { margin: 0; font-size: var(--app-text-heading); font-weight: 600; color: var(--app-text); }
.routine-view__daydate { margin: 2px 0 0; font-size: var(--app-text-meta); color: var(--app-muted); }

.routine-view__search { position: relative; }
.routine-view__search-icon {
  position: absolute; top: 50%; left: 14px; width: 14px; height: 14px;
  transform: translateY(-50%); color: var(--app-muted-2); pointer-events: none;
}
.routine-view__input {
  width: 100%; height: 40px; padding: 0 42px 0 38px;
  border: 1px solid var(--app-border); border-radius: var(--app-radius-md);
  background: transparent; font: inherit; font-size: var(--app-text-body); color: var(--app-text);
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), box-shadow var(--app-dur-fast) var(--app-ease-standard);
}
.routine-view__input::placeholder { color: var(--app-muted-2); }
.routine-view__input:focus-visible { outline: 2px solid transparent; border-color: var(--app-border-strong); box-shadow: var(--app-focus-ring); }
.routine-view__clear {
  position: absolute; top: 50%; right: 6px; display: flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; transform: translateY(-50%); border: 0; border-radius: var(--app-radius-sm);
  background: transparent; color: var(--app-muted-2); cursor: pointer;
}
.routine-view__clear svg { width: 13px; height: 13px; }

.routine-view__empty {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--app-space-3);
  padding: var(--app-space-8) var(--app-space-5); border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md); background: var(--app-surface); text-align: center;
  animation: routine-rise 420ms var(--app-ease-emphasized) both;
}
.routine-view__empty-eyebrow {
  margin: 0; font-family: var(--font-mono); font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label); text-transform: uppercase; color: var(--app-muted-2);
}
.routine-view__empty p { margin: 0; font-size: var(--app-text-meta); line-height: 1.6; color: var(--app-muted); }
.routine-view__empty h2 { margin: 0; font-size: var(--app-text-heading); font-weight: 600; color: var(--app-text); }

.routine-view__grid {
  display: grid; grid-template-columns: 1fr; gap: var(--app-space-4);
}
@media (min-width: 40rem) { .routine-view__grid { grid-template-columns: repeat(2, 1fr); } }
@media (min-width: 64rem) { .routine-view__grid { grid-template-columns: repeat(3, 1fr); } }

.routine-card {
  display: flex; flex-direction: column; gap: 8px;
  padding: var(--app-space-4); border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md); background: var(--app-surface);
  animation: routine-rise 420ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--routine-delay, 0ms);
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), transform var(--app-dur-fast) var(--app-ease-standard);
}

.routine-card__top { display: flex; align-items: flex-start; justify-content: space-between; }
.routine-card__icon {
  display: inline-flex; align-items: center; justify-content: center;
  width: 44px; height: 44px; border: 1px solid var(--app-border); border-radius: 50%;
  color: var(--app-text); background: var(--app-surface-soft);
}
.routine-card__icon svg { width: 20px; height: 20px; }

.routine-card__ring { position: relative; width: 44px; height: 44px; flex-shrink: 0; }
.routine-card__ring svg { width: 44px; height: 44px; transform: rotate(-90deg); }
.routine-card__ring-track { fill: none; stroke: var(--app-border); stroke-width: 3; }
.routine-card__ring-fill {
  fill: none; stroke: var(--app-success); stroke-width: 3; stroke-linecap: round;
  stroke-dasharray: 97.4;
  transition: stroke-dashoffset 420ms var(--app-ease-emphasized);
}
.routine-card__ring-label {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  font-family: var(--font-mono); font-size: 8.5px; color: var(--app-muted);
}

.routine-card__name { margin: 0; font-size: var(--app-text-heading); font-weight: 600; color: var(--app-text); }
.routine-card__summary { margin: 0; font-size: var(--app-text-body); color: var(--app-text-soft); overflow-wrap: anywhere; }
.routine-card__live { display: flex; align-items: center; gap: 8px; margin: 0; flex-wrap: wrap; }
.routine-card__live-dot {
  width: 9px; height: 9px; border-radius: 50%; background: var(--app-danger); flex-shrink: 0;
  animation: routine-live-pulse 1.1s var(--app-ease-standard) infinite;
}
.routine-card__live-elapsed { font-family: var(--font-mono); font-size: 16px; font-weight: 600; color: var(--app-text); font-variant-numeric: tabular-nums; }
.routine-card__live-summary { font-size: var(--app-text-meta); color: var(--app-muted); }
.routine-card__meta { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; font-family: var(--font-mono); font-size: 9.5px; letter-spacing: 0.02em; color: var(--app-muted-2); text-transform: uppercase; }

.routine-card__goal {
  display: inline-flex; align-items: center; gap: 7px; align-self: flex-start;
  min-height: 28px; padding: 4px 10px;
  border: 1px dashed var(--app-border-strong); border-radius: 999px;
  background: transparent; font-family: var(--font-mono); font-size: 9.5px;
  letter-spacing: 0.02em; text-transform: uppercase; color: var(--app-text-soft);
  cursor: pointer;
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard), background-color var(--app-dur-fast) var(--app-ease-standard), transform var(--app-dur-fast) var(--app-ease-standard);
}
.routine-card__goal:active { transform: translateY(1px); }
.routine-card__goal-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--app-success); flex-shrink: 0; }
.routine-card__goal-icon { width: 11px; height: 11px; color: var(--app-muted-2); }

.routine-chart { display: flex; flex-direction: column; gap: 4px; padding-top: 2px; }
.routine-chart__plot {
  position: relative; display: flex; align-items: flex-end; gap: 3px;
  height: 56px; padding: 4px 2px 0; border-bottom: 1px solid var(--app-border);
}
.routine-chart__bar {
  flex: 1; min-width: 0; min-height: 3px; border-radius: 2px 2px 0 0;
  background: color-mix(in oklab, var(--app-success) 55%, transparent);
  transform-origin: bottom;
  animation: routine-bar-grow 520ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--routine-bar-delay, 0ms);
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}
.routine-chart__bar--met { background: var(--app-success); }
.routine-chart__bar--empty { background: transparent; min-height: 3px; }
.routine-chart__bar--current { outline: 1px dashed var(--app-border-strong); outline-offset: -1px; }
.routine-chart__goalline {
  position: absolute; left: 0; right: 0; top: 4px; height: 0;
  border-top: 1px dashed color-mix(in oklab, var(--app-text) 45%, transparent);
  pointer-events: none;
}
.routine-chart__axis {
  display: flex; justify-content: space-between;
  font-family: var(--font-mono); font-size: 8.5px; letter-spacing: 0.04em;
  text-transform: uppercase; color: var(--app-muted-2);
}

.routine-card__actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: auto; padding-top: 4px; }
.routine-card__log { flex: 1; }
.routine-card__more { flex: 1; }

.routine-card__entries { list-style: none; margin: 4px 0 0; padding: 8px 0 0; border-top: 1px solid var(--app-border); display: flex; flex-direction: column; gap: 2px; }
.routine-card__entry { display: flex; align-items: center; gap: 8px; padding: 4px 0; animation: routine-rise 280ms var(--app-ease-standard) both; }
.routine-card__entry-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.routine-card__entry-value { font-size: var(--app-text-meta); color: var(--app-text); overflow-wrap: anywhere; }
.routine-card__entry-note { font-size: 11px; color: var(--app-muted); overflow-wrap: anywhere; }
.routine-card__entry-time { font-family: var(--font-mono); font-size: 9.5px; color: var(--app-muted-2); font-variant-numeric: tabular-nums; white-space: nowrap; }

.routine-view__icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; border: 0; border-radius: 4px; background: transparent;
  color: var(--app-muted-2); cursor: pointer; flex-shrink: 0;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard);
}
.routine-view__icon-btn svg { width: 13px; height: 13px; }
.routine-view__icon-btn--danger { color: color-mix(in oklab, var(--app-danger) 70%, var(--app-muted)); }

.routine-view__hint { margin: 0; font-size: var(--app-text-meta); line-height: 1.6; color: var(--app-muted-2); max-width: 62ch; }

.routine-insights {
  display: flex; flex-direction: column; gap: var(--app-space-4);
  padding: var(--app-space-5); border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md); background: var(--app-surface);
  animation: routine-rise 420ms var(--app-ease-emphasized) both;
}
.routine-insights__head { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--app-space-4); flex-wrap: wrap; }
.routine-insights__eyebrow {
  margin: 0 0 4px; font-family: var(--font-mono); font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label); text-transform: uppercase; color: var(--app-muted-2);
}
.routine-insights__title { margin: 0; font-size: var(--app-text-heading); font-weight: 600; color: var(--app-text); }
.routine-insights__picker { display: flex; flex-direction: column; gap: 6px; font-family: var(--font-mono); font-size: 10px; letter-spacing: var(--app-tracking-label); text-transform: uppercase; color: var(--app-muted); }
.routine-insights__hint { margin: 0; font-size: var(--app-text-meta); color: var(--app-muted); }

.routine-insights__chips { display: flex; flex-wrap: wrap; gap: 6px; }
.routine-insights__chip {
  display: inline-flex; align-items: center; gap: 6px;
  min-height: 28px; padding: 4px 10px;
  border: 1px solid var(--app-border); border-radius: 999px;
  background: transparent; font-family: var(--font-mono); font-size: 9.5px;
  letter-spacing: 0.02em; text-transform: uppercase; color: var(--app-text);
  cursor: pointer;
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard), opacity var(--app-dur-fast) var(--app-ease-standard), transform var(--app-dur-fast) var(--app-ease-standard);
}
.routine-insights__chip:active { transform: translateY(1px); }
.routine-insights__chip--off { color: var(--app-muted-2); border-color: var(--app-border); opacity: 0.55; }
.routine-insights__chip-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }

.routine-insights__chart { display: flex; flex-direction: column; gap: 6px; }
.routine-insights__plot {
  position: relative;
  height: 190px; padding: 14px 4px 0; border-bottom: 1px solid var(--app-border);
}
.routine-insights__mbar {
  position: absolute; bottom: 0; width: 4px; max-width: 5px;
  border-radius: 2px 2px 0 0;
  background: var(--routine-mcolor, var(--app-success));
  opacity: 0.88;
  transform-origin: bottom;
  animation: routine-bar-grow 560ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--routine-bar-delay, 0ms);
  transition: height var(--app-dur-slow) var(--app-ease-emphasized), transform var(--app-dur-fast) var(--app-ease-standard);
}
.routine-insights__mbar--empty { background: transparent; min-height: 0; }
.routine-insights__mbar--current { outline: 1px dashed var(--app-border-strong); outline-offset: -1px; }
.routine-insights__goalline {
  position: absolute; left: 0; right: 0; height: 0;
  border-top: 1px dashed color-mix(in oklab, var(--app-text) 55%, transparent);
  pointer-events: none;
}
.routine-insights__goal-label {
  position: absolute; right: 0; transform: translateY(-130%);
  font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.04em; text-transform: uppercase;
  color: var(--app-muted); pointer-events: none;
}
.routine-insights__months { position: relative; height: 14px; }
.routine-insights__month {
  position: absolute; transform: translateX(-50%); white-space: nowrap;
  font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.04em;
  text-transform: uppercase; color: var(--app-muted-2);
}
.routine-insights__axis {
  display: flex; justify-content: space-between;
  font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.04em;
  text-transform: uppercase; color: var(--app-muted-2);
}

.routine-insights__legend {
  list-style: none; margin: 0; padding: var(--app-space-3) 0 0; border-top: 1px solid var(--app-border);
  display: flex; flex-direction: column; gap: 6px;
}
.routine-insights__legend li { display: flex; align-items: baseline; gap: 8px; font-size: var(--app-text-meta); }
.routine-insights__legend-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; align-self: center; }
.routine-insights__legend-name { color: var(--app-text); font-weight: 500; }
.routine-insights__legend-meta { color: var(--app-muted); font-variant-numeric: tabular-nums; }
.routine-insights__note { margin: 0; font-size: var(--app-text-meta); line-height: 1.6; color: var(--app-muted); max-width: 62ch; }

.routine-manager {
  border: 1px solid var(--app-border); border-radius: var(--app-radius-md); background: var(--app-surface);
  padding: var(--app-space-4); animation: routine-rise 320ms var(--app-ease-emphasized) both;
}
.routine-manager__head { display: flex; align-items: center; justify-content: space-between; gap: var(--app-space-3); margin-bottom: var(--app-space-3); }
.routine-manager__head h2 { margin: 0; font-size: var(--app-text-heading); font-weight: 600; color: var(--app-text); }
.routine-manager__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.routine-manager__row { display: flex; align-items: center; gap: 10px; padding: 10px 0; }
.routine-manager__row + .routine-manager__row { border-top: 1px solid var(--app-border); }
.routine-manager__icon { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 1px solid var(--app-border); border-radius: 50%; color: var(--app-muted); flex-shrink: 0; }
.routine-manager__icon svg { width: 15px; height: 15px; }
.routine-manager__main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.routine-manager__name { font-size: var(--app-text-body); font-weight: 500; color: var(--app-text); }
.routine-manager__meta { font-size: 11px; color: var(--app-muted); }
.routine-manager__actions { display: flex; gap: 2px; }

.routine-sheet {
  position: fixed; inset: 0; z-index: 40; display: flex; align-items: flex-end; justify-content: center;
  background: color-mix(in oklab, var(--app-bg) 70%, transparent); padding: var(--app-space-3);
  animation: routine-fade 200ms var(--app-ease-standard) both;
}
.routine-sheet__panel {
  width: 100%; max-width: 30rem; display: flex; flex-direction: column; gap: var(--app-space-3);
  padding: var(--app-space-5); border: 1px solid var(--app-border); border-radius: var(--app-radius-lg);
  background: var(--app-surface); color: var(--app-text);
  animation: routine-sheet-in 320ms var(--app-ease-spring) both;
}
@media (min-width: 40rem) { .routine-sheet { align-items: center; } }
.routine-sheet__head { display: flex; align-items: center; justify-content: space-between; }
.routine-sheet__head h2 { margin: 0; font-size: var(--app-text-heading); font-weight: 600; }
.routine-sheet__field { display: flex; flex-direction: column; gap: 6px; font-family: var(--font-mono); font-size: 10px; letter-spacing: var(--app-tracking-label); text-transform: uppercase; color: var(--app-muted); }
.routine-sheet__field em { font-style: normal; color: var(--app-muted-2); }
.routine-sheet__input {
  height: 40px; padding: 0 12px; border: 1px solid var(--app-border); border-radius: var(--app-radius-md);
  background: transparent; font: inherit; font-size: var(--app-text-body); color: var(--app-text); text-transform: none; letter-spacing: normal;
}
.routine-sheet__textarea { height: auto; padding-block: 10px; resize: vertical; }
.routine-sheet__input:focus-visible { outline: 2px solid transparent; border-color: var(--app-border-strong); box-shadow: var(--app-focus-ring); }
.routine-sheet__note { margin: 0; font-size: var(--app-text-meta); line-height: 1.6; color: var(--app-muted); }
.routine-sheet__scale { display: flex; gap: 8px; }
.routine-sheet__score {
  flex: 1; height: var(--app-touch-h); border: 1px solid var(--app-border); border-radius: var(--app-radius-md);
  background: transparent; font-family: var(--font-mono); font-size: 14px; color: var(--app-muted); cursor: pointer;
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), background-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard), transform var(--app-dur-fast) var(--app-ease-standard);
}
.routine-sheet__score--on { border-color: var(--app-success); background: var(--app-success-soft); color: var(--app-text); transform: translateY(-1px); }
.routine-sheet__foot { display: flex; gap: 8px; justify-content: flex-end; }
.routine-sheet__question { margin: 0; font-size: var(--app-text-heading); font-weight: 600; color: var(--app-text); }
.routine-sheet__elapsed { margin: -4px 0 0; font-family: var(--font-mono); font-size: var(--app-text-meta); color: var(--app-muted); font-variant-numeric: tabular-nums; }

.spin { animation: spin 1s linear infinite; }

@keyframes routine-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes routine-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
@keyframes routine-sheet-in { from { opacity: 0; transform: translateY(16px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes routine-bar-grow { from { transform: scaleY(0.2); opacity: 0.4; } to { transform: scaleY(1); opacity: 1; } }
@keyframes routine-live-pulse { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.35); opacity: 0.55; } }

@media (hover: hover) {
  .routine-view__btn:hover { border-color: var(--app-border-strong); color: var(--app-text); }
  .routine-view__btn--primary:hover { border-color: var(--app-text); background: color-mix(in oklab, var(--app-text) 86%, transparent); color: var(--app-bg); }
  .routine-view__btn--stop:hover { border-color: var(--app-danger); background: color-mix(in oklab, var(--app-danger) 86%, transparent); color: var(--app-text); }
  .routine-view__daybtn:hover:not(:disabled) { border-color: var(--app-border-strong); color: var(--app-text); }
  .routine-card:hover { border-color: var(--app-border-strong); }
  .routine-chart__bar:hover, .routine-insights__mbar:hover { transform: translateY(-1px); }
  .routine-insights__chip:hover { border-color: var(--app-border-strong); }
  .routine-card__goal:hover { border-color: var(--app-success); color: var(--app-text); background: var(--app-success-soft); }
  .routine-view__icon-btn:hover { background: var(--app-surface-soft); color: var(--app-text); }
  .routine-view__icon-btn--danger:hover { background: var(--app-danger-soft); color: var(--app-danger); }
  .routine-view__clear:hover { background: var(--app-surface-soft); color: var(--app-text); }
  .routine-sheet__score:hover { border-color: var(--app-border-strong); color: var(--app-text); }
}

@media (pointer: coarse) {
  .routine-view__btn, .routine-view__clear, .routine-view__daybtn { min-height: var(--app-touch-h); }
  .routine-view__icon-btn { width: var(--app-touch-h); height: var(--app-touch-h); }
}

@media (prefers-reduced-motion: reduce) {
  .routine-view, .routine-view__empty, .routine-card, .routine-card__entry,
  .routine-chart__bar, .routine-insights__mbar, .routine-insights, .routine-sheet, .routine-sheet__panel, .routine-manager, .routine-view__daybar, .routine-card__live-dot {
    animation: none;
  }
  .routine-view__btn, .routine-card, .routine-chart__bar, .routine-view__icon-btn,
  .routine-card__ring-fill, .routine-card__goal, .routine-sheet__score, .routine-view__input {
    transition: none;
  }
}
</style>
