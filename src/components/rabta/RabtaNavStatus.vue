<script setup>
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Radio, RefreshCw } from "@/icons";
import { useRabtaSyncStore } from "@/stores/rabtaSync";

const route = useRoute();
const router = useRouter();
const rabtaSyncStore = useRabtaSyncStore();

// Already on the dashboard: the button would only point at itself. Call
// routes hide it for free by unmounting the navbar.
const isDashboard = computed(() => route.path === "/rabta-sync");

// Icon-only in the navbar utilities: the dot carries the state at a glance
// (green synced, amber syncing or a relay down, red error/offline, grey
// paused or none online) and the full breakdown stays in the tooltip,
// the aria-label, and on the sync dashboard.
const statusDotClass = computed(() => {
  if (rabtaSyncStore.isSyncing) return "rabta-nav-status__warning";
  if (rabtaSyncStore.status === "error" || rabtaSyncStore.status === "offline")
    return "rabta-nav-status__danger";
  if (rabtaSyncStore.status === "paused" || rabtaSyncStore.onlineServers === 0)
    return "rabta-nav-status__muted";
  if (rabtaSyncStore.onlineServers < rabtaSyncStore.totalServers)
    return "rabta-nav-status__warning";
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
    `Servers: ${rabtaSyncStore.onlineServers} of ${rabtaSyncStore.totalServers} online · ` +
    `${rabtaSyncStore.ourTotalEvents.toLocaleString()} of your items · ${telemetryText.value} · ${statusText.value}`,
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
    <span class="rabta-nav-status__mark">
      <RefreshCw
        v-if="rabtaSyncStore.isSyncing"
        class="rabta-nav-status__icon rabta-nav-status__sync-icon"
        aria-hidden="true"
      />
      <Radio v-else class="rabta-nav-status__icon" aria-hidden="true" />
      <span class="rabta-nav-status__badge">
        <span v-if="rabtaSyncStore.isSyncing" class="rabta-nav-status__pulse" />
        <span class="rabta-nav-status__dot" :class="statusDotClass" />
      </span>
    </span>
  </button>
</template>

<style scoped>
/* Same 44px square as the neighbouring navbar utilities: icon, status dot
   in the corner, nothing else. */
.rabta-nav-status {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--app-touch-h);
  height: var(--app-touch-h);
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted);
  cursor: pointer;
  animation: ledger-fade var(--app-dur-slow) var(--app-ease-standard) both;
  transition:
    background-color var(--app-dur-base) var(--app-ease-swift),
    color var(--app-dur-base) var(--app-ease-swift),
    transform var(--app-dur-fast) var(--app-ease-swift);
}

.rabta-nav-status:hover {
  background-color: var(--app-surface-soft);
  color: var(--app-text);
}

.rabta-nav-status:active {
  transform: scale(0.94);
}

.rabta-nav-status:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: -2px;
}

.rabta-nav-status__mark {
  position: relative;
  display: inline-flex;
}

.rabta-nav-status__icon {
  width: 18px;
  height: 18px;
  transition: transform 300ms var(--app-ease-swift);
}

.rabta-nav-status__sync-icon {
  color: var(--app-warning);
  animation: spin 1s linear infinite;
}

.rabta-nav-status:hover .rabta-nav-status__icon {
  transform: scale(1.1);
}

.rabta-nav-status:hover .rabta-nav-status__sync-icon {
  transform: none;
}

.rabta-nav-status__badge {
  position: absolute;
  top: -2px;
  right: -3px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 8px;
  height: 8px;
}

.rabta-nav-status__pulse {
  position: absolute;
  display: inline-flex;
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background: var(--app-warning);
  opacity: 0.6;
  animation: ping 1s cubic-bezier(0, 0, 0.2, 1) infinite;
}

.rabta-nav-status__dot {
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

@media (prefers-reduced-motion: reduce) {
  .rabta-nav-status,
  .rabta-nav-status__icon {
    animation: none;
    transition: none;
  }

  .rabta-nav-status__pulse,
  .rabta-nav-status__sync-icon {
    animation: none;
  }
}
</style>
