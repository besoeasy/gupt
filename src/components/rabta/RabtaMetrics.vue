<script setup>
import { computed } from "vue";
import { useRabtaSyncStore } from "@/stores/rabtaSync";
const rabtaSync = useRabtaSyncStore();

defineProps({
  localEventsCount: { type: Number, default: null },
});

const consistencyBadgeClass = computed(() => {
  const pct = rabtaSync.consistencyPct;
  if (pct >= 95) return "rabta-sync-view__success";
  if (pct >= 70) return "rabta-sync-view__warning";
  return "rabta-sync-view__danger";
});

function formatAgo(ts) {
  if (!ts) return "never";
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}
</script>

<template>
  <section class="mesh-metrics">
    <div class="mesh-hero">
      <div class="mesh-hero__head">
        <div class="mesh-hero__label">
          <span
            class="mesh-hero__pulse"
            :class="{ 'mesh-hero__pulse--live': rabtaSync.isSyncing }"
            aria-hidden="true"
          />
          Your messages and data on all servers
        </div>
        <span class="mesh-hero__nodes">
          {{ rabtaSync.onlineServers }} of {{ rabtaSync.totalServers }} servers online
        </span>
      </div>

      <div class="mesh-hero__figure">
        <span
          class="mesh-hero__value"
          title="How many different items we have found so far. This number becomes exact once we have checked the last 100 days."
          >{{ rabtaSync.ourTotalEvents.toLocaleString() }}</span
        >
        <span class="mesh-hero__caption">different items found</span>
        <span class="mesh-hero__badge" :class="consistencyBadgeClass">
          {{
            rabtaSync.repair?.singleRelay
              ? "Only one server · nothing to compare yet"
              : (rabtaSync.repair?.inventoryPct ?? 0) >= 100
                ? `${rabtaSync.consistencyPct}% of the latest check matched`
                : rabtaSync.repair?.hasCompletedAudit
                  ? `Checked ${rabtaSync.repair?.inventoryPct ?? 0}% of your history`
                  : "Checking your history…"
          }}
        </span>
      </div>

      <div class="mesh-hero__foot">
        <span
          :title="`${rabtaSync.ourOutboundEvents} sent by us · ${rabtaSync.ourInboundEvents} addressed to us`"
        >
          {{ rabtaSync.ourOutboundEvents }} sent · {{ rabtaSync.ourInboundEvents }} received
        </span>
        <span
          v-if="localEventsCount != null"
          title="Items saved on this device"
        >
          On this device: {{ localEventsCount }}
        </span>
      </div>
    </div>

    <div class="mesh-stats">
      <div class="mesh-stat">
        <span class="mesh-stat__label">Latest check matched</span>
        <span class="mesh-stat__value">
          {{
            rabtaSync.repair?.singleRelay
              ? "—"
              : rabtaSync.repair?.hasCompletedAudit
                ? `${rabtaSync.consistencyPct}%`
                : "—"
          }}
        </span>
        <p class="mesh-stat__note">
          {{
            rabtaSync.repair?.singleRelay
              ? "Add a second relay to compare copies"
              : !rabtaSync.repair?.hasCompletedAudit
                ? "Inventory audit in progress"
                : rabtaSync.consistencyPct === 100
                  ? "No gaps found in this range"
                  : "Repairing gaps"
          }}
        </p>
      </div>

      <div class="mesh-stat">
        <span class="mesh-stat__label">Events synced</span>
        <span class="mesh-stat__value">
          {{ rabtaSync.totalEventsSynced.toLocaleString() }}
          <span v-if="rabtaSync.eventsSynced > 0" class="mesh-stat__delta"
            >+{{ rabtaSync.eventsSynced }}</span
          >
        </span>
        <p class="mesh-stat__note">replicated missing</p>
      </div>

      <div class="mesh-stat">
        <span class="mesh-stat__label">Blobs synced</span>
        <span class="mesh-stat__value">
          {{ rabtaSync.totalBlobsSynced.toLocaleString() }}
          <span v-if="rabtaSync.blobsSynced > 0" class="mesh-stat__delta"
            >+{{ rabtaSync.blobsSynced }}</span
          >
        </span>
        <p
          v-if="rabtaSync.totalBlobsSkippedQuota > 0"
          class="mesh-stat__note mesh-stat__note--warning"
          :title="`${rabtaSync.totalBlobsSkippedQuota} blobs skipped because target relay storage limit was reached`"
        >
          {{ rabtaSync.totalBlobsSkippedQuota }} quota-safe
        </p>
        <p v-else class="mesh-stat__note">{{ rabtaSync.totalBlobsResumed }} resumed</p>
      </div>

      <div class="mesh-stat">
        <span class="mesh-stat__label">Round #{{ rabtaSync.round || 0 }}</span>
        <span class="mesh-stat__value">{{ formatAgo(rabtaSync.lastSyncAt) }}</span>
        <p v-if="rabtaSync.durationMs" class="mesh-stat__note">
          in {{ rabtaSync.durationMs }}ms
        </p>
        <p v-else class="mesh-stat__note">cadence active</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.mesh-metrics {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}
.mesh-hero {
  display: flex;
  flex-direction: column;
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: ledger-rise 480ms var(--app-ease-emphasized) both;
}
.mesh-hero__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
}
.mesh-hero__label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
.mesh-hero__pulse {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--app-success);
}
.mesh-hero__pulse--live {
  background: var(--app-warning);
  animation: ledger-dot-pulse 1.4s var(--app-ease-standard) infinite;
}
.mesh-hero__nodes {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}
.mesh-hero__figure {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 10px;
  margin-top: var(--app-space-4);
}
.mesh-hero__value {
  font-size: 34px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.03em;
  color: var(--app-text);
  font-variant-numeric: tabular-nums;
}
.mesh-hero__caption {
  font-size: 11.5px;
  color: var(--app-muted);
}
.mesh-hero__badge {
  margin-left: auto;
  padding: 2px 7px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}
.mesh-hero__foot {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin-top: var(--app-space-4);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--app-border);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.03em;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}
.mesh-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  overflow: hidden;
  animation: ledger-rise 480ms var(--app-ease-emphasized) 60ms both;
}
.mesh-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
}
.mesh-stat:nth-child(even) {
  border-left: 1px solid var(--app-border);
}
.mesh-stat:nth-child(n + 3) {
  border-top: 1px solid var(--app-border);
}
.mesh-stat__label {
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.mesh-stat__value {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  font-size: 19px;
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.02em;
  color: var(--app-text);
  font-variant-numeric: tabular-nums;
}
.mesh-stat__delta {
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  color: var(--app-success);
}
.mesh-stat__note {
  margin: 0;
  font-size: 10.5px;
  color: var(--app-muted-2);
}
.mesh-stat__note--warning {
  color: var(--app-warning);
}
@media (min-width: 40rem) {
  .mesh-stats {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .mesh-stat:nth-child(n + 2) {
    border-top: 0;
  }
  .mesh-stat:nth-child(n + 2) {
    border-left: 1px solid var(--app-border);
  }
}
@media (max-width: 30rem) {
  .mesh-hero__badge {
    margin-left: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .mesh-hero {
    animation: none;
  }
  .mesh-stats {
    animation: none;
  }
  .mesh-hero__pulse--live {
    animation: none;
  }
}
</style>
