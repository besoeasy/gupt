<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import {
  Activity,
  Bath,
  Briefcase,
  ChevronLeft,
  ChevronRight,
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
import {
  splitRoutineItems,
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
  routineStreak,
  routineAverage,
  routineWeeklyChart,
  routineMonthTicks,
  routineWeekTitle,
  routineWeekHeight,
  startOfRoutineDay,
  toRoutineDateTimeLocalValue,
  formatRoutineValue,
  routineSearchText,
} from "@/lib/routine";

const ACTIVE_SESSIONS_KEY = "gupt-active-sessions";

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

const isLoading = ref(true);
const isRefreshing = ref(false);
const items = ref([]);
const error = ref("");
const searchQuery = ref("");
const searchOpen = ref(false);
const selectedDay = ref(startOfRoutineDay(Date.now()));
const busyTracker = ref("");
const pendingDeleteEntry = ref(null);
const pendingDeleteTracker = ref(null);

const expandedTrackerId = ref("");
const trendTrackerId = ref("");

const draftOpen = ref(false);
const draftTracker = ref(null);
const draftValue = ref("");
const draftNote = ref("");
const draftStart = ref("");
const draftEnd = ref("");
const draftError = ref("");

// Timed sessions: Start is local-only (persisted across reloads); Stop publishes one entry.
const activeSessions = ref(loadPersistedSessions());
const sessionTick = ref(0);
const finishingTrackerId = ref("");
const finishPrompt = ref(null);
const finishNote = ref("");
let sessionTimer = null;

const trackerFormOpen = ref(false);
const editingTracker = ref(null);
const trackerForm = ref({ name: "", type: "count", unit: "", goal: "" });
const trackerFormError = ref("");

const splitItems = computed(() => splitRoutineItems(items.value));
const entries = computed(() => splitItems.value.entries);
const allTrackers = computed(() => routineTrackers(splitItems.value.trackers));
const visible = computed(() => visibleTrackers(splitItems.value.trackers));

const isTodaySelected = computed(
  () => selectedDay.value === startOfRoutineDay(Date.now()),
);

const showSearchToggle = computed(() => visible.value.length > 5);
const showSearchBar = computed(
  () => searchOpen.value || Boolean(searchQuery.value.trim()) || visible.value.length > 8,
);

const filteredTrackers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return visible.value;
  return visible.value.filter((t) => routineSearchText(t, entries.value).includes(q));
});

const selectedTrendTracker = computed(() => {
  const list = visible.value;
  if (!list.length) return null;
  return list.find((t) => t.id === trendTrackerId.value) || list[0];
});

const trendData = computed(() => {
  const tracker = selectedTrendTracker.value;
  if (!tracker) return null;
  const buckets = routineWeeklyChart(entries.value, tracker, { weeks: 15 });
  const goal = Number(tracker.goal) || 0;
  const best = Math.max(goal, ...buckets.map((b) => b.average), 0);
  const goalBottomPct = goal > 0 && best > 0 ? Math.round((goal / best) * 100) : null;
  const rawBest = Math.max(...buckets.map((b) => b.average), 0);
  const avg = routineAverage(entries.value, tracker.id);
  const streak = routineStreak(entries.value, tracker.id);
  const monthTicks = routineMonthTicks(buckets);
  return { tracker, buckets, goal, best, goalBottomPct, rawBest, avg, streak, monthTicks };
});

function loadPersistedSessions() {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(ACTIVE_SESSIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const valid = {};
    for (const [id, session] of Object.entries(parsed)) {
      if (session && Number.isFinite(Number(session.startAt)) && Number(session.startAt) > 0) {
        valid[id] = { trackerId: id, startAt: Number(session.startAt) };
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function persistSessions(next) {
  if (typeof localStorage === "undefined") return;
  try {
    if (Object.keys(next).length) {
      localStorage.setItem(ACTIVE_SESSIONS_KEY, JSON.stringify(next));
    } else {
      localStorage.removeItem(ACTIVE_SESSIONS_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

function ensureSessionTimer() {
  if (Object.keys(activeSessions.value).length && !sessionTimer) {
    sessionTimer = setInterval(() => {
      sessionTick.value++;
    }, 1000);
  } else if (!Object.keys(activeSessions.value).length && sessionTimer) {
    clearInterval(sessionTimer);
    sessionTimer = null;
  }
}

function trackerIcon(tracker) {
  return PRESET_ICONS[tracker?.id] || Activity;
}

function dayLabel(dayMs) {
  const today = startOfRoutineDay(Date.now());
  if (dayMs === today) return "Today";
  if (dayMs === today - 86400000) return "Yesterday";
  return new Date(dayMs).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function fullDayDate(dayMs) {
  return new Date(dayMs).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function shiftDay(delta) {
  const target = startOfRoutineDay(selectedDay.value + delta * 86400000);
  const today = startOfRoutineDay(Date.now());
  selectedDay.value = target > today ? today : target;
}

function jumpToToday() {
  selectedDay.value = startOfRoutineDay(Date.now());
}

function progress(tracker) {
  const goal = Number(tracker?.goal) || 0;
  if (!goal) return entriesForDay(entries.value, tracker.id, selectedDay.value).length ? 1 : 0;
  return Math.min(1, dayTotal(entries.value, tracker.id, selectedDay.value) / goal);
}

/** Monday-first strip for the selected week; dot = any entry that day. */
const weekDays = computed(() => {
  const today = startOfRoutineDay(Date.now());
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
      future: date > today,
      has: entries.value.some((e) => startOfRoutineDay(Number(e.occurredAt || 0)) === date),
    };
  });
});

const activeSessionTrackers = computed(() => {
  void sessionTick.value;
  return visible.value.filter((t) => activeSessions.value[t.id]);
});

function rowSummary(tracker) {
  const list = entriesForDay(entries.value, tracker.id, selectedDay.value);
  const goal = Number(tracker.goal) || 0;
  const unit = tracker.unit ? ` ${tracker.unit}` : "";
  if (tracker.type === "boolean") return list.length ? "Done" : "Not yet";
  if (tracker.type === "scale") {
    return list.length ? `${list[list.length - 1].value} / 5` : "—";
  }
  if (tracker.type === "window") {
    return list.length ? formatRoutineValue(tracker, list[list.length - 1]) : "—";
  }
  if (tracker.type === "text") {
    const note = list.map((e) => e.note).filter(Boolean).join(" · ");
    return note ? note.slice(0, 32) : "—";
  }
  if (!list.length) return goal ? `0 / ${goal}${unit}` : "0";
  const total = dayTotal(entries.value, tracker.id, selectedDay.value);
  return goal ? `${total} / ${goal}${unit}` : `${total}${unit}`;
}

function rowMetaParts(tracker) {
  const parts = [];
  const streak = routineStreak(entries.value, tracker.id);
  if (streak) parts.push(streak === 1 ? "1-day streak" : `${streak}-day streak`);
  const avg = routineAverage(entries.value, tracker.id);
  if (avg != null) parts.push(`avg ${avg}${tracker.unit ? ` ${tracker.unit}` : ""}/day`);
  return parts;
}

function trackerChartMeta(tracker) {
  const buckets = routineWeeklyChart(entries.value, tracker, { weeks: 15 });
  const goal = Number(tracker.goal) || 0;
  const best = Math.max(goal, ...buckets.map((b) => b.average), 0);
  const goalBottomPct = goal > 0 && best > 0 ? Math.round((goal / best) * 100) : null;
  return { buckets, goalBottomPct };
}

function toggleExpanded(trackerId) {
  expandedTrackerId.value = expandedTrackerId.value === trackerId ? "" : trackerId;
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
  if (!goal) return "In progress";
  return `${total} / ${goal}${tracker.unit ? ` ${tracker.unit}` : ""} with this session`;
}

function startSession(tracker) {
  if (activeSessions.value[tracker.id] || finishingTrackerId.value === tracker.id) return;
  const next = {
    ...activeSessions.value,
    [tracker.id]: { trackerId: tracker.id, startAt: Date.now() },
  };
  activeSessions.value = next;
  persistSessions(next);
  ensureSessionTimer();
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
    persistSessions(next);
    ensureSessionTimer();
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
  persistSessions(next);
  ensureSessionTimer();
}

function goalLabel(tracker) {
  const goal = Number(tracker?.goal) || 0;
  if (!goal) return "Set goal";
  return `Goal: ${goal}${tracker.unit ? ` ${tracker.unit}` : ""}`;
}

function onKeydown(e) {
  if (e.key !== "Escape") return;
  if (draftOpen.value) closeDraft();
  else if (trackerFormOpen.value) trackerFormOpen.value = false;
  else if (finishPrompt.value) {
    finishPrompt.value = null;
    finishNote.value = "";
  }
}

onMounted(() => {
  ensureSessionTimer();
  window.addEventListener("keydown", onKeydown);
  loadItems();
});

onUnmounted(() => {
  if (sessionTimer) clearInterval(sessionTimer);
  sessionTimer = null;
  window.removeEventListener("keydown", onKeydown);
});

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
  items.value = [...items.value.filter((i) => i.id !== item.id), item];
}

async function quickLog(tracker) {
  if (!tracker || busyTracker.value === tracker.id) return;
  if (tracker.type !== "count" && tracker.type !== "boolean") {
    openDraft(tracker);
    return;
  }
  busyTracker.value = tracker.id;
  try {
    error.value = "";
    const saved = await saveRoutineEntry(identity.privkeyHex, identity.pubkeyHex, {
      trackerId: tracker.id,
      type: tracker.type,
      occurredAt: selectedDay.value + 12 * 3600000,
      value: 1,
    });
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
  } else if (tracker.type === "duration" && tracker.id === "preset:meditation") {
    draftValue.value = "10";
  } else {
    draftValue.value = "";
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
      raw = {
        trackerId: tracker.id,
        type: "window",
        occurredAt: endAt,
        startAt,
        endAt,
        note: draftNote.value,
      };
    } else if (tracker.type === "text") {
      if (!draftNote.value.trim()) {
        draftError.value = "Please write a short note first.";
        return;
      }
      raw = {
        trackerId: tracker.id,
        type: "text",
        occurredAt: selectedDay.value + 12 * 3600000,
        note: draftNote.value,
      };
    } else if (tracker.type === "scale") {
      const value = Number(draftValue.value);
      if (!value) {
        draftError.value = "Please choose a score from 1 to 5.";
        return;
      }
      raw = {
        trackerId: tracker.id,
        type: "scale",
        occurredAt: selectedDay.value + 12 * 3600000,
        value,
        note: draftNote.value,
      };
    } else if (tracker.type === "boolean") {
      raw = {
        trackerId: tracker.id,
        type: "boolean",
        occurredAt: selectedDay.value + 12 * 3600000,
        value: 1,
        note: draftNote.value,
      };
    } else {
      const value = Number(draftValue.value);
      if (!(value > 0)) {
        draftError.value =
          tracker.type === "duration"
            ? "Minutes must be more than zero."
            : "The amount must be more than zero.";
        return;
      }
      raw = {
        trackerId: tracker.id,
        type: tracker.type,
        occurredAt: selectedDay.value + 12 * 3600000,
        value,
        note: draftNote.value,
      };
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
    ? {
        name: tracker.name,
        type: tracker.type,
        unit: tracker.unit || "",
        goal: tracker.goal ? String(tracker.goal) : "",
      }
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
    trackerFormError.value = err?.message || "We could not save this activity. Please try again.";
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
    if (expandedTrackerId.value === tracker.id) expandedTrackerId.value = "";
    if (trendTrackerId.value === tracker.id) trendTrackerId.value = "";
  } catch (err) {
    error.value = err?.message || "We could not delete this activity. Please try again.";
  }
}

function entryTitle(entry) {
  const tracker = allTrackers.value.find((t) => t.id === entry.trackerId);
  return tracker
    ? formatRoutineValue(tracker, entry) || entry.note || tracker.name
    : entry.note || "Entry";
}

function entryTime(entry) {
  return new Date(entry.occurredAt).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}
</script>

<template>
  <div class="activities-view">
    <main class="activities-view__main">
      <PageHeader eyebrow="Private log" title="Activities" :count="entries.length">
        <p class="activities-view__sub">
          Daily logs are encrypted and clear after 100 days; your goals stay saved.
        </p>
        <template #actions>
          <button
            type="button"
            class="activities-view__btn activities-view__btn--primary"
            @click="openTrackerForm()"
          >
            <Plus />
            <span>New activity</span>
          </button>
          <button
            type="button"
            class="activities-view__btn activities-view__btn--icon"
            :disabled="isRefreshing"
            aria-label="Refresh activities"
            @click="refreshFromRelay"
          >
            <RefreshCw :class="{ spin: isRefreshing }" />
          </button>
        </template>
      </PageHeader>

      <AppAlertBanner v-if="error" :message="error" />

      <section class="activities-calendar" aria-label="Selected day">
        <div class="activities-calendar__top">
          <button
            type="button"
            class="activities-calendar__nav"
            aria-label="Previous day"
            @click="shiftDay(-1)"
          >
            <ChevronLeft />
          </button>
          <div class="activities-calendar__label">
            <h2 class="activities-calendar__title">{{ dayLabel(selectedDay) }}</h2>
            <p class="activities-calendar__date">{{ fullDayDate(selectedDay) }}</p>
          </div>
          <button
            v-if="!isTodaySelected"
            type="button"
            class="activities-calendar__today"
            @click="jumpToToday"
          >
            Today
          </button>
          <button
            v-if="showSearchToggle"
            type="button"
            class="activities-calendar__nav"
            :class="{ 'activities-calendar__nav--active': showSearchBar }"
            :aria-expanded="showSearchBar"
            aria-label="Search activities"
            @click="searchOpen = !searchOpen"
          >
            <Search />
          </button>
          <button
            type="button"
            class="activities-calendar__nav"
            aria-label="Next day"
            :disabled="isTodaySelected"
            @click="shiftDay(1)"
          >
            <ChevronRight />
          </button>
        </div>

        <div class="activities-week" role="group" aria-label="Days this week">
          <button
            v-for="day in weekDays"
            :key="day.date"
            type="button"
            class="activities-week__day"
            :class="{
              'activities-week__day--selected': day.selected,
              'activities-week__day--future': day.future,
            }"
            :disabled="day.future"
            :aria-label="dayLabel(day.date)"
            :aria-pressed="day.selected"
            @click="selectedDay = day.date"
          >
            <span class="activities-week__letter">{{ day.letter }}</span>
            <span class="activities-week__num">
              {{ day.num }}
              <span v-if="day.has" class="activities-week__dot" aria-hidden="true" />
            </span>
          </button>
        </div>
      </section>

      <div
        v-for="tracker in activeSessionTrackers"
        :key="`live-${tracker.id}`"
        class="activities-livebar"
        role="status"
      >
        <span class="activities-livebar__dot" aria-hidden="true" />
        <span class="activities-livebar__elapsed">{{ formatElapsed(sessionElapsedMs(tracker)) }}</span>
        <span class="activities-livebar__summary">
          <strong>{{ tracker.name }}</strong> · {{ liveSummary(tracker, activeSession(tracker)) }}
        </span>
        <button
          type="button"
          class="activities-view__btn activities-livebar__btn"
          @click="discardSession(tracker)"
        >
          <X />
          <span>Cancel</span>
        </button>
        <button
          type="button"
          class="activities-view__btn activities-view__btn--stop activities-livebar__btn"
          :disabled="finishingTrackerId === tracker.id"
          @click="stopSession(tracker)"
        >
          <Square />
          <span>{{ finishingTrackerId === tracker.id ? "Saving…" : "Stop" }}</span>
        </button>
      </div>

      <div v-if="showSearchBar" class="activities-view__search">
        <Search class="activities-view__search-icon" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Search activities or notes…"
          class="activities-view__input"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="activities-view__clear"
          aria-label="Clear search"
          @click="searchQuery = ''"
        >
          <X />
        </button>
      </div>

      <div v-if="isLoading" class="activities-view__empty" role="status">
        <p class="activities-view__empty-eyebrow">Loading</p>
        <p>Loading your activities…</p>
      </div>

      <div v-else-if="!filteredTrackers.length" class="activities-view__empty">
        <p class="activities-view__empty-eyebrow">Nothing here</p>
        <h2>{{ searchQuery ? "No matching activities" : "No activities yet" }}</h2>
        <p>
          {{
            searchQuery
              ? `Nothing matches “${searchQuery}”.`
              : "Create an activity to start tracking."
          }}
        </p>
      </div>

      <div v-else class="activities-rows">
        <template v-for="(tracker, rowIndex) in filteredTrackers" :key="tracker.id">
          <article
            class="activities-row"
            :class="{ 'activities-row--open': expandedTrackerId === tracker.id }"
            :style="{ '--activities-delay': `${rowIndex * 40}ms` }"
          >
            <button
              type="button"
              class="activities-row__hit"
              :aria-expanded="expandedTrackerId === tracker.id"
              :aria-label="`${expandedTrackerId === tracker.id ? 'Collapse' : 'Expand'} ${tracker.name}`"
              @click="toggleExpanded(tracker.id)"
            >
              <span class="activities-row__icon">
                <component :is="trackerIcon(tracker)" />
              </span>
              <span class="activities-row__main">
                <span class="activities-row__name-line">
                  <span class="activities-row__name">{{ tracker.name }}</span>
                  <span
                    class="activities-row__big"
                    :class="{ 'activities-row__big--met': tracker.goal && progress(tracker) >= 1 }"
                  >
                    {{ rowSummary(tracker) }}
                  </span>
                </span>
                <span v-if="rowMetaParts(tracker).length" class="activities-row__meta">
                  {{ rowMetaParts(tracker).join(" · ") }}
                </span>
                <span v-if="tracker.goal" class="activities-row__bar" aria-hidden="true">
                  <i
                    :class="{ 'activities-row__bar-fill--met': progress(tracker) >= 1 }"
                    :style="{ width: `${Math.round(progress(tracker) * 100)}%` }"
                  />
                </span>
              </span>
              <ChevronRight
                class="activities-row__chev"
                :class="{ 'activities-row__chev--open': expandedTrackerId === tracker.id }"
                aria-hidden="true"
              />
            </button>

            <div class="activities-row__action">
              <template v-if="tracker.timed">
                <button
                  v-if="!activeSession(tracker)"
                  type="button"
                  class="activities-view__btn activities-row__act"
                  @click="startSession(tracker)"
                >
                  <Play />
                  <span>Start</span>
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
                  <Plus />
                  <span>{{ tracker.type === "boolean" ? "Done" : "1" }}</span>
                </button>
              </template>
              <template v-else>
                <button
                  type="button"
                  class="activities-view__btn activities-row__act"
                  :disabled="busyTracker === tracker.id"
                  @click="openDraft(tracker)"
                >
                  <span>Log</span>
                </button>
              </template>
            </div>
          </article>

          <div v-if="expandedTrackerId === tracker.id" class="activities-detail">
            <div
              class="activities-chart"
              role="img"
              :aria-label="`${tracker.name} weekly trend over the last 100 days`"
            >
              <div class="activities-chart__plot">
                <span
                  v-for="(bucket, index) in trackerChartMeta(tracker).buckets"
                  :key="bucket.startDay"
                  class="activities-chart__bar"
                  :class="{
                    'activities-chart__bar--met': bucket.metGoal,
                    'activities-chart__bar--empty': !bucket.hasData,
                    'activities-chart__bar--current': bucket.isCurrentWeek,
                  }"
                  :style="{
                    height: `${routineWeekHeight(bucket)}%`,
                    '--activities-bar-delay': `${index * 18}ms`,
                  }"
                  :title="routineWeekTitle(tracker, bucket)"
                />
                <span
                  v-if="trackerChartMeta(tracker).goalBottomPct != null"
                  class="activities-chart__goalline"
                  :style="{ bottom: `${trackerChartMeta(tracker).goalBottomPct}%` }"
                  aria-hidden="true"
                />
              </div>
              <div class="activities-chart__axis" aria-hidden="true">
                <span>100 days ago</span>
                <span>This week</span>
              </div>
            </div>

            <TransitionGroup
              v-if="entriesForDay(entries, tracker.id, selectedDay).length"
              tag="ul"
              name="app-list"
              class="activities-entries app-list-host"
            >
              <li
                v-for="entry in entriesForDay(entries, tracker.id, selectedDay)"
                :key="entry.id"
                class="activities-entry"
              >
                <span class="activities-entry__main">
                  <span class="activities-entry__value">{{ entryTitle(entry) }}</span>
                  <span
                    v-if="entry.note && tracker.type !== 'text'"
                    class="activities-entry__note"
                  >
                    {{ entry.note }}
                  </span>
                </span>
                <span class="activities-entry__time">{{ entryTime(entry) }}</span>
                <button
                  type="button"
                  class="activities-view__icon-btn activities-view__icon-btn--danger"
                  aria-label="Delete this entry"
                  @click="pendingDeleteEntry = entry"
                >
                  <Trash2 />
                </button>
              </li>
            </TransitionGroup>
            <p v-else class="activities-detail__none">No entries for this day.</p>

            <div class="activities-detail__actions">
              <button
                type="button"
                class="activities-pill"
                @click="openTrackerForm(tracker)"
              >
                <span class="activities-pill__dot" aria-hidden="true" />
                <span>{{ goalLabel(tracker) }}</span>
                <Pencil class="activities-pill__icon" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="activities-view__btn"
                :disabled="busyTracker === tracker.id"
                @click="openDraft(tracker)"
              >
                <Clock />
                <span>{{ tracker.timed ? "Log manually" : "Add entry" }}</span>
              </button>
              <button
                v-if="!tracker.preset"
                type="button"
                class="activities-view__btn activities-view__btn--danger"
                @click="pendingDeleteTracker = tracker"
              >
                <Trash2 />
                <span>Delete</span>
              </button>
            </div>
          </div>
        </template>
      </div>

      <section
        v-if="trendData"
        class="activities-trends"
        aria-label="100-day trends"
      >
        <div class="activities-trends__head">
          <div>
            <p class="activities-trends__eyebrow">Last 100 days</p>
            <h2 class="activities-trends__title">{{ trendData.tracker.name }}</h2>
          </div>
          <div class="activities-trends__stats">
            <span v-if="trendData.streak">
              <strong>{{ trendData.streak }}d</strong> streak
            </span>
            <span v-if="trendData.avg != null">
              <strong>{{ trendData.avg }}{{ trendData.tracker.unit ? ` ${trendData.tracker.unit}` : "" }}</strong> avg/day
            </span>
            <span v-if="trendData.rawBest">
              <strong>{{ trendData.rawBest }}{{ trendData.tracker.unit ? ` ${trendData.tracker.unit}` : "" }}</strong> best wk
            </span>
          </div>
        </div>

        <div class="activities-trends__tabs" role="tablist" aria-label="Choose activity trend">
          <button
            v-for="tracker in visible"
            :key="`tab-${tracker.id}`"
            type="button"
            role="tab"
            class="activities-trends__tab"
            :class="{ 'activities-trends__tab--active': trendData.tracker.id === tracker.id }"
            :aria-selected="trendData.tracker.id === tracker.id"
            @click="trendTrackerId = tracker.id"
          >
            {{ tracker.name }}
          </button>
        </div>

        <div
          class="activities-trends__chart"
          role="img"
          :aria-label="`${trendData.tracker.name} weekly averages over the last 100 days`"
        >
          <div class="activities-trends__plot">
            <span
              v-if="trendData.goalBottomPct != null"
              class="activities-trends__goalline"
              :style="{ bottom: `${trendData.goalBottomPct}%` }"
              aria-hidden="true"
            >
              <span class="activities-trends__goal-label">
                Goal {{ trendData.goal }}{{ trendData.tracker.unit ? ` ${trendData.tracker.unit}` : "" }}
              </span>
            </span>

            <span
              v-for="(bucket, index) in trendData.buckets"
              :key="`${trendData.tracker.id}-${bucket.startDay}`"
              class="activities-trends__bar"
              :class="{
                'activities-trends__bar--met': bucket.metGoal,
                'activities-trends__bar--empty': !bucket.hasData,
                'activities-trends__bar--current': bucket.isCurrentWeek,
              }"
              :style="{
                height: `${routineWeekHeight(bucket)}%`,
                '--activities-bar-delay': `${index * 16}ms`,
              }"
              :title="routineWeekTitle(trendData.tracker, bucket)"
            />
          </div>

          <div class="activities-trends__months" aria-hidden="true">
            <span
              v-for="tick in trendData.monthTicks"
              :key="`${tick.index}-${tick.label}`"
              class="activities-trends__month"
              :style="{ left: `${(tick.index / 14) * 100}%` }"
            >
              {{ tick.label }}
            </span>
          </div>
        </div>
      </section>
    </main>

    <div
      v-if="draftOpen && draftTracker"
      class="activities-sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="`Log ${draftTracker.name}`"
      @click.self="closeDraft"
    >
      <div class="activities-sheet__panel">
        <div class="activities-sheet__head">
          <h2>Log {{ draftTracker.name.toLowerCase() }}</h2>
          <button type="button" class="activities-view__icon-btn" aria-label="Close" @click="closeDraft">
            <X />
          </button>
        </div>

        <template v-if="draftTracker.type === 'window'">
          <label class="activities-sheet__field">
            <span>Start time</span>
            <input v-model="draftStart" type="datetime-local" class="activities-sheet__input" />
          </label>
          <label class="activities-sheet__field">
            <span>End time</span>
            <input v-model="draftEnd" type="datetime-local" class="activities-sheet__input" />
          </label>
        </template>
        <template v-else-if="draftTracker.type === 'scale'">
          <div class="activities-sheet__scale" role="radiogroup" aria-label="Choose a score">
            <button
              v-for="n in 5"
              :key="n"
              type="button"
              class="activities-sheet__score"
              :class="{ 'activities-sheet__score--on': Number(draftValue) === n }"
              :aria-pressed="Number(draftValue) === n"
              @click="draftValue = String(n)"
            >
              {{ n }}
            </button>
          </div>
        </template>
        <template v-else-if="draftTracker.type === 'text'">
          <label class="activities-sheet__field">
            <span>{{ draftTracker.prompt || "Note" }}</span>
            <textarea
              v-model="draftNote"
              rows="3"
              class="activities-sheet__input activities-sheet__textarea"
              placeholder="Write a quick note…"
            />
          </label>
        </template>
        <template v-else-if="draftTracker.type !== 'boolean'">
          <label class="activities-sheet__field">
            <span>{{ draftTracker.type === "duration" ? "Minutes" : "Amount" }}</span>
            <input
              v-model="draftValue"
              type="number"
              min="0"
              step="any"
              inputmode="decimal"
              class="activities-sheet__input"
              :placeholder="draftTracker.type === 'duration' ? '10' : '1'"
            />
          </label>
        </template>

        <label v-if="draftTracker.type !== 'text'" class="activities-sheet__field">
          <span>Note <em>(optional)</em></span>
          <input
            v-model="draftNote"
            type="text"
            maxlength="500"
            class="activities-sheet__input"
            placeholder="Optional note"
          />
        </label>

        <AppAlertBanner v-if="draftError" :message="draftError" />
        <div class="activities-sheet__foot">
          <button type="button" class="activities-view__btn" @click="closeDraft">Cancel</button>
          <button type="button" class="activities-view__btn activities-view__btn--primary" @click="submitDraft">
            Save
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="trackerFormOpen"
      class="activities-sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Activity settings"
      @click.self="trackerFormOpen = false"
    >
      <div class="activities-sheet__panel">
        <div class="activities-sheet__head">
          <h2>{{ editingTracker ? "Edit activity" : "New activity" }}</h2>
          <button
            type="button"
            class="activities-view__icon-btn"
            aria-label="Close"
            @click="trackerFormOpen = false"
          >
            <X />
          </button>
        </div>
        <label class="activities-sheet__field">
          <span>Name</span>
          <input
            v-model="trackerForm.name"
            type="text"
            maxlength="60"
            class="activities-sheet__input"
            placeholder="e.g. Vitamin D"
          />
        </label>
        <label v-if="!editingTracker" class="activities-sheet__field">
          <span>Type</span>
          <select v-model="trackerForm.type" class="activities-sheet__input">
            <option value="count">Count (e.g. glasses)</option>
            <option value="duration">Minutes</option>
            <option value="scale">Score (1–5)</option>
            <option value="boolean">Done / not done</option>
            <option value="window">Start and end time</option>
            <option value="text">Note only</option>
          </select>
        </label>
        <label class="activities-sheet__field">
          <span>Unit <em>(optional)</em></span>
          <input
            v-model="trackerForm.unit"
            type="text"
            maxlength="16"
            class="activities-sheet__input"
            placeholder="e.g. glasses, min, km"
          />
        </label>
        <label class="activities-sheet__field">
          <span>Daily goal <em>(optional)</em></span>
          <input
            v-model="trackerForm.goal"
            type="number"
            min="0"
            step="any"
            inputmode="decimal"
            class="activities-sheet__input"
            placeholder="8"
          />
        </label>
        <AppAlertBanner v-if="trackerFormError" :message="trackerFormError" />
        <div class="activities-sheet__foot">
          <button type="button" class="activities-view__btn" @click="trackerFormOpen = false">
            Cancel
          </button>
          <button
            type="button"
            class="activities-view__btn activities-view__btn--primary"
            @click="submitTrackerForm"
          >
            Save
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="finishPrompt"
      class="activities-sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="finishPrompt.tracker.prompt"
    >
      <div class="activities-sheet__panel">
        <p class="activities-sheet__question">{{ finishPrompt.tracker.prompt }}</p>
        <p class="activities-sheet__elapsed">
          {{ formatElapsed(finishPrompt.endAt - finishPrompt.startAt) }} recorded
        </p>
        <label class="activities-sheet__field">
          <span>Note</span>
          <textarea
            v-model="finishNote"
            rows="3"
            maxlength="500"
            class="activities-sheet__input activities-sheet__textarea"
            placeholder="Write a quick note…"
          />
        </label>
        <div class="activities-sheet__foot">
          <button
            type="button"
            class="activities-view__btn"
            :disabled="finishingTrackerId === finishPrompt.tracker.id"
            @click="
              finishPrompt = null;
              finishNote = '';
            "
          >
            Keep running
          </button>
          <button
            type="button"
            class="activities-view__btn activities-view__btn--primary"
            :disabled="finishingTrackerId === finishPrompt.tracker.id"
            @click="confirmFinishPrompt"
          >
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
      :message="`Delete “${pendingDeleteTracker?.name || 'this activity'}”? Past entries will stay, without a name.`"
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
  animation: activities-fade 240ms var(--app-ease-standard) both;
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
  max-width: 52ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.55;
  color: var(--app-muted);
}

.activities-view__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding-inline: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 500;
  color: var(--app-text-soft);
  cursor: pointer;
  white-space: nowrap;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.activities-view__btn svg {
  width: 14px;
  height: 14px;
}

.activities-view__btn:active {
  transform: scale(0.97);
}

.activities-view__btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.activities-view__btn--icon {
  width: 36px;
  padding-inline: 0;
}

.activities-view__btn--primary {
  border-color: var(--app-primary);
  background: var(--app-primary);
  color: var(--app-bg);
}

.activities-view__btn--stop {
  border-color: var(--app-danger);
  background: var(--app-danger);
  color: var(--app-bg);
}

.activities-view__btn--danger {
  color: var(--app-danger);
  border-color: color-mix(in oklab, var(--app-danger) 35%, transparent);
}

/* Unified day + week selector */
.activities-calendar {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  padding: var(--app-space-3);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  animation: activities-rise 320ms var(--app-ease-emphasized) both;
}

.activities-calendar__top {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.activities-calendar__nav {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border: 1px solid transparent;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.activities-calendar__nav svg {
  width: 16px;
  height: 16px;
}

.activities-calendar__nav:disabled {
  opacity: 0.3;
  cursor: default;
}

.activities-calendar__nav--active {
  border-color: var(--app-border);
  background: var(--app-surface-raised);
  color: var(--app-text);
}

.activities-calendar__label {
  flex: 1;
  min-width: 0;
  padding-inline: 2px;
}

.activities-calendar__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.2;
  color: var(--app-text);
}

.activities-calendar__date {
  margin: 2px 0 0;
  font-size: var(--app-text-meta);
  color: var(--app-muted);
}

.activities-calendar__today {
  min-height: 30px;
  padding-inline: 10px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: transparent;
  font-size: 11px;
  font-weight: 500;
  color: var(--app-primary);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard);
}

.activities-week {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}

.activities-week__day {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: var(--app-touch-h);
  border: 1px solid transparent;
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.activities-week__day--future {
  opacity: 0.35;
  cursor: default;
}

.activities-week__letter {
  font-size: 10px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
}

.activities-week__num {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--app-text-body);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.activities-week__dot {
  position: absolute;
  bottom: -5px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--app-primary);
}

.activities-week__day--selected {
  border-color: color-mix(in oklab, var(--app-primary) 45%, transparent);
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

/* Live running session bar */
.activities-livebar {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  flex-wrap: wrap;
  padding: var(--app-space-3) var(--app-space-4);
  border: 1px solid color-mix(in oklab, var(--app-danger) 35%, var(--app-border));
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: activities-rise 280ms var(--app-ease-emphasized) both;
}

.activities-livebar__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--app-danger);
  flex-shrink: 0;
  animation: activities-live-pulse 1.2s var(--app-ease-standard) infinite;
}

.activities-livebar__elapsed {
  font-family: var(--font-mono);
  font-size: 17px;
  font-weight: 600;
  color: var(--app-text);
  font-variant-numeric: tabular-nums;
}

.activities-livebar__summary {
  flex: 1;
  min-width: 10rem;
  font-size: var(--app-text-meta);
  color: var(--app-muted);
}

.activities-livebar__summary strong {
  color: var(--app-text);
  font-weight: 600;
}

.activities-livebar__btn {
  min-height: 36px;
  padding-inline: 14px;
}

/* Search */
.activities-view__search {
  position: relative;
  animation: activities-fade 200ms var(--app-ease-standard) both;
}

.activities-view__search-icon {
  position: absolute;
  top: 50%;
  left: 12px;
  width: 14px;
  height: 14px;
  transform: translateY(-50%);
  color: var(--app-muted-2);
  pointer-events: none;
}

.activities-view__input {
  width: 100%;
  height: 40px;
  padding: 0 40px 0 36px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  font: inherit;
  font-size: var(--app-text-body);
  color: var(--app-text);
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}

.activities-view__input::placeholder {
  color: var(--app-placeholder);
}

.activities-view__input:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}

.activities-view__clear {
  position: absolute;
  top: 50%;
  right: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  transform: translateY(-50%);
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
}

.activities-view__clear svg {
  width: 13px;
  height: 13px;
}

/* Empty state */
.activities-view__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--app-space-2);
  padding: var(--app-space-7) var(--app-space-5);
  text-align: center;
  animation: activities-rise 360ms var(--app-ease-emphasized) both;
}

.activities-view__empty-eyebrow {
  margin: 0;
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.activities-view__empty h2 {
  margin: 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
}

.activities-view__empty p {
  margin: 0;
  font-size: var(--app-text-meta);
  color: var(--app-muted);
}

/* Activity rows */
.activities-rows {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  overflow: hidden;
}

.activities-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  padding-right: var(--app-space-3);
  border-bottom: 1px solid var(--app-border);
  animation: activities-rise 360ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--activities-delay, 0ms);
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.activities-row:last-child {
  border-bottom: 0;
}

.activities-row--open {
  background: var(--app-surface-soft);
}

.activities-row__hit {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding: var(--app-space-3) var(--app-space-2) var(--app-space-3) var(--app-space-4);
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.activities-row__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg);
  color: var(--app-text-soft);
}

.activities-row__icon svg {
  width: 18px;
  height: 18px;
}

.activities-row__main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.activities-row__name-line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.activities-row__name {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--app-text);
  overflow-wrap: anywhere;
}

.activities-row__big {
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--app-text-soft);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.activities-row__big--met {
  color: var(--app-success);
}

.activities-row__meta {
  font-size: var(--app-text-meta);
  color: var(--app-muted);
}

.activities-row__bar {
  display: block;
  height: 3px;
  margin-top: 4px;
  border-radius: 999px;
  background: var(--app-surface-raised);
  overflow: hidden;
}

.activities-row__bar i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--app-primary);
  transition: width var(--app-dur-slow) var(--app-ease-emphasized);
}

.activities-row__bar i.activities-row__bar-fill--met {
  background: var(--app-success);
}

.activities-row__chev {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  color: var(--app-muted-2);
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}

.activities-row__chev--open {
  transform: rotate(90deg);
}

.activities-row__action {
  flex-shrink: 0;
}

.activities-row__act {
  min-width: 64px;
  min-height: 34px;
  padding-inline: 12px;
}

.activities-row__running {
  display: inline-flex;
  align-items: center;
  min-height: 34px;
  padding-inline: 8px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-danger);
}

/* Expanded detail panel */
.activities-detail {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  padding: var(--app-space-3) var(--app-space-4) var(--app-space-4);
  border-bottom: 1px solid var(--app-border);
  background: var(--app-bg-soft);
  animation: activities-rise 260ms var(--app-ease-emphasized) both;
}

.activities-detail:last-child {
  border-bottom: 0;
}

.activities-chart {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.activities-chart__plot {
  position: relative;
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 54px;
  border-bottom: 1px solid var(--app-border);
}

.activities-chart__bar {
  flex: 1;
  min-width: 0;
  border-radius: 2px 2px 0 0;
  background: color-mix(in oklab, var(--app-primary) 55%, transparent);
  transform-origin: bottom;
  animation: activities-bar-grow 420ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--activities-bar-delay, 0ms);
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}

.activities-chart__bar--met {
  background: var(--app-success);
}

.activities-chart__bar--empty {
  background: transparent;
}

.activities-chart__bar--current {
  outline: 1px dashed var(--app-border-strong);
  outline-offset: -1px;
}

.activities-chart__goalline {
  position: absolute;
  left: 0;
  right: 0;
  border-top: 1px dashed color-mix(in oklab, var(--app-text-soft) 50%, transparent);
  pointer-events: none;
}

.activities-chart__axis {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: var(--app-muted-2);
}

.activities-entries {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.activities-entry {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  padding: 6px 0;
  border-bottom: 1px solid var(--app-border);
}

.activities-entry:last-child {
  border-bottom: 0;
}

.activities-entry__main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.activities-entry__value {
  font-size: var(--app-text-body);
  color: var(--app-text);
  overflow-wrap: anywhere;
}

.activities-entry__note {
  font-size: var(--app-text-meta);
  color: var(--app-muted);
  overflow-wrap: anywhere;
}

.activities-entry__time {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.activities-detail__none {
  margin: 0;
  font-size: var(--app-text-meta);
  color: var(--app-muted);
}

.activities-detail__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-2);
}

.activities-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding-inline: 12px;
  border: 1px dashed var(--app-border-strong);
  border-radius: 999px;
  background: transparent;
  font-size: 12px;
  color: var(--app-text-soft);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.activities-pill__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--app-success);
}

.activities-pill__icon {
  width: 12px;
  height: 12px;
  color: var(--app-muted-2);
}

.activities-view__icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.activities-view__icon-btn svg {
  width: 14px;
  height: 14px;
}

.activities-view__icon-btn--danger {
  color: color-mix(in oklab, var(--app-danger) 75%, var(--app-muted));
}

/* Readable single-activity 100-day trends section */
.activities-trends {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  animation: activities-rise 380ms var(--app-ease-emphasized) both;
}

.activities-trends__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--app-space-3);
}

.activities-trends__eyebrow {
  margin: 0 0 2px;
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.activities-trends__title {
  margin: 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
  color: var(--app-text);
}

.activities-trends__stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--app-space-4);
  font-size: var(--app-text-meta);
  color: var(--app-muted);
  font-variant-numeric: tabular-nums;
}

.activities-trends__stats strong {
  color: var(--app-text);
  font-weight: 600;
}

.activities-trends__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.activities-trends__tab {
  min-height: 30px;
  padding-inline: 11px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: transparent;
  font-size: 12px;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.activities-trends__tab--active {
  border-color: color-mix(in oklab, var(--app-primary) 50%, transparent);
  background: var(--app-primary-soft);
  color: var(--app-primary);
  font-weight: 500;
}

.activities-trends__chart {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.activities-trends__plot {
  position: relative;
  display: flex;
  align-items: flex-end;
  gap: 6px;
  height: 156px;
  padding-top: 20px;
  border-bottom: 1px solid var(--app-border);
}

.activities-trends__bar {
  flex: 1;
  min-width: 0;
  border-radius: 4px 4px 0 0;
  background: color-mix(in oklab, var(--app-primary) 65%, transparent);
  transform-origin: bottom;
  animation: activities-bar-grow 480ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--activities-bar-delay, 0ms);
  transition:
    height var(--app-dur-slow) var(--app-ease-emphasized),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.activities-trends__bar--met {
  background: var(--app-success);
}

.activities-trends__bar--empty {
  background: transparent;
}

.activities-trends__bar--current {
  outline: 1px dashed var(--app-border-strong);
  outline-offset: -1px;
}

.activities-trends__goalline {
  position: absolute;
  left: 0;
  right: 0;
  border-top: 1px dashed color-mix(in oklab, var(--app-text-soft) 55%, transparent);
  pointer-events: none;
}

.activities-trends__goal-label {
  position: absolute;
  right: 0;
  bottom: 4px;
  padding: 1px 6px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface);
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--app-muted);
}

.activities-trends__months {
  position: relative;
  height: 16px;
}

.activities-trends__month {
  position: absolute;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 10px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

/* Modal sheets */
.activities-sheet {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: color-mix(in oklab, var(--app-bg) 72%, transparent);
  backdrop-filter: blur(4px);
  padding: var(--app-space-3) var(--app-space-3)
    calc(var(--app-space-3) + env(safe-area-inset-bottom, 0px));
  animation: activities-fade 180ms var(--app-ease-standard) both;
}

.activities-sheet__panel {
  width: 100%;
  max-width: 28rem;
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow);
  color: var(--app-text);
  animation: activities-sheet-in 300ms var(--app-ease-spring) both;
}

@media (min-width: 40rem) {
  .activities-sheet {
    align-items: center;
    padding: var(--app-gutter);
  }
}

.activities-sheet__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.activities-sheet__head h2 {
  margin: 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
}

.activities-sheet__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-muted);
}

.activities-sheet__field em {
  font-style: normal;
  font-weight: 400;
  text-transform: none;
  color: var(--app-muted-2);
}

.activities-sheet__input {
  height: 40px;
  padding: 0 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg);
  font: inherit;
  font-size: var(--app-text-body);
  font-weight: 400;
  color: var(--app-text);
  text-transform: none;
  letter-spacing: normal;
}

.activities-sheet__textarea {
  height: auto;
  padding-block: 10px;
  resize: vertical;
}

.activities-sheet__input:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}

.activities-sheet__scale {
  display: flex;
  gap: 8px;
}

.activities-sheet__score {
  flex: 1;
  height: var(--app-touch-h);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg);
  font-family: var(--font-mono);
  font-size: 14px;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.activities-sheet__score--on {
  border-color: var(--app-primary);
  background: var(--app-primary-soft);
  color: var(--app-primary);
  font-weight: 600;
}

.activities-sheet__foot {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  padding-top: var(--app-space-1);
}

.activities-sheet__question {
  margin: 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
}

.activities-sheet__elapsed {
  margin: -4px 0 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-meta);
  color: var(--app-muted);
  font-variant-numeric: tabular-nums;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes activities-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes activities-rise {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes activities-sheet-in {
  from { opacity: 0; transform: translateY(16px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes activities-bar-grow {
  from { transform: scaleY(0.15); opacity: 0.35; }
  to { transform: scaleY(1); opacity: 1; }
}

@keyframes activities-live-pulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.35); opacity: 0.5; }
}

@media (hover: hover) {
  .activities-view__btn:hover:not(:disabled) {
    border-color: var(--app-border-strong);
    color: var(--app-text);
    background: var(--app-surface-soft);
  }
  .activities-view__btn--primary:hover:not(:disabled) {
    border-color: var(--app-primary-strong);
    background: var(--app-primary-strong);
    color: var(--app-bg);
  }
  .activities-view__btn--stop:hover:not(:disabled) {
    background: color-mix(in oklab, var(--app-danger) 88%, var(--app-text));
    border-color: transparent;
    color: var(--app-bg);
  }
  .activities-view__btn--danger:hover:not(:disabled) {
    background: var(--app-danger-soft);
    border-color: var(--app-danger);
    color: var(--app-danger);
  }
  .activities-calendar__nav:hover:not(:disabled) {
    background: var(--app-surface-raised);
    color: var(--app-text);
  }
  .activities-calendar__today:hover {
    background: var(--app-primary-soft);
    border-color: var(--app-primary);
  }
  .activities-week__day:hover:not(:disabled):not(.activities-week__day--selected) {
    background: var(--app-surface-soft);
    color: var(--app-text);
  }
  .activities-row:hover {
    background: var(--app-surface-soft);
  }
  .activities-pill:hover {
    border-color: var(--app-primary);
    background: var(--app-primary-soft);
    color: var(--app-text);
  }
  .activities-trends__tab:hover:not(.activities-trends__tab--active) {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .activities-view__icon-btn:hover {
    background: var(--app-surface-raised);
    color: var(--app-text);
  }
  .activities-view__icon-btn--danger:hover {
    background: var(--app-danger-soft);
    color: var(--app-danger);
  }
  .activities-view__clear:hover {
    background: var(--app-surface-raised);
    color: var(--app-text);
  }
  .activities-sheet__score:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
}

@media (max-width: 40rem) {
  .activities-row__name-line {
    flex-direction: column;
    gap: 1px;
  }
  .activities-trends {
    padding: var(--app-space-4);
  }
}

@media (pointer: coarse) {
  .activities-view__btn,
  .activities-calendar__nav,
  .activities-view__icon-btn,
  .activities-row__act {
    min-height: var(--app-touch-h);
  }
  .activities-view__btn--icon,
  .activities-calendar__nav,
  .activities-view__icon-btn {
    width: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .activities-view,
  .activities-view__empty,
  .activities-calendar,
  .activities-row,
  .activities-detail,
  .activities-chart__bar,
  .activities-trends,
  .activities-trends__bar,
  .activities-sheet,
  .activities-sheet__panel,
  .activities-livebar,
  .activities-livebar__dot,
  .activities-view__search {
    animation: none;
  }
  .activities-view__btn,
  .activities-calendar__nav,
  .activities-calendar__today,
  .activities-week__day,
  .activities-row,
  .activities-row__bar i,
  .activities-row__chev,
  .activities-chart__bar,
  .activities-trends__tab,
  .activities-trends__bar,
  .activities-pill,
  .activities-view__icon-btn,
  .activities-sheet__score,
  .activities-view__input {
    transition: none;
  }
}
</style>
