<script setup>
import { computed, ref, watch } from "vue";
import { Check, Copy, ExternalLink, Globe, ShieldCheck } from "@/icons";
import RelayEventLink from "@/components/RelayEventLink.vue";

const props = defineProps({
  title: { type: String, default: "" },
  url: { type: String, default: "" },
  hostname: { type: String, default: "" },
  tags: { type: Array, default: () => [] },
  faviconUrl: { type: String, default: "" },
  isNew: { type: Boolean, default: false },
  createdAt: { type: Number, default: 0 },
  updatedAt: { type: Number, default: 0 },
  eventId: { type: String, default: "" },
  copiedUrl: { type: Boolean, default: false },
  copiedEventId: { type: Boolean, default: false },
});

const emit = defineEmits(["open", "copy-url", "copy-event"]);

const faviconFailed = ref(false);
watch(
  () => props.faviconUrl,
  () => {
    faviconFailed.value = false;
  },
);

const displayTitle = computed(() => props.title.trim() || props.hostname || "New bookmark");

const eventShort = computed(() => {
  const id = props.eventId || "";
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
  <aside class="bookmark-preview" aria-label="Bookmark preview">
    <span class="bookmark-preview__fav" aria-hidden="true">
      <img
        v-if="faviconUrl && !faviconFailed"
        :src="faviconUrl"
        class="bookmark-preview__fav-img"
        alt=""
        loading="lazy"
        decoding="async"
        @error="faviconFailed = true"
      />
      <Globe v-else class="bookmark-preview__fav-icon" :stroke-width="1.8" />
    </span>

    <h1 class="bookmark-preview__title">{{ displayTitle }}</h1>

    <p v-if="url" class="bookmark-preview__url">{{ url }}</p>
    <p v-else class="bookmark-preview__url bookmark-preview__url--empty">
      Paste a URL to preview it here
    </p>

    <div v-if="tags.length" class="bookmark-preview__tags">
      <span v-for="tag in tags" :key="tag" class="bookmark-preview__tag">#{{ tag }}</span>
    </div>

    <div class="bookmark-preview__actions">
      <button
        type="button"
        class="bookmark-preview__btn bookmark-preview__btn--ink"
        :disabled="!url"
        @click="emit('open')"
      >
        <ExternalLink class="bookmark-preview__btn-icon" :stroke-width="1.9" aria-hidden="true" />
        <span>Open link</span>
      </button>
      <button type="button" class="bookmark-preview__btn" :disabled="!url" @click="emit('copy-url')">
        <Check
          v-if="copiedUrl"
          class="bookmark-preview__btn-icon bookmark-preview__btn-icon--ok"
          aria-hidden="true"
        />
        <Copy v-else class="bookmark-preview__btn-icon" :stroke-width="1.9" aria-hidden="true" />
        <span>{{ copiedUrl ? "Copied" : "Copy URL" }}</span>
      </button>
    </div>

    <dl class="bookmark-preview__meta">
      <template v-if="!isNew">
        <div class="bookmark-preview__fact">
          <dt>Created</dt>
          <dd>{{ formatDate(createdAt) }}</dd>
        </div>
        <div class="bookmark-preview__fact">
          <dt>Updated</dt>
          <dd>{{ formatDate(updatedAt) }}</dd>
        </div>
        <div v-if="eventId" class="bookmark-preview__fact">
          <dt>Event</dt>
          <dd class="bookmark-preview__event">
            <code :title="eventId">{{ eventShort }}</code>
            <button type="button" class="bookmark-preview__copy" @click="emit('copy-event')">
              <Check
                v-if="copiedEventId"
                class="bookmark-preview__copy-icon bookmark-preview__copy-icon--ok"
                aria-hidden="true"
              />
              <Copy v-else class="bookmark-preview__copy-icon" :stroke-width="1.9" aria-hidden="true" />
              <span>{{ copiedEventId ? "Copied" : "Copy" }}</span>
            </button>
          </dd>
        </div>
        <div v-if="eventId" class="bookmark-preview__fact">
          <dt>Relay</dt>
          <dd><RelayEventLink :event-id="eventId" /></dd>
        </div>
      </template>
      <div class="bookmark-preview__fact">
        <dt>Storage</dt>
        <dd class="bookmark-preview__ok">
          <ShieldCheck class="bookmark-preview__ok-icon" :stroke-width="1.8" aria-hidden="true" />
          Encrypted
        </dd>
      </div>
    </dl>

    <p v-if="isNew" class="bookmark-preview__hint">
      Your bookmark is encrypted before it leaves this device.
    </p>
  </aside>
</template>

<style scoped>
.bookmark-preview {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.bookmark-preview__fav {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: var(--app-surface-soft);
  overflow: hidden;
}

.bookmark-preview__fav-img {
  width: 24px;
  height: 24px;
  object-fit: contain;
}

.bookmark-preview__fav-icon {
  width: 18px;
  height: 18px;
  color: var(--app-muted-2);
}

.bookmark-preview__title {
  margin: 0;
  font-size: 1rem;
  font-weight: 500;
  line-height: 1.35;
  letter-spacing: -0.01em;
  color: var(--app-text);
  overflow-wrap: anywhere;
}

.bookmark-preview__url {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.55;
  color: var(--app-muted);
  overflow-wrap: anywhere;
}

.bookmark-preview__url--empty {
  font-style: italic;
  color: var(--app-muted-2);
}

.bookmark-preview__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.bookmark-preview__tag {
  padding: 2px 6px;
  border: 1px solid color-mix(in oklab, var(--app-warning) 35%, var(--app-border));
  border-radius: 4px;
  background: var(--app-surface-soft);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  color: var(--app-warning);
}

.bookmark-preview__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.bookmark-preview__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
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
    color var(--app-dur-fast) var(--app-ease-standard);
}

.bookmark-preview__btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.bookmark-preview__btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}

.bookmark-preview__btn-icon {
  width: 12px;
  height: 12px;
}

.bookmark-preview__btn-icon--ok {
  color: var(--app-success);
}

.bookmark-preview__meta {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding-top: 12px;
  border-top: 1px solid var(--app-border);
}

.bookmark-preview__fact {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}

.bookmark-preview__fact dt {
  flex-shrink: 0;
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.bookmark-preview__fact dd {
  min-width: 0;
  margin: 0;
  font-size: 11.5px;
  color: var(--app-text-soft);
  text-align: right;
}

.bookmark-preview__event {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  min-width: 0;
}

.bookmark-preview__event code {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--app-muted);
}

.bookmark-preview__copy {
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

.bookmark-preview__copy-icon {
  width: 9px;
  height: 9px;
}

.bookmark-preview__copy-icon--ok {
  color: var(--app-success);
}

.bookmark-preview__ok {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--app-success);
}

.bookmark-preview__ok-icon {
  width: 12px;
  height: 12px;
}

.bookmark-preview__hint {
  margin: 0;
  padding-top: 10px;
  border-top: 1px solid var(--app-border);
  font-size: 11px;
  line-height: 1.55;
  color: var(--app-muted-2);
}

@media (hover: hover) {
  .bookmark-preview__btn:not(.bookmark-preview__btn--ink):hover:not(:disabled) {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .bookmark-preview__btn--ink:hover:not(:disabled) {
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
  }

  .bookmark-preview__copy:hover {
    color: var(--app-text);
  }
}

@media (pointer: coarse) {
  .bookmark-preview__btn,
  .bookmark-preview__copy {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .bookmark-preview__btn,
  .bookmark-preview__copy {
    transition: none;
  }
}
</style>
