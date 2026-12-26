<script setup>
import { Check, LoaderCircle, Tag, Trash2, X } from "@/icons";

const form = defineModel("form", { type: Object, default: () => ({}) });
const tagDraft = defineModel("tagDraft", { type: String, default: "" });

defineProps({
  isNew: { type: Boolean, default: false },
  isSaving: { type: Boolean, default: false },
});

const emit = defineEmits(["submit", "cancel", "request-delete", "add-tag", "remove-tag"]);
</script>

<template>
  <form class="note-card" @submit.prevent="emit('submit')">
    <div class="note-field">
      <label class="note-label" for="note-title">Title</label>
      <input
        id="note-title"
        v-model="form.title"
        type="text"
        placeholder="Note title (leave empty to derive from first line)"
        class="note-input"
      />
    </div>

    <div class="note-field">
      <label class="note-label" for="note-body">Note</label>
      <textarea
        id="note-body"
        v-model="form.body"
        rows="14"
        placeholder="Write your note…"
        class="note-input note-textarea"
      />
      <p class="note-hint">
        Plain text only. Line breaks are kept exactly as you write them.
      </p>
    </div>

    <div class="note-field">
      <label class="note-label" for="note-tags">Tags</label>
      <div class="note-tag-row">
        <div class="note-tag-input-wrap">
          <Tag class="note-tag-icon" />
          <input
            id="note-tags"
            v-model="tagDraft"
            type="text"
            placeholder="Add tags (e.g. personal, ideas, meetings) and press Enter…"
            class="note-input note-input--tag"
            @keydown.enter.prevent="emit('add-tag')"
            @keydown.comma.prevent="emit('add-tag')"
          />
        </div>
        <button
          type="button"
          :disabled="!tagDraft.trim()"
          class="note-button note-button--secondary"
          @click="emit('add-tag')"
        >
          Add
        </button>
      </div>

      <div v-if="form.tags.length" class="note-tags note-tags--editable">
        <span v-for="tag in form.tags" :key="tag" class="note-tag">
          <span>#{{ tag }}</span>
          <button
            type="button"
            class="note-tag__remove"
            title="Remove tag"
            @click="emit('remove-tag', tag)"
          >
            <X class="note-icon note-icon--xs" />
          </button>
        </span>
      </div>
    </div>

    <div class="note-actions">
      <button
        v-if="!isNew"
        type="button"
        class="note-button note-button--danger"
        @click="emit('request-delete')"
      >
        <Trash2 class="note-icon" />
        <span>Delete</span>
      </button>
      <div class="note-actions__end">
        <button
          type="button"
          class="note-button note-button--secondary"
          @click="emit('cancel')"
        >
          Cancel
        </button>
        <button type="submit" :disabled="isSaving" class="note-button note-button--primary">
          <LoaderCircle v-if="isSaving" class="note-icon note-icon--spin" />
          <Check v-else class="note-icon" />
          <span>{{ isNew ? "Save Note" : "Save Changes" }}</span>
        </button>
      </div>
    </div>
  </form>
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
.note-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.note-actions__end {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.note-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.note-label {
  font-size: var(--app-text-label);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--app-muted);
}
.note-input {
  width: 100%;
  padding: 11px 14px;
  border: 1px solid var(--app-border);
  border-radius: 12px;
  background: var(--app-surface-soft);
  color: var(--app-text);
  font: inherit;
  font-size: 13px;
  transition:
    border-color 140ms var(--app-ease-standard),
    background-color 140ms var(--app-ease-standard),
    box-shadow 140ms var(--app-ease-standard);
}
.note-input::placeholder {
  color: var(--app-muted-2);
}
@media (hover: hover) {
  .note-input:hover {
    border-color: var(--app-border-strong);
  }
}
.note-input:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-primary);
  background: var(--app-surface);
  box-shadow: 0 0 0 3px var(--app-primary-soft);
}
.note-textarea {
  min-height: 320px;
  padding: 16px;
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 13px;
  line-height: 1.7;
  resize: vertical;
}
.note-hint {
  margin: 0;
  font-size: var(--app-text-label);
  line-height: 1.6;
  color: var(--app-muted-2);
}
.note-body {
  font-size: 14px;
  line-height: 1.75;
  color: var(--app-text-soft);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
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
.note-button--secondary {
  background: transparent;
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
.note-icon--xs {
  width: 12px;
  height: 12px;
}
.note-icon--spin {
  animation: note-spin 900ms linear infinite;
}
.note-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.note-tags--editable {
  padding-top: 4px;
  gap: 8px;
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
.note-tag__remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  min-height: 20px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
  transition: color 140ms var(--app-ease-standard);
}
@media (hover: hover) {
  .note-tag__remove:hover {
    color: var(--app-danger);
  }
}
.note-tag-row {
  display: flex;
  gap: 8px;
}
.note-tag-input-wrap {
  position: relative;
  flex: 1;
}
.note-tag-icon {
  position: absolute;
  top: 50%;
  left: 12px;
  width: 15px;
  height: 15px;
  color: var(--app-muted-2);
  pointer-events: none;
  transform: translateY(-50%);
}
.note-input--tag {
  padding-left: 34px;
}
.note-actions {
  justify-content: space-between;
  gap: 12px;
  padding-top: 18px;
  border-top: 1px solid var(--app-border);
}
.note-actions__end {
  justify-content: flex-end;
  margin-left: auto;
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
  .note-tag__remove {
    min-width: 32px;
    min-height: 32px;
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
  .note-input {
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
.note-label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  color: var(--app-muted-2);
}
.note-input {
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  font-size: var(--app-text-body);
}
.note-input:focus-visible {
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.note-textarea {
  font-size: 12.5px;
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
.note-icon--xs {
  width: 10px;
  height: 10px;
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
.note-tag__remove {
  min-width: 16px;
  min-height: 16px;
  border-radius: 2px;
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
  .note-tag__remove {
    min-height: var(--app-touch-h);
  }
  .note-tag__remove {
    min-width: var(--app-touch-h);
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
  .note-input {
    transition: none;
  }
}
</style>
