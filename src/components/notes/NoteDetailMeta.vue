<script setup>
import { computed } from "vue";
import { Check, Copy, ShieldCheck } from "@/icons";
import RelayEventLink from "@/components/RelayEventLink.vue";

const props = defineProps({
  noteItem: { type: Object, default: null },
  copiedEventId: { type: Boolean, default: false },
});

const emit = defineEmits(["copy-event"]);

const eventShort = computed(() => {
  const id = props.noteItem?.eventId || "";
  if (!id) return "";
  if (id.length <= 16) return id;
  return `${id.slice(0, 8)}…${id.slice(-4)}`;
});

function formatDate(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
</script>

<template>
  <section v-if="noteItem" class="note-meta" aria-label="Encrypted storage details">
    <dl class="note-meta__list">
      <div class="note-meta__fact">
        <dt>Created</dt>
        <dd>{{ formatDate(noteItem.createdAt) }}</dd>
      </div>
      <div class="note-meta__fact">
        <dt>Updated</dt>
        <dd>{{ formatDate(noteItem.updatedAt) }}</dd>
      </div>
      <div v-if="noteItem.eventId" class="note-meta__fact">
        <dt>Event</dt>
        <dd class="note-meta__event">
          <code :title="noteItem.eventId">{{ eventShort }}</code>
          <button
            type="button"
            class="note-meta__copy"
            @click="emit('copy-event', noteItem.eventId)"
          >
            <Check
              v-if="copiedEventId"
              class="note-meta__copy-icon note-meta__copy-icon--ok"
              aria-hidden="true"
            />
            <Copy v-else class="note-meta__copy-icon" :stroke-width="1.9" aria-hidden="true" />
            <span>{{ copiedEventId ? "Copied" : "Copy" }}</span>
          </button>
        </dd>
      </div>
      <div v-if="noteItem.eventId" class="note-meta__fact">
        <dt>Relay</dt>
        <dd><RelayEventLink :event-id="noteItem.eventId" /></dd>
      </div>
      <div class="note-meta__fact">
        <dt>Storage</dt>
        <dd class="note-meta__ok">
          <ShieldCheck class="note-meta__ok-icon" :stroke-width="1.8" aria-hidden="true" />
          Encrypted
        </dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.note-meta {
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--app-border);
}

.note-meta__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
}

.note-meta__fact {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}

.note-meta__fact dt {
  flex-shrink: 0;
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.note-meta__fact dd {
  min-width: 0;
  margin: 0;
  font-size: 11.5px;
  color: var(--app-text-soft);
  text-align: right;
}

.note-meta__event {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  min-width: 0;
}

.note-meta__event code {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--app-muted);
}

.note-meta__copy {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 3px;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  cursor: pointer;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.note-meta__copy-icon {
  width: 9px;
  height: 9px;
}

.note-meta__copy-icon--ok {
  color: var(--app-success);
}

.note-meta__ok {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--app-success);
}

.note-meta__ok-icon {
  width: 12px;
  height: 12px;
}

@media (hover: hover) {
  .note-meta__copy:hover {
    color: var(--app-text);
  }
}

@media (pointer: coarse) {
  .note-meta__copy {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .note-meta__copy {
    transition: none;
  }
}
</style>
