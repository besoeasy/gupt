<script setup>
import { computed } from "vue";
import { Phone, UserCheck, UserPlus, Video, X } from "@/icons";
import AppDialog from "@/components/AppDialog.vue";

const props = defineProps({
  open: { type: Boolean, default: false },
  kind: { type: String, default: "audio" },
  state: { type: String, default: "stranger" },
  peerName: { type: String, default: "this person" },
  busy: { type: Boolean, default: false },
});

const emit = defineEmits(["close", "send-request", "accept-request", "call-anyway"]);

const copy = computed(() => {
  const name = props.peerName;
  switch (props.state) {
    case "incoming":
      return {
        title: `${name} sent you a contact request`,
        lede: `Add ${name} to your contacts to call each other.`,
      };
    case "unconfirmed":
      return {
        title: `${name} may not have added you yet`,
        lede: `If they haven't, the call won't ring. Send a contact request first — or call anyway, and their device decides.`,
      };
    case "pending":
      return {
        title: "Request sent",
        lede: `${name} hasn't added you yet. Calls connect once they accept your contact request.`,
      };
    case "connected":
      return {
        title: "Ready to call",
        lede: `You and ${name} are contacts.`,
      };
    default:
      return {
        title: "Calls need a contact",
        lede: `${name} may not have added you as a contact yet. Send a contact request first?`,
      };
  }
});

const callLabel = computed(() => (props.kind === "video" ? "Video call" : "Audio call"));
</script>

<template>
  <AppDialog :open="open" aria-labelledby="call-gate-title" @close="emit('close')">
    <div class="gate" @click.self="emit('close')">
      <div class="app-modal-panel gate__panel">
        <span class="gate__grab" aria-hidden="true" />

        <header class="gate__head">
          <span class="gate__mark" aria-hidden="true">
            <UserCheck
              v-if="state === 'connected' || state === 'pending'"
              class="gate__mark-icon"
              :stroke-width="1.9"
            />
            <UserPlus v-else class="gate__mark-icon" :stroke-width="1.9" />
          </span>

          <div class="gate__body">
            <p class="gate__eyebrow">
              <Video v-if="kind === 'video'" class="gate__eyebrow-icon" :stroke-width="1.8" aria-hidden="true" />
              <Phone v-else class="gate__eyebrow-icon" :stroke-width="1.8" aria-hidden="true" />
              {{ callLabel }} with {{ peerName }}
            </p>
            <h1 id="call-gate-title" class="gate__title">{{ copy.title }}</h1>
            <p class="gate__lede">{{ copy.lede }}</p>
          </div>

          <button
            type="button"
            class="gate__close"
            title="Close"
            aria-label="Close"
            @click="emit('close')"
          >
            <X class="gate__close-icon" :stroke-width="1.9" aria-hidden="true" />
          </button>
        </header>

        <footer class="gate__foot">
          <template v-if="state === 'incoming'">
            <button type="button" class="gate__btn" :disabled="busy" @click="emit('close')">
              Cancel
            </button>
            <button
              type="button"
              class="gate__btn gate__btn--ink"
              :disabled="busy"
              @click="emit('accept-request')"
            >
              {{ busy ? "Adding…" : "Add contact" }}
            </button>
          </template>

          <template v-else-if="state === 'stranger'">
            <button type="button" class="gate__btn" :disabled="busy" @click="emit('close')">
              Cancel
            </button>
            <button
              type="button"
              class="gate__btn gate__btn--ink"
              :disabled="busy"
              @click="emit('send-request')"
            >
              {{ busy ? "Sending…" : "Send contact request" }}
            </button>
          </template>

          <template v-else-if="state === 'unconfirmed'">
            <button type="button" class="gate__btn" :disabled="busy" @click="emit('close')">
              Cancel
            </button>
            <button type="button" class="gate__btn" @click="emit('call-anyway')">
              Call anyway
            </button>
            <button
              type="button"
              class="gate__btn gate__btn--ink"
              :disabled="busy"
              @click="emit('send-request')"
            >
              {{ busy ? "Sending…" : "Send contact request" }}
            </button>
          </template>

          <template v-else-if="state === 'pending'">
            <button type="button" class="gate__btn" @click="emit('call-anyway')">
              Call anyway
            </button>
            <button type="button" class="gate__btn gate__btn--ink" @click="emit('close')">
              Got it
            </button>
          </template>

          <button
            v-else
            type="button"
            class="gate__btn gate__btn--ink"
            @click="emit('call-anyway')"
          >
            Call
          </button>
        </footer>
      </div>
    </div>
  </AppDialog>
</template>

<style scoped>
.gate {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: color-mix(in oklab, #000 58%, transparent);
  backdrop-filter: blur(2px);
}

.gate__panel {
  position: relative;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  width: 100%;
  max-width: 25rem;
  padding: var(--app-space-4) var(--app-space-5)
    calc(var(--app-space-5) + env(safe-area-inset-bottom, 0px));
  border: 1px solid var(--app-border);
  border-bottom: 0;
  border-radius: var(--app-radius-lg) var(--app-radius-lg) 0 0;
  background: var(--app-surface);
  box-shadow: 0 -24px 60px -30px rgba(0, 0, 0, 0.6);
  overflow: hidden;
}

.gate__panel:focus-visible {
  outline: 2px solid transparent;
}

.gate__grab {
  align-self: center;
  width: 34px;
  height: 3px;
  border-radius: 2px;
  background: var(--app-border-strong);
}

.gate__head {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding-bottom: var(--app-space-4);
  border-bottom: 1px solid var(--app-border);
}

.gate__mark {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid color-mix(in oklab, var(--app-warning) 32%, var(--app-border));
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  color: var(--app-warning);
}

.gate__mark-icon {
  width: 14px;
  height: 14px;
}

.gate__body {
  flex: 1;
  min-width: 0;
}

.gate__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin: 0 0 5px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.gate__eyebrow-icon {
  width: 11px;
  height: 11px;
}

.gate__title {
  margin: 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
  letter-spacing: var(--app-tracking-heading);
  line-height: 1.3;
  color: var(--app-text);
}

.gate__lede {
  margin: 5px 0 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}

.gate__close {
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

.gate__close-icon {
  width: 13px;
  height: 13px;
}

.gate__foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}

.gate__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding-inline: 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.gate__btn:active {
  transform: translateY(1px);
}

.gate__btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.gate__btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}

.gate__btn:focus-visible {
  outline: 2px solid transparent;
  box-shadow: var(--app-focus-ring);
}

@media (min-width: 40rem) {
  .gate {
    align-items: center;
    padding: var(--app-gutter);
  }

  .gate__panel {
    border: 1px solid var(--app-border-strong);
    border-radius: var(--app-radius-lg);
    box-shadow: 0 24px 64px -30px rgba(0, 0, 0, 0.7);
  }

  .gate__grab {
    display: none;
  }
}

@media (hover: hover) {
  .gate__close:hover {
    background: var(--app-surface-soft);
    color: var(--app-text);
  }

  .gate__btn:hover:not(:disabled) {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .gate__btn--ink:hover:not(:disabled) {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
}

@media (pointer: coarse) {
  .gate__close {
    min-width: var(--app-touch-h);
    min-height: var(--app-touch-h);
  }

  .gate__btn {
    min-height: var(--app-touch-h);
  }
}

@media (max-width: 26rem) {
  .gate__foot .gate__btn {
    flex: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .gate__close,
  .gate__btn {
    transition: none;
  }
}
</style>
