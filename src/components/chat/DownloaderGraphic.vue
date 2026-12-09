<script setup>
import { computed } from "vue";
import DownloaderChunks from "@/components/chat/DownloaderChunks.vue";
import DownloaderHead from "@/components/chat/DownloaderHead.vue";
import DownloaderStage from "@/components/chat/DownloaderStage.vue";
import { formatBytes } from "@/lib/chatUtils.js";
import { DOWNLOAD_PHASE } from "@/lib/downloader.js";

const props = defineProps({
  progress: {
    type: Object,
    default: () => ({}),
  },
  fileName: {
    type: String,
    default: "",
  },
  fileSize: {
    type: Number,
    default: 0,
  },
  fileMime: {
    type: String,
    default: "",
  },
  compact: {
    type: Boolean,
    default: false,
  },
  canRetry: {
    type: Boolean,
    default: true,
  },
  canDownload: {
    type: Boolean,
    default: true,
  },
  eventId: {
    type: String,
    default: "",
  },
});

const emit = defineEmits(["download", "retry", "save"]);

const phase = computed(() => props.progress?.phase || DOWNLOAD_PHASE.IDLE);
const percent = computed(() => {
  const p = Number(props.progress?.percent || 0);
  return Math.min(100, Math.max(0, Math.round(p)));
});

const parts = computed(() => {
  if (Array.isArray(props.progress?.parts) && props.progress.parts.length) {
    return props.progress.parts;
  }
  return [];
});

const totalParts = computed(() => props.progress?.partsTotal || parts.value.length || 1);
const loadedParts = computed(() => props.progress?.partsLoaded || parts.value.filter((p) => p.status === "done" || p.status === "available").length || 0);
const missingCount = computed(() => props.progress?.missingCount || parts.value.filter((p) => p.status === "missing").length || 0);

const isMissingParts = computed(() => phase.value === DOWNLOAD_PHASE.MISSING_PARTS || missingCount.value > 0);
const isProbing = computed(() => phase.value === DOWNLOAD_PHASE.PROBING);
const isDownloading = computed(() => phase.value === DOWNLOAD_PHASE.DOWNLOADING || phase.value === DOWNLOAD_PHASE.QUEUED);
const isDecrypting = computed(() => phase.value === DOWNLOAD_PHASE.DECRYPTING);
const isReady = computed(() => phase.value === DOWNLOAD_PHASE.READY || phase.value === DOWNLOAD_PHASE.CACHED);
const isFailed = computed(() => phase.value === DOWNLOAD_PHASE.FAILED);
const isBusy = computed(() => isProbing.value || isDownloading.value || isDecrypting.value);

// Circular SVG Progress Math (Radius 42, Circumference = 2 * PI * 42 ~= 263.89)
const CIRCUMFERENCE = 263.89;
const strokeDashoffset = computed(() => {
  return CIRCUMFERENCE - (percent.value / 100) * CIRCUMFERENCE;
});


const statusTitle = computed(() => {
  if (isMissingParts.value) return "Incomplete Upload";
  if (isProbing.value) return "Scanning Relays";
  if (isDownloading.value) return "Downloading";
  if (isDecrypting.value) return "Decrypting";
  if (isReady.value) return "Ready to Open";
  if (isFailed.value) return "Download Failed";
  return "Encrypted File";
});

const statusSubtitle = computed(() => {
  if (isMissingParts.value) {
    return `${loadedParts.value} of ${totalParts.value} chunks available · ${missingCount.value} missing on relay`;
  }
  if (isProbing.value) {
    return `Verifying ${totalParts.value} chunk${totalParts.value > 1 ? "s" : ""} on relay cluster…`;
  }
  if (isDownloading.value) {
    const loaded = props.progress?.loadedBytes || 0;
    const total = props.progress?.totalBytes || props.fileSize || 0;
    if (loaded > 0 && total > 0) {
      return `${formatBytes(loaded)} / ${formatBytes(total)} (${percent.value}%)`;
    }
    return `${loadedParts.value}/${totalParts.value} parts (${percent.value}%)`;
  }
  if (isDecrypting.value) {
    return "Decrypting AES-GCM container…";
  }
  if (isReady.value) {
    return props.fileSize ? formatBytes(props.fileSize) : "Downloaded & verified";
  }
  if (isFailed.value) {
    return props.progress?.error || "Could not retrieve from relays";
  }
  return props.fileSize ? formatBytes(props.fileSize) : `${totalParts.value} chunk${totalParts.value > 1 ? "s" : ""}`;
});
</script>

<template>
  <div
    class="downloader"
    :class="{ 'downloader--compact': compact }"
  >
    <DownloaderHead
      :file-name="fileName"
      :status-title="statusTitle"
      :status-subtitle="statusSubtitle"
      :is-missing-parts="isMissingParts"
      :is-ready="isReady"
      :is-failed="isFailed"
      :is-busy="isBusy"
      @save="emit('save')"
      @retry="emit('retry')"
      @download="emit('download')"
    />

    <DownloaderStage
      :is-busy="isBusy"
      :is-ready="isReady"
      :is-missing-parts="isMissingParts"
      :is-probing="isProbing"
      :is-downloading="isDownloading"
      :is-decrypting="isDecrypting"
      :percent="percent"
      :stroke-dashoffset="strokeDashoffset"
    />

    <DownloaderChunks
      :total-parts="totalParts"
      :loaded-parts="loadedParts"
      :missing-count="missingCount"
      :parts="parts"
      :is-missing-parts="isMissingParts"
      :event-id="eventId"
    />
  </div>
</template>

<style scoped>
/* Ledger pass: a download is a small instrument panel, not a poster. */
.downloader {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-soft);
  color: var(--app-text);
  animation: ledger-fade 240ms var(--app-ease-standard) both;
}
.downloader--compact {
  max-width: 320px;
}
@keyframes downloader-chunk-pulse {
  0% {
    opacity: 1;
  }
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}
@media (prefers-reduced-motion: reduce) {
  .downloader {
    animation: none;
  }
}
</style>
