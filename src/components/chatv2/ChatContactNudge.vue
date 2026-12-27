<script setup>
import { UserPlus } from "@/icons";

defineProps({
  mode: { type: String, default: "add" },
  name: { type: String, default: "this person" },
  busy: { type: Boolean, default: false },
});

const emit = defineEmits(["add", "dismiss"]);
</script>

<template>
  <aside class="contact-nudge" role="status" aria-live="polite">
    <span class="contact-nudge__icon" aria-hidden="true">
      <UserPlus class="contact-nudge__icon-glyph" :stroke-width="1.9" />
    </span>

    <p class="contact-nudge__text">
      <template v-if="mode === 'request'">
        <b>{{ name }}</b> may not have added you yet. Send a contact request so you can call each
        other.
      </template>
      <template v-else>
        You've sent 7 messages to <b>{{ name }}</b
        >. Add them as a contact so you can call each other.
      </template>
    </p>

    <span class="contact-nudge__actions">
      <button
        type="button"
        class="contact-nudge__btn contact-nudge__btn--ink"
        :disabled="busy"
        @click="emit('add')"
      >
        {{ busy ? "Sending…" : mode === "request" ? "Send request" : "Add contact" }}
      </button>
      <button type="button" class="contact-nudge__btn" :disabled="busy" @click="emit('dismiss')">
        Not now
      </button>
    </span>
  </aside>
</template>

<style scoped>
.contact-nudge {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  padding: 7px var(--app-gutter);
  border-top: 1px solid var(--app-border);
  background: var(--app-surface-soft);
  animation: contact-nudge-rise 280ms var(--app-ease-emphasized) both;
}

.contact-nudge__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 1px solid color-mix(in oklab, var(--app-warning) 34%, var(--app-border));
  border-radius: 7px;
  color: var(--app-warning);
}

.contact-nudge__icon-glyph {
  width: 13px;
  height: 13px;
}

.contact-nudge__text {
  flex: 1;
  min-width: 10rem;
  margin: 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--app-text-soft);
}

.contact-nudge__text b {
  font-weight: 500;
  color: var(--app-text);
}

.contact-nudge__actions {
  display: inline-flex;
  flex-shrink: 0;
  gap: 5px;
}

.contact-nudge__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding-inline: 9px;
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

.contact-nudge__btn:active {
  transform: translateY(1px);
}

.contact-nudge__btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.contact-nudge__btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}

.contact-nudge__btn:focus-visible {
  outline: 2px solid transparent;
  box-shadow: var(--app-focus-ring);
}

@media (max-width: 30rem) {
  .contact-nudge__actions {
    width: 100%;
  }

  .contact-nudge__btn {
    flex: 1;
  }
}

@media (hover: hover) {
  .contact-nudge__btn:hover:not(:disabled) {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .contact-nudge__btn--ink:hover:not(:disabled) {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
}

@media (pointer: coarse) {
  .contact-nudge__btn {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .contact-nudge {
    animation: none;
  }

  .contact-nudge__btn {
    transition: none;
  }
}

@keyframes contact-nudge-rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
</style>
