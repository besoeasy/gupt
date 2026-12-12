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
    accent: "var(--app-accent-share)",
    cta: "View contacts",
  },
  {
    name: "Feed",
    description: "Posts from your people.",
    to: "/feed",
    icon: Newspaper,
    accent: "var(--app-info)",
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
    accent: "var(--app-warning-strong)",
    cta: "Open vault",
  },
  {
    name: "Bookmarks",
    description: "Pages you saved to come back to.",
    to: "/bookmarks",
    icon: Bookmark,
    accent: "var(--app-accent-heart)",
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
    accent: "var(--app-info)",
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
    accent: "var(--app-primary)",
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
            <span class="home-card__top">
              <span class="home-row__mark" aria-hidden="true">
                <component
                  :is="shortcut.themeToggle ? (theme.isDark ? Sun : Moon) : shortcut.icon"
                  class="home-row__mark-icon"
                  :class="{
                    'home-row__mark-icon--spinning': shortcut.syncStatus && rabtaSync.isSyncing,
                    'home-row__mark-icon--heart': shortcut.heart,
                  }"
                  :stroke-width="1.6"
                />
                <span v-if="shortcut.syncStatus" class="home-sync__badge">
                  <span v-if="rabtaSync.isSyncing" class="home-sync__pulse" />
                  <span class="home-sync__dot" :class="syncDotClass" />
                </span>
              </span>
              <span class="home-card__arrow" aria-hidden="true">
                <component
                  :is="shortcut.external ? ArrowUpRight : ChevronRight"
                  class="home-card__arrow-icon"
                  :stroke-width="2"
                />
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

            <span class="home-row__cta">{{ shortcut.cta }}</span>
          </component>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
/* Sharp editorial home cards: flat solid fills, square corners, hard
   offset shadows. Every tint is mixed from the card's --accent token,
   so both themes pick up the same recipe. No gradients, no rounding. */
.home-view {
  position: relative;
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
  font-size: var(--app-text-body);
  line-height: 1.7;
  color: var(--app-muted);
}

.home-section {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
}

.home-section__label {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  margin: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--app-muted);
}

.home-section__label::before {
  content: "";
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  background: var(--app-primary);
}

.home-section__label::after {
  content: "";
  flex: 1;
  height: 1px;
  background: var(--app-border-strong);
}

.home-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-4);
}

.home-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--app-space-4);
  padding: 22px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--accent) 28%, var(--app-border-strong));
  border-radius: 0;
  background: var(--app-surface);
  color: var(--app-text);
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  animation: home-card-in 480ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--app-item-delay, 0ms);
  transition:
    transform 300ms var(--app-ease-spring),
    border-color var(--app-dur-slow) var(--app-ease-standard),
    box-shadow 300ms var(--app-ease-spring),
    background-color var(--app-dur-slow) var(--app-ease-standard);
}

/* Solid accent bar across the top edge; grows on hover. */
.home-card::after {
  content: "";
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  height: 3px;
  background: var(--accent);
  transition: height var(--app-dur-base) var(--app-ease-standard);
  pointer-events: none;
}

.home-card__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.home-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.home-row__mark {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 50px;
  height: 50px;
  border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--app-border));
  border-radius: 0;
  background: color-mix(in srgb, var(--accent) 14%, var(--app-surface));
  color: color-mix(in srgb, var(--accent) 85%, var(--app-text));
  transition:
    transform 300ms var(--app-ease-spring),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.home-row__mark-icon {
  width: 23px;
  height: 23px;
}

/* Fill the donate heart solid instead of tinting it. */
.home-row__mark-icon--heart {
  fill: currentColor;
}

.home-row__mark-icon--spinning {
  color: var(--app-warning);
  animation: spin 1s linear infinite;
}

/* Corner arrow block: the card's affordance, inverts on hover. */
.home-card__arrow {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--app-border-strong);
  border-radius: 0;
  background: var(--app-surface);
  color: var(--app-muted);
  transition:
    transform 300ms var(--app-ease-spring),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.home-card__arrow-icon {
  width: 16px;
  height: 16px;
  transition: transform var(--app-dur-base) var(--app-ease-spring);
}

/* Live sync badge, same language as the navbar status: the square swatch
   carries the state, a hard pulse while a run is in flight. */
.home-sync__badge {
  position: absolute;
  top: -5px;
  right: -5px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  background: var(--app-surface);
  box-shadow: 0 0 0 1px var(--app-border-strong);
}

.home-sync__pulse {
  position: absolute;
  display: inline-flex;
  width: 8px;
  height: 8px;
  background: var(--app-warning);
  opacity: 0.6;
  animation: ping 1s cubic-bezier(0, 0, 0.2, 1) infinite;
}

.home-sync__dot {
  position: relative;
  display: inline-flex;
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
  background-color: var(--app-muted);
}

.home-sync__summary {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 6px;
  margin: var(--app-space-3) 0 0;
  padding: 6px 10px;
  border: 1px solid var(--app-border);
  border-radius: 0;
  background: var(--app-surface-raised);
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
  font-size: 16.5px;
  font-weight: 650;
  line-height: 1.25;
  letter-spacing: -0.02em;
  color: var(--app-text);
}

.home-row__description {
  margin: 6px 0 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--app-muted);
}

/* Flat bordered tag pinned to the card's foot; inverts on hover. */
.home-row__cta {
  align-self: flex-start;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border: 1px solid color-mix(in srgb, var(--accent) 40%, var(--app-border));
  border-radius: 0;
  background: color-mix(in srgb, var(--accent) 12%, var(--app-surface));
  color: color-mix(in srgb, var(--accent) 82%, var(--app-text));
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

@media (min-width: 40rem) {
  .home-view__main {
    padding-inline: var(--app-space-6);
  }

  .home-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--app-space-4);
  }

  .home-card {
    min-height: 178px;
    padding: 24px;
  }
}

@media (min-width: 64rem) {
  .home-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--app-space-5);
  }
}

@media (max-width: 30rem) {
  .home-card {
    padding: 18px;
  }

  .home-row__mark {
    width: 46px;
    height: 46px;
  }

  .home-row__name {
    font-size: 15.5px;
  }
}

@media (hover: hover) {
  .home-card:hover {
    border-color: var(--accent);
    background: var(--app-surface-raised);
    box-shadow: 6px 6px 0 0 color-mix(in srgb, var(--accent) 85%, transparent);
    transform: translate(-3px, -3px);
  }

  .home-card:hover::after {
    height: 5px;
  }

  .home-card:hover .home-row__mark {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--app-bg);
    transform: translateY(-2px);
  }

  .home-card:hover .home-card__arrow {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--app-bg);
    transform: translate(2px, -2px);
  }

  .home-card:hover .home-card__arrow-icon {
    transform: scale(1.12);
  }

  .home-card:hover .home-row__cta {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--app-bg);
  }

  .home-card:hover .home-row__mark-icon--heart {
    animation: donate-heart-beat 900ms var(--app-ease-spring) both;
  }
}

.home-card:focus-visible .home-card__arrow {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--app-bg);
}

@keyframes home-card-in {
  from {
    opacity: 0;
    transform: translate(10px, 12px);
  }
  to {
    opacity: 1;
    transform: none;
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
  .home-card::after,
  .home-card__arrow,
  .home-card__arrow-icon,
  .home-row__mark,
  .home-row__cta,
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


