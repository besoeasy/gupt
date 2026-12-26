<script setup>
import { computed, ref } from "vue";
import { Check, Clock, Film, Image, LoaderCircle, Music, Paperclip, X } from "@/icons";
import { FEED_MAX_FILES, FEED_MAX_TEXT_CHARS, formatBytes } from "@/lib/feed";
import {
  FEED_EXPIRY_DEFAULT_SECONDS,
  FEED_EXPIRY_PRESETS,
  normalizeFeedExpirySeconds,
} from "@/lib/feedExpiry";

const text = defineModel("text", { type: String, default: "" });
const keepMedia = defineModel("keepMedia", { type: Array, default: () => [] });
const newFiles = defineModel("newFiles", { type: Array, default: () => [] });
const expirySec = defineModel("expirySec", {
  type: Number,
  default: FEED_EXPIRY_DEFAULT_SECONDS,
});

const normalizedExpirySec = computed(() => normalizeFeedExpirySeconds(expirySec.value));
const isDefaultExpiry = computed(
  () => normalizedExpirySec.value === FEED_EXPIRY_DEFAULT_SECONDS,
);
const expiryPreview = computed(() => {
  const expiresAt = Date.now() + normalizedExpirySec.value * 1000;
  return new Date(expiresAt).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
});

defineProps({
  isNew: { type: Boolean, default: false },
  isSaving: { type: Boolean, default: false },
  uploadStatus: { type: String, default: "" },
});

const emit = defineEmits(["submit", "cancel", "file-selected", "remove-kept", "remove-new"]);

const fileInput = ref(null);

function pickIcon(mime) {
  if (String(mime || "").startsWith("audio/")) return Music;
  if (String(mime || "").startsWith("video/")) return Film;
  return Image;
}
</script>

<template>
  <form
    class="feed-detail__editor"
    @submit.prevent="emit('submit')"
  >
    <div class="feed-detail__field">
      <div class="feed-detail__field-head">
        <label class="feed-detail__label" for="feed-post-text">Post</label>
        <span class="feed-detail__count">
          {{ text.trim().length }}/{{ FEED_MAX_TEXT_CHARS }}
        </span>
      </div>
      <textarea
        id="feed-post-text"
        v-model="text"
        rows="5"
        :maxlength="FEED_MAX_TEXT_CHARS"
        placeholder="Share an update…"
        class="feed-detail__textarea"
      />
    </div>

    <div class="feed-detail__field">
      <div class="feed-detail__field-head">
        <span class="feed-detail__label">Media &amp; music</span>
        <button type="button" class="feed-detail__btn" @click="fileInput?.click()">
          <Paperclip class="feed-detail__btn-icon" :stroke-width="1.9" aria-hidden="true" />
          <span>Add files</span>
        </button>
      </div>
      <input
        ref="fileInput"
        type="file"
        multiple
        accept="image/*,video/*,audio/*"
        class="feed-detail__sr"
        @change="emit('file-selected', $event)"
      />

      <div v-if="keepMedia.length" class="feed-detail__files">
        <div v-for="(m, idx) in keepMedia" :key="`kept-${idx}`" class="feed-detail__file">
          <component :is="pickIcon(m.mime)" class="feed-detail__file-icon" aria-hidden="true" />
          <div class="feed-detail__file-body">
            <p class="feed-detail__file-name">{{ m.name }}</p>
            <p class="feed-detail__file-meta">{{ formatBytes(m.size) }} · kept</p>
          </div>
          <button
            type="button"
            class="feed-detail__file-remove"
            aria-label="Remove file"
            @click="emit('remove-kept', idx)"
          >
            <X class="feed-detail__file-x" :stroke-width="2" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div v-if="newFiles.length" class="feed-detail__files">
        <div
          v-for="(f, idx) in newFiles"
          :key="`${f.name}-${f.size}-${idx}`"
          class="feed-detail__file"
        >
          <component :is="pickIcon(f.type)" class="feed-detail__file-icon" aria-hidden="true" />
          <div class="feed-detail__file-body">
            <p class="feed-detail__file-name">{{ f.name }}</p>
            <p class="feed-detail__file-meta">{{ formatBytes(f.size) }} · new</p>
          </div>
          <button
            type="button"
            class="feed-detail__file-remove"
            aria-label="Remove file"
            @click="emit('remove-new', idx)"
          >
            <X class="feed-detail__file-x" :stroke-width="2" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p class="feed-detail__hint">
        Up to {{ FEED_MAX_FILES }} files: images, video, audio (music). Encrypted before upload.
      </p>
    </div>

    <div class="feed-detail__field">
      <div class="feed-detail__field-head">
        <span id="feed-expiry-label" class="feed-detail__label">Expires</span>
        <span class="feed-detail__count">{{ expiryPreview }}</span>
      </div>
      <div class="feed-detail__expiry-group" role="group" aria-labelledby="feed-expiry-label">
        <button
          v-for="preset in FEED_EXPIRY_PRESETS"
          :key="preset.seconds"
          type="button"
          class="feed-detail__expiry-option"
          :class="{
            'feed-detail__expiry-option--selected': normalizedExpirySec === preset.seconds,
          }"
          :aria-pressed="normalizedExpirySec === preset.seconds"
          :title="`Post expires after ${preset.label}`"
          :disabled="isSaving"
          @click="expirySec = preset.seconds"
        >
          {{ preset.short }}{{ preset.isDefault ? " · default" : "" }}
        </button>
      </div>
      <p class="feed-detail__hint feed-detail__expiry-hint">
        <Clock class="feed-detail__expiry-icon" :stroke-width="1.9" aria-hidden="true" />
        <span>
          Relays drop this post after it expires{{
            isDefaultExpiry ? " (default)" : ""
          }}.
        </span>
      </p>
    </div>

    <p v-if="isSaving && uploadStatus" class="feed-detail__status">{{ uploadStatus }}</p>

    <div class="feed-detail__actions">
      <button
        v-if="!isNew"
        type="button"
        class="feed-detail__btn"
        @click="emit('cancel')"
      >
        Cancel
      </button>
      <button v-else type="button" class="feed-detail__btn" @click="emit('cancel')">
        Cancel
      </button>
      <button type="submit" :disabled="isSaving" class="feed-detail__btn feed-detail__btn--ink">
        <LoaderCircle v-if="isSaving" class="feed-detail__btn-icon feed-detail__btn-icon--spin" aria-hidden="true" />
        <Check v-else class="feed-detail__btn-icon" :stroke-width="2.2" aria-hidden="true" />
        <span>{{ isNew ? "Publish" : "Save" }}</span>
      </button>
    </div>
  </form>
</template>

<style scoped>
.feed-detail__sr {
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
.feed-detail__btn {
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
.feed-detail__btn-icon {
  width: 12px;
  height: 12px;
}
.feed-detail__btn-icon--spin {
  animation: spin 1s linear infinite;
}
.feed-detail__btn:active {
  transform: translateY(1px);
}
.feed-detail__btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.feed-detail__btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
.feed-detail__textarea {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  font-family: var(--font-sans);
  font-size: var(--app-text-body);
  line-height: 1.6;
  color: var(--app-text);
  resize: vertical;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}
.feed-detail__textarea::placeholder {
  color: var(--app-muted-2);
}
.feed-detail__textarea:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.feed-detail__count {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: 0.03em;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}
.feed-detail__editor {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
  padding: var(--app-space-5) 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}
.feed-detail__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.feed-detail__field-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
}
.feed-detail__label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
.feed-detail__files {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  overflow: hidden;
}
.feed-detail__file {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
}
.feed-detail__file + .feed-detail__file {
  border-top: 1px solid var(--app-border);
}
.feed-detail__file-icon {
  flex-shrink: 0;
  width: 13px;
  height: 13px;
  color: var(--app-muted-2);
}
.feed-detail__file-body {
  flex: 1;
  min-width: 0;
}
.feed-detail__file-name {
  margin: 0;
  font-size: 11.5px;
  color: var(--app-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.feed-detail__file-meta {
  margin: 2px 0 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
}
.feed-detail__file-remove {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
}
.feed-detail__file-x {
  width: 10px;
  height: 10px;
}
.feed-detail__hint {
  margin: 0;
  font-size: var(--app-text-label);
  line-height: 1.6;
  color: var(--app-muted-2);
}
.feed-detail__expiry-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.feed-detail__expiry-option {
  display: inline-flex;
  align-items: center;
  justify-content: center;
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
.feed-detail__expiry-option--selected {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
.feed-detail__expiry-option:active {
  transform: translateY(1px);
}
.feed-detail__expiry-option:disabled {
  opacity: 0.45;
  cursor: default;
}
.feed-detail__expiry-option:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.feed-detail__expiry-hint {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.feed-detail__expiry-icon {
  flex-shrink: 0;
  width: 11px;
  height: 11px;
}
.feed-detail__status {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-primary);
}
.feed-detail__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  padding-top: var(--app-space-4);
  border-top: 1px solid var(--app-border);
}
@media (min-width: 40rem) {
  .feed-detail__editor {
    padding: var(--app-space-6) 0;
  }
}
@media (hover: hover) {
  .feed-detail__btn:hover,
  .feed-detail__expiry-option:not(.feed-detail__expiry-option--selected):hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .feed-detail__expiry-option--selected:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
  .feed-detail__btn--ink:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
  .feed-detail__file-remove:hover {
    background: var(--app-surface-soft);
    color: var(--app-danger);
  }
}
@media (pointer: coarse) {
  .feed-detail__btn,
  .feed-detail__expiry-option {
    min-height: var(--app-touch-h);
  }
  .feed-detail__file-remove {
    min-height: var(--app-touch-h);
  }
  .feed-detail__file-remove {
    min-width: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .feed-detail__editor {
    animation: none;
  }
  .feed-detail__btn {
    transition: none;
  }
  .feed-detail__textarea,
  .feed-detail__expiry-option {
    transition: none;
  }
}
</style>
