<script setup>
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { ArrowUpRight, ChevronRight, Github } from "@/icons";
import DonationOptions from "@/components/DonationOptions.vue";

// Right rail of Home: sync status, integrations and support as
// compact text rows. Flat and quiet by design — hairline-separated
// sections, mono labels, no cards or boxes competing with the main
// destination list. Stacks below the list on narrow screens (the
// parent grid handles that). Identity/key display lives on Me.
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
  { name: "gupt-mark", to: "/integrations/gupt-mark" },
  { name: "Ntfy", to: "/integrations/ntfy" },
  { name: "DM notifier", to: "/integrations/dm-notifier" },
  { name: "Bot template", to: "/integrations/bots" },
  { name: "Backup node", to: "/integrations/backup-node" },
];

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
        v-for="integration in integrations"
        :key="integration.name"
        :to="integration.to"
        class="home-rail__row"
      >
        <span>{{ integration.name }}</span>
        <ChevronRight
          class="home-rail__chevron"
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

.home-rail__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: 6px 2px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--app-text);
  text-decoration: none;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-rail__row:hover {
  background: var(--app-surface-raised);
}

.home-rail__row:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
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
  .home-rail__row:hover {
    background: var(--app-surface-raised);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-rail__row,
  .home-rail__github,
  .home-rail__ring-fill {
    transition: none;
  }
}
</style>
