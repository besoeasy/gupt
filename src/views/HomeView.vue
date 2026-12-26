<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import {
  ArrowUpRight,
  Bookmark,
  ChevronRight,
  CircleCheckBig,
  FileText,
  KeyRound,
  MessageCircle,
  Moon,
  Plus,
  Search,
  Sun,
} from "@/icons";
import FundingGoalBanner from "@/components/FundingGoalBanner.vue";
import { HOME_NAV_GROUPS } from "@/config/navigation";
import { useCommandPalette } from "@/composables/useCommandPalette";
import { useConversations } from "@/composables/useConversations";
import { pubkeyName } from "@/lib/crypto";
import { bookmarkHostname, getBookmarksCached } from "@/lib/bookmarks";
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

const syncCount = computed(() =>
  rabtaSync.totalServers ? `${rabtaSync.onlineServers}/${rabtaSync.totalServers}` : "",
);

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

const greetingPrefix = computed(() => {
  const hour = new Date(nowTick.value).getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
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
const bookmarkItems = ref([]);
const passwordItems = ref([]);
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
  bookmarkItems.value = bookmarks?.items || [];
  passwordItems.value = (passwords?.items || []).map((p) => ({
    id: p.id,
    title: p.title,
    username: p.username,
    email: p.email,
    uris: p.uris,
    updatedAt: p.updatedAt,
    createdAt: p.createdAt,
  }));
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
  { label: "New chat", to: "/chat/new", icon: MessageCircle, accent: "var(--app-primary)" },
  { label: "New note", to: "/notes/new", icon: FileText, accent: "var(--app-warning)" },
  { label: "New task", to: "/tasks/new", icon: CircleCheckBig, accent: "var(--app-success)" },
];

const deskIcons = {
  chat: MessageCircle,
  note: FileText,
  task: CircleCheckBig,
  bookmark: Bookmark,
  password: KeyRound,
};

// Most recent work across every local vault type. Attention stays visible as
// row badges and the header summary, while recency decides the order so notes,
// bookmarks, passwords and tasks are not crowded out by chat activity.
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
      subtitle: c.isGroup ? "Group chat" : "Direct message",
      badge: unread > 0 ? `${unread} unread` : "",
      badgeTone: unread > 0 ? "primary" : "",
      ts,
      to: c.isGroup ? `/chat/group:${c.roomId}` : `/chat/dm:${c.roomId}`,
      accent: "var(--app-primary)",
    });
  }

  for (const t of taskItems.value) {
    if (!t?.id) continue;
    const bucket = taskBucket(t, now);
    const due = formatTaskDue(t, now);
    const ts = Number(t.updatedAt || t.createdAt) || 0;
    if (!ts) continue;
    const isUrgent = !t.done && (bucket === "overdue" || bucket === "today");
    rows.push({
      key: `task:${t.id}`,
      type: "task",
      title: t.title || "Task",
      subtitle: t.done
        ? "Completed task"
        : isUrgent
          ? "Open task"
          : due.text
            ? `Task · due ${due.text}`
            : "Open task",
      badge: isUrgent ? due.text : "",
      badgeTone: isUrgent ? "warn" : "",
      ts,
      to: `/tasks/${t.id}`,
      accent: "var(--app-success)",
    });
  }

  for (const n of noteItems.value) {
    if (!n?.id) continue;
    const ts = Number(n.updatedAt || n.createdAt) || 0;
    if (!ts) continue;
    rows.push({
      key: `note:${n.id}`,
      type: "note",
      title: n.title || "Note",
      subtitle: n.tags?.length ? `Note · #${n.tags[0]}` : "Encrypted note",
      badge: "",
      badgeTone: "",
      ts,
      to: `/notes/${n.id}`,
      accent: "var(--app-warning)",
    });
  }

  for (const b of bookmarkItems.value) {
    if (!b?.id) continue;
    const ts = Number(b.updatedAt || b.createdAt) || 0;
    if (!ts) continue;
    const host = bookmarkHostname(b.url);
    rows.push({
      key: `bookmark:${b.id}`,
      type: "bookmark",
      title: b.title || host || "Bookmark",
      subtitle: b.tags?.length ? `Bookmark · #${b.tags[0]}` : host ? `Bookmark · ${host}` : "Saved link",
      badge: "",
      badgeTone: "",
      ts,
      to: `/bookmarks/${b.id}`,
      accent: "var(--app-accent-heart)",
    });
  }

  for (const p of passwordItems.value) {
    if (!p?.id) continue;
    const ts = Number(p.updatedAt || p.createdAt) || 0;
    if (!ts) continue;
    const detail = p.username || p.email || bookmarkHostname(p.uris?.[0]);
    rows.push({
      key: `password:${p.id}`,
      type: "password",
      title: p.title || "Password",
      subtitle: detail ? `Password · ${detail}` : "Vault entry",
      badge: "",
      badgeTone: "",
      ts,
      to: `/passwords/${p.id}`,
      accent: "var(--app-warning-strong)",
    });
  }

  return rows
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 5)
    .map((item) => ({
      ...item,
      age: item.ts ? relativeTime(item.ts, now) : "",
    }));
});

const GITHUB_REPO_URL = "https://github.com/besoeasy/gupt";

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

const createOpen = ref(false);
const createTrigger = ref(null);
const createMenu = ref(null);

function toggleCreate() {
  createOpen.value = !createOpen.value;
}

function closeCreate({ restoreFocus = false } = {}) {
  if (!createOpen.value) return;
  createOpen.value = false;
  if (restoreFocus) createTrigger.value?.focus();
}

function onDocumentPointerDown(event) {
  if (!createOpen.value) return;
  const target = event.target;
  if (createMenu.value?.contains(target) || createTrigger.value?.contains(target)) return;
  closeCreate();
}

function onDocumentKeydown(event) {
  if (event.key !== "Escape" || !createOpen.value) return;
  closeCreate({ restoreFocus: true });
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

watch(
  () => palette.isOpen.value,
  (open) => {
    if (open) closeCreate();
  },
);

onMounted(() => {
  void loadCounts();
  loadFundingStats();
  document.addEventListener("visibilitychange", onVisibilityChange);
  document.addEventListener("pointerdown", onDocumentPointerDown);
  document.addEventListener("keydown", onDocumentKeydown);
  clockTimer = window.setInterval(() => {
    nowTick.value = Date.now();
  }, 60_000);
});

onUnmounted(() => {
  alive = false;
  document.removeEventListener("visibilitychange", onVisibilityChange);
  document.removeEventListener("pointerdown", onDocumentPointerDown);
  document.removeEventListener("keydown", onDocumentKeydown);
  if (clockTimer) clearInterval(clockTimer);
});
</script>

<template>
  <main class="home-view">
    <div class="home-view__inner">
      <!-- Slim header: greeting, live sync status, theme toggle -->
      <header class="home-head">
        <div class="home-head__text">
          <p class="home-head__eyebrow">{{ todayLabel }}</p>
          <h1 class="home-head__title">
            <span class="home-head__greet">{{ greetingPrefix }},</span>
            <span class="home-head__name">{{ displayName }}</span>
          </h1>
        </div>

        <div class="home-head__cluster">
          <RouterLink
            to="/rabta-sync"
            class="home-sync-link"
            :title="syncTitle"
            :aria-label="`Rabta Sync: ${syncTitle}`"
          >
            <span
              class="home-sync-dot"
              :class="[
                `home-sync-dot--${syncState}`,
                { 'home-sync-dot--live': rabtaSync.isSyncing },
              ]"
              aria-hidden="true"
            />
            <span class="home-sync-word">{{ syncStatusLabel }}</span>
            <span v-if="syncCount" class="home-sync-count">{{ syncCount }}</span>
          </RouterLink>

          <span class="home-head__rule" aria-hidden="true" />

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
        </div>
      </header>

      <!-- Command bar -->
      <section class="home-command" aria-label="Search">
        <button
          type="button"
          class="home-jump"
          aria-haspopup="dialog"
          :aria-expanded="palette.isOpen.value"
          :aria-label="`Search, jump, or create (${palette.shortcutLabel})`"
          :title="`Search, jump, or create (${palette.shortcutLabel})`"
          @click="palette.open($event.currentTarget)"
        >
          <Search class="home-jump__icon" :stroke-width="2" aria-hidden="true" />
          <span class="home-jump__text">Search, jump, or create…</span>
          <ChevronRight class="home-jump__go" :stroke-width="2" aria-hidden="true" />
          <kbd class="home-jump__kbd">{{ palette.shortcutLabel }}</kbd>
        </button>

        <button
          ref="createTrigger"
          type="button"
          class="home-create"
          aria-label="Create new"
          :aria-expanded="createOpen"
          aria-controls="home-create-menu"
          @click="toggleCreate"
        >
          <Plus class="home-create__icon" :stroke-width="2.1" aria-hidden="true" />
        </button>

        <Transition name="home-create-menu">
          <nav
            v-if="createOpen"
            id="home-create-menu"
            ref="createMenu"
            class="home-create__menu"
            aria-label="Create new"
          >
            <RouterLink
              v-for="action in quickActions"
              :key="action.to"
              :to="action.to"
              class="home-create__item"
              :style="{ '--accent': action.accent }"
              @click="closeCreate()"
            >
              <component
                :is="action.icon"
                class="home-create__item-icon"
                :stroke-width="1.8"
                aria-hidden="true"
              />
              <span>{{ action.label }}</span>
            </RouterLink>
          </nav>
        </Transition>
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
                v-if="item.badge"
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

      <!-- Adaptive funding card -->
      <FundingGoalBanner
        :mode="fundingState.mode"
        :pct="fundingState.pct"
        :received-sat="fundingState.receivedSat"
        :goal-sat="fundingState.goalSat"
        :remaining-sat="fundingState.remainingSat"
        @dismiss="dismissFundingBanner"
      />

      <!-- Quiet open-source repository link -->
      <section class="home-oss" aria-label="Open source repository">
        <a
          class="home-gh-link"
          :href="GITHUB_REPO_URL"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Star besoeasy/gupt on GitHub (opens in a new tab)"
        >
          <svg class="home-gh-link__mark" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 2.2a9.8 9.8 0 0 0-3.1 19.1c.5.1.7-.2.7-.5v-1.8c-2.7.6-3.3-1.2-3.3-1.2-.4-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.2-.2-4.5-1.1-4.5-4.9 0-1.1.4-2 1-2.6-.1-.2-.4-1.2.1-2.5 0 0 .8-.3 2.7 1a9.4 9.4 0 0 1 4.9 0c1.9-1.3 2.7-1 2.7-1 .5 1.3.2 2.3.1 2.5.6.7 1 1.5 1 2.6 0 3.8-2.3 4.6-4.5 4.9.4.3.7.9.7 1.8v2.7c0 .3.2.6.7.5A9.8 9.8 0 0 0 12 2.2Z"
            />
          </svg>
          <span class="home-gh-link__repo">besoeasy/gupt</span>
          <span class="home-gh-link__cta">
            Star on GitHub
            <ArrowUpRight class="home-gh-link__ext" :stroke-width="2" aria-hidden="true" />
          </span>
        </a>
      </section>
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

/* Header — quiet ledger: one control cluster, name-led greeting */
.home-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-5);
  padding-bottom: var(--app-space-4);
  border-bottom: 1px solid var(--app-border);
  animation: ledger-rise 380ms var(--app-ease-emphasized) both;
}

.home-head__text {
  min-width: 0;
}

.home-head__eyebrow {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 550;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-head__eyebrow::before {
  content: "";
  width: 14px;
  height: 1px;
  flex-shrink: 0;
  background: var(--app-border-strong);
}

.home-head__title {
  margin: 5px 0 0;
  font-size: clamp(1.35rem, 3.2vw, 1.7rem);
  line-height: 1.12;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
}

.home-head__greet {
  font-weight: 440;
  color: var(--app-text-soft);
}

.home-head__name {
  font-weight: 640;
  color: var(--app-text);
}

.home-head__cluster {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  height: 44px;
  padding: 4px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  box-shadow: 0 1px 0 color-mix(in oklab, var(--app-text) 4%, transparent);
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-head__rule {
  width: 1px;
  height: 18px;
  flex-shrink: 0;
  margin: 0 2px;
  background: var(--app-border);
}

.home-sync-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 9px 0 8px;
  border-radius: var(--app-radius-sm);
  text-decoration: none;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-sync-link:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.home-sync-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 999px;
  background: currentColor;
  box-shadow: 0 0 0 4px color-mix(in oklab, currentColor 14%, transparent);
  color: var(--app-muted-2);
  transition: color var(--app-dur-base) var(--app-ease-standard);
}

.home-sync-dot--success {
  color: var(--app-success);
}

.home-sync-dot--warning {
  color: var(--app-warning);
}

.home-sync-dot--danger {
  color: var(--app-danger);
}

.home-sync-dot--muted {
  color: var(--app-muted-2);
}

.home-sync-dot--live {
  animation: ledger-dot-pulse 1.2s ease-out infinite;
}

.home-sync-word {
  font-size: 12px;
  font-weight: 550;
  color: var(--app-text-soft);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.home-sync-count {
  padding: 3px 5px;
  border: 1px solid var(--app-border);
  border-radius: 5px;
  background: var(--app-bg-soft);
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  line-height: 1;
  color: var(--app-muted);
  white-space: nowrap;
}

.home-icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-icon-btn__svg {
  width: 15px;
  height: 15px;
  transition: transform var(--app-dur-base) var(--app-ease-spring);
}

.home-icon-btn:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

@media (max-width: 34rem) {
  .home-head {
    gap: var(--app-space-3);
  }

  .home-sync-word {
    display: none;
  }

  .home-sync-link {
    padding-inline: 7px;
  }
}

/* Command bar */
.home-command {
  position: relative;
  margin-top: var(--app-space-4);
  animation: ledger-rise 400ms var(--app-ease-emphasized) 40ms both;
}

.home-jump {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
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
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.home-jump:active {
  transform: translateY(1px);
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

.home-jump__go {
  display: none;
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  color: var(--app-muted-2);
  transition:
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.home-jump__kbd {
  flex-shrink: 0;
  padding: 3px 6px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-bg);
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  line-height: 1;
  color: var(--app-muted-2);
}

.home-create {
  display: none;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: var(--app-touch-h);
  height: var(--app-touch-h);
  padding: 0;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text-soft);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.home-create:active {
  transform: scale(0.96);
}

.home-create:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.home-create__icon {
  width: 18px;
  height: 18px;
  transition: transform var(--app-dur-base) var(--app-ease-spring);
}

.home-create__menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 20;
  display: none;
  flex-direction: column;
  width: min(200px, 100%);
  padding: 5px;
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  box-shadow: var(--app-shadow);
  transform-origin: top right;
}

.home-create__item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: var(--app-touch-h);
  padding: 0 10px;
  border-radius: var(--app-radius-sm);
  color: var(--app-text);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-create__item:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.home-create__item-icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  color: var(--accent, var(--app-muted));
}

.home-create-menu-enter-active,
.home-create-menu-leave-active {
  transition:
    opacity var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.home-create-menu-enter-from,
.home-create-menu-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}

@media (hover: none), (pointer: coarse) {
  .home-command {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .home-jump {
    flex: 1;
    width: auto;
    height: var(--app-touch-h);
  }

  .home-jump__kbd {
    display: none;
  }

  .home-jump__go {
    display: inline-flex;
  }

  .home-create {
    display: inline-flex;
  }

  .home-create__menu {
    display: flex;
  }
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
  font-size: var(--app-text-label);
  color: var(--app-muted);
}

/* Shared pill badge */
.home-pill {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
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
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
  white-space: nowrap;
}

@media (max-width: 34rem) {
  .home-desk-row {
    gap: 10px;
  }

  .home-desk-row__side {
    gap: 6px;
  }
}

.home-desk-row__chev,
.home-nav-row__chev {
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

/* Hover states guarded for pointer devices */
@media (hover: hover) {
  .home-sync-link:hover,
  .home-icon-btn:hover {
    background: var(--app-surface-soft);
    color: var(--app-text);
  }

  .home-sync-link:hover .home-sync-word {
    color: var(--app-text);
  }

  .home-jump:hover,
  .home-create:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
    background: var(--app-surface-raised);
  }

  .home-icon-btn:hover .home-icon-btn__svg {
    transform: rotate(-12deg);
  }

  .home-jump:hover .home-jump__icon,
  .home-jump:hover .home-jump__go {
    color: var(--app-text);
  }

  .home-jump:hover .home-jump__go {
    transform: translateX(2px);
  }

  .home-create:hover .home-create__icon {
    transform: rotate(90deg);
  }

  .home-create__item:hover {
    background: var(--app-surface-soft);
  }

  .home-desk-row:hover,
  .home-nav-row:hover {
    background: var(--app-surface-raised);
  }

  .home-nav-row:hover .home-nav-row__icon {
    color: var(--accent, var(--app-text));
  }

  .home-desk-row:hover .home-desk-row__chev,
  .home-nav-row:hover .home-nav-row__chev {
    color: var(--app-text);
    transform: translateX(2px);
  }

  .home-gh-link:hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-raised);
  }

  .home-gh-link:hover .home-gh-link__cta {
    color: var(--app-text);
  }

  .home-gh-link:hover .home-gh-link__ext {
    transform: translate(2px, -2px);
  }
}

/* Quiet GitHub repository section below funding card */
.home-oss {
  display: flex;
  justify-content: center;
  margin-top: var(--app-space-4);
  animation: ledger-rise 420ms var(--app-ease-emphasized) 160ms both;
}

.home-gh-link {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 9px 16px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  color: var(--app-text);
  text-decoration: none;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-gh-link:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.home-gh-link__mark {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  fill: currentColor;
}

.home-gh-link__repo {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
}

.home-gh-link__cta {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: var(--app-muted);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.home-gh-link__ext {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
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

@media (pointer: coarse) {
  .home-head__cluster {
    height: 46px;
    padding: 0;
    overflow: hidden;
  }

  .home-head__rule {
    height: 18px;
    margin: 0;
  }

  .home-sync-link {
    height: var(--app-touch-h);
    padding-inline: 10px 8px;
    border-radius: 0;
  }

  .home-icon-btn {
    width: var(--app-touch-h);
    height: var(--app-touch-h);
    border-radius: 0;
  }

  .home-sync-link:focus-visible,
  .home-icon-btn:focus-visible {
    outline-offset: -3px;
  }

  .home-desk-row,
  .home-nav-row {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-view,
  .home-head,
  .home-command,
  .home-desk,
  .home-desk-row,
  .home-nav-row,
  .home-oss {
    animation: none;
  }

  .home-head__cluster,
  .home-sync-link,
  .home-sync-dot,
  .home-sync-word,
  .home-icon-btn,
  .home-icon-btn__svg,
  .home-jump,
  .home-jump__icon,
  .home-jump__go,
  .home-create,
  .home-create__icon,
  .home-create__item,
  .home-create-menu-enter-active,
  .home-create-menu-leave-active,
  .home-desk-row,
  .home-desk-row__chev,
  .home-nav-row,
  .home-nav-row__icon,
  .home-nav-row__chev,
  .home-gh-link,
  .home-gh-link__cta,
  .home-gh-link__ext {
    transition: none;
  }

  .home-jump:active,
  .home-create:active,
  .home-jump:hover .home-jump__go,
  .home-create:hover .home-create__icon {
    transform: none;
  }

  .home-sync-dot--live {
    animation: none;
  }
}
</style>
