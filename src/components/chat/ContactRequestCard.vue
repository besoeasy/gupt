<script setup>
import { computed } from "vue";
import { Check, LoaderCircle, UserCheck, UserPlus } from "@/icons";
import { contactHasMe, normalizeContactLink } from "@/lib/contactLink";

const props = defineProps({
  message: { type: Object, required: true },
  name: { type: String, default: "This person" },
  isContact: { type: Boolean, default: false },
  link: { type: Object, default: () => ({}) },
  busy: { type: Boolean, default: false },
});

const emit = defineEmits(["accept", "ignore"]);

const normalizedLink = computed(() => normalizeContactLink(props.link));
const connected = computed(() => props.isContact && contactHasMe(normalizedLink.value));
const isMine = computed(() => Boolean(props.message?.mine));
</script>

<template>
  <div class="contact-req">
    <div class="contact-req__plate">
      <template v-if="isMine">
        <span class="contact-req__eyebrow">
          <Check v-if="connected" class="contact-req__icon" :stroke-width="2" aria-hidden="true" />
          <UserPlus v-else class="contact-req__icon" :stroke-width="1.9" aria-hidden="true" />
          {{ connected ? "Contacts" : "Contact request sent" }}
        </span>
        <p class="contact-req__title">
          {{ connected ? "You're now contacts" : "Waiting for them to add you" }}
        </p>
        <p class="contact-req__sub">
          {{
            connected
              ? `You and ${name} can call each other.`
              : `Once ${name} taps Add contact, you can call each other.`
          }}
        </p>
      </template>

      <template v-else-if="connected">
        <span class="contact-req__eyebrow">
          <UserCheck class="contact-req__icon" :stroke-width="1.9" aria-hidden="true" />
          Contacts
        </span>
        <p class="contact-req__title">You're now contacts</p>
        <p class="contact-req__sub">{{ name }} can call you and you can call them.</p>
      </template>

      <template v-else>
        <span class="contact-req__eyebrow">
          <UserPlus class="contact-req__icon" :stroke-width="1.9" aria-hidden="true" />
          Contact request
        </span>
        <p class="contact-req__title">
          {{
            isContact
              ? `${name} sent you a contact request`
              : `${name} would like to add you as a contact`
          }}
        </p>
        <p class="contact-req__sub">
          {{
            isContact
              ? "Accept to let them know you're contacts and enable calls."
              : "Adding each other lets you call. Nothing is shared beyond your public key."
          }}
        </p>
        <div class="contact-req__actions">
          <button
            v-if="!isContact"
            type="button"
            class="contact-req__btn"
            :disabled="busy"
            @click="emit('ignore')"
          >
            Not now
          </button>
          <button
            type="button"
            class="contact-req__btn contact-req__btn--ink"
            :disabled="busy"
            @click="emit('accept')"
          >
            <LoaderCircle
              v-if="busy"
              class="contact-req__icon contact-req__icon--spin"
              aria-hidden="true"
            />
            <span>{{ isContact ? "Accept" : "Add contact" }}</span>
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.contact-req {
  display: flex;
  justify-content: center;
  padding: var(--app-space-2) var(--app-space-4);
}

.contact-req__plate {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  width: min(100%, 19rem);
  padding: var(--app-space-3) var(--app-space-4);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  text-align: center;
}

.contact-req__eyebrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.contact-req__icon {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
}

.contact-req__icon--spin {
  animation: spin 1s linear infinite;
}

.contact-req__title {
  margin: 0;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--app-text);
}

.contact-req__sub {
  margin: 0;
  font-size: 11px;
  line-height: 1.55;
  color: var(--app-muted);
}

.contact-req__actions {
  display: flex;
  gap: 6px;
  margin-top: 3px;
}

.contact-req__btn {
  display: inline-flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 30px;
  padding-inline: 10px;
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

.contact-req__btn:active {
  transform: translateY(1px);
}

.contact-req__btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.contact-req__btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}

.contact-req__btn:focus-visible {
  outline: 2px solid transparent;
  box-shadow: var(--app-focus-ring);
}

@media (hover: hover) {
  .contact-req__btn:hover:not(:disabled) {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .contact-req__btn--ink:hover:not(:disabled) {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
}

@media (pointer: coarse) {
  .contact-req__btn {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .contact-req__btn {
    transition: none;
  }

  .contact-req__icon--spin {
    animation: none;
  }
}
</style>
