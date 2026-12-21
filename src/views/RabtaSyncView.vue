<script setup>
import { ref, onMounted, watch } from "vue";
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
      <PageHeader eyebrow="Mesh replication" title="Rabta Sync">
        <p class="rabta-sync__lede">
          Background worker keeping encrypted events and blobs replicated across every configured Rabta server.
        </p>
        <template #actions>
          <RabtaHeaderActions />
        </template>
      </PageHeader>

      <RabtaErrorBanner />

      <RabtaMetrics :local-events-count="localEventsCount" />

      <div class="rabta-sync__grid">
        <RabtaSyncBudgetChart
          :history="rabtaSync.syncHistory"
          :current-budget-used="rabtaSync.budgetUsed"
          :max-budget="rabtaSync.maxBudgetPerRun"
        />

        <RabtaBisectionFacts />
      </div>

      <RabtaServersSection />

      <RabtaSyncLogs :logs="rabtaSync.logs" @clear="rabtaSync.clearLogs" />
    </main>
  </div>
</template>

<style scoped>
.rabta-sync {
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 240ms var(--app-ease-standard) both;
}

.rabta-sync__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-gutter);
}

.rabta-sync__lede {
  max-width: 58ch;
  margin: 0;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--app-muted);
}

.rabta-sync__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--app-space-4);
  align-items: stretch;
}

@media (min-width: 56rem) {
  .rabta-sync__grid {
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .rabta-sync {
    animation: none;
  }
}
</style>
