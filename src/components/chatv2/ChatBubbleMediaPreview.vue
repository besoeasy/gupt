<script setup>
import { Download, ImageOff } from "@/icons";
import { formatBytes, getFileLabel, isImage, isVideo } from "@/lib/chatUtils";
import MessageExpiryCountdown from "@/components/chatv2/MessageExpiryCountdown.vue";

defineProps({
  message: { type: Object, required: true },
  blobUrl: { type: String, default: null },
  mediaMime: { type: String, default: "application/octet-stream" },
  showExternalMediaPreview: { type: Boolean, default: false },
  showMediaDownloadTile: { type: Boolean, default: false },
});

const emit = defineEmits(["download", "image-load", "media-error", "expired", "open-lightbox"]);
</script>

<template>
  <div
    v-if="showMediaDownloadTile"
    class="chat-message-bubble__file-tile"
  >
    <span
      class="chat-message-bubble__file-tile-icon"
      aria-hidden="true"
    >
      <ImageOff class="chat-message-bubble__image-off" :stroke-width="1.8" />
    </span>
    <div class="chat-message-bubble__file-tile-text">
      <p class="chat-message-bubble__file-name">
        {{ getFileLabel(message) }}
      </p>
      <p class="chat-message-bubble__text-preview-unavailable">
        Preview unavailable<span v-if="message.media?.size">
          · {{ formatBytes(message.media.size) }}</span
        >
      </p>
    </div>
    <button
      type="button"
      class="chat-message-bubble__button-download-file"
      title="Download file"
      aria-label="Download file"
      @click="emit('download', message)"
    >
      <Download class="chat-message-bubble__download" :stroke-width="1.8" aria-hidden="true" />
    </button>
  </div>

  <!-- Media preview outside the colored bubble -->
  <div
    v-if="showExternalMediaPreview"
    class="chat-message-bubble__media"
  >
    <img
      v-if="isImage(mediaMime)"
      :src="blobUrl"
      :alt="getFileLabel(message)"
      class="chat-message-bubble__image-2"
      @click="emit('open-lightbox')"
      @load="emit('image-load')"
      @error="emit('media-error', message)"
    />
    <video
      v-else
      :src="blobUrl"
      controls
      class="chat-message-bubble__video"
      @error="emit('media-error', message)"
    />

    <!-- A picture carries its deadline on the picture, where it is seen. -->
    <MessageExpiryCountdown
      framed
      class="chat-message-bubble__message-expiry-countdown"
      :expires-at="Number(message.expiresAt || 0)"
      :started-at="Number(message.ts || 0)"
      @expired="emit('expired', message)"
    />
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .chat-message-bubble__file-tile-icon:is(:where(.chat-message-bubble__file-tile):hover *) {
    color: var(--app-text);
  }
  .chat-message-bubble__file-tile:hover {
    border-color: var(--app-border-strong);
    background-color: color-mix(in oklab,var(--app-surface) 70%,transparent);
  }
  .chat-message-bubble__button-download-file:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
}
.chat-message-bubble__message-expiry-countdown {
  pointer-events: none;
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  z-index: 10;
}
.chat-message-bubble__media {
  position: relative;
  margin-bottom: 0.375rem;
  max-width: 100%;
  overflow: hidden;
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: color-mix(in oklab,var(--app-bg) 40%,transparent);
}
.chat-message-bubble__file-tile {
  margin-bottom: 0.375rem;
  display: flex;
  width: 100%;
  max-width: 24rem;
  align-items: center;
  gap: 0.625rem;
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  padding: 0.625rem;
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .15s;
  background-color: color-mix(in oklab,var(--app-bg-soft) 70%,transparent);
}
.chat-message-bubble__image-2 {
  display: block;
  max-height: 18rem;
  width: 100%;
  max-width: 100%;
  cursor: zoom-in;
  object-fit: contain;
}
.chat-message-bubble__file-tile-icon {
  display: flex;
  height: 2.25rem;
  width: 2.25rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
  background-color: color-mix(in oklab,var(--app-surface) 80%,transparent);
}
.chat-message-bubble__button-download-file {
  display: inline-flex;
  min-height: 44px;
  min-width: 44px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface);
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .15s;
}
.chat-message-bubble__image-off {
  height: 1rem;
  width: 1rem;
}
.chat-message-bubble__download {
  height: 1rem;
  width: 1rem;
}
.chat-message-bubble__video {
  max-height: 18rem;
  width: 100%;
  max-width: 100%;
  background-color: color-mix(in oklab,var(--app-bg) 40%,transparent);
}
.chat-message-bubble__file-tile-text {
  min-width: 0;
  flex: 1;
}
.chat-message-bubble__file-name {
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  font-size: 12px;
  line-height: 1.25;
  color: var(--app-text);
}
.chat-message-bubble__text-preview-unavailable {
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.25;
  color: var(--app-muted);
}
.chat-message-bubble__button-download-file:active {
  scale: 95% 95%;
}
[data-theme="light"] .chat-message-bubble__file-tile-icon {
  color: var(--app-muted);
}
</style>
