<script setup>
import { Check, Copy, ShieldCheck } from "@/icons";
import RelayEventLink from "@/components/RelayEventLink.vue";

defineProps({
  passwordItem: { type: Object, default: null },
  copiedField: { type: String, default: null },
});

const emit = defineEmits(["copy"]);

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
  <section class="vault-meta">
    <div class="vault-meta__head">
      <ShieldCheck class="vault-meta__icon" :stroke-width="1.8" aria-hidden="true" />
      <span>Encrypted storage details</span>
    </div>

    <dl class="vault-meta__grid">
      <div class="vault-meta__item">
        <dt>Created</dt>
        <dd>{{ formatDate(passwordItem.createdAt) }}</dd>
      </div>

      <div class="vault-meta__item">
        <dt>Last updated</dt>
        <dd>{{ formatDate(passwordItem.updatedAt) }}</dd>
      </div>

      <div v-if="passwordItem.eventId" class="vault-meta__item vault-meta__item--wide">
        <div class="vault-meta__event-head">
          <dt>Event ID</dt>
          <div class="vault-meta__tools">
            <button type="button" class="vault-copy" @click="emit('copy', passwordItem.eventId, 'eventId')">
              <Check v-if="copiedField === 'eventId'" class="vault-copy__icon vault-copy__icon--success" :stroke-width="2" aria-hidden="true" />
              <Copy v-else class="vault-copy__icon" :stroke-width="1.9" aria-hidden="true" />
              <span>{{ copiedField === "eventId" ? "Copied" : "Copy ID" }}</span>
            </button>
            <span class="vault-meta__dot" aria-hidden="true">·</span>
            <RelayEventLink :event-id="passwordItem.eventId" />
          </div>
        </div>
        <dd class="vault-meta__event-id">{{ passwordItem.eventId }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.vault-copy {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  cursor: pointer;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}
.vault-copy__icon {
  width: 10px;
  height: 10px;
}
.vault-copy__icon--success {
  color: var(--app-success);
}
/* ---- Metadata ---- */
.vault-meta {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: ledger-rise 420ms var(--app-ease-emphasized) 60ms both;
}
.vault-meta__head {
  display: flex;
  align-items: center;
  gap: 7px;
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.vault-meta__icon {
  width: 12px;
  height: 12px;
  color: var(--app-success);
}
.vault-meta__grid {
  display: grid;
  grid-template-columns: 1fr;
  margin: 0;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  overflow: hidden;
}
.vault-meta__item {
  padding: 11px 12px;
}
.vault-meta__item + .vault-meta__item {
  border-top: 1px solid var(--app-border);
}
.vault-meta__item dt {
  margin: 0 0 4px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.vault-meta__item dd {
  margin: 0;
  font-size: 12px;
  color: var(--app-text-soft);
}
.vault-meta__event-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.vault-meta__event-head dt {
  margin: 0;
}
.vault-meta__tools {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.vault-meta__dot {
  color: var(--app-border-strong);
}
.vault-meta__item .vault-meta__event-id {
  margin-top: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--app-muted);
  overflow-wrap: anywhere;
}
@media (min-width: 40rem) {
  .vault-meta {
    padding: var(--app-space-6);
  }
  .vault-meta__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .vault-meta__item + .vault-meta__item {
    border-top: 0;
  }
  .vault-meta__item:nth-child(even) {
    border-left: 1px solid var(--app-border);
  }
  .vault-meta__item:nth-child(n + 3) {
    border-top: 1px solid var(--app-border);
  }
  .vault-meta__item--wide {
    grid-column: 1 / -1;
    border-left: 0;
  }
}
@media (hover: hover) {
  .vault-copy:hover {
    color: var(--app-text);
  }
}
@media (pointer: coarse) {
  .vault-copy {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .vault-meta {
    animation: none;
  }
  .vault-copy {
    transition: none;
  }
}
</style>
