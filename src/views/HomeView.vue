<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import {
  ArrowUpRight,
  ChevronRight,
  CircleCheckBig,
  FileText,
  MessageCircle,
  Moon,
  Plus,
  Search,
  Sun,
} from "@/icons";
import DonationOptions from "@/components/DonationOptions.vue";
import FundingGoalBanner from "@/components/FundingGoalBanner.vue";
import RoboAvatar from "@/components/RoboAvatar.vue";
import {
  HOME_INTEGRATIONS,
  HOME_NAV_GROUPS,
  dailySpotlightIndex,
} from "@/config/navigation";
import { useCommandPalette } from "@/composables/useCommandPalette";
import { useConversations } from "@/composables/useConversations";
import { pubkeyName } from "@/lib/crypto";
import { getBookmarksCached } from "@/lib/bookmarks";
import {
  getCachedMonthlyStatsSync,
  getMonthlyStats,
} from "@/lib/funding";
import {
  FUNDING_BANNER_DISMISS_KEY,
  computeFundingState,
} from "@/lib/fundingState";
import { getNotesCached } from "@/lib/notes";
import { getPasswordsCached } from "@/lib/passwords";
import { getTasksCached } from "@/lib/tasks";
import { formatTaskDue, taskBucket, taskCounts } from "@/lib/taskFields";
import { relativeTime } from "@/lib/relativeTime";
import { useIdentityStore } from "@/stores/identity";
import { useRabtaSyncStore } from "@/stores/rabtaSync";
import { useThemeStore } from "@/stores/theme";

const identity = useIdentityStore();
const rabtaSync = useRabtaSyncStore();
const theme = useThemeStore();
const palette = useCommandPalette();
const { conversations, unreadTotal } = useConversations();

// Keep greeting / date accurate if a tab stays open across midnight.
const nowTick = ref(Date.now());
let clockTimer = 0;

// Live sync pill in the header — concise by default, full telemetry on hover/aria.
const syncState = computed(() => {
  if (rabtaSync.isSyncing) return "warning";
  if (rabtaSync.status === "error" || rabtaSync.status === "offline") return "danger";
  if (rabtaSync.status === "paused" || rabtaSync.onlineServers === 0) return "muted";
  if (rabtaSync.onlineServers < rabtaSync.totalServers) return "warning";
  return "success";
});

const syncStatusLabel = computed(() => {
  if (rabtaSync.isSyncing) return "Syncing";
  if (rabtaSync.status === "error") return "Error";
  if (rabtaSync.status === "offline") return "Offline";
  if (rabtaSync.status === "paused") return "Paused";
  return "Synced";
});

const syncPillText = computed(() => {
  if (!rabtaSync.totalServers) return syncStatusLabel.value;
  return `${syncStatusLabel.value} ${rabtaSync.onlineServers}/${rabtaSync.totalServers}`;
});

const syncTelemetry = computed(() =>
  rabtaSync.repair?.singleRelay
    ? "Single relay"
    : rabtaSync.repair?.hasCompletedAudit
      ? `${rabtaSync.consistencyPct}% range`
      : "Auditing",
);

const syncTitle = computed(
  () =>
    `${syncStatusLabel.value} · ${rabtaSync.onlineServers} of ${rabtaSync.totalServers} online · ` +
    `${rabtaSync.ourTotalEvents.toLocaleString()} items · ${syncTelemetry.value}`,
);

const displayName = computed(
  () => identity.profileName?.trim() || pubkeyName(identity.pubkeyHex),
);

const greeting = computed(() => {
  const hour = new Date(nowTick.value).getHours();
  const part = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return `${part}, ${displayName.value}`;
});

const todayLabel = computed(() =>
  new Date(nowTick.value).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }),
);

// Cached vault counts and items for row meta and the Attention & Recent strip.
const noteItems = ref([]);
const taskItems = ref([]);
const itemCounts = ref({
  notes: 0,
  passwords: 0,
  bookmarks: 0,
  tasks: taskCounts([]),
});

let alive = true;
let loadToken = 0;

async function loadCounts() {
  const privkey = identity.privkeyHex;
  const pubkey = identity.pubkeyHex;
  if (!privkey || !pubkey) return;
  const token = ++loadToken;
  const [tasks, notes, bookmarks, passwords] = await Promise.all([
    getTasksCached(privkey, pubkey).catch(() => null),
    getNotesCached(privkey, pubkey).catch(() => null),
    getBookmarksCached(privkey, pubkey).catch(() => null),
    getPasswordsCached(privkey, pubkey).catch(() => null),
  ]);
  if (!alive || token !== loadToken) return;
  taskItems.value = tasks?.items || [];
  noteItems.value = notes?.items || [];
  itemCounts.value = {
    notes: notes?.items?.length || 0,
    passwords: passwords?.items?.length || 0,
    bookmarks: bookmarks?.items?.length || 0,
    tasks: taskCounts(taskItems.value),
  };
}

const dueTaskCount = computed(
  () => itemCounts.value.tasks.overdue + itemCounts.value.tasks.today,
);

function rowMetaFor(name) {
  if (name === "Chat" && unreadTotal.value > 0) {
    return { text: `${unreadTotal.value} unread`, tone: "primary" };
  }
  if (name === "Tasks" && dueTaskCount.value > 0) {
    return { text: `${dueTaskCount.value} due`, tone: "warn" };
  }
  if (name === "Tasks" && itemCounts.value.tasks.open > 0) {
    return { text: `${itemCounts.value.tasks.open} open`, tone: "" };
  }
  if (name === "Notes" && itemCounts.value.notes > 0) {
    return { text: String(itemCounts.value.notes), tone: "" };
  }
  if (name === "Passwords" && itemCounts.value.passwords > 0) {
    return { text: String(itemCounts.value.passwords), tone: "" };
  }
  if (name === "Bookmarks" && itemCounts.value.bookmarks > 0) {
    return { text: String(itemCounts.value.bookmarks), tone: "" };
  }
  return null;
}

const quickActions = [
  { label: "Chat", to: "/chat/new", accent: "var(--app-primary)" },
  { label: "Note", to: "/notes/new", accent: "var(--app-warning)" },
  { label: "Task", to: "/tasks/new", accent: "var(--app-success)" },
];

const deskIcons = {
  chat: MessageCircle,
  note: FileText,
  task: CircleCheckBig,
};

// Priority queue + recent work: unread chats & due tasks surface first,
// then recently updated chats/notes/tasks (sorted *before* slicing).
const deskItems = computed(() => {
  const now = nowTick.value;
  const rows = [];

  for (const c of conversations.value) {
    if (!c.displayName) continue;
    const ts = Number(c.lastMessageTs) || 0;
    const unread = Number(c.unreadCount) || 0;
    if (!unread && !ts) continue;
    rows.push({
      key: `chat:${c.roomId}`,
      type: "chat",
      title: c.displayName,
      subtitle: unread > 0 ? `${unread} unread message${unread === 1 ? "" : "s"}` : c.isGroup ? "Group chat" : "Direct message",
      badge: unread > 0 ? `${unread} unread` : "Chat",
      badgeTone: unread > 0 ? "primary" : "",
      priority: unread > 0 ? 0 : 2,
      ts,
      to: c.isGroup ? `/chat/group:${c.roomId}` : `/chat/dm:${c.roomId}`,
      accent: "var(--app-primary)",
    });
  }

  for (const t of taskItems.value) {
    if (!t?.id || t.done) continue;
    const bucket = taskBucket(t, now);
    const due = formatTaskDue(t, now);
    const updatedTs = Number(t.updatedAt) || 0;
    const isUrgent = bucket === "overdue" || bucket === "today";
    if (!isUrgent && !updatedTs) continue;
    rows.push({
      key: `task:${t.id}`,
      type: "task",
      title: t.title || "Task",
      subtitle: isUrgent ? `Task · ${due.text}` : due.text ? `Task · due ${due.text}` : "Open task",
      badge: isUrgent ? due.text : "Task",
      badgeTone: isUrgent ? "warn" : "",
      priority: bucket === "overdue" ? 0 : bucket === "today" ? 1 : 2,
      ts: isUrgent ? Number(t.dueAt) || updatedTs : updatedTs,
      to: `/tasks/${t.id}`,
      accent: "var(--app-success)",
    });
  }

  for (const n of noteItems.value) {
    if (!n?.id) continue;
    const ts = Number(n.updatedAt) || 0;
    if (!ts) continue;
    rows.push({
      key: `note:${n.id}`,
      type: "note",
      title: n.title || "Note",
      subtitle: n.tags?.length ? `Note · #${n.tags[0]}` : "Encrypted note",
      badge: "Note",
      badgeTone: "",
      priority: 2,
      ts,
      to: `/notes/${n.id}`,
      accent: "var(--app-warning)",
    });
  }

  return rows
    .sort((a, b) => a.priority - b.priority || b.ts - a.ts)
    .slice(0, 5)
    .map((item) => ({
      ...item,
      age: item.ts ? relativeTime(item.ts, now) : "",
    }));
});

const spotlight = computed(
  () => HOME_INTEGRATIONS[dailySpotlightIndex(nowTick.value)],
);

// Adaptive monthly funding state: reads local cache immediately (no flash
// of fake 0%), refreshes in the background, and stays quiet when offline.
function readDismissedFundingMonth() {
  if (typeof localStorage === "undefined") return "";
  try {
    return localStorage.getItem(FUNDING_BANNER_DISMISS_KEY) || "";
  } catch {
    return "";
  }
}

const fundingStats = ref(getCachedMonthlyStatsSync());
const fundingDismissedMonth = ref(readDismissedFundingMonth());
const supportExpanded = ref(false);

const fundingState = computed(() =>
  computeFundingState({
    stats: fundingStats.value,
    nowMs: nowTick.value,
    dismissedMonth: fundingDismissedMonth.value,
  }),
);

function dismissFundingBanner() {
  const month = fundingState.value.monthKey;
  fundingDismissedMonth.value = month;
  try {
    localStorage.setItem(FUNDING_BANNER_DISMISS_KEY, month);
  } catch {}
}

function loadFundingStats() {
  getMonthlyStats()
    .then((res) => {
      if (!alive) return;
      // Only overwrite with verified stats; failed fetches stay quiet.
      if (res?.verified) fundingStats.value = res;
    })
    .catch(() => {});
}

function rowDelay(groupIndex, itemIndex) {
  return `${(groupIndex * 4 + itemIndex) * 28 + 80}ms`;
}

function onVisibilityChange() {
  if (document.hidden) return;
  nowTick.value = Date.now();
  void loadCounts();
}

watch(
  () => identity.pubkeyHex,
  (pk, prev) => {
    if (pk && pk !== prev) void loadCounts();
  },
);

onMounted(() => {
  void loadCounts();
  loadFundingStats();
  document.addEventListener("visibilitychange", onVisibilityChange);
  clockTimer = window.setInterval(() => {
    nowTick.value = Date.now();
  }, 60_000);
});

onUnmounted(() => {
  alive = false;
  document.removeEventListener("visibilitychange", onVisibilityChange);
  if (clockTimer) clearInterval(clockTimer);
});
</script>

<template>
  <main class="home-view">
    <div class="home-view__inner">
      <!-- Slim header: greeting, live sync pill, theme toggle, avatar -->
      <header class="home-head">
        <div class="home-head__text">
          <p class="home-head__eyebrow">{{ todayLabel }}</p>
          <h1 class="home-head__title">{{ greeting }}</h1>
        </div>

        <div class="home-head__controls">
          <RouterLink
            to="/rabta-sync"
            class="home-sync-pill"
            :title="syncTitle"
            :aria-label="`Rabta Sync: ${syncTitle}`"
          >
            <span
              class="home-sync-pill__dot"
              :class="[
                `home-sync-pill__dot--${syncState}`,
                { 'home-sync-pill__dot--live': rabtaSync.isSyncing },
              ]"
              aria-hidden="true"
            />
            <span class="home-sync-pill__text">{{ syncPillText }}</span>
          </RouterLink>

          <button
            type="button"
            class="home-icon-btn"
            :aria-pressed="theme.isDark"
            :aria-label="theme.isDark ? 'Switch to light mode' : 'Switch to dark mode'"
            @click="theme.toggle()"
          >
            <component
              :is="theme.isDark ? Moon : Sun"
              class="home-icon-btn__svg"
              :stroke-width="1.8"
              aria-hidden="true"
            />
          </button>

          <RouterLink
            to="/me"
            class="home-avatar-link"
            aria-label="Your profile and identity"
          >
            <RoboAvatar :pubkey="identity.pubkeyHex" size="sm" rounded="md" />
          </RouterLink>
        </div>
      </header>

      <!-- Command bar + one-tap quick create -->
      <section class="home-command" aria-label="Search and quick actions">
        <button
          type="button"
          class="home-jump"
          :aria-label="`Open command palette (${palette.shortcutLabel})`"
          @click="palette.open($event.currentTarget)"
        >
          <Search class="home-jump__icon" :stroke-width="2" aria-hidden="true" />
          <span class="home-jump__text">Jump to a page, action, chat, note or task…</span>
          <kbd class="home-jump__kbd">{{ palette.shortcutLabel }}</kbd>
        </button>

        <div class="home-quick" role="group" aria-label="Create new">
          <RouterLink
            v-for="action in quickActions"
            :key="action.to"
            :to="action.to"
            class="home-quick__btn"
            :style="{ '--accent': action.accent }"
          >
            <Plus class="home-quick__icon" :stroke-width="2.1" aria-hidden="true" />
            <span>{{ action.label }}</span>
          </RouterLink>
        </div>
      </section>

      <!-- Attention & recent activity -->
      <section class="home-desk" aria-label="Attention and recent">
        <div class="home-section-head">
          <h2 class="home-section-label">Attention &amp; recent</h2>
          <span v-if="unreadTotal || dueTaskCount" class="home-section-summary">
            <template v-if="unreadTotal">{{ unreadTotal }} unread</template>
            <template v-if="unreadTotal && dueTaskCount"> · </template>
            <template v-if="dueTaskCount">{{ dueTaskCount }} due</template>
          </span>
        </div>

        <div v-if="deskItems.length" class="home-desk__list">
          <RouterLink
            v-for="(item, index) in deskItems"
            :key="item.key"
            :to="item.to"
            class="home-desk-row"
            :style="{
              '--accent': item.accent,
              '--row-delay': `${index * 30 + 60}ms`,
            }"
          >
            <component
              :is="deskIcons[item.type]"
              class="home-desk-row__icon"
              :stroke-width="1.8"
              aria-hidden="true"
            />
            <span class="home-desk-row__main">
              <span class="home-desk-row__title">{{ item.title }}</span>
              <span class="home-desk-row__sub">{{ item.subtitle }}</span>
            </span>
            <span class="home-desk-row__side">
              <span
                class="home-pill"
                :class="item.badgeTone && `home-pill--${item.badgeTone}`"
              >
                {{ item.badge }}
              </span>
              <span v-if="item.age" class="home-desk-row__age">{{ item.age }}</span>
              <ChevronRight class="home-desk-row__chev" :stroke-width="2" aria-hidden="true" />
            </span>
          </RouterLink>
        </div>
        <p v-else class="home-desk__empty">
          All quiet — nothing unread, due, or recently updated on this device yet.
        </p>
      </section>

      <!-- Balanced 3-column index (4 / 4 / 4) -->
      <section class="home-index" aria-label="Destinations">
        <div
          v-for="(group, groupIndex) in HOME_NAV_GROUPS"
          :key="group.label"
          class="home-group"
        >
          <h2 class="home-section-label">{{ group.label }}</h2>
          <div class="home-group__list">
            <RouterLink
              v-for="(item, itemIndex) in group.items"
              :key="item.to"
              :to="item.to"
              class="home-nav-row"
              :style="{
                '--accent': item.accent,
                '--row-delay': rowDelay(groupIndex, itemIndex),
              }"
            >
              <component
                :is="item.icon"
                class="home-nav-row__icon"
                :stroke-width="1.8"
                aria-hidden="true"
              />
              <span class="home-nav-row__label">{{ item.name }}</span>
              <span class="home-nav-row__side">
                <span
                  v-if="rowMetaFor(item.name)"
                  class="home-pill"
                  :class="
                    rowMetaFor(item.name).tone &&
                    `home-pill--${rowMetaFor(item.name).tone}`
                  "
                >
                  {{ rowMetaFor(item.name).text }}
                </span>
                <ChevronRight
                  class="home-nav-row__chev"
                  :stroke-width="2"
                  aria-hidden="true"
                />
              </span>
            </RouterLink>
          </div>
        </div>
      </section>

      <!-- Adaptive funding strip: only shown on verified <50% past day 10 -->
      <FundingGoalBanner
        v-if="fundingState.mode === 'needs-help'"
        :pct="fundingState.pct"
        :received-sat="fundingState.receivedSat"
        :goal-sat="fundingState.goalSat"
        :remaining-sat="fundingState.remainingSat"
        @dismiss="dismissFundingBanner"
      />

      <!-- Quiet bottom footer: daily spotlight, GitHub, support -->
      <footer class="home-footer">
        <div class="home-footer__meta">
          <RouterLink :to="spotlight.to" class="home-spotlight">
            <span class="home-spotlight__eyebrow">Spotlight · {{ spotlight.tagline }}</span>
            <span class="home-spotlight__title">
              {{ spotlight.name }}
              <ChevronRight class="home-spotlight__chev" :stroke-width="2" aria-hidden="true" />
            </span>
            <span class="home-spotlight__desc">{{ spotlight.description }}</span>
          </RouterLink>

          <a
            class="home-github"
            href="https://github.com/besoeasy/gupt"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub — besoeasy/gupt (opens in a new tab)"
          >
            <span class="home-github__label">Open source</span>
            <span class="home-github__repo">
              besoeasy/gupt
              <ArrowUpRight class="home-github__ext" :stroke-width="2" aria-hidden="true" />
            </span>
          </a>
        </div>

        <div class="home-support">
          <h2 class="home-section-label">Support</h2>
          <template v-if="fundingState.mode === 'met' && !supportExpanded">
            <button
              type="button"
              class="home-goal-met"
              :aria-expanded="supportExpanded"
              @click="supportExpanded = true"
            >
              <span class="home-goal-met__dot" aria-hidden="true" />
              <span>Goal met · Thank you</span>
            </button>
          </template>
          <DonationOptions v-else />
        </div>
      </footer>
    </div>
  </main>
</template>

<style scoped>
.home-view {
  position: relative;
  min-height: 100%;
  padding-bottom: var(--app-space-7);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 240ms var(--app-ease-standard) both;
}

.home-view__inner {
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-5) var(--app-gutter) 0;
}

/* Header */
.home-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);
  padding-bottom: var(--app-space-4);
  border-bottom: 1px solid var(--app-border);
  animation: ledger-rise 380ms var(--app-ease-emphasized) both;
}

.home-head__text {
  min-width: 0;
}

.home-head__eyebrow {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-head__title {
  margin: 4px 0 0;
  font-size: clamp(1.35rem, 3.2vw, 1.7rem);
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.02em;
  color: var(--app-text);
  overflow-wrap: anywhere;
}

.home-head__controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.home-sync-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 11px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: var(--app-bg-soft);
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--app-muted);
  text-decoration: none;
  white-space: nowrap;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-sync-pill:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.home-sync-pill__dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  flex-shrink: 0;
  transition: background-color var(--app-dur-base) var(--app-ease-standard);
}

.home-sync-pill__dot--success {
  background: var(--app-success);
}

.home-sync-pill__dot--warning {
  background: var(--app-warning);
}

.home-sync-pill__dot--danger {
  background: var(--app-danger);
}

.home-sync-pill__dot--muted {
  background: var(--app-muted-2);
}

.home-sync-pill__dot--live {
  animation: ledger-dot-pulse 1.2s ease-out infinite;
}

@media (max-width: 34rem) {
  .home-sync-pill__text {
    display: none;
  }

  .home-sync-pill {
    width: 36px;
    padding: 0;
    justify-content: center;
  }
}

.home-icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: transparent;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-icon-btn__svg {
  width: 17px;
  height: 17px;
  transition: transform var(--app-dur-base) var(--app-ease-spring);
}

.home-icon-btn:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.home-avatar-link {
  display: inline-flex;
  border-radius: var(--app-radius-md);
  transition: transform var(--app-dur-fast) var(--app-ease-spring);
}

.home-avatar-link:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

/* Command bar + quick actions */
.home-command {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: var(--app-space-4);
  animation: ledger-rise 400ms var(--app-ease-emphasized) 40ms both;
}

@media (min-width: 48rem) {
  .home-command {
    flex-direction: row;
    align-items: center;
  }
}

.home-jump {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
  height: 42px;
  padding: 0 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-muted);
  font-size: var(--app-text-body);
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.home-jump:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.home-jump__icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  color: var(--app-muted-2);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.home-jump__text {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.home-jump__kbd {
  flex-shrink: 0;
  padding: 3px 6px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-bg);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1;
  color: var(--app-muted-2);
}

@media (hover: none) {
  .home-jump__kbd {
    display: none;
  }
}

.home-quick {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

@media (min-width: 48rem) {
  .home-quick {
    display: flex;
    flex-shrink: 0;
  }
}

.home-quick__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 42px;
  padding: 0 13px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg-soft);
  color: var(--app-text);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-spring);
}

.home-quick__btn:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.home-quick__icon {
  width: 14px;
  height: 14px;
  color: var(--accent, var(--app-primary));
}

/* Shared section heading */
.home-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--app-space-3);
  margin-bottom: var(--app-space-2);
}

.home-section-label {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-section-summary {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--app-muted);
}

/* Shared pill badge */
.home-pill {
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1;
  padding: 3px 7px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: var(--app-bg-soft);
  color: var(--app-muted);
  white-space: nowrap;
}

.home-pill--primary {
  border-color: transparent;
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

.home-pill--warn {
  border-color: transparent;
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

/* Attention & recent hairline ledger */
.home-desk {
  margin-top: var(--app-space-5);
  animation: ledger-rise 420ms var(--app-ease-emphasized) 70ms both;
}

.home-desk__list {
  border-top: 1px solid var(--app-border);
}

.home-desk-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 8px;
  border-bottom: 1px solid var(--app-border);
  color: var(--app-text);
  text-decoration: none;
  animation: home-row-in 380ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--row-delay, 0ms);
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-desk-row:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.home-desk-row__icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--accent, var(--app-muted));
}

.home-desk-row__main {
  display: flex;
  flex-direction: column;
  gap: 1px;
  flex: 1;
  min-width: 0;
}

.home-desk-row__title {
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.home-desk-row__sub {
  font-size: 12px;
  color: var(--app-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.home-desk-row__side {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.home-desk-row__age {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--app-muted-2);
  white-space: nowrap;
}

@media (max-width: 34rem) {
  .home-desk-row__age {
    display: none;
  }
}

.home-desk-row__chev,
.home-nav-row__chev,
.home-spotlight__chev,
.home-github__ext {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  color: var(--app-muted-2);
  transition:
    transform var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.home-desk__empty {
  margin: 0;
  padding: 14px 0;
  border-top: 1px solid var(--app-border);
  border-bottom: 1px solid var(--app-border);
  font-size: var(--app-text-body);
  color: var(--app-muted);
}

/* Balanced 3-column directory grid (4 / 4 / 4) */
.home-index {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-5);
  margin-top: var(--app-space-6);
}

@media (min-width: 52rem) {
  .home-index {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--app-space-5);
  }
}

.home-group__list {
  margin-top: var(--app-space-2);
  border-top: 1px solid var(--app-border);
}

.home-nav-row {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 8px;
  border-bottom: 1px solid var(--app-border);
  color: var(--app-text);
  text-decoration: none;
  animation: home-row-in 380ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--row-delay, 0ms);
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-nav-row:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.home-nav-row__icon {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  color: var(--app-muted);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.home-nav-row:focus-visible .home-nav-row__icon {
  color: var(--accent, var(--app-text));
}

.home-nav-row__label {
  font-size: 14.5px;
  font-weight: 500;
  letter-spacing: -0.005em;
}

.home-nav-row__side {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-left: auto;
}

/* Quiet bottom footer */
.home-footer {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-5);
  margin-top: var(--app-space-6);
  padding-top: var(--app-space-5);
  border-top: 1px solid var(--app-border);
}

@media (min-width: 52rem) {
  .home-footer {
    grid-template-columns: minmax(0, 1fr) 300px;
    gap: var(--app-space-6);
  }
}

.home-footer__meta {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  min-width: 0;
}

.home-spotlight {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 8px 10px;
  margin-inline: -10px;
  border-radius: var(--app-radius-md);
  color: var(--app-text);
  text-decoration: none;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-spotlight:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.home-spotlight__eyebrow {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-spotlight__title {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.home-spotlight__desc {
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--app-muted);
}

.home-github {
  display: inline-flex;
  flex-direction: column;
  gap: 2px;
  align-self: flex-start;
  padding: 6px 10px;
  margin-inline: -10px;
  border-radius: var(--app-radius-md);
  color: var(--app-text);
  text-decoration: none;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-github:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.home-github__label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-github__repo {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--app-muted);
}

.home-support {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  min-width: 0;
}

.home-goal-met {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  align-self: flex-start;
  padding: 7px 12px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: var(--app-primary-soft);
  color: var(--app-primary);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-spring);
}

.home-goal-met:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.home-goal-met__dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--app-primary);
}

/* Hover states guarded for pointer devices */
@media (hover: hover) {
  .home-goal-met:hover {
    border-color: var(--app-primary);
    transform: translateY(-1px);
  }

  .home-sync-pill:hover,
  .home-icon-btn:hover,
  .home-jump:hover,
  .home-quick__btn:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
    background: var(--app-surface-raised);
  }

  .home-icon-btn:hover .home-icon-btn__svg {
    transform: rotate(-12deg);
  }

  .home-avatar-link:hover {
    transform: scale(1.04);
  }

  .home-jump:hover .home-jump__icon {
    color: var(--app-text);
  }

  .home-quick__btn:hover {
    transform: translateY(-1px);
  }

  .home-desk-row:hover,
  .home-nav-row:hover,
  .home-spotlight:hover,
  .home-github:hover {
    background: var(--app-surface-raised);
  }

  .home-nav-row:hover .home-nav-row__icon {
    color: var(--accent, var(--app-text));
  }

  .home-desk-row:hover .home-desk-row__chev,
  .home-nav-row:hover .home-nav-row__chev,
  .home-spotlight:hover .home-spotlight__chev {
    color: var(--app-text);
    transform: translateX(2px);
  }

  .home-github:hover .home-github__repo,
  .home-github:hover .home-github__ext {
    color: var(--app-text);
  }

  .home-github:hover .home-github__ext {
    transform: translate(2px, -2px);
  }
}

@keyframes home-row-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-view,
  .home-head,
  .home-command,
  .home-desk,
  .home-desk-row,
  .home-nav-row {
    animation: none;
  }

  .home-sync-pill,
  .home-sync-pill__dot,
  .home-icon-btn,
  .home-icon-btn__svg,
  .home-avatar-link,
  .home-jump,
  .home-jump__icon,
  .home-quick__btn,
  .home-desk-row,
  .home-desk-row__chev,
  .home-nav-row,
  .home-nav-row__icon,
  .home-nav-row__chev,
  .home-spotlight,
  .home-spotlight__chev,
  .home-github,
  .home-github__ext,
  .home-goal-met {
    transition: none;
  }

  .home-sync-pill__dot--live {
    animation: none;
  }
}
</style>
