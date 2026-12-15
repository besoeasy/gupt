<script setup>
import { computed } from "vue";
import { RouterLink } from "vue-router";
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
  Settings,
  Sun,
  UserRound,
  Users,
} from "@/icons";
import HomeRail from "@/components/HomeRail.vue";
import { pubkeyName } from "@/lib/crypto";
import { useIdentityStore } from "@/stores/identity";
import { useRabtaSyncStore } from "@/stores/rabtaSync";
import { useThemeStore } from "@/stores/theme";

const identity = useIdentityStore();
const rabtaSync = useRabtaSyncStore();
const theme = useThemeStore();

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

// Destination groups for the main column, quietest first: talking,
// your personal items, then profile & system. A random integration
// spotlights in the right rail (HomeRail) and support lives there;
// sync status is in the header only, not a row.
const groups = [
  {
    label: null,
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
    label: "Your items",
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

        <HomeRail />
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

  /* The rail's Sync block carries the full summary at this width, so
     the header status line would only repeat it. It stays below
     56rem, where the rail stacks under the fold. */
  .home-hero__status {
    display: none;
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
  .home-sync__dot {
    transition: none;
  }

  .home-sync__dot--live {
    animation: none;
  }
}
</style>
