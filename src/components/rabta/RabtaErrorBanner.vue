<script setup>
import { CircleAlert, RotateCcw } from "@/icons";
import { useRabtaSyncStore } from "@/stores/rabtaSync";

const rabtaSync = useRabtaSyncStore();
</script>

<template>
  <div
    v-if="rabtaSync.lastError || rabtaSync.status === 'error'"
    class="sync-alert"
    role="alert"
  >
    <div class="sync-alert__icon-wrap" aria-hidden="true">
      <CircleAlert class="sync-alert__icon" :stroke-width="2" />
    </div>

    <div class="sync-alert__body">
      <p class="sync-alert__title">Sync worker interrupted</p>
      <p v-if="rabtaSync.lastError" class="sync-alert__detail">
        {{ rabtaSync.lastError }}
      </p>
      <p v-if="rabtaSync.restartCountdown" class="sync-alert__meta">
        Auto-restarting in {{ rabtaSync.restartCountdown }}s · attempt #{{ rabtaSync.crashCount }}
      </p>
      <p v-else-if="rabtaSync.crashCount > 0" class="sync-alert__meta">
        Recovering worker thread…
      </p>
    </div>

    <button type="button" class="sync-alert__btn" @click="rabtaSync.restartWorkerNow">
      <RotateCcw class="sync-alert__btn-icon" :stroke-width="2" aria-hidden="true" />
      <span>Restart worker</span>
    </button>
  </div>
</template>

<style scoped>
.sync-alert {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--app-space-3);
  padding: 14px 16px;
  border: 1px solid color-mix(in srgb, var(--app-danger) 36%, var(--app-border));
  border-radius: var(--app-radius-lg);
  background: var(--app-danger-soft);
  animation: ledger-rise 300ms var(--app-ease-emphasized) both;
}

.sync-alert__icon-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 50%;
  background: color-mix(in srgb, var(--app-danger) 16%, transparent);
  color: var(--app-danger);
}

.sync-alert__icon {
  width: 17px;
  height: 17px;
}

.sync-alert__body {
  flex: 1;
  min-width: 12rem;
}

.sync-alert__title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--app-text);
}

.sync-alert__detail {
  margin: 3px 0 0;
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--app-danger);
  overflow-wrap: anywhere;
}

.sync-alert__meta {
  margin: 4px 0 0;
  font-size: 11.5px;
  color: var(--app-muted);
}

.sync-alert__btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border: 1px solid color-mix(in srgb, var(--app-danger) 42%, transparent);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 500;
  color: var(--app-danger);
  white-space: nowrap;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.sync-alert__btn:focus-visible {
  outline: 2px solid var(--app-danger);
  outline-offset: 2px;
}

.sync-alert__btn-icon {
  width: 13px;
  height: 13px;
}

@media (hover: hover) {
  .sync-alert__btn:hover {
    border-color: var(--app-danger);
    background: var(--app-danger-soft);
  }
}

@media (pointer: coarse) {
  .sync-alert__btn {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .sync-alert {
    animation: none;
  }

  .sync-alert__btn {
    transition: none;
  }
}
</style>
