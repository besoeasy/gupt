<script setup>
import { Check, LoaderCircle, Tag, Trash2, X } from "@/icons";
import TagSuggestions from "@/components/TagSuggestions.vue";

const form = defineModel("form", { type: Object, default: () => ({}) });
const tagDraft = defineModel("tagDraft", { type: String, default: "" });

defineProps({
  isNew: { type: Boolean, default: false },
  isSaving: { type: Boolean, default: false },
  suggestedTags: { type: Array, default: () => [] },
});

const emit = defineEmits([
  "submit",
  "cancel",
  "request-delete",
  "add-tag",
  "add-suggested-tag",
  "remove-tag",
]);
</script>

<template>
  <form class="note-edit" @submit.prevent="emit('submit')">
    <div class="note-edit__head">
      <h2 class="note-edit__title">{{ isNew ? "New note" : "Edit note" }}</h2>
      <span class="note-edit__badge">{{ isNew ? "New" : "Editing" }}</span>
    </div>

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
      <p class="note-hint">Plain text only. Line breaks are kept exactly as you write them.</p>
    </div>

    <div class="note-field">
      <label class="note-label" for="note-tags">Tags</label>
      <div class="note-tag-input-group">
        <Tag class="note-tag-icon" :stroke-width="1.8" aria-hidden="true" />
        <input
          id="note-tags"
          v-model="tagDraft"
          type="text"
          placeholder="Add tag and press Enter…"
          class="note-input note-input--tag"
          @keydown.enter.prevent="emit('add-tag')"
          @keydown.comma.prevent="emit('add-tag')"
        />
        <button
          type="button"
          :disabled="!tagDraft.trim()"
          class="note-tag-add"
          @click="emit('add-tag')"
        >
          Add
        </button>
      </div>

      <div v-if="form.tags?.length" class="note-tags">
        <span v-for="tag in form.tags" :key="tag" class="note-tag">
          <span>#{{ tag }}</span>
          <button
            type="button"
            class="note-tag__remove"
            title="Remove tag"
            :aria-label="`Remove ${tag}`"
            @click="emit('remove-tag', tag)"
          >
            <X class="note-icon note-icon--xs" :stroke-width="2" aria-hidden="true" />
          </button>
        </span>
      </div>

      <TagSuggestions :tags="suggestedTags" :query="tagDraft" @add="emit('add-suggested-tag', $event)" />
    </div>

    <div class="note-actions">
      <button
        v-if="!isNew"
        type="button"
        class="note-btn note-btn--danger"
        @click="emit('request-delete')"
      >
        <Trash2 class="note-icon" :stroke-width="1.9" aria-hidden="true" />
        <span>Delete</span>
      </button>
      <div class="note-actions__end">
        <button type="button" class="note-btn" @click="emit('cancel')">Cancel</button>
        <button type="submit" :disabled="isSaving" class="note-btn note-btn--ink">
          <LoaderCircle
            v-if="isSaving"
            class="note-icon note-icon--spin"
            aria-hidden="true"
          />
          <Check v-else class="note-icon" :stroke-width="2.2" aria-hidden="true" />
          <span>{{ isNew ? "Save note" : "Save changes" }}</span>
        </button>
      </div>
    </div>
  </form>
</template>

<style scoped>
.note-edit {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}

.note-edit__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
}

.note-edit__title {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.005em;
  color: var(--app-text);
}

.note-edit__badge {
  padding: 1px 5px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  background: var(--app-surface-soft);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.note-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.note-label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}

.note-input {
  width: 100%;
  min-height: 40px;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  font-family: inherit;
  font-size: var(--app-text-body);
  color: var(--app-text);
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}

.note-input::placeholder {
  color: var(--app-muted-2);
}

.note-input:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}

.note-textarea {
  min-height: 220px;
  padding: 12px;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.7;
  resize: vertical;
}

.note-hint {
  margin: 0;
  font-size: 11px;
  line-height: 1.55;
  color: var(--app-muted-2);
}

.note-tag-input-group {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 34px;
  padding-right: 6px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  position: relative;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}

.note-tag-input-group:focus-within {
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}

.note-tag-icon {
  position: absolute;
  top: 50%;
  left: 12px;
  width: 13px;
  height: 13px;
  transform: translateY(-50%);
  color: var(--app-muted-2);
  pointer-events: none;
}

.note-input--tag {
  flex: 1;
  min-width: 0;
  padding-left: 0;
  padding-right: 0;
  border: 0;
  background: transparent;
}

.note-input--tag:focus-visible {
  box-shadow: none;
}

.note-tag-add {
  flex-shrink: 0;
  height: 26px;
  padding-inline: 8px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.note-tag-add:disabled {
  opacity: 0.45;
  cursor: default;
}

.note-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 2px;
}

.note-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  background: var(--app-surface-soft);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  color: var(--app-muted);
}

.note-tag__remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
}

.note-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--app-border);
}

.note-actions__end {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-left: auto;
}

.note-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding-inline: 11px;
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

.note-btn__icon,
.note-icon {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
}

.note-icon--xs {
  width: 9px;
  height: 9px;
}

.note-icon--spin {
  animation: spin 1s linear infinite;
}

.note-btn:active {
  transform: translateY(1px);
}

.note-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.note-btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}

.note-btn--danger {
  border-color: color-mix(in oklab, var(--app-danger) 28%, var(--app-border));
  color: var(--app-danger);
}

@media (min-width: 40rem) {
  .note-edit {
    padding: 16px;
  }
}

@media (max-width: 26rem) {
  .note-actions__end {
    width: 100%;
  }

  .note-actions__end .note-btn {
    flex: 1;
  }
}

@media (hover: hover) {
  .note-btn:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .note-btn--ink:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }

  .note-btn--danger:hover {
    border-color: var(--app-danger);
    background: var(--app-danger-soft);
    color: var(--app-danger);
  }

  .note-tag__remove:hover {
    color: var(--app-danger);
  }

  .note-tag-add:hover:not(:disabled) {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
}

@media (pointer: coarse) {
  .note-btn,
  .note-tag__remove {
    min-height: var(--app-touch-h);
  }

  .note-tag__remove {
    min-width: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .note-edit {
    animation: none;
  }

  .note-btn,
  .note-input,
  .note-tag-input-group,
  .note-tag-add,
  .note-tag__remove {
    transition: none;
  }

  .note-icon--spin {
    animation: none;
  }
}
</style>
