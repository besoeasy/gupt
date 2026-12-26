<script setup>
import { Check, Copy, Pencil, Trash2 } from "@/icons";

defineProps({
  form: { type: Object, default: () => ({}) },
  bodyText: { type: String, default: "" },
  copiedBody: { type: Boolean, default: false },
});

const emit = defineEmits(["edit", "copy-body", "request-delete"]);
</script>

<template>
  <article class="note-card">
    <div class="note-card__top">
      <div class="note-card__controls">
        <button
          type="button"
          class="note-button note-button--primary"
          @click="emit('edit')"
        >
          <Pencil class="note-icon" :stroke-width="2.2" />
          <span>Edit Note</span>
        </button>
        <button type="button" class="note-button" @click="emit('copy-body')">
          <Check v-if="copiedBody" class="note-icon note-icon--success" />
          <Copy v-else class="note-icon" />
          <span>{{ copiedBody ? "Copied" : "Copy text" }}</span>
        </button>
      </div>

      <button
        type="button"
        class="note-button note-button--danger"
        @click="emit('request-delete')"
      >
        <Trash2 class="note-icon" />
        <span>Delete</span>
      </button>
    </div>

    <div v-if="form.tags.length" class="note-tags">
      <span v-for="tag in form.tags" :key="tag" class="note-tag note-tag--muted">
        #{{ tag }}
      </span>
    </div>

    <div v-if="bodyText" class="note-body">{{ bodyText }}</div>
    <p v-else class="note-body note-body--empty">Empty note content.</p>
  </article>
</template>

<style scoped>
.note-card {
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
.note-card__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--app-border);
}
.note-card__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.note-body {
  font-size: 14px;
  line-height: 1.75;
  color: var(--app-text-soft);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.note-body--empty {
  font-style: italic;
  color: var(--app-muted-2);
}
.note-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid var(--app-border);
  border-radius: 10px;
  background: var(--app-surface-soft);
  color: var(--app-text-soft);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color 140ms var(--app-ease-standard),
    border-color 140ms var(--app-ease-standard),
    color 140ms var(--app-ease-standard),
    transform 140ms var(--app-ease-swift);
}
@media (hover: hover) {
  .note-button:hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-hover);
    color: var(--app-text);
  }
}
.note-button:active {
  transform: scale(0.97);
}
.note-button:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}
.note-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  transform: none;
}
.note-button--primary {
  border-color: transparent;
  background: var(--app-text);
  color: var(--app-bg);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
@media (hover: hover) {
  .note-button--primary:hover {
    background: color-mix(in srgb, var(--app-text) 88%, var(--app-bg));
    color: var(--app-bg);
  }
}
.note-button--danger {
  border-color: color-mix(in srgb, var(--app-danger) 30%, transparent);
  background: color-mix(in srgb, var(--app-danger) 8%, transparent);
  color: var(--app-danger);
}
@media (hover: hover) {
  .note-button--danger:hover {
    border-color: color-mix(in srgb, var(--app-danger) 50%, transparent);
    background: color-mix(in srgb, var(--app-danger) 16%, transparent);
    color: var(--app-danger);
  }
}
.note-icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}
.note-icon--success {
  color: var(--app-success);
}
.note-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.note-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: var(--app-surface-soft);
  color: var(--app-muted);
  font-size: var(--app-text-label);
  font-weight: 500;
  animation: rise-in 220ms var(--app-ease-standard) backwards;
}
.note-tag--muted {
  pointer-events: none;
}
@media (min-width: 640px) {
  .note-card {
    padding: 28px;
  }
  .note-body {
    font-size: 15px;
  }
}
@media (pointer: coarse) {
  .note-button {
    min-height: 44px;
    padding: 0 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .note-card {
    animation: none;
  }
  .note-tag {
    animation: none;
  }
  .note-button {
    transition: none;
  }
}
.note-card {
  gap: var(--app-space-4);
  padding: var(--app-space-5) 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}
.note-card__top {
  padding-bottom: var(--app-space-4);
}
.note-body {
  font-size: 13px;
  line-height: 1.8;
}
.note-button {
  height: 32px;
  min-height: 32px;
  padding-inline: 11px;
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}
@media (hover: hover) {
  .note-button:hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-soft);
    color: var(--app-text);
  }
}
.note-button:active {
  transform: translateY(1px);
}
.note-button--primary {
  border-color: var(--app-text);
  background: var(--app-text);
  box-shadow: none;
  color: var(--app-bg);
}
@media (hover: hover) {
  .note-button--primary:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
}
.note-button--danger {
  border-color: color-mix(in oklab, var(--app-danger) 30%, var(--app-border));
  background: transparent;
  color: var(--app-danger);
}
@media (hover: hover) {
  .note-button--danger:hover {
    border-color: var(--app-danger);
    background: var(--app-danger-soft);
    color: var(--app-danger);
  }
}
.note-icon {
  width: 12px;
  height: 12px;
}
.note-tag {
  padding: 2px 6px;
  border-radius: 3px;
  background: var(--app-surface-soft);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 400;
  letter-spacing: 0.02em;
  animation: ledger-fade 220ms var(--app-ease-standard) both;
}
@media (min-width: 640px) {
  .note-card {
    padding: var(--app-space-6) 0;
  }
}
@media (pointer: coarse) {
  .note-button {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .note-card {
    animation: none;
  }
  .note-tag {
    animation: none;
  }
  .note-button {
    transition: none;
  }
}
</style>
