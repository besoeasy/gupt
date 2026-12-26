<script setup>
import { computed } from "vue";
import { Mic } from "@/icons";
import { isMediaMessage } from "@/lib/chatUtils";
import { resolveMessageFormat } from "@/lib/messageFormat";
import ChatMessageBody from "@/components/chatv2/ChatMessageBody.vue";
import ChatAudioPlayer from "@/components/chatv2/ChatAudioPlayer.vue";
import ChatMediaAttachment from "@/components/chatv2/ChatMediaAttachment.vue";
import ChatLocationRow from "@/components/chatv2/ChatLocationRow.vue";

const props = defineProps({
  message: { type: Object, required: true },
  blobUrl: { type: String, default: null },
  isMediaBusy: { type: Boolean, default: false },
  previewUnavailable: { type: Boolean, default: false },
  mediaProgress: { type: Object, default: null },
  hasFailed: { type: Boolean, default: false },
  showMediaDownloadTile: { type: Boolean, default: false },
  showExternalMediaPreview: { type: Boolean, default: false },
});

const emit = defineEmits(["download", "retry", "image-load", "media-error", "open-lightbox"]);

const formatInfo = computed(() => {
  if (props.message?.type !== "text") return null;
  return resolveMessageFormat(props.message);
});

const linkifyText = computed(() => {
  const text = props.message?.text || "";
  const esc = (s) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const URL_RE = /https?:\/\/[^\s<>"']+/gi;
  let result = "";
  let lastIndex = 0;
  let m;
  while ((m = URL_RE.exec(text)) !== null) {
    result += esc(text.slice(lastIndex, m.index));
    const url = esc(m[0]);
    result += `<a href="${url}" target="_blank" rel="noopener noreferrer" class="chat-message-bubble__link">${url}</a>`;
    lastIndex = m.index + m[0].length;
  }
  result += esc(text.slice(lastIndex));
  return result;
});
</script>

<template>
  <template v-if="message.type === 'text'">
    <ChatMessageBody v-if="formatInfo" :nodes="formatInfo.nodes" />
    <p
      v-else
      class="chat-message-bubble__message-text"
      v-html="linkifyText"
    ></p>
    <span v-if="message.editedAt" class="chat-message-bubble__edited">
      · edited</span
    >
  </template>

  <template v-else-if="message.type === 'voice'">
    <ChatAudioPlayer
      v-if="blobUrl"
      variant="voice"
      :src="blobUrl"
      :message="message"
      :duration-ms="Number(message.durationMs || 0)"
      :is-media-busy="isMediaBusy"
      @download="emit('download', message)"
    />

    <div v-else class="chat-message-bubble__voice-fallback">
      <button
        type="button"
        @click="emit('download', message)"
        class="chat-message-bubble__voice-fallback-button"
        :disabled="isMediaBusy"
      >
        <Mic class="chat-message-bubble__mic" :stroke-width="1.8" />
        <span>{{ isMediaBusy ? "Opening…" : "Play voice note" }}</span>
      </button>
    </div>
  </template>

  <template v-else-if="isMediaMessage(message)">
    <ChatMediaAttachment
      :message="message"
      :blob-url="blobUrl"
      :preview-unavailable="previewUnavailable"
      :is-media-busy="isMediaBusy"
      :media-progress="mediaProgress"
      :has-failed="hasFailed"
      :show-media-download-tile="showMediaDownloadTile"
      :show-external-media-preview="showExternalMediaPreview"
      @download="emit('download', message)"
      @retry="emit('retry', message)"
      @image-load="emit('image-load')"
      @media-error="emit('media-error', message)"
      @open-lightbox="emit('open-lightbox')"
    />
  </template>

  <!-- Keyed on the row type rather than on valid coordinates: a location
       message carrying unusable coords still needs to say so. Gating on
       `isLocationMessage` would drop it into the empty fallback and
       render an empty bubble. -->
  <template v-else-if="message.type === 'location'" class="chat-message-bubble__group">
    <ChatLocationRow :message="message" />
  </template>

  <template v-else />

  <TransitionGroup
    v-if="message.reactions?.length"
    tag="div"
    name="reaction-pop"
    class="chat-message-bubble__reactions"
    :class="mine ? 'chat-message-bubble__reactions--mine' : 'chat-message-bubble__reactions--peer'"
  >
    <span
      v-for="r in message.reactions"
      :key="r.emoji"
      class="chat-message-bubble__reaction"
      :title="`${r.count} reaction${r.count > 1 ? 's' : ''}`"
    >
      {{ r.emoji
      }}<span v-if="r.count > 1" class="chat-message-bubble__reaction-count">{{ r.count }}</span>
    </span>
  </TransitionGroup>
</template>

<style scoped>
@media (hover: hover) {
  .chat-message-bubble__voice-fallback-button:hover {
    color: var(--app-text);
  }
}
.chat-message-bubble__reactions {
  position: absolute;
  bottom: -0.625rem;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  border-radius: 6px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border);
  background-color: var(--app-surface-soft);
  padding-inline: 0.5rem;
  padding-block: 0.125rem;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-text);
  box-shadow: none;
}
.chat-message-bubble__reactions--peer {
  right: 0.5rem;
}
.chat-message-bubble__reactions--mine {
  left: 0.5rem;
}

.reaction-pop-enter-active {
  transition:
    opacity 160ms var(--app-ease-standard),
    transform 240ms var(--app-ease-spring);
}

.reaction-pop-leave-active {
  transition:
    opacity 120ms var(--app-ease-in),
    transform 120ms var(--app-ease-in);
}

.reaction-pop-move {
  transition: transform 200ms var(--app-ease-swift);
}

.reaction-pop-enter-from,
.reaction-pop-leave-to {
  opacity: 0;
  transform: scale(0.5) translateY(4px);
}

@media (prefers-reduced-motion: reduce) {
  .reaction-pop-enter-active,
  .reaction-pop-leave-active,
  .reaction-pop-move {
    transition: none;
  }
}

.chat-message-bubble__reaction-count {
  margin-left: 0.125rem;
  font-size: var(--app-text-label);
  color: var(--app-text-soft);
}
.chat-message-bubble__voice-fallback {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  color: var(--app-text-soft);
}
.chat-message-bubble__voice-fallback-button {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  gap: 0.375rem;
  padding-inline: 0.25rem;
  padding-block: 0.25rem;
  font-size: 0.75rem;
  line-height: 1.5;
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-message-bubble__mic {
  height: 0.875rem;
  width: 0.875rem;
  flex-shrink: 0;
}
.chat-message-bubble__message-text {
  max-width: 100%;
  min-width: 0;
  line-height: 1.6;
  overflow-wrap: break-word;
}
.chat-message-bubble__group {
  min-width: 0;
}
.chat-message-bubble__edited {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted);
  -webkit-user-select: none;
  user-select: none;
}
.chat-message-bubble__reaction {
  font-size: 12px;
  line-height: 1;
}
.chat-message-bubble__voice-fallback-button:disabled {
  opacity: .5;
}
[data-theme="light"] .chat-message-bubble__reactions {
  color: var(--app-text-soft);
}
[data-theme="light"] .chat-message-bubble__voice-fallback {
  color: var(--app-muted);
}
[data-theme="light"] .chat-message-bubble__reaction-count {
  color: var(--app-muted);
}
</style>
