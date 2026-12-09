<script setup>
import { CircleAlert } from "@/icons";
import { useRabtaSyncStore } from "@/stores/rabtaSync";
const rabtaSync = useRabtaSyncStore();
</script>

<template>
  <div
    v-if="rabtaSync.lastError || rabtaSync.status === 'error'"
    class="mesh-note"
    role="alert"
  >
    <CircleAlert class="mesh-note__icon" :stroke-width="2" aria-hidden="true" />
    <div class="mesh-note__body">
      <p class="mesh-note__title">Worker Exception</p>
      <p v-if="rabtaSync.lastError" class="mesh-note__meta mesh-note__meta--error">
        {{ rabtaSync.lastError }}
      </p>
      <p v-if="rabtaSync.restartCountdown" class="mesh-note__meta">
        Auto-recovering fresh worker thread in {{ rabtaSync.restartCountdown }}s (attempt #{{
          rabtaSync.crashCount
        }})…
      </p>
      <p v-else-if="rabtaSync.crashCount > 0" class="mesh-note__meta">Recovery in progress…</p>
    </div>
    <button type="button" class="mesh-note__action" @click="rabtaSync.restartWorkerNow">
      Restart Worker Now
    </button>
  </div>
</template>

<style scoped>
.mesh-note {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: 12px 14px;
  border: 1px solid color-mix(in oklab, var(--app-danger) 30%, var(--app-border));
  border-left: 2px solid var(--app-danger);
  border-radius: var(--app-radius-md);
  background: var(--app-danger-soft);
}
.mesh-note__icon {
  width: 14px;
  height: 14px;
  margin-top: 2px;
  color: var(--app-danger);
}
.mesh-note__body {
  flex: 1;
  min-width: 0;
}
.mesh-note__title {
  margin: 0;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.5;
  color: var(--app-text);
  overflow-wrap: anywhere;
}
.mesh-note__meta {
  margin: 3px 0 0;
  font-family: var(--font-mono);
  font-size: 9.5px;
  color: var(--app-muted);
}
.mesh-note__meta--error {
  font-size: 10px;
  color: var(--app-danger);
  overflow-wrap: anywhere;
}
.mesh-note__action {
  min-height: 26px;
  padding-inline: 8px;
  border: 1px solid color-mix(in oklab, var(--app-danger) 34%, var(--app-border));
  border-radius: 4px;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-danger);
  cursor: pointer;
}
@media (hover: hover) {
  .mesh-note__action:hover {
    border-color: var(--app-danger);
  }
}
@media (pointer: coarse) {
  .mesh-note__action {
    min-height: var(--app-touch-h);
  }
}
</style>
