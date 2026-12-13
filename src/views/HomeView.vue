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
  KeyRound,
  MessageCircle,
  Moon,
  Newspaper,
  RefreshCw,
  Settings,
  Sun,
  UserRound,
  Users,
} from "@/icons";
import DonationOptions from "@/components/DonationOptions.vue";
import IntegrationsBand from "@/components/IntegrationsBand.vue";
import PageHeader from "@/components/PageHeader.vue";
import PubkeyMatrix from "@/components/PubkeyMatrix.vue";
import { pubkeyName } from "@/lib/crypto";
import { useIdentityStore } from "@/stores/identity";
import { useRabtaSyncStore } from "@/stores/rabtaSync";
import { useThemeStore } from "@/stores/theme";

const identity = useIdentityStore();
const rabtaSync = useRabtaSyncStore();
const theme = useThemeStore();

// Live sync state for the Rabta row: the square swatch carries the
// state at a glance, the summary line spells it out.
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
// feed), your personal items (notes, passwords, bookmarks, tasks, activities),
// identity & automation, then app setup (settings, sync) and the project
// itself (GitHub). Integrations and donations are not ledger sections:
// they render as full-bleed bands (IntegrationsBand between Profile &
// automation and App setup, DonationOptions in the dark Support band at
// the foot) to break up the index rhythm.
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
    name: "Activities",
    description: "Your day, on a rhythm.",
    to: "/activities",
    icon: Activity,
    accent: "var(--app-info)",
    cta: "See activities",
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
);

// Integrations live in IntegrationsBand (rendered between sections[2]
// and sections[3] in the template loop): every integration gets its own
// detail page under /integrations/*, and the band is the index that used
// to live at /integrations. Add new ones in IntegrationsBand.vue.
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
);

// Swiss row numbers, running across sections: 01 Chat, 02 Contacts, …
// The donation rows at the foot of the page (DonationOptions) continue
// the count where the sections leave off.
let rowNumber = 0;
for (const section of sections) {
  for (const item of section.items) item.num = ++rowNumber;
}
const supportStartNumber = rowNumber + 1;
</script>

<template>
  <main class="home-view">
    <div class="home-view__main">
      <PageHeader eyebrow="Home" :title="greeting">
        <p class="home-view__lede">
          Signed in on this device. Everything below is yours — jump back into
          a conversation or pick up where you left off.
        </p>
        <template #actions>
          <span class="home-header-actions">
            <PubkeyMatrix :pubkey="identity.pubkeyHex" />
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
              <span>{{ theme.isDark ? "Dark" : "Light" }}</span>
            </button>
          </span>
        </template>
      </PageHeader>

      <template
        v-for="(section, sectionIndex) in sections"
        :key="section.label"
      >
        <IntegrationsBand
          v-if="sectionIndex === 3"
          class="home-integrations-band"
        />
        <section class="home-section">
          <h2 class="home-section__label">{{ section.label }}</h2>
          <div class="home-grid">
            <component
              :is="shortcut.external ? 'a' : RouterLink"
              v-for="(shortcut, index) in section.items"
              :key="shortcut.name"
              v-bind="
                shortcut.external
                  ? { href: shortcut.href, target: '_blank', rel: 'noopener noreferrer' }
                  : { to: shortcut.to }
              "
              :aria-label="
                shortcut.external
                  ? `${shortcut.name}. ${shortcut.description} ${shortcut.cta} (opens in a new tab)`
                  : undefined
              "
              :style="{
                '--accent': shortcut.accent,
                '--app-item-delay': `${sections.slice(0, sectionIndex).reduce((sum, s) => sum + s.items.length, 0) * 40 + index * 40 + 80}ms`,
              }"
              class="home-row"
            >
              <span class="home-row__index" aria-hidden="true">
                {{ String(shortcut.num).padStart(2, "0") }}
              </span>

              <div class="home-row__body">
                <h3 class="home-row__name">{{ shortcut.name }}</h3>
                <p class="home-row__description">{{ shortcut.description }}</p>
                <p v-if="shortcut.syncStatus" class="home-sync__summary">
                  <span
                    class="home-sync__dot"
                    :class="[syncDotClass, { 'home-sync__dot--live': rabtaSync.isSyncing }]"
                  />
                  <span class="home-sync__state">{{ syncStatusLabel }}</span>
                  <span aria-hidden="true">·</span>
                  <span>{{ syncSummary }}</span>
                </p>
              </div>

              <span class="home-row__side">
                <component
                  v-if="shortcut.syncStatus"
                  :is="shortcut.icon"
                  class="home-row__state-icon"
                  :class="{
                    'home-row__state-icon--spinning': shortcut.syncStatus && rabtaSync.isSyncing,
                  }"
                  :stroke-width="1.8"
                  aria-hidden="true"
                />
                <span class="home-row__cta">{{ shortcut.cta }}</span>
                <component
                  :is="shortcut.external ? ArrowUpRight : ChevronRight"
                  class="home-row__arrow"
                  :stroke-width="2"
                  aria-hidden="true"
                />
              </span>
            </component>
          </div>
        </section>
      </template>

      <section class="home-support-band">
        <div class="home-support-band__inner">
          <p class="home-support-band__eyebrow">Support gupt</p>
          <h2 class="home-support-band__title">Keep gupt going</h2>
          <DonationOptions cards :start-number="supportStartNumber" />
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
/* Swiss editorial index: numbered rows under ruled lines, big type,
   generous whitespace. No boxes, no gradients, no rounding — a row is
   just type between hairlines, with a solid accent tick on hover. */
.home-view {
  position: relative;
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  /* Guards the full-bleed band breakouts below against the scrollbar
     width included in 100vw. */
  overflow-x: clip;
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

/* Full-bleed bands break out of the centered content column to the
   viewport edges (the column is centered with equal inline padding,
   so 50% - 50vw lands exactly on the viewport edge). */
.home-integrations-band,
.home-support-band {
  width: 100vw;
  margin-left: calc(50% - 50vw);
}

/* Dark Support band at the foot of the page: token overrides flip
   DonationOptions to its dark palette in both themes. */
.home-support-band {
  --app-text: #f4f4f2;
  --app-muted: rgb(244 244 242 / 0.72);
  --app-muted-2: rgb(244 244 242 / 0.52);
  --app-border: rgb(244 244 242 / 0.18);
  --app-border-strong: rgb(244 244 242 / 0.38);
  --app-surface-raised: rgb(244 244 242 / 0.07);
  background: #131315;
  color: #f4f4f2;
}

.home-support-band__inner {
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-8) var(--app-space-4);
}

.home-support-band__eyebrow {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-support-band__eyebrow::before {
  content: "";
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  background: var(--app-accent-heart);
}

.home-support-band__title {
  margin: var(--app-space-3) 0 var(--app-space-5);
  font-size: clamp(1.5rem, 3vw, 2rem);
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: -0.02em;
  color: var(--app-text);
}

@media (min-width: 40rem) {
  .home-support-band__inner {
    padding-inline: var(--app-space-6);
  }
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

/* Header actions: pubkey matrix showcase beside the theme toggle,
   top-aligned so the toggle keeps its own height. */
.home-header-actions {
  display: inline-flex;
  align-items: flex-start;
  gap: var(--app-space-2);
}

/* Lightweight theme toggle in the page header: flat square chip with
   the current mode named, icon showing the active state. */
.home-theme-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 11px;
  border: 1px solid var(--app-border-strong);
  border-radius: 0;
  background: transparent;
  color: var(--app-muted);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  cursor: pointer;
  transition:
    color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-theme-toggle__icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  transition: transform var(--app-dur-base) var(--app-ease-spring);
}

.home-theme-toggle:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

@media (hover: hover) {
  .home-theme-toggle:hover {
    border-color: var(--app-primary);
    background: var(--app-surface-raised);
    color: var(--app-text);
  }

  .home-theme-toggle:hover .home-theme-toggle__icon {
    transform: rotate(-12deg);
  }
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
  border-bottom: 1px solid var(--app-border-strong);
}

.home-row {
  position: relative;
  display: grid;
  grid-template-columns: 2.75rem minmax(0, 1fr) auto;
  align-items: start;
  column-gap: var(--app-space-4);
  padding: 20px 8px;
  border-top: 1px solid var(--app-border);
  border-radius: 0;
  background: transparent;
  color: var(--app-text);
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  animation: home-row-in 480ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--app-item-delay, 0ms);
  transition: background-color var(--app-dur-slow) var(--app-ease-standard);
}

/* Solid accent tick on the row's left edge, drawn in on hover. */
.home-row::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 3px;
  background: var(--accent);
  transform: scaleY(0);
  transform-origin: top;
  transition: transform var(--app-dur-base) var(--app-ease-standard);
  pointer-events: none;
}

.home-row:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.home-row__index {
  padding-top: 7px;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--app-muted-2);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.home-row__body {
  min-width: 0;
  transition: transform var(--app-dur-base) var(--app-ease-swift);
}

.home-row__name {
  margin: 0;
  font-size: 21px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.02em;
  color: var(--app-text);
}

.home-row__description {
  margin: 5px 0 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--app-muted);
  max-width: 52ch;
}

/* Live sync swatch + state line, plain mono type — no tag box. */
.home-sync__summary {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin: 10px 0 0;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-sync__dot {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  transition: background-color var(--app-dur-base) var(--app-ease-standard);
}

.home-sync__dot--success {
  background-color: var(--app-success);
  color: var(--app-success);
}

.home-sync__dot--warning {
  background-color: var(--app-warning);
  color: var(--app-warning);
}

.home-sync__dot--danger {
  background-color: var(--app-danger);
  color: var(--app-danger);
}

.home-sync__dot--muted {
  background-color: var(--app-muted);
  color: var(--app-muted);
}

/* Square halo pulse while a sync run is in flight. */
.home-sync__dot--live {
  animation: ledger-dot-pulse 1.2s ease-out infinite;
}

.home-sync__state {
  font-weight: 600;
  color: var(--app-text);
}

.home-row__side {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding-top: 4px;
}

.home-row__state-icon {
  width: 18px;
  height: 18px;
  color: var(--accent);
}

.home-row__state-icon--spinning {
  color: var(--app-warning);
  animation: spin 1s linear infinite;
}

.home-row__cta {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--app-muted);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.home-row__arrow {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: var(--app-muted-2);
  transition:
    transform var(--app-dur-base) var(--app-ease-swift),
    color var(--app-dur-fast) var(--app-ease-standard);
}

@media (min-width: 40rem) {
  .home-view__main {
    padding-inline: var(--app-space-6);
  }

  .home-row {
    grid-template-columns: 3.5rem minmax(0, 1fr) auto;
    padding: 24px 12px;
  }

  .home-row__name {
    font-size: 24px;
  }

  .home-row__index {
    font-size: 13px;
  }
}

@media (max-width: 30rem) {
  .home-row {
    grid-template-columns: 2.25rem minmax(0, 1fr) auto;
    padding: 18px 4px;
  }

  .home-row__name {
    font-size: 19px;
  }

  .home-row__cta {
    display: none;
  }
}

@media (hover: hover) {
  .home-row:hover {
    background: var(--app-surface-raised);
  }

  .home-row:hover::before {
    transform: scaleY(1);
  }

  .home-row:hover .home-row__index {
    color: var(--accent);
  }

  .home-row:hover .home-row__body {
    transform: translateX(6px);
  }

  .home-row:hover .home-row__cta {
    color: var(--app-text);
  }

  .home-row:hover .home-row__arrow {
    color: var(--accent);
    transform: translateX(3px);
  }

  .home-row[href^="http"]:hover .home-row__arrow {
    transform: translate(2px, -2px);
  }
}

@keyframes home-row-in {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-view,
  .home-row {
    animation: none;
  }

  .home-theme-toggle,
  .home-theme-toggle__icon,
  .home-row,
  .home-row::before,
  .home-row__body,
  .home-row__index,
  .home-row__cta,
  .home-row__arrow,
  .home-sync__dot {
    transition: none;
  }

  .home-sync__dot--live,
  .home-row__state-icon--spinning {
    animation: none;
  }
}
</style>



