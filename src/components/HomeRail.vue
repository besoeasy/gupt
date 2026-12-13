<script setup>
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import {
  ArrowUpRight,
  Bell,
  Bookmark,
  Bot,
  ChevronRight,
  Container,
  Github,
  MessageCircle,
} from "@/icons";
import DonationOptions from "@/components/DonationOptions.vue";

// Right rail of Home: sync status, one random integration spotlight,
// the GitHub panel and support. Flat and quiet by design —
// hairline-separated sections, mono labels, no cards or boxes
// competing with the main destination list. Stacks below the list
// on narrow screens (the parent grid handles that). The full
// integrations list lives on its own page (/integrations); the rail
// shows one at random so the column stays slim.
const props = defineProps({
  syncState: { type: String, default: "muted" },
  syncStatusLabel: { type: String, default: "" },
  syncSummary: { type: String, default: "" },
  onlineCount: { type: Number, default: 0 },
  totalCount: { type: Number, default: 0 },
});

// Minimal sync graphic: one ring whose fill is the online fraction,
// with "online/total" set in the centre. Colour follows sync state.
const RING_R = 30;
const RING_C = 2 * Math.PI * RING_R;
const ringOffset = computed(() => {
  const pct = props.totalCount > 0 ? props.onlineCount / props.totalCount : 0;
  return RING_C * (1 - Math.min(1, Math.max(0, pct)));
});

const integrations = [
  {
    name: "gupt-mark",
    tagline: "Browser bookmarklet",
    description:
      "Save the page you're on straight from your bookmarks bar.",
    to: "/integrations/gupt-mark",
    icon: Bookmark,
    accent: "var(--app-warning)",
  },
  {
    name: "Ntfy",
    tagline: "Offline notifications",
    description:
      "Push pings when someone pings you while you're away.",
    to: "/integrations/ntfy",
    icon: Bell,
    accent: "var(--app-primary)",
  },
  {
    name: "DM notifier",
    tagline: "For AI agents",
    description:
      "A prompt that builds an encrypted DM notifier for your agent.",
    to: "/integrations/dm-notifier",
    icon: MessageCircle,
    accent: "var(--app-warning)",
  },
  {
    name: "Bot template",
    tagline: "Build your own bot",
    description:
      "Working bots — media, prices, music — to copy and extend.",
    to: "/integrations/bots",
    icon: Bot,
    accent: "var(--app-primary)",
  },
  {
    name: "Backup node",
    tagline: "Local backup server",
    description: "Run your own off-device backup, made for your key.",
    to: "/integrations/backup-node",
    icon: Container,
    accent: "var(--app-success)",
  },
];

// One random spotlight per mount — the full list is on /integrations.
const featuredIndex = ref(
  Math.floor(Math.random() * integrations.length),
);
const featured = computed(() => integrations[featuredIndex.value]);

</script>

<template>
  <aside class="home-rail" aria-label="Sync, integrations and support">
    <div class="home-rail__section">
      <h2 class="home-rail__label">Sync</h2>
      <RouterLink
        to="/rabta-sync"
        class="home-rail__sync-link"
        :aria-label="`Rabta Server Sync: ${syncStatusLabel}`"
      >
        <svg
          class="home-rail__ring"
          viewBox="0 0 72 72"
          width="68"
          height="68"
          aria-hidden="true"
        >
          <circle
            class="home-rail__ring-track"
            cx="36"
            cy="36"
            :r="RING_R"
            fill="none"
            stroke-width="5"
          />
          <circle
            class="home-rail__ring-fill"
            :class="`home-rail__ring-fill--${syncState}`"
            cx="36"
            cy="36"
            :r="RING_R"
            fill="none"
            stroke-width="5"
            stroke-linecap="round"
            :stroke-dasharray="RING_C"
            :stroke-dashoffset="ringOffset"
            transform="rotate(-90 36 36)"
          />
          <text
            class="home-rail__ring-text"
            x="36"
            y="36"
            text-anchor="middle"
            dominant-baseline="central"
          >
            {{ onlineCount }}/{{ totalCount }}
          </text>
        </svg>
        <span class="home-rail__sync-text">
          <span class="home-rail__sync">
            <span
              class="home-rail__dot"
              :class="`home-rail__dot--${syncState}`"
            />
            <b>{{ syncStatusLabel }}</b>
          </span>
          <span class="home-rail__summary">{{ syncSummary }}</span>
        </span>
      </RouterLink>
    </div>

    <div class="home-rail__section">
      <h2 class="home-rail__label">Integrations</h2>
      <RouterLink
        :to="featured.to"
        class="home-rail__spotlight"
        :style="{ '--accent': featured.accent }"
      >
        <span class="home-rail__spotlight-icon" aria-hidden="true">
          <component :is="featured.icon" :size="17" :stroke-width="1.8" />
        </span>
        <span class="home-rail__spotlight-text">
          <span class="home-rail__spotlight-name">{{ featured.name }}</span>
          <span class="home-rail__spotlight-tag">{{ featured.tagline }}</span>
          <span class="home-rail__spotlight-desc">{{
            featured.description
          }}</span>
        </span>
        <ChevronRight
          class="home-rail__chevron home-rail__spotlight-chev"
          :stroke-width="2"
          aria-hidden="true"
        />
      </RouterLink>
    </div>

    <a
      class="home-rail__github"
      href="https://github.com/besoeasy/gupt"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="GitHub — besoeasy/gupt (opens in a new tab)"
    >
      <span class="home-rail__github-icon" aria-hidden="true">
        <Github :size="18" />
      </span>
      <span class="home-rail__github-text">
        <span class="home-rail__github-name">GitHub</span>
        <span class="home-rail__github-sub">besoeasy/gupt</span>
      </span>
      <ArrowUpRight
        class="home-rail__ext"
        :stroke-width="2"
        aria-hidden="true"
      />
    </a>

    <div class="home-rail__section">
      <h2 class="home-rail__label">Support</h2>
      <DonationOptions />
    </div>
  </aside>
</template>

<style scoped>
.home-rail {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
  min-width: 0;
}

.home-rail__section {
  border-top: 1px solid var(--app-border);
  padding-top: var(--app-space-4);
}

/* Sync is the rail's first section now — no divider above it. */
.home-rail__section:first-child {
  border-top: none;
  padding-top: 0;
}

.home-rail__label {
  margin: 0 0 var(--app-space-2);
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-rail__sync {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 13px;
  color: var(--app-text);
}

.home-rail__dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  background: var(--app-muted-2);
}

.home-rail__dot--success {
  background: var(--app-success);
}

.home-rail__dot--warning {
  background: var(--app-warning);
}

.home-rail__dot--danger {
  background: var(--app-danger);
}

/* Sync ring + status text, as one quiet link to the sync page. */
.home-rail__sync-link {
  display: flex;
  align-items: center;
  gap: 14px;
  border-radius: 8px;
  color: var(--app-text);
  text-decoration: none;
}

.home-rail__sync-link:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 4px;
}

.home-rail__ring {
  flex-shrink: 0;
}

.home-rail__ring-track {
  stroke: var(--app-border);
}

.home-rail__ring-fill {
  stroke: var(--app-muted-2);
  transition: stroke-dashoffset 800ms var(--app-ease-standard);
}

.home-rail__ring-fill--success {
  stroke: var(--app-success);
}

.home-rail__ring-fill--warning {
  stroke: var(--app-warning);
}

.home-rail__ring-fill--danger {
  stroke: var(--app-danger);
}

.home-rail__ring-text {
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: 600;
  fill: var(--app-text);
}

.home-rail__sync-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.home-rail__summary {
  margin: 6px 0 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--app-muted);
}

/* Random-integration spotlight: one compact panel instead of the
   full list, which lives on /integrations. */
.home-rail__spotlight {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--app-border);
  border-radius: 10px;
  background: var(--app-surface);
  color: var(--app-text);
  text-decoration: none;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-rail__spotlight:hover {
  border-color: var(--app-border-strong);
  background: var(--app-surface-raised);
}

.home-rail__spotlight:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.home-rail__spotlight-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: color-mix(in oklab, var(--accent) 12%, var(--app-surface));
  color: var(--accent);
}

.home-rail__spotlight-text {
  flex: 1;
  min-width: 0;
}

.home-rail__spotlight-name {
  display: block;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.home-rail__spotlight-tag {
  display: block;
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-rail__spotlight-desc {
  display: block;
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--app-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.home-rail__spotlight-chev {
  margin-top: 3px;
}

.home-rail__chevron,
.home-rail__ext {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  color: var(--app-muted-2);
}

/* GitHub panel: its own bordered block between Integrations and
   Support, icon chip + repo name — presence without a section void. */
.home-rail__github {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--app-border);
  border-radius: 10px;
  background: var(--app-surface);
  color: var(--app-text);
  text-decoration: none;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-rail__github:hover {
  border-color: var(--app-border-strong);
  background: var(--app-surface-raised);
}

.home-rail__github:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.home-rail__github-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: var(--app-surface-raised);
  color: var(--app-text);
}

.home-rail__github-text {
  flex: 1;
  min-width: 0;
}

.home-rail__github-name {
  display: block;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.home-rail__github-sub {
  display: block;
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--app-muted-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (hover: hover) {
  .home-rail__spotlight:hover {
    background: var(--app-surface-raised);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-rail__spotlight,
  .home-rail__github,
  .home-rail__ring-fill {
    transition: none;
  }
}
</style>
