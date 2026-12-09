<script setup>
import { ref, onBeforeUnmount } from "vue";
import { copyToClipboard } from "@/lib/clipboard.js";

defineProps({
  totalParts: { type: Number, default: 1 },
  loadedParts: { type: Number, default: 0 },
  missingCount: { type: Number, default: 0 },
  parts: { type: Array, default: () => [] },
  isMissingParts: { type: Boolean, default: false },
  eventId: { type: String, default: "" },
});

const showInspector = ref(false);
const copiedIndex = ref(-1);
let copyTimer = null;

async function copyHash(hash, index) {
  if (!hash) return;
  await copyToClipboard(hash);
  copiedIndex.value = index;
  if (copyTimer) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copiedIndex.value = -1;
  }, 1800);
}

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer);
});
</script>

<template>
  <div v-if="totalParts > 1" class="downloader__chunks">
    <div class="downloader__chunks-head">
      <span class="downloader__chunks-label">Chunk Health:</span>
      <span class="downloader__chunks-count" :class="missingCount > 0 ? 'downloader__chunks-count--warn' : 'downloader__chunks-count--ok'">
        {{ loadedParts }}/{{ totalParts }} verified
      </span>
    </div>

    <!-- Segmented Bar -->
    <div class="downloader__strip">
      <div
        v-for="(part, idx) in (parts.length ? parts : Array.from({ length: totalParts }, (_, i) => ({ index: i, status: 'pending' })))"
        :key="part.hash || idx"
        class="downloader__chunk"
        :class="[
          part.status === 'done' || part.status === 'available' ? 'downloader__chunk--done' : '',
          part.status === 'downloading' ? 'downloader__chunk--active' : '',
          part.status === 'probing' ? 'downloader__chunk--probe' : '',
          part.status === 'missing' ? 'downloader__chunk--missing' : '',
          part.status === 'pending' || !part.status ? 'downloader__chunk--pending' : '',
        ]"
        :title="`Chunk #${idx + 1}: ${part.status || 'pending'}`"
        @click="showInspector = !showInspector"
      />
    </div>

    <!-- Missing Parts Warning Banner -->
    <div
      v-if="isMissingParts"
      class="downloader__warn"
    >
      <svg class="downloader__warn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
      <div class="downloader__warn-body">
        <p class="downloader__warn-title">Sender upload was interrupted</p>
        <p class="downloader__warn-note">
          Only {{ loadedParts }} of {{ totalParts }} pieces exist on the network. The sender closed their app before finishing the upload.
        </p>
      </div>
    </div>

    <!-- Toggle Detailed Inspector -->
    <div class="downloader__tools">
      <button
        type="button"
        @click.stop="showInspector = !showInspector"
        class="downloader__tool"
      >
        <span>{{ showInspector ? "Hide chunk hashes" : "Inspect chunk hashes" }}</span>
        <svg
          class="downloader__tool-icon"
          :class="showInspector ? 'downloader__tool-icon--open' : ''"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      <a
        v-if="eventId"
        :href="`https://rabta.gupt.app/api/v1/events/${eventId}`"
        target="_blank"
        rel="noopener noreferrer"
        class="downloader__link"
      >
        Relay Event ↗
      </a>
    </div>

    <!-- Collapsible Detailed Inspector -->
    <div
      v-if="showInspector && parts.length"
      class="downloader__inspector"
    >
      <div
        v-for="(part, idx) in parts"
        :key="part.hash || idx"
        class="downloader__part"
      >
        <span class="downloader__part-index">#{{ idx + 1 }}</span>
        <span
          class="downloader__part-hash"
          :class="part.status === 'missing' ? 'downloader__part-hash--missing' : 'downloader__part-hash--quiet'"
        >
          {{ part.hash ? `${part.hash.slice(0, 10)}…${part.hash.slice(-8)}` : "Pending" }}
        </span>

        <span
          class="downloader__part-status"
          :class="[
            part.status === 'available' || part.status === 'done' ? 'downloader__part-status--ok' : '',
            part.status === 'missing' ? 'downloader__part-status--missing' : '',
            part.status === 'downloading' ? 'downloader__part-status--active' : '',
            part.status === 'pending' || !part.status ? 'downloader__part-status--quiet' : '',
          ]"
        >
          {{ part.status === 'missing' ? '404 Missing' : (part.status === 'available' || part.status === 'done' ? 'OK' : part.status) }}
        </span>

        <button
          v-if="part.hash"
          type="button"
          @click.stop="copyHash(part.hash, idx)"
          class="downloader__copy"
          :title="`Copy hash of chunk #${idx + 1}`"
        >
          <svg v-if="copiedIndex === idx" class="downloader__copy-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <svg v-else class="downloader__copy-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ---- Chunks ---- */
.downloader__chunks {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 10px;
  border-top: 1px solid var(--app-border);
}
.downloader__chunks-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.downloader__chunks-label {
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.downloader__chunks-count {
  font-family: var(--font-mono);
  font-size: 8px;
  font-variant-numeric: tabular-nums;
}
.downloader__chunks-count--ok {
  color: var(--app-success);
}
.downloader__chunks-count--warn {
  color: var(--app-warning);
}
.downloader__strip {
  display: flex;
  gap: 2px;
}
.downloader__chunk {
  flex: 1;
  height: 14px;
  border: 1px solid var(--app-border);
  border-radius: 2px;
  background: transparent;
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard);
}
.downloader__chunk--pending {
  background: var(--app-surface-inset-strong);
}
.downloader__chunk--done {
  border-color: var(--app-text);
  background: var(--app-text);
}
.downloader__chunk--active {
  border-color: var(--app-primary);
  background: color-mix(in oklab, var(--app-primary) 40%, transparent);
  animation: downloader-chunk-pulse 1.2s var(--app-ease-standard) infinite;
}
.downloader__chunk--probe {
  border-color: var(--app-primary);
  animation: downloader-chunk-pulse 1.6s var(--app-ease-standard) infinite;
}
.downloader__chunk--missing {
  border-color: color-mix(in oklab, var(--app-danger) 50%, var(--app-border));
  background: var(--app-danger-soft);
}
/* ---- Warning ---- */
.downloader__warn {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 8px 9px;
  border: 1px solid color-mix(in oklab, var(--app-warning) 30%, var(--app-border));
  border-radius: var(--app-radius-sm);
  background: var(--app-warning-soft);
}
.downloader__warn-icon {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  margin-top: 1px;
  color: var(--app-warning);
}
.downloader__warn-body {
  min-width: 0;
}
.downloader__warn-title {
  margin: 0;
  font-size: 10.5px;
  font-weight: 500;
  color: var(--app-warning);
}
.downloader__warn-note {
  margin: 2px 0 0;
  font-size: 10px;
  line-height: 1.55;
  color: var(--app-muted);
}
/* ---- Tools ---- */
.downloader__tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.downloader__tool {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  cursor: pointer;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}
.downloader__tool-icon {
  width: 10px;
  height: 10px;
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}
.downloader__tool-icon--open {
  transform: rotate(180deg);
}
.downloader__link {
  min-height: 24px;
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-primary);
  text-decoration: none;
}
/* ---- Inspector ---- */
.downloader__inspector {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface);
  overflow: hidden;
  animation: ledger-fade 200ms var(--app-ease-standard) both;
}
.downloader__part {
  display: flex;
  align-items: baseline;
  gap: 7px;
  padding: 5px 8px;
}
.downloader__part + .downloader__part {
  border-top: 1px solid var(--app-border);
}
.downloader__part-index {
  flex-shrink: 0;
  width: 22px;
  font-family: var(--font-mono);
  font-size: 8px;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}
.downloader__part-hash {
  flex: 1;
  min-width: 0;
  font-family: var(--font-mono);
  font-size: 8.5px;
  color: var(--app-text-soft);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.downloader__part-hash--missing {
  color: var(--app-danger);
}
.downloader__part-hash--quiet {
  color: var(--app-muted-2);
}
.downloader__part-status {
  flex-shrink: 0;
  font-family: var(--font-mono);
  font-size: 7.5px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.downloader__part-status--ok {
  color: var(--app-success);
}
.downloader__part-status--missing {
  color: var(--app-danger);
}
.downloader__part-status--active {
  color: var(--app-primary);
}
.downloader__part-status--quiet {
  color: var(--app-muted-2);
}
.downloader__copy {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}
.downloader__copy-icon {
  width: 9px;
  height: 9px;
}
@media (hover: hover) {
  .downloader__chunk:hover {
    border-color: var(--app-border-strong);
  }
  .downloader__tool:hover {
    color: var(--app-text);
  }
  .downloader__link:hover {
    color: var(--app-text);
  }
  .downloader__copy:hover {
    color: var(--app-text);
  }
}
@media (pointer: coarse) {
  .downloader__tool {
    min-height: var(--app-touch-h);
  }
  .downloader__link {
    min-height: var(--app-touch-h);
  }
  .downloader__copy {
    min-height: var(--app-touch-h);
  }
  .downloader__copy {
    min-width: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .downloader__inspector {
    animation: none;
  }
  .downloader__chunk--active {
    animation: none;
  }
  .downloader__chunk--probe {
    animation: none;
  }
  .downloader__chunk {
    transition: none;
  }
  .downloader__tool {
    transition: none;
  }
  .downloader__tool-icon {
    transition: none;
  }
  .downloader__copy {
    transition: none;
  }
}
</style>
