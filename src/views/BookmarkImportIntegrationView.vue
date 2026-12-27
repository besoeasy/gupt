<script setup>
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import {
  ArrowUp,
  Bookmark,
  Check,
  FileUp,
  FolderOpen,
  Loader2,
  ShieldCheck,
  TriangleAlert,
} from "@/icons";

import PageHeader from "@/components/PageHeader.vue";
import { useIdentityStore } from "@/stores/identity";
import { getBookmarksCached, fetchBookmarks, saveBookmark, normalizeBookmarkTags } from "@/lib/bookmarks";
import { parseBookmarkHtml } from "@/lib/bookmarkImport";

const identity = useIdentityStore();

const fileInput = ref(null);
const fileName = ref("");
const parseError = ref("");
const entries = ref([]);
const skippedCount = ref(0);
const totalSeen = ref(0);

const isImporting = ref(false);
const importedCount = ref(0);
const updatedCount = ref(0);
const failedCount = ref(0);
const importDone = ref(false);
const importError = ref("");

const existingItems = ref([]);
const isLoadingExisting = ref(false);

const previewEntries = computed(() => entries.value.slice(0, 8));
const remainingPreviewCount = computed(() => Math.max(0, entries.value.length - previewEntries.value.length));

const existingByUrl = computed(() => {
  const map = new Map();
  for (const item of existingItems.value) {
    if (item?.url) map.set(item.url, item);
  }
  return map;
});

const newCount = computed(() => {
  let n = 0;
  for (const entry of entries.value) {
    if (!existingByUrl.value.has(entry.url)) n += 1;
  }
  return n;
});

const mergeCount = computed(() => Math.max(0, entries.value.length - newCount.value));

onMounted(async () => {
  await loadExisting();
});

async function loadExisting() {
  isLoadingExisting.value = true;
  try {
    const cached = await getBookmarksCached(identity.privkeyHex, identity.pubkeyHex).catch(() => null);
    if (cached?.items) {
      existingItems.value = cached.items;
      // Refresh in background so counts are accurate.
      fetchBookmarks(identity.privkeyHex, identity.pubkeyHex)
        .then((items) => {
          existingItems.value = items || [];
        })
        .catch(() => {});
    } else {
      existingItems.value = await fetchBookmarks(identity.privkeyHex, identity.pubkeyHex);
    }
  } catch {
    // Non-fatal; import can still work (saveBookmark will read cache).
    existingItems.value = [];
  } finally {
    isLoadingExisting.value = false;
  }
}

function pickFile() {
  fileInput.value?.click();
}

function resetImportState() {
  importedCount.value = 0;
  updatedCount.value = 0;
  failedCount.value = 0;
  importDone.value = false;
  importError.value = "";
}

async function onFileChange(event) {
  const file = event.target?.files?.[0];
  parseError.value = "";
  entries.value = [];
  skippedCount.value = 0;
  totalSeen.value = 0;
  fileName.value = "";
  resetImportState();

  if (!file) return;
  fileName.value = file.name;

  try {
    const text = await file.text();
    const result = parseBookmarkHtml(text);
    entries.value = result.entries;
    skippedCount.value = result.skipped;
    totalSeen.value = result.total;
    if (!result.entries.length) {
      parseError.value = result.total > 0
        ? "No importable bookmarks were found in this file."
        : "This file doesn't look like a browser bookmark export.";
    }
  } catch (err) {
    console.error("Bookmark import parse failed:", err);
    parseError.value = err?.message || "Could not read this bookmark file.";
  }
}

function clearFile() {
  fileName.value = "";
  entries.value = [];
  skippedCount.value = 0;
  totalSeen.value = 0;
  parseError.value = "";
  resetImportState();
  if (fileInput.value) fileInput.value.value = "";
}

async function runImport() {
  if (!entries.value.length || isImporting.value) return;

  isImporting.value = true;
  resetImportState();

  // Work on a local copy so saveBookmark's URL-dedupe sees what we imported.
  const known = [...existingItems.value];

  for (let i = 0; i < entries.value.length; i += 1) {
    const entry = entries.value[i];
    try {
      const existing = known.find((b) => b.url === entry.url);
      const mergedTags = normalizeBookmarkTags([
        ...(existing?.tags || []),
        ...(entry.tags || []),
      ]);

      const saved = await saveBookmark(
        identity.privkeyHex,
        identity.pubkeyHex,
        {
          title: existing?.title || entry.title || "",
          url: entry.url,
          tags: mergedTags,
        },
        known,
      );

      if (existing) {
        updatedCount.value += 1;
        const idx = known.findIndex((b) => b.id === existing.id || b.url === entry.url);
        if (idx >= 0) known[idx] = { ...existing, ...saved };
        else known.unshift(saved);
      } else {
        importedCount.value += 1;
        known.unshift(saved);
      }
    } catch (err) {
      console.error("Failed to import bookmark:", entry.url, err);
      failedCount.value += 1;
    }

    // Yield to the UI every few items so progress renders.
    if (i % 5 === 4) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  existingItems.value = known;
  importDone.value = true;
  isImporting.value = false;

  if (failedCount.value > 0 && importedCount.value === 0 && updatedCount.value === 0) {
    importError.value = "Import failed. Check your connection and try again.";
  }
}

const progressTotal = computed(() => entries.value.length);
const progressDone = computed(() => importedCount.value + updatedCount.value + failedCount.value);
const progressPct = computed(() => {
  if (!progressTotal.value) return 0;
  return Math.round((progressDone.value / progressTotal.value) * 100);
});

const steps = [
  {
    icon: FileUp,
    title: "Export from your browser",
    body: "In Chrome, open Bookmark Manager → ⋮ → Export bookmarks. You’ll get an HTML file.",
  },
  {
    icon: FolderOpen,
    title: "Pick the file here",
    body: "Select the exported .html file. Gupt reads it locally — nothing is uploaded to a server.",
  },
  {
    icon: ShieldCheck,
    title: "Import privately",
    body: "Each bookmark is encrypted and saved to your private stream, just like a manual bookmark.",
  },
];
</script>

<template>
  <main class="bm-import">
    <div class="bm-import__main">
      <PageHeader eyebrow="Browser import" title="Import bookmarks">
        <p class="bm-import__lede">
          Bring your Chrome bookmarks into Gupt. Export them as an HTML file, pick it here, and
          Gupt will encrypt and save them to your private bookmark stream.
        </p>
      </PageHeader>

      <section class="bm-import-section">
        <h2 class="bm-import-section__label">Import file</h2>

        <div class="bm-import-card">
          <div class="bm-import-card__head">
            <span class="bm-import-card__mark" aria-hidden="true">
              <Bookmark class="bm-import-card__mark-icon" :stroke-width="1.8" />
            </span>
            <div class="bm-import-card__body">
              <div class="bm-import-card__titleline">
                <h3 class="bm-import-card__title">Chrome bookmark HTML</h3>
                <span class="bm-import-card__badge">.html</span>
              </div>
              <p class="bm-import-card__description">
                Works with Chrome’s “Export bookmarks” file. Folder names are kept as tags.
              </p>
            </div>
          </div>

          <div class="bm-import-pick">
            <input
              ref="fileInput"
              class="bm-import-pick__input"
              type="file"
              accept=".html,.htm,text/html"
              @change="onFileChange"
            />

            <button type="button" class="bm-import-btn bm-import-btn--ink" @click="pickFile" :disabled="isImporting">
              <FileUp class="bm-import-btn__icon" :stroke-width="1.8" aria-hidden="true" />
              <span>{{ fileName ? "Choose another file" : "Choose bookmark file" }}</span>
            </button>

            <div v-if="fileName" class="bm-import-file">
              <span class="bm-import-file__name">{{ fileName }}</span>
              <button
                type="button"
                class="bm-import-file__clear"
                aria-label="Remove file"
                :disabled="isImporting"
                @click="clearFile"
              >
                Clear
              </button>
            </div>

            <p v-if="isLoadingExisting" class="bm-import-pick__hint">
              Checking your existing bookmarks…
            </p>
          </div>
        </div>
      </section>

      <p v-if="parseError" class="bm-import-alert bm-import-alert--error" role="alert">
        <TriangleAlert class="bm-import-alert__icon" :stroke-width="1.8" aria-hidden="true" />
        <span>{{ parseError }}</span>
      </p>

      <section v-if="entries.length" class="bm-import-section bm-import-section--result">
        <h2 class="bm-import-section__label">Ready to import</h2>

        <div class="bm-import-summary">
          <div class="bm-import-stat">
            <span class="bm-import-stat__value">{{ entries.length }}</span>
            <span class="bm-import-stat__label">found</span>
          </div>
          <div class="bm-import-stat">
            <span class="bm-import-stat__value">{{ newCount }}</span>
            <span class="bm-import-stat__label">new</span>
          </div>
          <div class="bm-import-stat">
            <span class="bm-import-stat__value">{{ mergeCount }}</span>
            <span class="bm-import-stat__label">already saved</span>
          </div>
          <div class="bm-import-stat">
            <span class="bm-import-stat__value">{{ skippedCount }}</span>
            <span class="bm-import-stat__label">skipped</span>
          </div>
        </div>

        <ul class="bm-import-preview" aria-label="Bookmark preview">
          <li v-for="(entry, index) in previewEntries" :key="entry.url + '-' + index" class="bm-import-preview__item">
            <span class="bm-import-preview__dot" aria-hidden="true"></span>
            <span class="bm-import-preview__title">{{ entry.title || entry.url }}</span>
            <span class="bm-import-preview__host">{{ entry.url }}</span>
          </li>
          <li v-if="remainingPreviewCount > 0" class="bm-import-preview__more">
            + {{ remainingPreviewCount }} more
          </li>
        </ul>

        <div class="bm-import-actions">
          <button
            type="button"
            class="bm-import-btn bm-import-btn--ink"
            :disabled="isImporting || !entries.length"
            @click="runImport"
          >
            <Loader2
              v-if="isImporting"
              class="bm-import-btn__icon bm-import-btn__icon--spin"
              :stroke-width="1.8"
              aria-hidden="true"
            />
            <ArrowUp v-else class="bm-import-btn__icon bm-import-btn__icon--up" :stroke-width="1.8" aria-hidden="true" />
            <span>{{ isImporting ? `Importing ${progressDone}/${progressTotal}…` : "Import bookmarks" }}</span>
          </button>

          <p class="bm-import-actions__hint">
            Already-saved links are kept; missing folder tags are merged in.
          </p>
        </div>

        <div v-if="isImporting || importDone" class="bm-import-progress" aria-live="polite">
          <div class="bm-import-progress__bar" role="progressbar" :aria-valuenow="progressPct" aria-valuemin="0" aria-valuemax="100">
            <span class="bm-import-progress__fill" :style="{ width: progressPct + '%' }"></span>
          </div>
          <p class="bm-import-progress__text">
            <span v-if="isImporting">Importing… {{ progressPct }}%</span>
            <span v-else>Done. {{ importedCount }} added, {{ updatedCount }} updated<span v-if="failedCount">, {{ failedCount }} failed</span>.</span>
          </p>
        </div>

        <p v-if="importDone && !importError" class="bm-import-alert bm-import-alert--ok" role="status">
          <Check class="bm-import-alert__icon" :stroke-width="2" aria-hidden="true" />
          <span>
            Your bookmarks are saved.
            <RouterLink to="/bookmarks" class="bm-import-alert__link">Open Bookmarks</RouterLink>
          </span>
        </p>

        <p v-if="importError" class="bm-import-alert bm-import-alert--error" role="alert">
          <TriangleAlert class="bm-import-alert__icon" :stroke-width="1.8" aria-hidden="true" />
          <span>{{ importError }}</span>
        </p>
      </section>

      <section class="bm-import-section">
        <h2 class="bm-import-section__label">How it works</h2>
        <ol class="bm-import-steps">
          <li v-for="(step, index) in steps" :key="step.title" class="bm-import-step">
            <span class="bm-import-step__index" aria-hidden="true">
              {{ String(index + 1).padStart(2, "0") }}
            </span>
            <div class="bm-import-step__body">
              <h3 class="bm-import-step__title">
                <component :is="step.icon" class="bm-import-step__icon" :stroke-width="1.8" aria-hidden="true" />
                {{ step.title }}
              </h3>
              <p class="bm-import-step__text">{{ step.body }}</p>
            </div>
          </li>
        </ol>
      </section>

      <section class="bm-import-section">
        <h2 class="bm-import-section__label">Good to know</h2>
        <div class="bm-import-notes">
          <div class="bm-import-note">
            <ShieldCheck class="bm-import-note__icon" :stroke-width="1.8" aria-hidden="true" />
            <p class="bm-import-note__text">
              <span class="bm-import-note__lead">Local and private.</span> The HTML file is read in
              your browser. Bookmark URLs and titles are encrypted before they leave this device.
            </p>
          </div>
          <div class="bm-import-note">
            <Bookmark class="bm-import-note__icon" :stroke-width="1.8" aria-hidden="true" />
            <p class="bm-import-note__text">
              <span class="bm-import-note__lead">Safe to re-run.</span> Duplicates are detected by
              URL. Re-importing merges folder tags without creating duplicate bookmarks.
            </p>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.bm-import {
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.bm-import__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-gutter);
}

.bm-import__lede {
  max-width: 60ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.65;
  color: var(--app-muted);
}

.bm-import-section {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.bm-import-section--result {
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}

.bm-import-section__label {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.bm-import-card {
  border: 0;
  border-radius: 0;
  background: transparent;
  animation: ledger-rise 480ms var(--app-ease-emphasized) both;
}

.bm-import-card__head {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: 14px;
  border-bottom: 1px solid var(--app-border);
}

.bm-import-card__mark {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: var(--app-radius-sm);
  background: color-mix(in oklab, var(--app-warning) 14%, var(--app-surface));
  color: var(--app-warning);
}

.bm-import-card__mark-icon {
  width: 14px;
  height: 14px;
}

.bm-import-card__body {
  min-width: 0;
}

.bm-import-card__titleline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.bm-import-card__title {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--app-text);
}

.bm-import-card__badge {
  padding: 1px 5px;
  border: 1px solid var(--app-border);
  border-radius: 3px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.bm-import-card__description {
  margin: 4px 0 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--app-muted);
}

.bm-import-pick {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: 14px;
  background: var(--app-surface-soft);
}

.bm-import-pick__input {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.bm-import-pick__hint {
  margin: 0;
  font-size: 11.5px;
  color: var(--app-muted-2);
}

.bm-import-file {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  min-width: 0;
}

.bm-import-file__name {
  font-family: var(--font-sans);
  font-size: 12px;
  color: var(--app-text);
  word-break: break-word;
}

.bm-import-file__clear {
  padding: 0;
  border: 0;
  background: none;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-muted-2);
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.bm-import-file__clear:hover:not(:disabled) {
  color: var(--app-text);
}

.bm-import-file__clear:disabled {
  opacity: 0.5;
  cursor: default;
}

.bm-import-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding-inline: 12px;
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: 0.02em;
  color: var(--app-text);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-swift),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.bm-import-btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}

.bm-import-btn:hover:not(:disabled) {
  transform: translateY(-1px);
}

.bm-import-btn--ink:hover:not(:disabled) {
  background: color-mix(in oklab, var(--app-text) 88%, var(--app-bg));
}

.bm-import-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.bm-import-btn:focus-visible,
.bm-import-file__clear:focus-visible,
.bm-import-alert__link:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}

.bm-import-btn__icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.bm-import-btn__icon--up {
  transform: rotate(45deg);
}

.bm-import-btn__icon--spin {
  animation: bm-spin 800ms linear infinite;
}

.bm-import-summary {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0;
  border-top: 1px solid var(--app-border);
  border-bottom: 1px solid var(--app-border);
}

.bm-import-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 0;
  padding-right: 12px;
}

.bm-import-stat__value {
  font-family: var(--font-sans);
  font-size: 20px;
  font-weight: 500;
  line-height: 1.1;
  letter-spacing: -0.02em;
  color: var(--app-text);
}

.bm-import-stat__label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.bm-import-preview {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.bm-import-preview__item {
  display: grid;
  grid-template-columns: 10px minmax(0, 1fr);
  gap: 2px 10px;
  padding: 10px 0;
  border-bottom: 1px solid color-mix(in srgb, var(--app-border) 70%, transparent);
  align-items: start;
}

.bm-import-preview__dot {
  width: 5px;
  height: 5px;
  margin-top: 6px;
  border-radius: 999px;
  background: var(--app-warning);
  grid-row: span 2;
}

.bm-import-preview__title {
  min-width: 0;
  font-size: 12px;
  color: var(--app-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bm-import-preview__host {
  min-width: 0;
  font-family: var(--font-sans);
  font-size: 10.5px;
  color: var(--app-muted-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bm-import-preview__more {
  padding: 10px 0 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.03em;
  color: var(--app-muted-2);
}

.bm-import-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
}

.bm-import-actions__hint {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--app-muted);
  max-width: 42ch;
}

.bm-import-progress {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bm-import-progress__bar {
  width: 100%;
  height: 3px;
  border-radius: 999px;
  background: var(--app-border);
  overflow: hidden;
}

.bm-import-progress__fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--app-text);
  transition: width 180ms var(--app-ease-standard);
}

.bm-import-progress__text {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.03em;
  color: var(--app-muted);
}

.bm-import-alert {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin: 0;
  padding: 12px 0;
  font-size: 12px;
  line-height: 1.6;
}

.bm-import-alert--error {
  color: var(--app-danger);
}

.bm-import-alert--ok {
  color: var(--app-success);
}

.bm-import-alert__icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  margin-top: 1px;
}

.bm-import-alert__link {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.bm-import-steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.bm-import-step {
  display: flex;
  gap: var(--app-space-3);
  padding: 14px 0;
  border-bottom: 1px solid var(--app-border);
}

.bm-import-step:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.bm-import-step:first-child {
  padding-top: 0;
}

.bm-import-step__index {
  flex-shrink: 0;
  min-width: 2ch;
  padding-top: 2px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.06em;
  color: var(--app-muted-2);
}

.bm-import-step__body {
  min-width: 0;
}

.bm-import-step__title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--app-text);
}

.bm-import-step__icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  color: var(--app-muted);
}

.bm-import-step__text {
  margin: 6px 0 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
  max-width: 56ch;
}

.bm-import-notes {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.bm-import-note {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.bm-import-note__icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--app-muted-2);
}

.bm-import-note__text {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
  max-width: 60ch;
}

.bm-import-note__lead {
  font-weight: 500;
  color: var(--app-text);
}

@keyframes bm-spin {
  to { transform: rotate(360deg); }
}

@media (min-width: 40rem) {
  .bm-import-summary {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (hover: hover) {
  .bm-import-btn:not(.bm-import-btn--ink):hover:not(:disabled) {
    background: var(--app-surface-soft);
    border-color: var(--app-border-strong);
  }
}

@media (prefers-reduced-motion: reduce) {
  .bm-import,
  .bm-import-card,
  .bm-import-section--result {
    animation: none;
  }

  .bm-import-btn,
  .bm-import-file__clear,
  .bm-import-progress__fill {
    transition: none;
  }

  .bm-import-btn__icon--spin {
    animation: none;
  }
}
</style>
