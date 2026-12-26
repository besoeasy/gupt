<script setup>
import { Check, Shield, ShieldCheck, X } from "@/icons";
import { useCallStore } from "@/stores/calls";

defineProps({
  open: { type: Boolean, default: false },
  peerLabel: { type: String, default: "" },
});

const emit = defineEmits(["close"]);
const callStore = useCallStore();
</script>

<template>
  <Transition
    enter-active-class="app-modal-enter-active"
    enter-from-class="app-modal-enter-from"
    leave-active-class="app-modal-leave-active"
    leave-to-class="app-modal-leave-to"
  >
    <div
      v-if="open"
      class="call__dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sas-modal-title"
      @click.self="emit('close')"
    >
      <div class="app-modal-panel call__panel">
        <header class="call__panel-head">
          <div class="call__panel-title">
            <span
              class="call__panel-mark"
              :class="callStore.sasVerified ? 'call__panel-mark--verified' : ''"
              aria-hidden="true"
            >
              <ShieldCheck v-if="callStore.sasVerified" class="call__panel-mark-icon" :stroke-width="1.9" />
              <Shield v-else class="call__panel-mark-icon" :stroke-width="1.9" />
            </span>
            <div>
              <h2 id="sas-modal-title" class="call__panel-heading">Call verification</h2>
              <p class="call__panel-caption">Check that you are talking to the right person</p>
            </div>
          </div>
          <button type="button" class="call__panel-close" title="Close" @click="emit('close')">
            <X class="call__panel-close-icon" :stroke-width="2" aria-hidden="true" />
          </button>
        </header>

        <p class="call__panel-text">
          Compare these 4 emojis with <strong>{{ peerLabel }}</strong>. If they match on both
          screens, your call is protected, and no one in the middle can change it.
        </p>

        <div class="call__sas-sheet">
          <div class="call__sas-emojis" aria-hidden="true">
            <div
              v-for="(emoji, index) in callStore.callSas.emojis"
              :key="index"
              class="app-badge-pop call__sas-emoji"
              :style="{ animationDelay: `${80 + index * 60}ms` }"
            >
              {{ emoji }}
            </div>
          </div>
          <span class="call__sas-code">Code: #{{ callStore.callSas.code }}</span>
        </div>

        <div class="call__panel-actions">
          <button
            type="button"
            class="call__verify"
            :class="callStore.sasVerified ? 'call__verify--done' : ''"
            @click="callStore.toggleSasVerified()"
          >
            <Check v-if="callStore.sasVerified" class="call__verify-icon" :stroke-width="2.2" aria-hidden="true" />
            <ShieldCheck v-else class="call__verify-icon" :stroke-width="1.9" aria-hidden="true" />
            {{ callStore.sasVerified ? "Marked as verified" : "Mark as verified" }}
          </button>

          <button type="button" class="call__panel-dismiss" @click="emit('close')">
            Close
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.call__sas-emojis {
  font-size: var(--app-text-label);
  letter-spacing: 0.06em;
}
.call__dialog {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--app-gutter);
  background: color-mix(in oklab, #000 58%, transparent);
  backdrop-filter: blur(3px);
}
.call__panel {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  width: 100%;
  max-width: 25rem;
  padding: var(--app-space-5);
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: 0 30px 70px -30px rgba(0, 0, 0, 0.7);
}
.call__panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
}
.call__panel-title {
  display: flex;
  align-items: center;
  gap: 10px;
}
.call__panel-mark {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  color: var(--app-primary);
}
.call__panel-mark--verified {
  border-color: color-mix(in oklab, var(--app-success) 34%, var(--app-border));
  background: var(--app-success-soft);
  color: var(--app-success);
}
.call__panel-mark-icon {
  width: 14px;
  height: 14px;
}
.call__panel-heading {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: var(--app-tracking-heading);
  color: var(--app-text);
}
.call__panel-caption {
  margin: 2px 0 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.call__panel-close {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}
.call__panel-close-icon {
  width: 13px;
  height: 13px;
}
.call__panel-text {
  margin: 0;
  font-size: 12px;
  line-height: 1.65;
  color: var(--app-muted);
}
.call__panel-text strong {
  font-weight: 500;
  color: var(--app-text);
}
.call__sas-sheet {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 16px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-soft);
}
.call__sas-emojis {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.call__sas-emoji {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface);
  font-size: 22px;
  line-height: 1;
}
.call__sas-code {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.call__panel-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.call__verify {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  min-height: 38px;
  padding-inline: 12px;
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-text);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard);
}
.call__verify--done {
  border-color: color-mix(in oklab, var(--app-success) 38%, var(--app-border));
  background: var(--app-success-soft);
  color: var(--app-success);
}
.call__verify-icon {
  width: 12px;
  height: 12px;
}
.call__panel-dismiss {
  width: 100%;
  min-height: 30px;
  padding-block: 6px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  cursor: pointer;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}
@media (min-width: 40rem) {
  .call__panel {
    padding: var(--app-space-6);
  }
}
@media (hover: hover) {
  .call__panel-close:hover {
    background: var(--app-surface-soft);
    color: var(--app-text);
  }
  .call__verify:hover {
    border-color: var(--app-text);
  }
  .call__panel-dismiss:hover {
    color: var(--app-text);
  }
}
@media (pointer: coarse) {
  .call__verify {
    min-height: var(--app-touch-h);
  }
  .call__panel-dismiss {
    min-height: var(--app-touch-h);
  }
  .call__panel-close {
    min-height: var(--app-touch-h);
  }
  .call__panel-close {
    min-width: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .call__verify {
    transition: none;
  }
  .call__panel-close {
    transition: none;
  }
  .call__panel-dismiss {
    transition: none;
  }
}
</style>
