<script setup>
import { Pause, Play, RefreshCw } from "@/icons";
import { useRabtaSyncStore } from "@/stores/rabtaSync";
const rabtaSync = useRabtaSyncStore();
</script>

<template>
  <span
    class="rabta-sync__cadence"
    :title="`Syncs at most 50 budget units per run (text = 1, blob = 10), then waits a random delay of 10s to 30s`"
  >
    <span class="rabta-sync__cadence-key">Wait</span>
    <span class="rabta-sync__cadence-value">
      <template v-if="!rabtaSync.isAutoSync">Paused</template>
      <template v-else-if="rabtaSync.isSyncing">Syncing…</template>
      <template v-else-if="rabtaSync.nextWaitSec">~{{ rabtaSync.nextWaitSec }}s</template>
      <template v-else>10–30s</template>
    </span>
    <span class="rabta-sync__cadence-hint">· max 50</span>
  </span>

  <button
    type="button"
    class="mesh-action"
    :title="rabtaSync.isAutoSync ? 'Pause auto-sync' : 'Resume auto-sync'"
    @click="rabtaSync.toggleAutoSync"
  >
    <component
      :is="rabtaSync.isAutoSync ? Pause : Play"
      class="mesh-action__icon"
      :stroke-width="2"
      aria-hidden="true"
    />
    <span>{{ rabtaSync.isAutoSync ? "Pause" : "Resume" }}</span>
  </button>

  <button
    type="button"
    :disabled="rabtaSync.isSyncing"
    class="mesh-action mesh-action--ink"
    @click="rabtaSync.triggerSyncNow"
  >
    <RefreshCw
      class="mesh-action__icon"
      :class="{ 'mesh-action__icon--spin': rabtaSync.isSyncing }"
      :stroke-width="2"
      aria-hidden="true"
    />
    <span>{{ rabtaSync.isSyncing ? "Syncing…" : "Sync now" }}</span>
  </button>
</template>

<style scoped>
.rabta-sync__cadence {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding-right: var(--app-space-2);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.rabta-sync__cadence-key {
  color: var(--app-border-strong);
}
.rabta-sync__cadence-value {
  color: var(--app-text);
  font-variant-numeric: tabular-nums;
}
.rabta-sync__cadence-hint {
  color: var(--app-muted-2);
}
.mesh-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 32px;
  padding-inline: 11px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}
.mesh-action__icon {
  width: 12px;
  height: 12px;
}
.mesh-action__icon--spin {
  animation: spin 1s linear infinite;
}
.mesh-action:disabled {
  opacity: 0.45;
  cursor: default;
}
.mesh-action--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
@media (max-width: 30rem) {
  .rabta-sync__cadence-hint {
    display: none;
  }
  .rabta-sync__cadence-key {
    display: none;
  }
  .mesh-add__row .mesh-action {
    width: 100%;
  }
}
@media (hover: hover) {
  .mesh-action:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .mesh-action--ink:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
}
@media (pointer: coarse) {
  .mesh-action {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .mesh-action__icon--spin {
    animation: none;
  }
  .mesh-action {
    transition: none;
  }
}
</style>
