<script setup>
import { Check, Copy, ShieldCheck } from "@/icons";
import RelayEventLink from "@/components/RelayEventLink.vue";

defineProps({
  noteItem: { type: Object, default: null },
  copiedEventId: { type: Boolean, default: false },
});

const emit = defineEmits(["copy-event"]);

function formatDate(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
</script>

<template>
  <section class="note-meta">
    <div class="note-meta__heading">
      <ShieldCheck class="note-icon note-icon--success" />
      <span>Encrypted Storage Details</span>
    </div>

    <div class="note-meta__grid">
      <div class="note-meta__item">
        <p class="note-meta__key">Created</p>
        <p class="note-meta__value">{{ formatDate(noteItem.createdAt) }}</p>
      </div>

      <div class="note-meta__item">
        <p class="note-meta__key">Last Updated</p>
        <p class="note-meta__value">{{ formatDate(noteItem.updatedAt) }}</p>
      </div>

      <div v-if="noteItem.eventId" class="note-meta__item note-meta__item--wide">
        <div class="note-meta__event-head">
          <p class="note-meta__key">Event ID</p>
          <div class="note-meta__event-tools">
            <button
              type="button"
              class="note-link-button"
              @click="emit('copy-event', noteItem.eventId)"
            >
              <Check
                v-if="copiedEventId"
                class="note-icon note-icon--xs note-icon--success"
              />
              <Copy v-else class="note-icon note-icon--xs" />
              <span>{{ copiedEventId ? "Copied" : "Copy ID" }}</span>
            </button>
            <span class="note-meta__dot" aria-hidden="true">·</span>
            <RelayEventLink :event-id="noteItem.eventId" />
          </div>
        </div>
        <p class="note-event-id">{{ noteItem.eventId }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.note-meta {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 20px;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  animation: rise-in 320ms var(--app-ease-standard) backwards;
}
.note-icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}
.note-icon--xs {
  width: 12px;
  height: 12px;
}
.note-icon--success {
  color: var(--app-success);
}
.note-link-button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--app-muted);
  font: inherit;
  font-size: var(--app-text-label);
  font-weight: 500;
  cursor: pointer;
  transition: color 140ms var(--app-ease-standard);
}
@media (hover: hover) {
  .note-link-button:hover {
    color: var(--app-text);
    text-decoration: underline;
  }
}
.note-meta {
  gap: 16px;
  padding: 20px;
}
.note-meta__heading {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: var(--app-text-label);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--app-muted);
}
.note-meta__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}
.note-meta__item {
  padding: 14px;
  border: 1px solid var(--app-border);
  border-radius: 12px;
  background: var(--app-surface-soft);
}
.note-meta__key {
  margin: 0 0 4px;
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
}
.note-meta__value {
  margin: 0;
  font-size: 12px;
  font-weight: 500;
  color: var(--app-text-soft);
}
.note-meta__event-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.note-meta__event-head .note-meta__key {
  margin: 0;
}
.note-meta__event-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}
.note-meta__dot {
  color: var(--app-muted-2);
}
.note-event-id {
  margin: 0;
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: var(--app-text-label);
  color: var(--app-muted);
  overflow-wrap: anywhere;
}
@media (min-width: 640px) {
  .note-meta {
    padding: 28px;
  }
  .note-meta__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .note-meta__item--wide {
    grid-column: span 2;
  }
}
@media (prefers-reduced-motion: reduce) {
  .note-meta {
    animation: none;
  }
}
.note-meta {
  gap: var(--app-space-4);
  padding: var(--app-space-5) 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}
.note-icon {
  width: 12px;
  height: 12px;
}
.note-icon--xs {
  width: 10px;
  height: 10px;
}
.note-link-button {
  min-height: 24px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
}
.note-meta {
  gap: var(--app-space-3);
}
.note-meta__heading {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  color: var(--app-muted-2);
}
.note-meta__grid {
  gap: 0;
}
.note-meta__item {
  padding: 11px 12px;
  border: 0;
  border-radius: 0;
  background: transparent;
}
.note-meta__item + .note-meta__item {
  border-top: 1px solid var(--app-border);
}
.note-meta__key {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.note-meta__value {
  font-size: 12px;
  color: var(--app-text-soft);
}
.note-event-id {
  font-size: var(--app-text-label);
  color: var(--app-muted);
}
@media (min-width: 640px) {
  .note-meta {
    padding: var(--app-space-6) 0;
  }
  .note-meta__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .note-meta__item + .note-meta__item {
    border-top: 0;
  }
  .note-meta__item:nth-child(even) {
    border-left: 1px solid var(--app-border);
  }
  .note-meta__item:nth-child(n + 3) {
    border-top: 1px solid var(--app-border);
  }
  .note-meta__item--wide {
    grid-column: 1 / -1;
    border-left: 0;
  }
}
@media (pointer: coarse) {
  .note-link-button {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .note-meta {
    animation: none;
  }
  .note-link-button {
    transition: none;
  }
}
</style>
