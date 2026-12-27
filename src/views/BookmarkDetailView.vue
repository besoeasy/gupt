<script setup>
import { ref, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Check, Globe, LoaderCircle, Tag, Trash2, X } from "@/icons";
import AppAlertBanner from "@/components/AppAlertBanner.vue";
import AppConfirmDialog from "@/components/AppConfirmDialog.vue";
import AppSkeleton from "@/components/AppSkeleton.vue";
import BookmarkPreviewCard from "@/components/BookmarkPreviewCard.vue";
import { useIdentityStore } from "@/stores/identity";
import { useDirtyGuard } from "@/composables/useDirtyGuard";
import { copyToClipboard } from "@/lib/clipboard";
import {
  getBookmarksCached,
  fetchBookmarks,
  saveBookmark,
  deleteBookmark,
  bookmarkHostname,
  normalizeBookmarkTags,
  parseBookmarkTagsInput,
} from "@/lib/bookmarks";

const route = useRoute();
const router = useRouter();
const identity = useIdentityStore();

const bookmarkId = computed(() => route.params.id || "");
const isNew = computed(() => !bookmarkId.value || route.path === "/bookmarks/new");

const isLoading = ref(!isNew.value);
const isSaving = ref(false);
const isDeleting = ref(false);
const error = ref("");
const showDeleteConfirm = ref(false);

const bookmarkItem = ref(null);
const form = ref({
  title: "",
  url: "",
  tags: [],
});
const tagDraft = ref("");
const availableTags = ref([]);
const suggestedTags = computed(() =>
  availableTags.value.filter((tag) => !form.value.tags.includes(tag)),
);
const copiedUrl = ref(false);
let copyUrlTimer = null;
const copiedEventId = ref(false);
let copyEventTimer = null;

const dirtySnapshot = computed(() => ({
  title: form.value.title,
  url: form.value.url,
  tags: form.value.tags,
  tagDraft: tagDraft.value,
}));
const { markClean } = useDirtyGuard(dirtySnapshot);

const faviconFailed = ref(false);

const currentHostname = computed(() => {
  return bookmarkHostname(form.value.url) || "";
});

const currentFaviconUrl = computed(() => {
  if (!currentHostname.value) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(currentHostname.value)}&sz=64`;
});

function addTagFromDraft() {
  const parsed = parseBookmarkTagsInput(tagDraft.value);
  if (!parsed.length) return;
  form.value.tags = normalizeBookmarkTags([...form.value.tags, ...parsed]);
  tagDraft.value = "";
}

function removeTag(tag) {
  form.value.tags = form.value.tags.filter((t) => t !== tag);
}

function addSuggestedTag(tag) {
  form.value.tags = normalizeBookmarkTags([...form.value.tags, tag]);
}

async function loadAvailableTags() {
  try {
    const cached = await getBookmarksCached(identity.privkeyHex, identity.pubkeyHex);
    let items = cached?.items || [];
    if (!items.length) {
      items = (await fetchBookmarks(identity.privkeyHex, identity.pubkeyHex)) || [];
    }
    const counts = {};
    for (const item of items) {
      for (const tag of item.tags || []) counts[tag] = (counts[tag] || 0) + 1;
    }
    availableTags.value = Object.entries(counts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag]) => tag);
  } catch {
    // Tag suggestions are a convenience; ignore load failures.
  }
}

async function copyUrl() {
  if (!form.value.url) return;
  await copyToClipboard(form.value.url);
  copiedUrl.value = true;
  if (copyUrlTimer) clearTimeout(copyUrlTimer);
  copyUrlTimer = setTimeout(() => {
    copiedUrl.value = false;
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

function openExternalUrl() {
  if (!form.value.url) return;
  window.open(form.value.url, "_blank", "noopener,noreferrer");
}

async function loadBookmark() {
  if (isNew.value) return;
  isLoading.value = true;
  error.value = "";
  try {
    const cached = await getBookmarksCached(identity.privkeyHex, identity.pubkeyHex);
    let item = (cached?.items || []).find((b) => b.id === bookmarkId.value);

    if (!item) {
      const live = await fetchBookmarks(identity.privkeyHex, identity.pubkeyHex);
      item = live.find((b) => b.id === bookmarkId.value);
    }

    if (!item) {
      error.value = "Bookmark not found or has been deleted.";
      return;
    }

    bookmarkItem.value = item;
    form.value = {
      title: item.title || "",
      url: item.url || "",
      tags: [...(item.tags || [])],
    };
    markClean();
  } catch (err) {
    error.value = err?.message || "Failed to load bookmark.";
  } finally {
    isLoading.value = false;
  }
}

async function handleSave() {
  if (isSaving.value) return;
  if (tagDraft.value.trim()) addTagFromDraft();
  if (!form.value.url.trim()) {
    error.value = "URL is required.";
    return;
  }

  isSaving.value = true;
  error.value = "";
  try {
    await saveBookmark(identity.privkeyHex, identity.pubkeyHex, {
      title: form.value.title,
      url: form.value.url,
      tags: form.value.tags,
    });
    markClean();
    router.push("/bookmarks");
  } catch (err) {
    error.value = err?.message || "Failed to save bookmark.";
  } finally {
    isSaving.value = false;
  }
}

async function confirmDelete() {
  if (!bookmarkItem.value) return;
  isDeleting.value = true;
  error.value = "";
  try {
    await deleteBookmark(identity.privkeyHex, identity.pubkeyHex, bookmarkItem.value);
    showDeleteConfirm.value = false;
    markClean();
    router.push("/bookmarks");
  } catch (err) {
    error.value = err?.message || "Failed to delete bookmark.";
  } finally {
    isDeleting.value = false;
  }
}

onMounted(() => {
  loadBookmark();
  loadAvailableTags();
});
</script>

<template>
  <main class="bookmark-page">
    <div class="bookmark-page__inner">
      <AppAlertBanner v-if="error" :message="error" />

      <div v-if="isLoading" class="bookmark-loading" role="status">
        <span class="bookmark-loading__label">Fetching encrypted bookmark…</span>
        <AppSkeleton class="bookmark-loading__line" />
        <AppSkeleton class="bookmark-loading__line bookmark-loading__line--short" />
        <AppSkeleton class="bookmark-loading__block" />
      </div>

      <div v-else class="bookmark-split">
        <BookmarkPreviewCard
          :title="form.title"
          :url="form.url"
          :hostname="currentHostname"
          :tags="form.tags"
          :favicon-url="currentFaviconUrl || ''"
          :is-new="isNew"
          :created-at="bookmarkItem?.createdAt || 0"
          :updated-at="bookmarkItem?.updatedAt || 0"
          :event-id="bookmarkItem?.eventId || ''"
          :copied-url="copiedUrl"
          :copied-event-id="copiedEventId"
          @open="openExternalUrl"
          @copy-url="copyUrl"
          @copy-event="copyEventId(bookmarkItem?.eventId)"
        />

        <form class="bookmark-edit" @submit.prevent="handleSave">
          <div class="bookmark-edit__head">
            <h2 class="bookmark-edit__title">{{ isNew ? "Add bookmark" : "Edit bookmark" }}</h2>
            <span class="bookmark-edit__badge">{{ isNew ? "New" : "Editing" }}</span>
          </div>

          <div class="bookmark-field">
            <label class="bookmark-label" for="bookmark-url">
              URL <span class="bookmark-label__required">*</span>
            </label>
            <div class="bookmark-input-group">
              <span class="bookmark-favicon" aria-hidden="true">
                <img
                  v-if="currentFaviconUrl && !faviconFailed"
                  :src="currentFaviconUrl"
                  class="bookmark-favicon__img"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  @error="faviconFailed = true"
                />
                <Globe v-else class="bookmark-favicon__icon" :stroke-width="1.8" />
              </span>
              <input
                id="bookmark-url"
                v-model="form.url"
                type="url"
                required
                placeholder="https://example.com/article"
                class="bookmark-input bookmark-input--url"
              />
            </div>
          </div>

          <div class="bookmark-field">
            <label class="bookmark-label" for="bookmark-title">
              Title <span class="bookmark-label__optional">(optional)</span>
            </label>
            <input
              id="bookmark-title"
              v-model="form.title"
              type="text"
              placeholder="Descriptive title or note"
              class="bookmark-input"
            />
          </div>

          <div class="bookmark-field">
            <label class="bookmark-label" for="bookmark-tag">Tags</label>
            <div class="bookmark-input-group bookmark-input-group--tag">
              <Tag class="bookmark-tag-icon" :stroke-width="1.8" aria-hidden="true" />
              <input
                id="bookmark-tag"
                v-model="tagDraft"
                type="text"
                placeholder="Add tag and press Enter…"
                class="bookmark-input bookmark-input--tag"
                @keydown.enter.prevent="addTagFromDraft"
                @keydown.comma.prevent="addTagFromDraft"
              />
              <button
                type="button"
                :disabled="!tagDraft.trim()"
                class="bookmark-tag-add"
                @click="addTagFromDraft"
              >
                Add
              </button>
            </div>

            <div v-if="form.tags.length" class="bookmark-tags">
              <span v-for="tag in form.tags" :key="tag" class="bookmark-tag">
                <span>#{{ tag }}</span>
                <button
                  type="button"
                  class="bookmark-tag__remove"
                  title="Remove tag"
                  :aria-label="`Remove ${tag}`"
                  @click="removeTag(tag)"
                >
                  <X class="bookmark-tag__x" :stroke-width="2" aria-hidden="true" />
                </button>
              </span>
            </div>

            <div v-if="suggestedTags.length" class="bookmark-tag-suggest">
              <span class="bookmark-tag-suggest__label">Existing tags</span>
              <div class="bookmark-tag-suggest__list">
                <button
                  v-for="tag in suggestedTags"
                  :key="tag"
                  type="button"
                  class="bookmark-tag-suggest__chip"
                  :aria-label="`Add tag ${tag}`"
                  @click="addSuggestedTag(tag)"
                >
                  <span aria-hidden="true">+</span>#{{ tag }}
                </button>
              </div>
            </div>
          </div>

          <div class="bookmark-actions">
            <button
              v-if="!isNew"
              type="button"
              class="bookmark-btn bookmark-btn--danger"
              @click="showDeleteConfirm = true"
            >
              <Trash2 class="bookmark-btn__icon" :stroke-width="1.9" aria-hidden="true" />
              <span>Delete</span>
            </button>

            <div class="bookmark-actions__end">
              <button type="button" class="bookmark-btn" @click="router.push('/bookmarks')">
                Cancel
              </button>
              <button type="submit" :disabled="isSaving" class="bookmark-btn bookmark-btn--ink">
                <LoaderCircle
                  v-if="isSaving"
                  class="bookmark-btn__icon bookmark-btn__icon--spin"
                  aria-hidden="true"
                />
                <Check v-else class="bookmark-btn__icon" :stroke-width="2.2" aria-hidden="true" />
                <span>{{ isNew ? "Save bookmark" : "Save changes" }}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>

    <AppConfirmDialog
      :open="showDeleteConfirm"
      title="Delete Bookmark?"
      message="This bookmark will be deleted from all your devices. This cannot be undone."
      confirm-label="Delete"
      @confirm="confirmDelete"
      @cancel="showDeleteConfirm = false"
    />
  </main>
</template>

<style scoped>
/* Ledger pass: preview card + edit sheet side by side on desktop. */

.bookmark-page {
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.bookmark-page__inner {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-gutter);
}

.bookmark-loading {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: var(--app-space-5) 0;
}

.bookmark-loading__label {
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

.bookmark-loading__line {
  display: block;
  height: 12px;
  border-radius: 3px;
}

.bookmark-loading__line--short {
  width: 52%;
}

.bookmark-loading__block {
  display: block;
  height: 40px;
  border-radius: var(--app-radius-sm);
}

.bookmark-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-4);
  align-items: start;
}

.bookmark-edit {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  padding: 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: ledger-rise 420ms var(--app-ease-emphasized) 60ms both;
}

.bookmark-edit__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
}

.bookmark-edit__title {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.005em;
  color: var(--app-text);
}

.bookmark-edit__badge {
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

.bookmark-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.bookmark-label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}

.bookmark-label__required {
  color: var(--app-danger);
}

.bookmark-label__optional {
  color: var(--app-muted-2);
  text-transform: none;
  letter-spacing: 0.02em;
}

.bookmark-input-group {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-left: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}

.bookmark-input-group:focus-within {
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}

.bookmark-input-group--tag {
  position: relative;
  padding-left: 34px;
  padding-right: 6px;
}

.bookmark-favicon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  overflow: hidden;
}

.bookmark-favicon__img {
  width: 14px;
  height: 14px;
  object-fit: contain;
}

.bookmark-favicon__icon {
  width: 12px;
  height: 12px;
  color: var(--app-muted-2);
}

.bookmark-input {
  width: 100%;
  min-height: 40px;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  font-size: var(--app-text-body);
  color: var(--app-text);
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}

.bookmark-input--url {
  padding-left: 0;
  border: 0;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 11.5px;
}

.bookmark-input--tag {
  flex: 1;
  min-width: 0;
  padding-left: 0;
  padding-right: 0;
  border: 0;
  background: transparent;
}

.bookmark-input--url:focus-visible,
.bookmark-input--tag:focus-visible {
  outline: 2px solid transparent;
  box-shadow: none;
}

.bookmark-input::placeholder {
  color: var(--app-muted-2);
}

.bookmark-input:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}

.bookmark-tag-icon {
  position: absolute;
  top: 50%;
  left: 12px;
  width: 13px;
  height: 13px;
  transform: translateY(-50%);
  color: var(--app-muted-2);
  pointer-events: none;
}

.bookmark-tag-add {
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

.bookmark-tag-add:disabled {
  opacity: 0.45;
  cursor: default;
}

.bookmark-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 2px;
}

.bookmark-tag {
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

.bookmark-tag__remove {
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

.bookmark-tag__x {
  width: 9px;
  height: 9px;
}

.bookmark-tag-suggest {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: 2px;
}

.bookmark-tag-suggest__label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.bookmark-tag-suggest__list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.bookmark-tag-suggest__chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 7px;
  border: 1px dashed var(--app-border);
  border-radius: 4px;
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.bookmark-tag-suggest__chip span {
  color: var(--app-primary);
}

.bookmark-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--app-border);
}

.bookmark-actions__end {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-left: auto;
}

.bookmark-btn {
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

.bookmark-btn__icon {
  width: 12px;
  height: 12px;
}

.bookmark-btn__icon--spin {
  animation: spin 1s linear infinite;
}

.bookmark-btn:active {
  transform: translateY(1px);
}

.bookmark-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.bookmark-btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}

.bookmark-btn--danger {
  border-color: color-mix(in oklab, var(--app-danger) 28%, var(--app-border));
  color: var(--app-danger);
}

@media (min-width: 40rem) {
  .bookmark-split {
    grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.18fr);
    gap: var(--app-space-5);
  }

  .bookmark-edit {
    padding: 16px;
  }
}

@media (max-width: 26rem) {
  .bookmark-actions__end {
    width: 100%;
  }

  .bookmark-actions__end .bookmark-btn {
    flex: 1;
  }
}

@media (hover: hover) {
  .bookmark-btn:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .bookmark-btn--ink:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }

  .bookmark-btn--danger:hover {
    border-color: var(--app-danger);
    background: var(--app-danger-soft);
    color: var(--app-danger);
  }

  .bookmark-tag__remove:hover {
    color: var(--app-danger);
  }

  .bookmark-tag-add:hover:not(:disabled) {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .bookmark-tag-suggest__chip:hover {
    border-color: var(--app-primary);
    background: var(--app-primary-soft);
    color: var(--app-text);
  }
}

.bookmark-tag-suggest__chip:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 1px;
}

@media (pointer: coarse) {
  .bookmark-btn,
  .bookmark-tag__remove {
    min-height: var(--app-touch-h);
  }

  .bookmark-tag__remove {
    min-width: var(--app-touch-h);
  }

  .bookmark-tag-suggest__chip {
    min-height: 34px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bookmark-page,
  .bookmark-edit {
    animation: none;
  }

  .bookmark-btn,
  .bookmark-input,
  .bookmark-input-group,
  .bookmark-tag-add {
    transition: none;
  }

  .bookmark-btn__icon--spin {
    animation: none;
  }
}
</style>
