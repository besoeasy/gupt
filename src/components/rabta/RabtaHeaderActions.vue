<script setup>
import { Pause, Play, RefreshCw } from "@/icons";
import { useRabtaSyncStore } from "@/stores/rabtaSync";

const rabtaSync = useRabtaSyncStore();
</script>

<template>
  <div class="sync-actions">
    <span
      class="sync-cadence"
      :class="{
        'sync-cadence--live': rabtaSync.isSyncing,
        'sync-cadence--paused': !rabtaSync.isAutoSync,
      }"
      :title="`Syncs up to ${rabtaSync.maxBudgetPerRun} budget units per run (text = 1, blob = 10), then waits 10–30s`"
    >
      <span class="sync-cadence__dot" aria-hidden="true" />
      <span class="sync-cadence__text">
        <template v-if="!rabtaSync.isAutoSync">Paused</template>
        <template v-else-if="rabtaSync.isSyncing">Syncing…</template>
        <template v-else-if="rabtaSync.nextWaitSec">Next in {{ rabtaSync.nextWaitSec }}s</template>
        <template v-else>Auto · 10–30s</template>
      </span>
    </span>

    <button
      type="button"
      class="sync-btn"
      :title="rabtaSync.isAutoSync ? 'Pause auto-sync' : 'Resume auto-sync'"
      @click="rabtaSync.toggleAutoSync"
    >
      <component
        :is="rabtaSync.isAutoSync ? Pause : Play"
        class="sync-btn__icon"
        :stroke-width="2"
        aria-hidden="true"
      />
      <span>{{ rabtaSync.isAutoSync ? "Pause" : "Resume" }}</span>
    </button>

    <button
      type="button"
      :disabled="rabtaSync.isSyncing"
      class="sync-btn sync-btn--primary"
      @click="rabtaSync.triggerSyncNow"
    >
      <RefreshCw
        class="sync-btn__icon"
        :class="{ 'sync-btn__icon--spin': rabtaSync.isSyncing }"
        :stroke-width="2"
        aria-hidden="true"
      />
      <span>{{ rabtaSync.isSyncing ? "Syncing…" : "Sync now" }}</span>
    </button>
  </div>
</template>

<style scoped>
.sync-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.sync-cadence {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 12px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: var(--app-surface);
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.sync-cadence__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--app-success);
  flex-shrink: 0;
}

.sync-cadence--live {
  border-color: color-mix(in srgb, var(--app-warning) 40%, var(--app-border));
  color: var(--app-warning);
}

.sync-cadence--live .sync-cadence__dot {
  background: var(--app-warning);
  animation: ledger-dot-pulse 1.3s ease-out infinite;
}

.sync-cadence--paused .sync-cadence__dot {
  background: var(--app-muted-2);
}

.sync-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  box-sizing: border-box;
  height: 36px;
  padding: 0 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  font-family: var(--font-sans);
  font-size: 12.5px;
  font-weight: 500;
  color: var(--app-text);
  white-space: nowrap;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-spring);
}

.sync-btn:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.sync-btn:active:not(:disabled) {
  transform: translateY(1px);
}

.sync-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.sync-btn__icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.sync-btn__icon--spin {
  animation: spin 1s linear infinite;
}

.sync-btn--primary {
  border-color: color-mix(in srgb, var(--app-primary) 35%, transparent);
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

@media (hover: hover) {
  .sync-btn:not(:disabled):hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-raised);
  }

  .sync-btn--primary:not(:disabled):hover {
    border-color: var(--app-primary);
    background: var(--app-primary-soft);
    color: var(--app-primary);
  }
}

@media (pointer: coarse) {
  .sync-btn {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .sync-cadence,
  .sync-btn {
    transition: none;
  }

  .sync-cadence--live .sync-cadence__dot,
  .sync-btn__icon--spin {
    animation: none;
  }
}
</style>
