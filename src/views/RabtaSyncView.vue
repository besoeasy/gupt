<script setup>
import { ref, computed, onMounted, watch } from "vue";

import PageHeader from "@/components/PageHeader.vue";
import { useRabtaSyncStore } from "@/stores/rabtaSync";
import { countLocalRawEvents } from "@/lib/idb";
import RabtaBisectionFacts from "@/components/rabta/RabtaBisectionFacts.vue";
import RabtaErrorBanner from "@/components/rabta/RabtaErrorBanner.vue";
import RabtaHeaderActions from "@/components/rabta/RabtaHeaderActions.vue";
import RabtaMetrics from "@/components/rabta/RabtaMetrics.vue";
import RabtaServersSection from "@/components/rabta/RabtaServersSection.vue";
import RabtaSyncBudgetChart from "@/components/rabta/RabtaSyncBudgetChart.vue";
import RabtaSyncLogs from "@/components/rabta/RabtaSyncLogs.vue";

const rabtaSync = useRabtaSyncStore();

const localEventsCount = ref(null);

async function refreshLocalCount() {
  try {
    localEventsCount.value = await countLocalRawEvents();
  } catch {
    localEventsCount.value = null;
  }
}

onMounted(() => {
  refreshLocalCount();
});

watch(
  () => rabtaSync.lastSyncAt,
  () => {
    refreshLocalCount();
  },
);




</script>

<template>
  <div class="rabta-sync">
    <main class="rabta-sync__main">
      <PageHeader eyebrow="Mesh" title="Rabta sync">
        <p class="rabta-sync__lede">
          Independent background worker syncing events and blobs between all Rabta servers.
        </p>
        <template #actions>
          <RabtaHeaderActions />
        </template>
      </PageHeader>

      <!-- Error & Auto-Restart Recovery Banner -->
      <RabtaErrorBanner />

      <RabtaMetrics :local-events-count="localEventsCount" />

      <!-- Sync Budget Utilization Chart -->
      <RabtaSyncBudgetChart
        :history="rabtaSync.syncHistory"
        :current-budget-used="rabtaSync.budgetUsed"
        :max-budget="rabtaSync.maxBudgetPerRun"
      />

      <RabtaBisectionFacts />

      <RabtaServersSection />

      <!-- Live Sync Logs -->
      <RabtaSyncLogs :logs="rabtaSync.logs" @clear="rabtaSync.clearLogs" />
    </main>
  </div>
</template>

<style scoped>
/* Ledger pass: the mesh dashboard reads as measured telemetry, not cards. */
.rabta-sync {
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}
.rabta-sync__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
  width: 100%;
  max-width: 860px;
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
}
.rabta-sync__lede {
  max-width: 60ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.6;
  color: var(--app-muted);
}
.rabta-sync-view__success {
  border-color: color-mix(in oklab, var(--app-success) 32%, var(--app-border));
  background: var(--app-success-soft);
  color: var(--app-success);
}
.rabta-sync-view__warning {
  border-color: color-mix(in oklab, var(--app-warning) 32%, var(--app-border));
  background: var(--app-warning-soft);
  color: var(--app-warning);
}
.rabta-sync-view__danger {
  border-color: color-mix(in oklab, var(--app-danger) 32%, var(--app-border));
  background: var(--app-danger-soft);
  color: var(--app-danger);
}
@media (min-width: 40rem) {
  .rabta-sync__main {
    padding-inline: var(--app-space-6);
  }
}
@media (prefers-reduced-motion: reduce) {
  .rabta-sync {
    animation: none;
  }
}
</style>
