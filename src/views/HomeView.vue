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
  Code,
  FileText,
  Heart,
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
import PageHeader from "@/components/PageHeader.vue";
import { pubkeyName } from "@/lib/crypto";
import { useIdentityStore } from "@/stores/identity";
import { useRabtaSyncStore } from "@/stores/rabtaSync";
import { useThemeStore } from "@/stores/theme";

const identity = useIdentityStore();
const rabtaSync = useRabtaSyncStore();
const theme = useThemeStore();

// Live sync state for the Rabta card, mirroring RabtaNavStatus: the dot
// carries the state at a glance, the summary line spells it out.
const syncDotClass = computed(() => {
  if (rabtaSync.isSyncing) return "home-sync__dot--warning";
  if (rabtaSync.status === "error" || rabtaSync.status === "offline")
    return "home-sync__dot--danger";
  if (rabtaSync.status === "paused" || rabtaSync.onlineServers === 0)
    return "home-sync__dot--muted";
  if (rabtaSync.onlineServers < rabtaSync.totalServers) return "home-sync__dot--warning";
  return "home-sync__dot--success";
});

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

// Shortcuts onto the home page, grouped by kind: talking (chat, contacts,
// feed), your personal items (notes, passwords, bookmarks, tasks, routine),
// identity & automation, app setup (settings, sync, theme), and the project
// itself (GitHub, donations).
const sections = [
  { label: "Communication", items: [] },
  { label: "Your items", items: [] },
  { label: "Profile & automation", items: [] },
  { label: "App setup", items: [] },
  { label: "About gupt", items: [] },
];
sections[0].items.push(
  {
    name: "Chat",
    description: "Your encrypted conversations.",
    to: "/chat",
    icon: MessageCircle,
    accent: "var(--app-primary)",
    cta: "Open chat",
  },
  {
    name: "Contacts",
    description: "People you chat and share with.",
    to: "/contacts",
    icon: Users,
    accent: "var(--app-primary)",
    cta: "View contacts",
  },
  {
    name: "Feed",
    description: "Posts from your people.",
    to: "/feed",
    icon: Newspaper,
    accent: "var(--app-primary)",
    cta: "Read feed",
  },
);

sections[1].items.push(
  {
    name: "Notes",
    description: "Private notes, kept on your devices.",
    to: "/notes",
    icon: FileText,
    accent: "var(--app-warning)",
    cta: "Open notes",
  },
  {
    name: "Passwords",
    description: "Your vault, unlocked by your secret.",
    to: "/passwords",
    icon: KeyRound,
    accent: "var(--app-warning)",
    cta: "Open vault",
  },
  {
    name: "Bookmarks",
    description: "Pages you saved to come back to.",
    to: "/bookmarks",
    icon: Bookmark,
    accent: "var(--app-warning)",
    cta: "View bookmarks",
  },
  {
    name: "Tasks",
    description: "Things to get done.",
    to: "/tasks",
    icon: CircleCheckBig,
    accent: "var(--app-success)",
    cta: "See tasks",
  },
  {
    name: "Routine",
    description: "Your day, on a rhythm.",
    to: "/routine",
    icon: Activity,
    accent: "var(--app-success)",
    cta: "See routine",
  },
);

sections[2].items.push(
  {
    name: "Me",
    description: "Your profile and public key.",
    to: "/me",
    icon: UserRound,
    accent: "var(--app-muted)",
    cta: "View profile",
  },
  {
    name: "Bots",
    description: "Helpers that act for you.",
    to: "/bots",
    icon: Bot,
    accent: "var(--app-success)",
    cta: "Open bots",
  },
  {
    name: "Integrations",
    description: "Connect gupt to other tools.",
    to: "/integrations",
    icon: Plug,
    accent: "var(--app-muted)",
    cta: "Browse connections",
  },
);

sections[3].items.push(
  {
    name: "Settings",
    description: "Relays, profile, and app preferences.",
    to: "/settings",
    icon: Settings,
    accent: "var(--app-muted)",
    cta: "Open settings",
  },
  {
    name: "Rabta Server Sync",
    description: "Copy data between your servers.",
    to: "/rabta-sync",
    icon: RefreshCw,
    accent: "var(--app-success)",
    cta: "Open sync",
    syncStatus: true,
  },
  {
    name: "Theme",
    description: "Light or dark, whichever suits the room.",
    icon: Moon,
    accent: "var(--app-primary)",
    cta: "Switch theme",
    themeToggle: true,
    action: true,
    onAction: () => theme.toggle(),
  },
);

sections[4].items.push(
  {
    name: "GitHub",
    description: "besoeasy/gupt — source, issues, and releases.",
    href: "https://github.com/besoeasy/gupt",
    icon: Code,
    accent: "var(--app-text)",
    cta: "View on GitHub",
    external: true,
  },
  {
    name: "Support gupt",
    description: "Donations that keep development going.",
    to: "/donate",
    icon: Heart,
    accent: "var(--app-accent-heart)",
    cta: "Donate",
    heart: true,
  },
);
</script>

<template>
  <main class="home-view">
    <div class="home-view__main">
      <PageHeader eyebrow="Home" :title="greeting">
        <p class="home-view__lede">
          Signed in on this device. Everything below is yours — jump back into
          a conversation or pick up where you left off.
        </p>
      </PageHeader>

      <section
        v-for="(section, sectionIndex) in sections"
        :key="section.label"
        class="home-section"
      >
        <h2 class="home-section__label">{{ section.label }}</h2>
        <div class="home-grid">
          <component
            :is="shortcut.external ? 'a' : shortcut.action ? 'button' : RouterLink"
            v-for="(shortcut, index) in section.items"
            :key="shortcut.name"
            v-bind="
              shortcut.external
                ? { href: shortcut.href, target: '_blank', rel: 'noopener noreferrer' }
                : shortcut.action
                  ? { type: 'button' }
                  : { to: shortcut.to }
            "
            :aria-label="
              shortcut.external
                ? `${shortcut.name}. ${shortcut.description} ${shortcut.cta} (opens in a new tab)`
                : shortcut.action
                  ? `${shortcut.name}. ${shortcut.description} ${shortcut.cta}`
                  : undefined
            "
            :aria-pressed="shortcut.action ? (shortcut.themeToggle ? theme.isDark : undefined) : undefined"
            @click="shortcut.action && shortcut.onAction?.()"
            :style="{
              '--accent': shortcut.accent,
              '--app-item-delay': `${sections.slice(0, sectionIndex).reduce((sum, s) => sum + s.items.length, 0) * 40 + index * 40 + 80}ms`,
            }"
            class="home-card"
          >
            <span class="home-row__mark" aria-hidden="true">
              <component
                :is="shortcut.themeToggle ? (theme.isDark ? Sun : Moon) : shortcut.icon"
                class="home-row__mark-icon"
                :class="{
                  'home-row__mark-icon--spinning': shortcut.syncStatus && rabtaSync.isSyncing,
                  'home-row__mark-icon--heart': shortcut.heart,
                }"
                :stroke-width="1.8"
              />
              <span v-if="shortcut.syncStatus" class="home-sync__badge">
                <span v-if="rabtaSync.isSyncing" class="home-sync__pulse" />
                <span class="home-sync__dot" :class="syncDotClass" />
              </span>
            </span>

            <div class="home-row__body">
              <h3 class="home-row__name">{{ shortcut.name }}</h3>
              <p class="home-row__description">{{ shortcut.description }}</p>
              <p v-if="shortcut.syncStatus" class="home-sync__summary">
                <span class="home-sync__state">{{ syncStatusLabel }}</span>
                <span aria-hidden="true">·</span>
                <span>{{ syncSummary }}</span>
              </p>
              <p v-else-if="shortcut.themeToggle" class="home-sync__summary">
                <span class="home-sync__state" aria-live="polite">{{ theme.isDark ? "Dark" : "Light" }}</span>
                <span aria-hidden="true">·</span>
                <span>Tap to switch</span>
              </p>
            </div>

            <span class="home-row__cta">
              {{ shortcut.cta }}
              <component
                :is="shortcut.external ? ArrowUpRight : ChevronRight"
                class="home-row__chevron"
                :stroke-width="2"
                aria-hidden="true"
              />
            </span>
          </component>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.home-view {
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.home-view__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
}

.home-view__lede {
  max-width: 60ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.65;
  color: var(--app-muted);
}

.home-section {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.home-section__label {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-3);
}

.home-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--app-space-3);
  padding: 16px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text);
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  animation: ledger-rise 480ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--app-item-delay, 0ms);
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-swift);
}

.home-card .home-row__mark {
  align-self: flex-start;
}

.home-card .home-row__cta {
  align-self: flex-start;
}

.home-card:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}

.home-row__mark {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: var(--app-radius-sm);
  background: color-mix(in oklab, var(--accent) 12%, var(--app-surface));
  color: var(--accent);
}

.home-row__mark-icon {
  width: 14px;
  height: 14px;
}

.home-row__mark-icon--heart {
  fill: color-mix(in srgb, var(--app-accent-heart) 30%, transparent);
}

.home-card:hover .home-row__mark-icon--heart {
  animation: donate-heart-beat 900ms var(--app-ease-spring) both;
}

/* The theme card's sun/moon turns a quarter turn on hover, like the
   navbar utility. */
button.home-card:hover svg {
  transform: rotate(-12deg);
}

.home-row__mark-icon--spinning {
  color: var(--app-warning);
  animation: spin 1s linear infinite;
}

/* Live sync badge, same language as the navbar status: dot carries the
   state, a soft pulse while a run is in flight. */
.home-sync__badge {
  position: absolute;
  top: -2px;
  right: -3px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 10px;
  height: 10px;
}

.home-sync__pulse {
  position: absolute;
  display: inline-flex;
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: var(--app-warning);
  opacity: 0.6;
  animation: ping 1s cubic-bezier(0, 0, 0.2, 1) infinite;
}

.home-sync__dot {
  position: relative;
  display: inline-flex;
  width: 7px;
  height: 7px;
  border-radius: 9999px;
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
  background-color: var(--app-muted);
}

.home-sync__summary {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 6px;
  margin: 8px 0 0;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-sync__state {
  font-weight: 600;
  color: var(--app-text);
}

.home-row__body {
  flex: 1;
  min-width: 0;
}

.home-row__name {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.005em;
  color: var(--app-text);
}

.home-row__description {
  margin: 6px 0 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}

.home-row__cta {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  padding-top: 1px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-row__chevron {
  width: 11px;
  height: 11px;
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}

@media (min-width: 40rem) {
  .home-view__main {
    padding-inline: var(--app-space-6);
  }

  .home-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .home-card {
    padding: 20px;
  }
}

@media (min-width: 64rem) {
  .home-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 30rem) {
  .home-row__cta {
    align-self: center;
  }

  .home-row__cta span {
    display: none;
  }
}

@media (hover: hover) {
  .home-card:hover {
    background: var(--app-surface-soft);
    border-color: var(--app-border-strong);
    transform: translateY(-2px);
  }

  .home-card:hover .home-row__chevron {
    transform: translateX(2px);
  }

  .home-card[href^="http"]:hover .home-row__chevron {
    transform: translate(2px, -2px);
  }

  .home-card:hover .home-row__name {
    color: var(--app-primary);
  }
}

@keyframes donate-heart-beat {
  0%,
  100% {
    transform: scale(1);
  }
  35% {
    transform: scale(1.18);
  }
  60% {
    transform: scale(0.96);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-view,
  .home-card {
    animation: none;
  }

  .home-card,
  .home-row__chevron,
  .home-sync__dot {
    transition: none;
  }

  .home-sync__pulse,
  .home-row__mark-icon--spinning,
  .home-card:hover .home-row__mark-icon--heart {
    animation: none;
  }
}
</style>
