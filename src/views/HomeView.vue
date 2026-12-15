<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import {
  Activity,
  ArrowUpRight,
  Bookmark,
  Bot,
  ChevronRight,
  CircleCheckBig,
  FileText,
  KeyRound,
  MessageCircle,
  Moon,
  Newspaper,
  Plug,
  RefreshCw,
  Search,
  Settings,
  Sun,
  UserRound,
  Users,
} from "@/icons";
import HomeRail from "@/components/HomeRail.vue";
import { useConversations } from "@/composables/useConversations";
import { pubkeyName } from "@/lib/crypto";
import { getBookmarksCached } from "@/lib/bookmarks";
import { getNotesCached } from "@/lib/notes";
import { getPasswordsCached } from "@/lib/passwords";
import { getTasksCached } from "@/lib/tasks";
import { taskCounts } from "@/lib/taskFields";
import { useIdentityStore } from "@/stores/identity";
import { useRabtaSyncStore } from "@/stores/rabtaSync";
import { useThemeStore } from "@/stores/theme";

const router = useRouter();
const identity = useIdentityStore();
const rabtaSync = useRabtaSyncStore();
const theme = useThemeStore();
const { conversations, unreadTotal } = useConversations();

// Live sync state for the header status line: the square swatch
// carries the state at a glance, the summary line spells it out.
const syncState = computed(() => {
  if (rabtaSync.isSyncing) return "warning";
  if (rabtaSync.status === "error" || rabtaSync.status === "offline")
    return "danger";
  if (rabtaSync.status === "paused" || rabtaSync.onlineServers === 0)
    return "muted";
  if (rabtaSync.onlineServers < rabtaSync.totalServers) return "warning";
  return "success";
});

const syncDotClass = computed(() => `home-sync__dot--${syncState.value}`);

const syncStatusLabel = computed(() => {
  if (rabtaSync.isSyncing) return "Syncing…";
  if (rabtaSync.status === "error") return "Error";
  if (rabtaSync.status === "offline") return "Offline";
  if (rabtaSync.status === "paused") return "Paused";
  return "Synced";
});

const syncTelemetry = computed(() =>
  rabtaSync.repair?.singleRelay
    ? "Single relay"
    : rabtaSync.repair?.hasCompletedAudit
      ? `${rabtaSync.consistencyPct}% range`
      : "Auditing",
);

const syncSummary = computed(
  () =>
    `${rabtaSync.onlineServers} of ${rabtaSync.totalServers} online · ` +
    `${rabtaSync.ourTotalEvents.toLocaleString()} of your items · ${syncTelemetry.value}`,
);

const displayName = computed(
  () => identity.profileName?.trim() || pubkeyName(identity.pubkeyHex),
);

const greeting = computed(() => {
  const hour = new Date().getHours();
  const part = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return `${part}, ${displayName.value}`;
});

const todayLabel = computed(() =>
  new Date().toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }),
);

// Cached item counts and recent rows for the glance strip, row meta
// and Recent rail. IndexedDB is disposable: only a quiet hint, it
// fades in when cached data is present.
const noteItems = ref([]);
const taskItems = ref([]);
const itemCounts = ref({
  notes: 0,
  passwords: 0,
  bookmarks: 0,
  tasks: taskCounts([]),
});

let countsAlive = true;

async function loadCounts() {
  const privkey = identity.privkeyHex;
  const pubkey = identity.pubkeyHex;
  if (!privkey || !pubkey) return;
  const [tasks, notes, bookmarks, passwords] = await Promise.all([
    getTasksCached(privkey, pubkey).catch(() => null),
    getNotesCached(privkey, pubkey).catch(() => null),
    getBookmarksCached(privkey, pubkey).catch(() => null),
    getPasswordsCached(privkey, pubkey).catch(() => null),
  ]);
  if (!countsAlive) return;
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

const stats = computed(() => [
  {
    label: "Unread",
    value: unreadTotal.value,
    unit: unreadTotal.value === 1 ? "chat" : "chats",
    to: "/chat",
    tone: unreadTotal.value > 0 ? "primary" : "",
  },
  {
    label: "Due",
    value: dueTaskCount.value,
    unit: dueTaskCount.value === 1 ? "task" : "tasks",
    to: "/tasks",
    tone: dueTaskCount.value > 0 ? "warn" : "",
  },
  {
    label: "Notes",
    value: itemCounts.value.notes,
    unit: itemCounts.value.notes === 1 ? "item" : "items",
    to: "/notes",
    tone: "",
  },
]);

function rowMetaFor(name) {
  if (!countsAlive) return null;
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

function relativeAge(ts) {
  if (!ts) return "";
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "1d";
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

const recentItems = computed(() => {
  const out = [];
  for (const c of conversations.value.slice(0, 6)) {
    if (!c.displayName || !c.lastMessageTs) continue;
    out.push({
      key: `chat:${c.roomId}`,
      type: "chat",
      title: c.displayName,
      to: c.isGroup ? `/chat/group:${c.roomId}` : `/chat/dm:${c.roomId}`,
      ts: c.lastMessageTs,
    });
  }
  for (const n of noteItems.value.slice(0, 6)) {
    if (!n?.id) continue;
    out.push({
      key: `note:${n.id}`,
      type: "note",
      title: n.title || "Note",
      to: `/notes/${n.id}`,
      ts: Number(n.updatedAt) || 0,
    });
  }
  for (const t of taskItems.value) {
    if (!t?.id || t.done) continue;
    out.push({
      key: `task:${t.id}`,
      type: "task",
      title: t.title || "Task",
      to: `/tasks/${t.id}`,
      ts: Number(t.updatedAt) || Number(t.dueAt) || 0,
    });
  }
  return out
    .filter((item) => item.ts > 0)
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 3)
    .map((item) => ({ ...item, age: relativeAge(item.ts) }));
});

onMounted(loadCounts);
onUnmounted(() => {
  countsAlive = false;
});

// Destination groups for the main column, quietest first: talking,
// your personal items, then profile & system. A random integration
// spotlights in the right rail (HomeRail) and support lives there;
// sync status is in the header only, not a row.
const groups = [
  {
    label: "Talk & feed",
    items: [
      {
        name: "Chat",
        to: "/chat",
        icon: MessageCircle,
        accent: "var(--app-primary)",
      },
      {
        name: "Contacts",
        to: "/contacts",
        icon: Users,
        accent: "var(--app-accent-share)",
      },
      { name: "Feed", to: "/feed", icon: Newspaper, accent: "var(--app-info)" },
      { name: "Bots", to: "/bots", icon: Bot, accent: "var(--app-success)" },
    ],
  },
  {
    label: "Your space",
    items: [
      { name: "Notes", to: "/notes", icon: FileText, accent: "var(--app-warning)" },
      {
        name: "Passwords",
        to: "/passwords",
        icon: KeyRound,
        accent: "var(--app-warning-strong)",
      },
      {
        name: "Bookmarks",
        to: "/bookmarks",
        icon: Bookmark,
        accent: "var(--app-accent-heart)",
      },
      {
        name: "Tasks",
        to: "/tasks",
        icon: CircleCheckBig,
        accent: "var(--app-success)",
      },
      {
        name: "Activities",
        to: "/activities",
        icon: Activity,
        accent: "var(--app-info)",
      },
    ],
  },
  {
    label: "Profile & system",
    items: [
      { name: "Me", to: "/me", icon: UserRound, accent: "var(--app-text)" },
      {
        name: "Integrations",
        to: "/integrations",
        icon: Plug,
        accent: "var(--app-primary)",
      },
      {
        name: "Settings",
        to: "/settings",
        icon: Settings,
        accent: "var(--app-text)",
      },
      {
        name: "Rabta Sync",
        to: "/rabta-sync",
        icon: RefreshCw,
        accent: "var(--app-success)",
        syncStatus: true,
      },
    ],
  },
];

function rowDelay(groupIndex, itemIndex) {
  const before = groups
    .slice(0, groupIndex)
    .reduce((sum, group) => sum + group.items.length, 0);
  return `${(before + itemIndex) * 36 + 60}ms`;
}

// Quick jump palette (⌘K / Ctrl+K): filter every page plus your
// chats and notes, and open one with Enter from the keyboard.
const pageDestinations = groups.flatMap((group) =>
  group.items.map((item) => ({
    ...item,
    key: `page:${item.to}`,
    group: group.label || "Home",
  })),
);

const chatDestinations = computed(() =>
  conversations.value
    .filter((c) => c.displayName)
    .map((c) => ({
      key: `chat:${c.roomId}`,
      name: c.displayName,
      group: "Chats",
      to: c.isGroup ? `/chat/group:${c.roomId}` : `/chat/dm:${c.roomId}`,
      icon: MessageCircle,
      accent: "var(--app-primary)",
    })),
);

const noteDestinations = computed(() =>
  noteItems.value
    .filter((n) => n?.id)
    .map((n) => ({
      key: `note:${n.id}`,
      name: n.title || "Note",
      group: "Notes",
      to: `/notes/${n.id}`,
      icon: FileText,
      accent: "var(--app-warning)",
    })),
);

const allDestinations = computed(() => [
  ...pageDestinations,
  ...chatDestinations.value,
  ...noteDestinations.value,
]);

const paletteOpen = ref(false);
const paletteQuery = ref("");
const paletteIndex = ref(0);
const paletteInput = ref(null);

const paletteResults = computed(() => {
  const q = paletteQuery.value.trim().toLowerCase();
  if (!q) return allDestinations.value;
  return allDestinations.value.filter(
    (item) =>
      item.name.toLowerCase().includes(q) || item.group.toLowerCase().includes(q),
  );
});

async function openPalette() {
  paletteOpen.value = true;
  paletteQuery.value = "";
  paletteIndex.value = 0;
  await nextTick();
  paletteInput.value?.focus();
}

function closePalette() {
  paletteOpen.value = false;
}

function movePalette(delta) {
  const total = paletteResults.value.length;
  if (!total) return;
  paletteIndex.value = (paletteIndex.value + delta + total) % total;
}

function choosePalette(item) {
  if (!item) return;
  closePalette();
  router.push(item.to);
}

function onPaletteKeydown(event) {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    movePalette(1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    movePalette(-1);
  } else if (event.key === "Enter") {
    event.preventDefault();
    choosePalette(paletteResults.value[paletteIndex.value]);
  } else if (event.key === "Escape") {
    event.preventDefault();
    closePalette();
  }
}

function onGlobalKeydown(event) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (paletteOpen.value) closePalette();
    else void openPalette();
  }
}

onMounted(() => window.addEventListener("keydown", onGlobalKeydown));
onUnmounted(() => window.removeEventListener("keydown", onGlobalKeydown));
</script>

<template>
  <main class="home-view">
    <div class="home-view__main">
      <header class="home-hero">
        <div class="home-hero__text">
          <p class="home-hero__eyebrow">Home · {{ todayLabel }}</p>
          <h1 class="home-hero__title">{{ greeting }}</h1>
          <RouterLink
            to="/rabta-sync"
            class="home-hero__status"
            :aria-label="`Rabta Sync: ${syncStatusLabel}`"
          >
            <span
              class="home-sync__dot"
              :class="[
                syncDotClass,
                { 'home-sync__dot--live': rabtaSync.isSyncing },
              ]"
            />
            <span><b>{{ syncStatusLabel }}</b> · {{ syncSummary }}</span>
          </RouterLink>
        </div>
        <button
          type="button"
          class="home-theme-toggle"
          :aria-pressed="theme.isDark"
          :aria-label="theme.isDark ? 'Switch to light mode' : 'Switch to dark mode'"
          @click="theme.toggle()"
        >
          <component
            :is="theme.isDark ? Moon : Sun"
            class="home-theme-toggle__icon"
            :stroke-width="1.8"
            aria-hidden="true"
          />
        </button>
      </header>

      <button
        type="button"
        class="home-jump"
        aria-label="Jump to a page (Command or Control K)"
        @click="openPalette"
      >
        <Search class="home-jump__icon" :stroke-width="2" aria-hidden="true" />
        <span class="home-jump__text">Jump to a page, chat or note…</span>
        <kbd class="home-jump__kbd">⌘K</kbd>
      </button>

      <div class="home-glance">
        <RouterLink
          v-for="stat in stats"
          :key="stat.label"
          :to="stat.to"
          class="home-stat"
          :class="stat.tone && `home-stat--${stat.tone}`"
        >
          <span class="home-stat__label">{{ stat.label }}</span>
          <span class="home-stat__value">
            {{ stat.value }}<em>{{ stat.unit }}</em>
          </span>
        </RouterLink>
      </div>

      <div class="home-body">
        <div class="home-body__main">
          <section
            v-for="(group, groupIndex) in groups"
            :key="group.label || 'primary'"
            class="home-group"
          >
            <h2 v-if="group.label" class="home-group__label">
              {{ group.label }}
            </h2>
            <component
              :is="item.external ? 'a' : RouterLink"
              v-for="(item, itemIndex) in group.items"
              :key="item.name"
              v-bind="
                item.external
                  ? { href: item.href, target: '_blank', rel: 'noopener noreferrer' }
                  : { to: item.to }
              "
              :aria-label="
                item.external
                  ? `${item.name} (opens in a new tab)`
                  : undefined
              "
              :style="{
                '--accent': item.accent,
                '--app-item-delay': rowDelay(groupIndex, itemIndex),
              }"
              class="home-nav-row"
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
                  class="home-nav-row__meta"
                  :class="
                    rowMetaFor(item.name).tone &&
                    `home-nav-row__meta--${rowMetaFor(item.name).tone}`
                  "
                >
                  {{ rowMetaFor(item.name).text }}
                </span>
                <span v-if="item.syncStatus" class="home-nav-row__sync">
                  <span
                    class="home-sync__dot"
                    :class="[
                      syncDotClass,
                      { 'home-sync__dot--live': rabtaSync.isSyncing },
                    ]"
                  />
                </span>
                <component
                  :is="item.external ? ArrowUpRight : ChevronRight"
                  class="home-nav-row__chev"
                  :stroke-width="2"
                  aria-hidden="true"
                />
              </span>
            </component>
          </section>
        </div>

        <HomeRail :recent="recentItems" />
      </div>
    </div>

    <div
      v-if="paletteOpen"
      class="home-palette"
      role="dialog"
      aria-modal="true"
      aria-label="Jump to a page"
      @click.self="closePalette"
    >
      <div class="home-palette__panel">
        <div class="home-palette__search">
          <Search class="home-palette__icon" :stroke-width="2" aria-hidden="true" />
          <input
            ref="paletteInput"
            v-model="paletteQuery"
            type="text"
            class="home-palette__input"
            placeholder="Jump to a page, chat or note…"
            aria-label="Jump to a page, chat or note"
            autocomplete="off"
            spellcheck="false"
            @input="paletteIndex = 0"
            @keydown="onPaletteKeydown"
          />
          <kbd class="home-jump__kbd">Esc</kbd>
        </div>
        <ul v-if="paletteResults.length" class="home-palette__list" role="listbox">
          <li
            v-for="(item, index) in paletteResults"
            :key="item.key"
            role="option"
            :aria-selected="index === paletteIndex"
          >
            <button
              type="button"
              class="home-palette__item"
              :class="{ 'home-palette__item--active': index === paletteIndex }"
              :style="{ '--accent': item.accent }"
              @mouseenter="paletteIndex = index"
              @click="choosePalette(item)"
            >
              <component
                :is="item.icon"
                class="home-palette__item-icon"
                :stroke-width="1.8"
                aria-hidden="true"
              />
              <span class="home-palette__item-name">{{ item.name }}</span>
              <span class="home-palette__item-group">{{ item.group }}</span>
            </button>
          </li>
        </ul>
        <p v-else class="home-palette__empty">No match for “{{ paletteQuery }}”.</p>
      </div>
    </div>
  </main>
</template>

<style scoped>
/* Minimal professional index: one quiet surface, hairline structure,
   zinc neutrals throughout — the pubkey matrix in the rail is the
   only colour on the page. */
.home-view {
  position: relative;
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.home-view__main {
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
}

/* Header: dated eyebrow, greeting, one live status line, and a
   borderless icon toggle. No dead space — the status line carries
   the same sync summary the rail expands on. */
.home-hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-4);
  padding-bottom: var(--app-space-5);
  border-bottom: 1px solid var(--app-border);
  animation: ledger-rise 480ms var(--app-ease-emphasized) both;
}

.home-hero__eyebrow {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-hero__title {
  margin: var(--app-space-2) 0 0;
  font-size: clamp(1.55rem, 3.5vw, 1.85rem);
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.02em;
  color: var(--app-text);
  overflow-wrap: anywhere;
}

.home-hero__status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: var(--app-space-2) 0 0;
  border-radius: 6px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--app-muted);
  text-decoration: none;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.home-hero__status:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 4px;
}

@media (hover: hover) {
  .home-hero__status:hover {
    color: var(--app-text);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-hero__status {
    transition: none;
  }
}

.home-hero__status b {
  color: var(--app-text);
  font-weight: 600;
}

/* Jump bar: opens the ⌘K palette that filters every destination. */
.home-jump {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin-top: var(--app-space-4);
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg-soft);
  color: var(--app-muted);
  font-size: var(--app-text-body);
  text-align: left;
  cursor: pointer;
  animation: ledger-rise 460ms var(--app-ease-emphasized) 60ms both;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.home-jump__icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  color: var(--app-muted-2);
}

.home-jump__text {
  flex: 1;
  min-width: 0;
}

.home-jump__kbd {
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1;
  padding: 3px 6px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-bg);
  color: var(--app-muted-2);
}

.home-jump:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

@media (hover: hover) {
  .home-jump:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .home-jump:hover .home-jump__icon {
    color: var(--app-text);
  }
}

/* At-a-glance counts: unread chats, due tasks, notes. */
.home-glance {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--app-space-2);
  margin-top: var(--app-space-3);
  animation: ledger-rise 460ms var(--app-ease-emphasized) 100ms both;
}

.home-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg-soft);
  color: var(--app-text);
  text-decoration: none;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.home-stat:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.home-stat__label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-stat__value {
  display: flex;
  align-items: baseline;
  gap: 5px;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1;
}

.home-stat__value em {
  font-style: normal;
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0;
  color: var(--app-muted);
}

.home-stat--primary .home-stat__value em {
  color: var(--app-primary);
}

.home-stat--warn .home-stat__value em {
  color: var(--app-warning);
}

@media (hover: hover) {
  .home-stat:hover {
    border-color: var(--app-border-strong);
    transform: translateY(-1px);
  }
}

/* Square sync swatch + state colours. */
.home-sync__dot {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  transition: background-color var(--app-dur-base) var(--app-ease-standard);
}

.home-sync__dot--success {
  background-color: var(--app-success);
}

.home-sync__dot--warning {
  background-color: var(--app-warning);
}

.home-sync__dot--danger {
  background-color: var(--app-danger);
}

.home-sync__dot--muted {
  background-color: var(--app-muted-2);
}

.home-sync__dot--live {
  animation: ledger-dot-pulse 1.2s ease-out infinite;
}

/* Icon-only theme toggle: quiet ghost button, no label chip. */
.home-theme-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: var(--app-touch-h);
  height: var(--app-touch-h);
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: transparent;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-theme-toggle__icon {
  width: 20px;
  height: 20px;
  transition: transform var(--app-dur-base) var(--app-ease-spring);
}

.home-theme-toggle:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

@media (hover: hover) {
  .home-theme-toggle:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
    background: var(--app-surface-raised);
  }

  .home-theme-toggle:hover .home-theme-toggle__icon {
    transform: rotate(-12deg);
  }
}

/* Two columns on wide screens (main list + 300px rail), stacked
   below 56rem with the rail after the list. */
.home-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-8);
  padding-top: var(--app-space-5);
}

@media (min-width: 56rem) {
  .home-view__main {
    padding-inline: var(--app-space-6);
  }

  .home-body {
    grid-template-columns: minmax(0, 1fr) 300px;
    gap: var(--app-space-8);
  }

  .home-body :deep(.home-rail) {
    border-left: 1px solid var(--app-border);
    padding-left: var(--app-space-6);
  }
}

.home-group__label {
  margin: var(--app-space-6) 0 var(--app-space-2);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-body__main .home-group:first-child .home-group__label {
  margin-top: 0;
}

/* Quiet destination rows: neutral icon, medium label, faint chevron.
   Hover is a wash of surface colour and nothing else moves. */
.home-nav-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 8px;
  border-radius: 8px;
  color: var(--app-text);
  text-decoration: none;
  animation: home-row-in 420ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--app-item-delay, 0ms);
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-nav-row:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.home-nav-row__icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: var(--app-muted);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

/* Keyboard focus colours the icon too, not just mouse hover. */
.home-nav-row:focus-visible .home-nav-row__icon {
  color: var(--accent, var(--app-text));
}

.home-nav-row__label {
  font-size: 15px;
  font-weight: 500;
  letter-spacing: -0.005em;
}

.home-nav-row__side {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.home-nav-row__sync {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: var(--font-sans);
  font-size: 10.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-nav-row__meta {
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

.home-nav-row__meta--primary {
  border-color: transparent;
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

.home-nav-row__meta--warn {
  border-color: transparent;
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

.home-nav-row__chev {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  color: var(--app-muted-2);
  transition:
    transform var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

@media (hover: hover) {
  .home-nav-row:hover {
    background: var(--app-surface-raised);
  }

  .home-nav-row:hover .home-nav-row__icon {
    color: var(--accent, var(--app-text));
  }

  .home-nav-row:hover .home-nav-row__chev {
    color: var(--app-muted);
    transform: translateX(2px);
  }

  .home-nav-row[href^="http"]:hover .home-nav-row__chev {
    transform: translate(2px, -2px);
  }
}

/* ⌘K jump palette: one quiet sheet over a dimmed page. */
.home-palette {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 12vh var(--app-space-4) var(--app-space-4);
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(6px);
  animation: palette-fade 160ms var(--app-ease-standard) both;
}

.home-palette__panel {
  width: 100%;
  max-width: 520px;
  max-height: 70vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow);
  animation: palette-rise 220ms var(--app-ease-emphasized) both;
}

.home-palette__search {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--app-border);
}

.home-palette__icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--app-muted-2);
}

.home-palette__input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--app-text);
  font-family: var(--font-sans);
  font-size: 14px;
}

.home-palette__input::placeholder {
  color: var(--app-placeholder);
}

.home-palette__list {
  margin: 0;
  padding: 6px;
  overflow-y: auto;
  list-style: none;
}

.home-palette__item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 10px;
  border: none;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text);
  font-family: var(--font-sans);
  font-size: 13.5px;
  text-align: left;
  cursor: pointer;
}

.home-palette__item--active {
  background: var(--app-surface-raised);
}

.home-palette__item--active .home-palette__item-icon {
  color: var(--accent, var(--app-text));
}

.home-palette__item-icon {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  color: var(--app-muted);
}

.home-palette__item-name {
  flex: 1;
  min-width: 0;
  font-weight: 500;
}

.home-palette__item-group {
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--app-muted-2);
  white-space: nowrap;
}

.home-palette__empty {
  margin: 0;
  padding: 18px 16px;
  font-size: var(--app-text-body);
  color: var(--app-muted);
}

@keyframes palette-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes palette-rise {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes home-row-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-view,
  .home-hero,
  .home-nav-row {
    animation: none;
  }

  .home-theme-toggle,
  .home-theme-toggle__icon,
  .home-nav-row,
  .home-nav-row__icon,
  .home-nav-row__chev,
  .home-sync__dot,
  .home-jump,
  .home-stat {
    transition: none;
  }

  .home-jump,
  .home-glance,
  .home-palette,
  .home-palette__panel {
    animation: none;
  }

  .home-sync__dot--live {
    animation: none;
  }
}
</style>
