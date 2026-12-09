<script setup>
import { KeyRound } from "@/icons";

defineProps({
  pubkeyHex: { type: String, default: "" },
  isReady: { type: Boolean, default: false },
});
</script>

<template>
  <div
    class="me-view__key-card"
  >
    <div
      class="me-view__key-icon"
    >
      <KeyRound class="me-view__key-round" />
    </div>
    <div class="me-view__key-body">
      <div class="me-view__key-head">
        <p class="me-view__key-label">Public Key</p>
      </div>
      <p
        class="me-view__key-value"
        :title="pubkeyHex"
      >
        {{ pubkeyHex }}
      </p>
    </div>
    <span
      class="me-view__key-status-dot"
      :class="isReady ? 'me-view__key-status-dot--success' : 'me-view__key-status-dot--warning'"
      aria-hidden="true"
    />
  </div>
</template>

<style scoped>
@media (min-width: 40rem) {
  .me-view__key-icon {
    height: 2.75rem;
    width: 2.75rem;
  }
  .me-view__key-card {
    padding: 0.875rem;
  }
}
.me-view__key-value {
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  -webkit-user-select: all;
  user-select: all;
  margin-top: 3px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.5;
  letter-spacing: 0;
  color: var(--app-muted);
}
.me-view__key-card {
  display: flex;
  align-items: center;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-inset);
  gap: var(--app-space-3);
  padding: 12px 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}
.me-view__key-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface);
  width: 34px;
  height: 34px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  color: var(--app-muted-2);
}
.me-view__key-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.me-view__key-status-dot {
  flex-shrink: 0;
  border-radius: 9999px;
  width: 6px;
  height: 6px;
}
.me-view__key-round {
  width: 14px;
  height: 14px;
}
.me-view__key-body {
  flex: 1;
  min-width: 0;
}
.me-view__key-status-dot--warning {
  background-color: var(--app-warning);
}
.me-view__key-status-dot--success {
  background-color: var(--app-success);
}
.me-view__key-label {
  line-height: 1.5;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
[data-theme="light"] .me-view__key-icon {
  color: var(--app-muted);
}
</style>
