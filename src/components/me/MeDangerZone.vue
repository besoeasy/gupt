<script setup>
import { ShieldOff } from "@/icons";

defineProps({
  forgetBusy: { type: Boolean, default: false },
});

const emit = defineEmits(["request-forget"]);
</script>

<template>
  <div
    class="me-view__danger-card"
  >
    <div
      class="me-view__danger-row"
    >
      <div class="me-view__danger-text">
        <div
          class="me-view__danger-icon"
        >
          <ShieldOff class="me-view__shield-off" />
        </div>
        <div class="me-view__danger-copy">
          <p class="me-view__danger-title">
            Forget this device
          </p>
          <p class="me-view__danger-lede">
            Deletes the remembered key from this browser only. Your account stays on the
            relays, and the next load needs your secret and PIN.
          </p>
        </div>
      </div>
      <button
        type="button"
        :disabled="forgetBusy"
        class="me-view__forget"
        @click="emit('request-forget')"
      >
        <ShieldOff class="me-view__shield-off-2" />
        <span>{{ forgetBusy ? "Forgetting…" : "Forget" }}</span>
      </button>
    </div>

  </div>
</template>

<style scoped>
@media (hover: hover) {
  .me-view__forget:hover {
    border-color: var(--app-muted-2);
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
}
@media (min-width: 40rem) {
  .me-view__danger-card {
    padding-inline: 1.25rem;
  }
  .me-view__danger-title {
    font-size: 0.8125rem;
    line-height: 1.5;
  }
}
.me-view__danger-lede {
  margin-top: 3px;
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--app-muted);
}
.me-view__danger-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
}
.me-view__danger-text {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.75rem;
}
.me-view__danger-icon {
  display: flex;
  height: 2.25rem;
  width: 2.25rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-strong);
  background-color: var(--app-surface);
  color: var(--app-danger);
}
.me-view__forget {
  display: inline-flex;
  flex-shrink: 0;
  cursor: pointer;
  align-items: center;
  gap: 0.375rem;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-strong);
  background-color: var(--app-surface);
  line-height: 1.5;
  font-weight: 500;
  transition-property: all;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
  height: 30px;
  padding-inline: 10px;
  border: 1px solid color-mix(in oklab, var(--app-danger) 40%, var(--app-border));
  border-radius: var(--app-radius-sm);
  background: transparent;
  box-shadow: none;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-danger);
}
.me-view__shield-off-2 {
  height: 0.875rem;
  width: 0.875rem;
}
.me-view__shield-off {
  width: 15px;
  height: 15px;
}
.me-view__danger-copy {
  min-width: 0;
}
.me-view__danger-card {
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-inset-strong);
  padding-inline: 1rem;
  padding-block: 0.875rem;
  padding: 14px;
  border: 1px solid var(--app-border);
  border-left: 2px solid var(--app-danger);
  border-radius: var(--app-radius-md);
  background: color-mix(in oklab, var(--app-danger) 5%, var(--app-surface));
  box-shadow: none;
}
.me-view__danger-title {
  line-height: 1.5;
  margin: 0;
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: 0;
  color: var(--app-text);
}
.me-view__forget:disabled {
  opacity: .5;
}
[data-theme="light"] .me-view__danger-icon {
  color: var(--app-text-soft);
}
[data-theme="light"] .me-view__forget {
  color: var(--app-text-soft);
}
@media (max-width: 30rem) {
  .me-view__danger-row {
    flex-direction: column;
    align-items: flex-start;
  }
}
@media (hover: hover) {
  .me-view__forget:hover {
    border-color: var(--app-danger);
    background: color-mix(in oklab, var(--app-danger) 10%, transparent);
    color: var(--app-danger);
  }
}
@media (pointer: coarse) {
  .me-view__forget {
    min-height: var(--app-touch-h);
  }
}
</style>
