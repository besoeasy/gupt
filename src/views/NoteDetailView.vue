<script setup>
import { ref, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ArrowLeft, Check, Copy, Pencil, Trash2 } from "@/icons";
import AppAlertBanner from "@/components/AppAlertBanner.vue";
import AppConfirmDialog from "@/components/AppConfirmDialog.vue";
import AppSkeleton from "@/components/AppSkeleton.vue";
import NoteDetailForm from "@/components/notes/NoteDetailForm.vue";
import NoteDetailMeta from "@/components/notes/NoteDetailMeta.vue";
import NoteDetailRead from "@/components/notes/NoteDetailRead.vue";
import { useIdentityStore } from "@/stores/identity";
import { useDirtyGuard } from "@/composables/useDirtyGuard";
import { copyToClipboard } from "@/lib/clipboard";
import {
  getNotesCached,
  fetchNotes,
  saveNote,
  deleteNote,
  normalizeNoteTags,
  parseNoteTagsInput,
} from "@/lib/notes";

const route = useRoute();
const router = useRouter();
const identity = useIdentityStore();

const noteId = computed(() => route.params.id || "");
const isNew = computed(() => !noteId.value || route.path === "/notes/new");

const isLoading = ref(!isNew.value);
const isSaving = ref(false);
const isDeleting = ref(false);
const error = ref("");
const showDeleteConfirm = ref(false);

const noteItem = ref(null);
const isEditing = ref(isNew.value);

const form = ref({
  title: "",
  body: "",
  tags: [],
});
const tagDraft = ref("");
const copiedBody = ref(false);
let copyBodyTimer = null;
const copiedEventId = ref(false);
let copyEventTimer = null;

const dirtySnapshot = computed(() => ({
  title: form.value.title,
  body: form.value.body,
  tags: form.value.tags,
  tagDraft: tagDraft.value,
}));
const { markClean } = useDirtyGuard(dirtySnapshot, { enabled: () => isEditing.value });

const bodyText = computed(() => {
  const text = isEditing.value ? form.value.body : noteItem.value?.body || form.value.body;
  return String(text || "").trimEnd();
});

function addTagFromDraft() {
  const parsed = parseNoteTagsInput(tagDraft.value);
  if (!parsed.length) return;
  form.value.tags = normalizeNoteTags([...form.value.tags, ...parsed]);
  tagDraft.value = "";
}

function removeTag(tag) {
  form.value.tags = form.value.tags.filter((t) => t !== tag);
}

async function copyBody() {
  const text = form.value.body || noteItem.value?.body;
  if (!text) return;
  await copyToClipboard(text);
  copiedBody.value = true;
  if (copyBodyTimer) clearTimeout(copyBodyTimer);
  copyBodyTimer = setTimeout(() => {
    copiedBody.value = false;
  }, 1800);
}

async function copyEventId(id) {
  if (!id) return;
  await copyToClipboard(id);
  copiedEventId.value = true;
  if (copyEventTimer) clearTimeout(copyEventTimer);
  copyEventTimer = setTimeout(() => {
    copiedEventId.value = false;
  }, 1800);
}

async function loadNote() {
  if (isNew.value) {
    isEditing.value = true;
    return;
  }
  isLoading.value = true;
  error.value = "";
  try {
    const cached = await getNotesCached(identity.privkeyHex, identity.pubkeyHex);
    let item = (cached?.items || []).find((n) => n.id === noteId.value);

    if (!item) {
      const live = await fetchNotes(identity.privkeyHex, identity.pubkeyHex);
      item = live.find((n) => n.id === noteId.value);
    }

    if (!item) {
      error.value = "Note not found or has been deleted.";
      return;
    }

    noteItem.value = item;
    form.value = {
      title: item.title || "",
      body: item.body || "",
      tags: [...(item.tags || [])],
    };
    markClean();
  } catch (err) {
    error.value = err?.message || "Failed to load note.";
  } finally {
    isLoading.value = false;
  }
}

async function handleSave() {
  if (isSaving.value) return;
  if (tagDraft.value.trim()) addTagFromDraft();
  if (!form.value.title.trim() && !form.value.body.trim()) {
    error.value = "Note title or body is required.";
    return;
  }

  isSaving.value = true;
  error.value = "";
  try {
    await saveNote(
      identity.privkeyHex,
      identity.pubkeyHex,
      {
        title: form.value.title,
        body: form.value.body,
        tags: form.value.tags,
      },
      { id: isNew.value ? null : noteId.value },
    );
    markClean();
    router.push("/notes");
  } catch (err) {
    error.value = err?.message || "Failed to save note.";
  } finally {
    isSaving.value = false;
  }
}

async function confirmDelete() {
  if (!noteItem.value) return;
  isDeleting.value = true;
  error.value = "";
  try {
    await deleteNote(identity.privkeyHex, identity.pubkeyHex, noteItem.value);
    showDeleteConfirm.value = false;
    markClean();
    router.push("/notes");
  } catch (err) {
    error.value = err?.message || "Failed to delete note.";
  } finally {
    isDeleting.value = false;
  }
}

function cancelEdit() {
  if (isNew.value) router.push("/notes");
  else isEditing.value = false;
}

onMounted(() => {
  loadNote();
});
</script>

<template>
  <main class="note-page">
    <div class="note-page__inner">
      <RouterLink to="/notes" class="note-back">
        <ArrowLeft class="note-back__icon" :stroke-width="2" aria-hidden="true" />
        <span>Notes</span>
      </RouterLink>

      <AppAlertBanner v-if="error" :message="error" />

      <div v-if="isLoading" class="note-loading" role="status">
        <span class="note-visually-hidden">Fetching encrypted note…</span>
        <div class="note-loading__main">
          <AppSkeleton class="note-loading__line note-loading__line--title" />
          <div class="note-loading__tags">
            <AppSkeleton v-for="n in 3" :key="n" class="note-loading__tag" />
          </div>
          <AppSkeleton class="note-loading__paragraph" />
          <AppSkeleton class="note-loading__paragraph note-loading__paragraph--short" />
        </div>
        <div class="note-loading__rail">
          <AppSkeleton class="note-loading__button" />
          <AppSkeleton class="note-loading__button" />
        </div>
      </div>

      <div v-else class="note-layout">
        <div class="note-main">
          <NoteDetailRead
            v-if="!isEditing && noteItem"
            :form="form"
            :body-text="bodyText"
          />

          <NoteDetailForm
            v-else
            v-model:form="form"
            v-model:tag-draft="tagDraft"
            :is-new="isNew"
            :is-saving="isSaving"
            @submit="handleSave"
            @cancel="cancelEdit"
            @request-delete="showDeleteConfirm = true"
            @add-tag="addTagFromDraft"
            @remove-tag="removeTag"
          />
        </div>

        <aside class="note-rail" aria-label="Note actions and storage">
          <div v-if="!isEditing && noteItem" class="note-rail__actions">
            <button
              type="button"
              class="note-rail__btn note-rail__btn--ink"
              @click="isEditing = true"
            >
              <Pencil class="note-rail__icon" :stroke-width="1.9" aria-hidden="true" />
              <span>Edit note</span>
            </button>
            <button type="button" class="note-rail__btn" @click="copyBody">
              <Check
                v-if="copiedBody"
                class="note-rail__icon note-rail__icon--ok"
                :stroke-width="2"
                aria-hidden="true"
              />
              <Copy v-else class="note-rail__icon" :stroke-width="1.9" aria-hidden="true" />
              <span>{{ copiedBody ? "Copied" : "Copy text" }}</span>
            </button>
            <button
              type="button"
              class="note-rail__btn note-rail__btn--danger"
              @click="showDeleteConfirm = true"
            >
              <Trash2 class="note-rail__icon" :stroke-width="1.9" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>

          <p v-else-if="isNew" class="note-rail__hint">
            Your note is encrypted before it leaves this device.
          </p>
          <p v-else class="note-rail__hint">
            Editing in the main column. Save or cancel from the form.
          </p>

          <NoteDetailMeta
            v-if="!isNew && noteItem"
            :note-item="noteItem"
            :copied-event-id="copiedEventId"
            @copy-event="copyEventId"
          />
        </aside>
      </div>
    </div>

    <AppConfirmDialog
      :open="showDeleteConfirm"
      title="Delete Note?"
      message="This note will be deleted from all your devices. This cannot be undone."
      confirm-label="Delete"
      @confirm="confirmDelete"
      @cancel="showDeleteConfirm = false"
    />
  </main>
</template>

<style scoped>
/* Ledger pass: note sheet + side rail on desktop. */

.note-page {
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.note-page__inner {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-gutter);
}

.note-back {
  display: inline-flex;
  align-self: flex-start;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  text-decoration: none;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.note-back__icon {
  width: 12px;
  height: 12px;
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}

.note-back:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}

.note-visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.note-loading {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-4);
  align-items: start;
}

.note-loading__main,
.note-loading__rail {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.note-loading__line {
  display: block;
  height: 12px;
  border-radius: 3px;
}

.note-loading__line--title {
  width: 64%;
  height: 18px;
}

.note-loading__tags {
  display: flex;
  gap: 6px;
}

.note-loading__tag {
  display: block;
  width: 54px;
  height: 20px;
  border-radius: 4px;
}

.note-loading__paragraph {
  display: block;
  width: 100%;
  height: 10px;
  border-radius: 3px;
}

.note-loading__paragraph--short {
  width: 72%;
}

.note-loading__button {
  display: block;
  width: 100%;
  height: 32px;
  border-radius: var(--app-radius-sm);
}

.note-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-4);
  align-items: start;
}

.note-main {
  min-width: 0;
}

.note-rail {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: ledger-rise 420ms var(--app-ease-emphasized) 60ms both;
}

.note-rail__actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.note-rail__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  min-height: 32px;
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

.note-rail__icon {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
}

.note-rail__icon--ok {
  color: var(--app-success);
}

.note-rail__btn:active {
  transform: translateY(1px);
}

.note-rail__btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}

.note-rail__btn--danger {
  border-color: color-mix(in oklab, var(--app-danger) 28%, var(--app-border));
  color: var(--app-danger);
}

.note-rail__hint {
  margin: 0;
  font-size: 11px;
  line-height: 1.55;
  color: var(--app-muted-2);
}

@media (min-width: 40rem) {
  .note-layout,
  .note-loading {
    grid-template-columns: minmax(0, 1fr) 13rem;
    gap: var(--app-space-5);
  }

  .note-loading__main,
  .note-loading__rail,
  .note-rail {
    padding: 14px;
  }

  .note-rail {
    position: sticky;
    top: var(--app-space-4);
  }
}

@media (hover: hover) {
  .note-back:hover {
    color: var(--app-text);
  }

  .note-back:hover .note-back__icon {
    transform: translateX(-2px);
  }

  .note-rail__btn:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .note-rail__btn--ink:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }

  .note-rail__btn--danger:hover {
    border-color: var(--app-danger);
    background: var(--app-danger-soft);
    color: var(--app-danger);
  }
}

@media (pointer: coarse) {
  .note-rail__btn {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .note-page,
  .note-rail {
    animation: none;
  }

  .note-back,
  .note-back__icon,
  .note-rail__btn {
    transition: none;
  }
}
</style>
