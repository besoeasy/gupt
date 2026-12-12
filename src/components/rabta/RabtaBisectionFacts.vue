<script setup>
import { useRabtaSyncStore } from "@/stores/rabtaSync";
const rabtaSync = useRabtaSyncStore();
</script>

<template>
  <section class="mesh-bisection">
    <div class="mesh-bisection__head">
      <div class="mesh-bisection__title">
        <span class="mesh-bisection__dot" aria-hidden="true" />
        Repairing missing copies
      </div>
      <span class="mesh-bisection__mode">Checking in parts</span>
    </div>

    <dl class="mesh-facts">
      <div
        class="mesh-fact"
        :title="`${rabtaSync.repair?.rangesCompleted || 0} time periods fully checked`"
      >
        <dt>Periods checked</dt>
        <dd>{{ rabtaSync.repair?.rangesCompleted || 0 }}</dd>
      </div>
      <div
        class="mesh-fact"
        :title="`${rabtaSync.repair?.inventoryPages || 0} batches read`"
      >
        <dt>Batches read</dt>
        <dd>{{ rabtaSync.repair?.inventoryPages || 0 }}</dd>
      </div>
      <div
        class="mesh-fact"
        :title="`${rabtaSync.repair?.missingEvents || 0} missing copies found`"
      >
        <dt>Missing copies found</dt>
        <dd>{{ rabtaSync.repair?.missingEvents || 0 }}</dd>
      </div>
      <div
        class="mesh-fact"
        :title="`${rabtaSync.repair?.repairsAttempted || 0} repair tries this round`"
      >
        <dt>Repair tries</dt>
        <dd>{{ rabtaSync.repair?.repairsAttempted || 0 }}</dd>
      </div>
      <div
        class="mesh-fact"
        :title="`${rabtaSync.repair?.pendingRepairs || 0} missing copies waiting to be repaired`"
      >
        <dt>Waiting to repair</dt>
        <dd>{{ rabtaSync.repair?.pendingRepairs || 0 }}</dd>
      </div>
      <div
        v-if="rabtaSync.repair?.incompleteRelays > 0"
        class="mesh-fact mesh-fact--warning"
        :title="`${rabtaSync.repair?.incompleteRelays || 0} servers were not fully checked and will be checked again`"
      >
        <dt>Not fully checked</dt>
        <dd>{{ rabtaSync.repair?.incompleteRelays || 0 }}</dd>
      </div>
      <div
        class="mesh-fact"
        :title="`${rabtaSync.repair?.blobsSkippedQuota || 0} files kept safe because a server is full`"
      >
        <dt>Kept safe (server full)</dt>
        <dd>{{ rabtaSync.repair?.blobsSkippedQuota || 0 }}</dd>
      </div>
      <div
        class="mesh-fact"
        :title="`${rabtaSync.repair?.blobsResumed || 0} file downloads continued where they left off`"
      >
        <dt>Downloads continued</dt>
        <dd>{{ rabtaSync.repair?.blobsResumed || 0 }}</dd>
      </div>
      <div
        v-if="rabtaSync.repair?.batteryBackoffs > 0"
        class="mesh-fact mesh-fact--warning"
        :title="`${rabtaSync.repair?.batteryBackoffs} checks paused to save battery`"
      >
        <dt>Paused to save battery</dt>
        <dd>{{ rabtaSync.repair?.batteryBackoffs }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.mesh-bisection {
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  overflow: hidden;
}
.mesh-bisection__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  padding: 12px 14px;
  border-bottom: 1px solid var(--app-border);
}
.mesh-bisection__title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-text);
}
.mesh-bisection__dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--app-success);
}
.mesh-bisection__mode {
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.mesh-facts {
  display: flex;
  flex-wrap: wrap;
  margin: 0;
}
.mesh-fact {
  flex: 1 1 50%;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 14px;
  border-top: 1px solid var(--app-border);
}
.mesh-fact:nth-child(-n + 2) {
  border-top: 0;
}
.mesh-fact:nth-child(even) {
  border-left: 1px solid var(--app-border);
}
.mesh-fact dt {
  font-size: 10.5px;
  color: var(--app-muted);
}
.mesh-fact dd {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  color: var(--app-text);
  font-variant-numeric: tabular-nums;
}
.mesh-fact--warning dd {
  color: var(--app-warning);
}
@media (min-width: 40rem) {
  .mesh-fact {
    flex-basis: 33.333%;
  }
  .mesh-fact:nth-child(3) {
    border-top: 0;
  }
  .mesh-fact:nth-child(3n + 1) {
    border-left: 0;
  }
  .mesh-fact:nth-child(n + 4) {
    border-top: 1px solid var(--app-border);
  }
}
</style>
