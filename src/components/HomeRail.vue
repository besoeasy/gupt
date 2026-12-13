<script setup>
import { computed, onBeforeUnmount, ref } from "vue";
import { RouterLink } from "vue-router";
import { ChevronRight } from "@/icons";
import DonationOptions from "@/components/DonationOptions.vue";
import PubkeyMatrix from "@/components/PubkeyMatrix.vue";
import { copyToClipboard } from "@/lib/clipboard";

// Right rail of Home: identity, sync status, integrations and support
// as compact text rows. Flat and quiet by design — hairline-separated
// sections, mono labels, no cards or boxes competing with the main
// destination list. Stacks below the list on narrow screens (the
// parent grid handles that).
const props = defineProps({
  name: { type: String, default: "" },
  pubkey: { type: String, default: "" },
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

const truncatedKey = computed(() => {
  const key = props.pubkey || "";
  return key.length > 12 ? `${key.slice(0, 8)}…${key.slice(-4)}` : key || "—";
});

const copied = ref(false);
let copyTimer = 0;

async function copyKey() {
  if (!props.pubkey) return;
  try {
    await copyToClipboard(props.pubkey);
    copied.value = true;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch {}
}

onBeforeUnmount(() => {
  clearTimeout(copyTimer);
});
</script>

<template>
  <aside class="home-rail" aria-label="Account, sync and support">
    <div class="home-rail__identity">
      <PubkeyMatrix lg :pubkey="pubkey" />
      <p class="home-rail__name">{{ name }}</p>
      <p class="home-rail__key">
        <span>{{ truncatedKey }}</span>
        <button type="button" class="home-rail__copy" @click="copyKey">
          {{ copied ? "Copied" : "Copy" }}
        </button>
      </p>
    </div>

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

.home-rail__name {
  margin: var(--app-space-3) 0 0;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--app-text);
  overflow-wrap: anywhere;
}

.home-rail__key {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  margin: 6px 0 0;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--app-muted-2);
}

.home-rail__copy {
  padding: 4px 9px;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  background: transparent;
  color: var(--app-muted);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.home-rail__copy:hover {
  border-color: var(--app-border-strong);
  color: var(--app-text);
}

.home-rail__copy:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.home-rail__section {
  border-top: 1px solid var(--app-border);
  padding-top: var(--app-space-4);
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

.home-rail__chevron {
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
  .home-rail__copy,
  .home-rail__row,
  .home-rail__bar span {
    transition: none;
  }
}
</style>
