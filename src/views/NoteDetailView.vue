<script setup>
import { ref, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import PageHeader from "@/components/PageHeader.vue";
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
      <PageHeader
        :eyebrow="isNew ? 'New Note' : 'Encrypted Note'"
        :title="isNew ? 'Create Note' : form.title || 'Untitled Note'"
      >
        <p class="note-page__intro">
          {{
            isNew
              ? "Write a private note, encrypted locally with your keys before it leaves this device."
              : "Stored securely with end-to-end encryption on your relays."
          }}
        </p>
      </PageHeader>

      <AppAlertBanner v-if="error" :message="error" />

      <!-- Loading state -->
      <div v-if="isLoading" class="note-card note-card--loading" role="status">
        <span class="note-visually-hidden">Fetching encrypted note…</span>

        <div class="note-card__top">
          <div class="note-card__controls">
            <AppSkeleton class="note-skeleton note-skeleton--button" />
            <AppSkeleton class="note-skeleton note-skeleton--button-wide" />
          </div>
          <AppSkeleton class="note-skeleton note-skeleton--button" />
        </div>

        <div class="note-tags">
          <AppSkeleton v-for="n in 3" :key="n" class="note-skeleton note-skeleton--tag" />
        </div>

        <div class="note-skeleton-body">
          <AppSkeleton class="note-skeleton note-skeleton--line-title" />
          <div class="note-skeleton-lines">
            <AppSkeleton class="note-skeleton note-skeleton--line" />
            <AppSkeleton class="note-skeleton note-skeleton--line note-skeleton--line-95" />
            <AppSkeleton class="note-skeleton note-skeleton--line note-skeleton--line-80" />
            <AppSkeleton class="note-skeleton note-skeleton--line note-skeleton--line-65" />
          </div>
        </div>
      </div>

      <template v-else>
        <!-- Read mode -->
        <NoteDetailRead
          v-if="!isEditing && noteItem"
          :form="form"
          :body-text="bodyText"
          :copied-body="copiedBody"
          @edit="isEditing = true"
          @copy-body="copyBody"
          @request-delete="showDeleteConfirm = true"
        />

        <!-- Edit / create form -->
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

        <!-- Metadata -->
        <NoteDetailMeta
          v-if="!isNew && noteItem"
          :note-item="noteItem"
          :copied-event-id="copiedEventId"
          @copy-event="copyEventId"
        />
      </template>
    </div>

    <AppConfirmDialog
      :open="showDeleteConfirm"
      title="Delete Note?"
      message="This will publish an encrypted deletion tombstone to your relays. This action cannot be undone."
      confirm-label="Delete"
      @confirm="confirmDelete"
      @cancel="showDeleteConfirm = false"
    />
  </main>
</template>

<style scoped>
.note-page {
  min-height: 100dvh;
  padding-bottom: 64px;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--app-bg);
  color: var(--app-text);
}
.note-page__inner {
  display: flex;
  flex-direction: column;
  gap: 22px;
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: 24px 16px;
}
.note-page__intro {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--app-muted);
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
.note-card {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 20px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  box-shadow: var(--app-shadow);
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
.note-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.note-card--loading {
  gap: 18px;
}
.note-skeleton {
  background: var(--app-surface-soft);
  border-radius: 8px;
}
.note-skeleton--button {
  width: 96px;
  height: 32px;
}
.note-skeleton--button-wide {
  width: 132px;
  height: 32px;
}
.note-skeleton--tag {
  width: 64px;
  height: 24px;
  border-radius: 6px;
}
.note-skeleton-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.note-skeleton-lines {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 4px;
}
.note-skeleton--line-title {
  width: 75%;
  height: 18px;
}
.note-skeleton--line {
  width: 100%;
  height: 10px;
}
.note-skeleton--line-95 {
  width: 95%;
}
.note-skeleton--line-80 {
  width: 82%;
}
.note-skeleton--line-65 {
  width: 66%;
}
@keyframes note-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (min-width: 640px) {
  .note-page__inner {
    padding: 24px;
    gap: 24px;
  }
  .note-card {
    padding: 28px;
  }
}
@media (min-width: 1024px) {
  .note-page {
    height: 100%;
    min-height: 0;
  }
  .note-page__inner {
    padding: 28px 32px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .note-card {
    animation: none;
  }
}
/* Ledger pass: one note sheet, mono labels, hairline metadata. */
.note-page__inner {
  gap: var(--app-space-5);
  max-width: 760px;
  padding: var(--app-space-6) var(--app-space-4);
}
.note-card {
  gap: var(--app-space-4);
  padding: var(--app-space-5);
  border-radius: var(--app-radius-md);
  box-shadow: none;
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}
.note-card__top {
  padding-bottom: var(--app-space-4);
}
.note-skeleton {
  border-radius: 3px;
  background: var(--app-surface-soft);
}
@media (min-width: 640px) {
  .note-page__inner {
    gap: var(--app-space-5);
    padding: var(--app-space-6);
  }
  .note-card {
    padding: var(--app-space-6);
  }
}
@media (prefers-reduced-motion: reduce) {
  .note-card {
    animation: none;
  }
}
</style>
