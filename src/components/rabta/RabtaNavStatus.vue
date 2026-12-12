<script setup>
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { RefreshCw } from "@/icons";
import { useRabtaSyncStore } from "@/stores/rabtaSync";

const route = useRoute();
const router = useRouter();
const rabtaSyncStore = useRabtaSyncStore();

// Already on the dashboard: the pill would only point at itself. Call routes
// hide it for free by unmounting the navbar, as the old bottom bar did.
const isDashboard = computed(() => route.path === "/rabta-sync");

const statusDotClass = computed(() => {
  if (rabtaSyncStore.isSyncing) return "rabta-nav-status__warning";
  if (rabtaSyncStore.status === "error" || rabtaSyncStore.status === "offline")
    return "rabta-nav-status__danger";
  if (rabtaSyncStore.status === "paused" || rabtaSyncStore.onlineServers === 0)
    return "rabta-nav-status__muted";
  return "rabta-nav-status__success";
});

const statusText = computed(() => {
  if (rabtaSyncStore.isSyncing) return "Syncing…";
  if (rabtaSyncStore.status === "error") return "Error";
  if (rabtaSyncStore.status === "offline") return "Offline";
  if (rabtaSyncStore.status === "paused") return "Paused";
  return "Synced";
});

const telemetryText = computed(() =>
  rabtaSyncStore.repair?.singleRelay
    ? "Single relay"
    : rabtaSyncStore.repair?.hasCompletedAudit
      ? `${rabtaSyncStore.consistencyPct}% range`
      : "Auditing",
);

const summary = computed(
  () =>
    `Rabta Mesh: ${rabtaSyncStore.onlineServers}/${rabtaSyncStore.totalServers} online · ` +
    `${rabtaSyncStore.ourTotalEvents.toLocaleString()} our events · ${telemetryText.value} · ${statusText.value}`,
);

function openRabtaDashboard() {
  router.push("/rabta-sync");
}
</script>

<template>
  <button
    v-if="!isDashboard"
    type="button"
    class="rabta-nav-status"
    :title="`${summary} · Tap to open sync dashboard`"
    :aria-label="`${summary}. Open sync dashboard`"
    @click="openRabtaDashboard"
  >
    <span class="rabta-nav-status__status">
      <span v-if="rabtaSyncStore.isSyncing" class="rabta-nav-status__status-pulse" />
      <span class="rabta-nav-status__status-light" :class="statusDotClass" />
    </span>

    <span class="rabta-nav-status__brand">Rabta</span>

    <span class="rabta-nav-status__count">
      {{ rabtaSyncStore.onlineServers }}/{{ rabtaSyncStore.totalServers }}
    </span>

    <span class="rabta-nav-status__telemetry">
      <span class="rabta-nav-status__sep">·</span>
      <span>{{ rabtaSyncStore.ourTotalEvents.toLocaleString() }} events</span>
      <span class="rabta-nav-status__sep">·</span>
      <span class="rabta-nav-status__relay">{{ telemetryText }}</span>
    </span>

    <RefreshCw
      v-if="rabtaSyncStore.isSyncing"
      class="rabta-nav-status__sync-icon"
      aria-hidden="true"
    />
    <span class="rabta-nav-status__status-label">{{ statusText }}</span>
  </button>
</template>

<style scoped>
/* Compact pill in the navbar utilities: dot + count always, words as width
   allows, telemetry only where the capped navbar has room to spare. The
   full breakdown stays in the tooltip and on the sync dashboard. */
.rabta-nav-status {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 36px;
  min-width: var(--app-touch-h);
  flex-shrink: 0;
  padding-inline: 10px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1;
  letter-spacing: 0.02em;
  white-space: nowrap;
  cursor: pointer;
  animation: ledger-fade var(--app-dur-slow) var(--app-ease-standard) both;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.rabta-nav-status:active {
  background: var(--app-surface-soft);
  scale: 1;
}

.rabta-nav-status:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: -2px;
}

.rabta-nav-status__status {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 8px;
  height: 8px;
  flex-shrink: 0;
}

.rabta-nav-status__status-pulse {
  position: absolute;
  display: inline-flex;
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background: var(--app-warning);
  opacity: 0.6;
  animation: ping 1s cubic-bezier(0, 0, 0.2, 1) infinite;
}

.rabta-nav-status__status-light {
  position: relative;
  display: inline-flex;
  width: 6px;
  height: 6px;
  border-radius: 9999px;
}

.rabta-nav-status__warning {
  background-color: var(--app-warning);
}

.rabta-nav-status__success {
  background-color: var(--app-success);
}

.rabta-nav-status__danger {
  background-color: var(--app-danger);
}

.rabta-nav-status__muted {
  background-color: var(--app-muted);
}

.rabta-nav-status__brand {
  display: none;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-text);
}

.rabta-nav-status__count {
  font-variant-numeric: tabular-nums;
}

.rabta-nav-status__telemetry {
  display: none;
  align-items: center;
  gap: 7px;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}

.rabta-nav-status__sep {
  color: var(--app-border-strong);
}

.rabta-nav-status__relay {
  font-weight: 500;
  color: var(--app-success);
}

.rabta-nav-status__sync-icon {
  display: none;
  width: 12px;
  height: 12px;
  flex-shrink: 0;
  color: var(--app-warning);
  animation: spin 1s linear infinite;
}

.rabta-nav-status__status-label {
  display: none;
  font-weight: 500;
  color: var(--app-muted);
  font-variant-numeric: tabular-nums;
}

@media (min-width: 40rem) {
  .rabta-nav-status__brand,
  .rabta-nav-status__status-label {
    display: inline;
  }

  .rabta-nav-status__sync-icon {
    display: inline-flex;
  }
}

@media (min-width: 72rem) {
  .rabta-nav-status__telemetry {
    display: inline-flex;
  }
}

@media (hover: hover) {
  .rabta-nav-status:hover {
    background: var(--app-surface-soft);
    color: var(--app-text);
  }

  .rabta-nav-status:hover .rabta-nav-status__brand {
    color: var(--app-warning);
  }

  .rabta-nav-status:hover .rabta-nav-status__status-label {
    color: var(--app-text);
  }
}

@media (pointer: coarse) {
  .rabta-nav-status {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .rabta-nav-status {
    animation: none;
    transition: none;
  }

  .rabta-nav-status__status-pulse,
  .rabta-nav-status__sync-icon {
    animation: none;
  }
}
</style>
