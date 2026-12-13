<script setup>
import { RouterLink } from "vue-router";
import { ArrowUpRight, ChevronRight } from "@/icons";
import DonationOptions from "@/components/DonationOptions.vue";

// Right rail of Home: sync status, integrations, project and support as
// compact text rows. Flat and quiet by design — hairline-separated
// sections, mono labels, no cards or boxes competing with the main
// destination list. Stacks below the list on narrow screens (the
// parent grid handles that). Identity/key display lives on Me.
defineProps({
  syncState: { type: String, default: "muted" },
  syncStatusLabel: { type: String, default: "" },
  syncSummary: { type: String, default: "" },
  syncPct: { type: Number, default: 0 },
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
      <p class="home-rail__sync">
        <span
          class="home-rail__dot"
          :class="`home-rail__dot--${syncState}`"
        />
        <b>{{ syncStatusLabel }}</b>
      </p>
      <p class="home-rail__summary">{{ syncSummary }}</p>
      <div
        class="home-rail__bar"
        role="progressbar"
        aria-label="Relay consistency"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="Math.round(syncPct)"
      >
        <span :style="{ width: `${syncPct}%` }" />
      </div>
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

    <div class="home-rail__section">
      <h2 class="home-rail__label">Project</h2>
      <a
        class="home-rail__row"
        href="https://github.com/besoeasy/gupt"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="GitHub (opens in a new tab)"
      >
        <span>GitHub</span>
        <ArrowUpRight
          class="home-rail__ext"
          :stroke-width="2"
          aria-hidden="true"
        />
      </a>
    </div>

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

.home-rail__summary {
  margin: 6px 0 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--app-muted);
}

.home-rail__bar {
  height: 3px;
  margin-top: var(--app-space-3);
  border-radius: 99px;
  background: var(--app-border);
}

.home-rail__bar span {
  display: block;
  height: 100%;
  border-radius: 99px;
  background: var(--app-text);
  transition: width 800ms var(--app-ease-standard);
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

@media (hover: hover) {
  .home-rail__row:hover {
    background: var(--app-surface-raised);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-rail__row,
  .home-rail__bar span {
    transition: none;
  }
}
</style>
