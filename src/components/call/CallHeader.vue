<script setup>
import { ArrowLeft, Shield, ShieldCheck } from "@/icons";

defineProps({
  peerLabel: { type: String, default: "" },
  stateLabel: { type: String, default: "" },
  callState: { type: String, default: "" },
  isIncoming: { type: Boolean, default: false },
  showSas: { type: Boolean, default: false },
  sasVerified: { type: Boolean, default: false },
  sasEmojis: { type: Array, default: () => [] },
});

const emit = defineEmits(["back", "open-sas"]);
</script>

<template>
  <header class="call__header">
    <button type="button" class="call__back" title="Back to chat" @click="emit('back')">
      <ArrowLeft class="call__back-icon" :stroke-width="1.9" aria-hidden="true" />
    </button>

    <div class="call__identity">
      <p class="call__peer">{{ peerLabel }}</p>
      <p class="call__state">
        <span
          class="call__state-dot"
          :class="{
            'call__state-dot--live': callState === 'connected',
            'call__state-dot--ringing': callState === 'ringing' || isIncoming,
          }"
          aria-hidden="true"
        />
        {{ stateLabel }}
      </p>
    </div>

    <button
      v-if="showSas"
      type="button"
      class="call__sas"
      :class="sasVerified ? 'call__sas--verified' : ''"
      :title="
        sasVerified
          ? 'Call verified direct and secure'
          : 'Click to verify call encryption (SAS)'
      "
      @click="emit('open-sas')"
    >
      <ShieldCheck v-if="sasVerified" class="call__sas-icon" :stroke-width="1.9" aria-hidden="true" />
      <Shield v-else class="call__sas-icon" :stroke-width="1.9" aria-hidden="true" />
      <span class="call__sas-emojis">{{ sasEmojis.join(" ") }}</span>
    </button>
  </header>
</template>

<style scoped>
/* ---- Header ---- */
.call__header {
  position: relative;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  width: 100%;
  padding: var(--app-space-3) var(--app-space-4);
  border-bottom: 1px solid color-mix(in oklab, var(--app-border) 70%, transparent);
  background: color-mix(in oklab, var(--app-bg) 78%, transparent);
  backdrop-filter: blur(14px);
  animation: ledger-fade 240ms var(--app-ease-standard) both;
}
.call__back {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text-soft);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}
.call__back:focus-visible {
  outline: 2px solid transparent;
  box-shadow: var(--app-focus-ring);
}
.call__back-icon {
  width: 15px;
  height: 15px;
}
.call__identity {
  flex: 1;
  min-width: 0;
}
.call__peer {
  margin: 0;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.3;
  color: var(--app-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.call__state {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin: 2px 0 0;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.call__state-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--app-border-strong);
}
.call__state-dot--ringing {
  background: var(--app-warning);
  animation: ledger-dot-pulse 1.4s var(--app-ease-standard) infinite;
}
.call__state-dot--live {
  background: var(--app-success);
  box-shadow: var(--app-glow-amber);
}
.call__sas {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding-inline: 9px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}
.call__sas--verified {
  border-color: color-mix(in oklab, var(--app-success) 34%, var(--app-border));
  background: var(--app-success-soft);
  color: var(--app-success);
}
.call__sas-icon {
  width: 12px;
  height: 12px;
}
.call__sas-emojis {
  font-size: 11px;
  letter-spacing: 0.06em;
}
.call__sas-emojis {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
@media (min-width: 40rem) {
  .call__header {
    padding-inline: var(--app-space-6);
  }
}
@media (hover: hover) {
  .call__back:hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-soft);
    color: var(--app-text);
  }
  .call__sas:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
}
@media (pointer: coarse) {
  .call__back {
    min-height: var(--app-touch-h);
  }
  .call__sas {
    min-height: var(--app-touch-h);
  }
  .call__back {
    min-width: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .call__header {
    animation: none;
  }
  .call__state-dot--ringing {
    animation: none;
  }
  .call__back {
    transition: none;
  }
  .call__sas {
    transition: none;
  }
}
</style>
