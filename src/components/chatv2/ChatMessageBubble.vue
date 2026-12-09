<script setup>
import { ref, watch, computed, onMounted, onUnmounted } from "vue";
import { isImage, isVideo, getFileLabel, isMediaMessage } from "@/lib/chatUtils";
import { messagePlainText } from "@/lib/messageFormat";
import ChatBubbleContent from "@/components/chatv2/ChatBubbleContent.vue";
import ChatBubbleHoverActions from "@/components/chatv2/ChatBubbleHoverActions.vue";
import ChatBubbleMediaPreview from "@/components/chatv2/ChatBubbleMediaPreview.vue";
import ChatBubbleMeta from "@/components/chatv2/ChatBubbleMeta.vue";
import ChatImageLightbox from "@/components/chatv2/ChatImageLightbox.vue";
import ChatMessageInfoDialog from "@/components/chatv2/ChatMessageInfoDialog.vue";
import MediaDecryptStatus from "@/components/chat/MediaDecryptStatus.vue";
import { copyToClipboard } from "@/lib/clipboard";
import { useChatBubbleGestures } from "@/composables/useChatBubbleGestures";
import { useChatBubbleStatus } from "@/composables/useChatBubbleStatus";
import { avatarUrl } from "@/lib/avatar";
import { MEDIA_PHASE } from "@/lib/mediaDecrypt";

const props = defineProps({
  message: { type: Object, required: true },
  mine: { type: Boolean, default: false },
  blobUrl: { type: String, default: null },
  mediaProgress: { type: Object, default: null },
  hasFailed: { type: Boolean, default: false },
  /** The file is intact but this browser cannot preview it. */
  previewUnavailable: { type: Boolean, default: false },
  showSenderName: { type: Boolean, default: false },
  senderName: { type: String, default: "" },
  senderAvatar: { type: String, default: "" },
  selfHandle: { type: String, default: "" },
  isConsecutive: { type: Boolean, default: false },
});

const emit = defineEmits([
  "download",
  "retry",
  "retry-send",
  "reply",
  "react",
  "edit",
  "image-load",
  "visible",
  "media-visibility",
  "media-error",
  "expired",
]);

function react(emoji) {
  emit("react", { message: props.message, emoji });
}

const {
  bubbleTransform,
  bubbleTransition,
  handleTouchStart,
  handleTouchMove,
  handleTouchEnd,
  clearLongPressTimer,
} = useChatBubbleGestures({
  onLongPress: () => openMessageInfo(),
  onSwipeReply: () => emit("reply", props.message),
});
function openMessageInfo() {
  showMessageInfo.value = true;
}

function closeMessageInfo() {
  showMessageInfo.value = false;
}

// The info sheet is the only action surface on touch, so editing starts here
// as well as from the hover bar.
function editFromInfo() {
  closeMessageInfo();
  emit("edit", props.message);
}


const showMessageInfo = ref(false);
const hoverCopied = ref(false);

const copyableMessageText = computed(() => {
  if (props.message?.type !== "text") return "";
  return messagePlainText(props.message, { includeUrls: true, compact: false }).trim();
});


const {
  isGroupMessage,
  eventId,
  sendAttempts,
  sendError,
  nextRetryLabel,
  readByNames,
  unreadByNames,
  unknownByNames,
  hasFullRead,
  hasPartialRead,
  seenTickTitle,
  seenByCaption,
  statusLabel,
  statusColorClass,
  fullTimestamp,
} = useChatBubbleStatus({
  message: () => props.message,
  mine: () => props.mine,
});

async function copyMessageTextFromHover() {
  const text = copyableMessageText.value;
  if (!text) return;
  try {
    await copyToClipboard(text);
    hoverCopied.value = true;
    setTimeout(() => (hoverCopied.value = false), 1500);
  } catch {}
}

const isMentioned = computed(() => {
  if (!props.selfHandle || props.mine || props.message?.type !== "text") return false;
  const text = props.message.text || "";
  return new RegExp(`@${props.selfHandle}(?:\\s|$|[^\\w])`, "i").test(text);
});

const mentionPulseActive = ref(false);
onMounted(() => {
  if (isMentioned.value) {
    mentionPulseActive.value = true;
    setTimeout(() => {
      mentionPulseActive.value = false;
    }, 3000);
  }
});

const isMediaBusy = computed(() => {
  if (props.blobUrl) return false;
  const phase = props.mediaProgress?.phase;
  const isRetrying = phase === MEDIA_PHASE.FAILED && Boolean(props.mediaProgress?.retry);
  return (
    phase === MEDIA_PHASE.FETCH ||
    phase === MEDIA_PHASE.DECRYPT ||
    phase === MEDIA_PHASE.QUEUED ||
    isRetrying
  );
});

const hasMediaAttachment = computed(() => {
  const type = props.message?.type;
  if (type === "voice") return true;
  if (type === "text") return false;
  return Boolean(props.message?.media);
});

const showDecryptStatus = computed(() => {
  if (!hasMediaAttachment.value || props.blobUrl) return false;
  if (props.hasFailed || isMediaBusy.value) return true;
  const phase = props.mediaProgress?.phase;
  if (!phase || phase === MEDIA_PHASE.IDLE) return false;
  return phase !== MEDIA_PHASE.DONE && phase !== MEDIA_PHASE.CACHED;
});

// Viewport-aware media preloader: only preloads when the bubble comes within 500px of viewport
const rootEl = ref(null);
let mediaObserver = null;
// Second, long-lived observer: tells the media layer whether this attachment is
// on screen, so a failed one can be retried while it is in front of the reader.
let visibilityObserver = null;

function setupVisibilityObserver() {
  if (typeof IntersectionObserver === "undefined") return;
  if (!hasMediaAttachment.value || visibilityObserver) return;
  visibilityObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      if (!entry) return;
      emit("media-visibility", { message: props.message, visible: entry.isIntersecting });
    },
    { threshold: 0 },
  );
  if (rootEl.value) visibilityObserver.observe(rootEl.value);
}

function setupMediaObserver() {
  if (typeof IntersectionObserver === "undefined") {
    if (hasMediaAttachment.value && !props.blobUrl) {
      emit("visible", props.message);
    }
    return;
  }

  if (!hasMediaAttachment.value || props.blobUrl) return;

  if (mediaObserver) {
    mediaObserver.disconnect();
    mediaObserver = null;
  }

  mediaObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      if (entry && entry.isIntersecting) {
        emit("visible", props.message);
        if (mediaObserver) {
          mediaObserver.disconnect();
          mediaObserver = null;
        }
      }
    },
    {
      rootMargin: "500px", // Preload attachments when within 500px of screen
    },
  );

  if (rootEl.value) {
    mediaObserver.observe(rootEl.value);
  }
}

onMounted(() => {
  setupMediaObserver();
  setupVisibilityObserver();
});

watch(
  () => props.blobUrl,
  (loaded) => {
    if (loaded && mediaObserver) {
      mediaObserver.disconnect();
      mediaObserver = null;
    }
  },
);

watch(
  () => hasMediaAttachment.value,
  (hasMedia) => {
    if (hasMedia && !props.blobUrl && !mediaObserver && rootEl.value) {
      setupMediaObserver();
    }
    if (hasMedia) setupVisibilityObserver();
  },
);

onUnmounted(() => {
  if (mediaObserver) {
    mediaObserver.disconnect();
    mediaObserver = null;
  }
  if (visibilityObserver) {
    visibilityObserver.disconnect();
    visibilityObserver = null;
    // Stop auto-retrying an attachment that is no longer rendered.
    if (hasMediaAttachment.value) {
      emit("media-visibility", { message: props.message, visible: false });
    }
  }
  clearLongPressTimer();
});

const lightboxOpen = ref(false);

const avatarError = ref(false);
watch(
  () => props.senderAvatar,
  () => {
    avatarError.value = false;
  },
);
function onAvatarError() {
  avatarError.value = true;
}
const avatarDisplaySrc = computed(() => avatarUrl(props.message?.sender || ""));

const mediaMime = computed(() => props.message?.media?.mime || "application/octet-stream");

const showExternalMediaPreview = computed(
  () =>
    isMediaMessage(props.message) &&
    Boolean(props.blobUrl) &&
    !props.previewUnavailable &&
    (isImage(mediaMime.value) || isVideo(mediaMime.value)),
);

// An intact picture the browser cannot decode: keep the file reachable through
// Download instead of leaving a broken frame (or no frame at all) on screen.
const showMediaDownloadTile = computed(
  () =>
    !showExternalMediaPreview.value &&
    props.previewUnavailable &&
    Boolean(props.blobUrl) &&
    (isImage(mediaMime.value) || isVideo(mediaMime.value)),
);

const isMediaMsg = computed(() => isMediaMessage(props.message));

const useInlineChrome = computed(() => isMediaMsg.value || props.message?.type === "voice");

const fileExtension = computed(() => {
  const name = String(getFileLabel(props.message) || "");
  const fromName = name.match(/\.([a-z0-9]+)$/i);
  if (fromName) return fromName[1].toLowerCase();
  const subtype = String(mediaMime.value).split("/")[1] || "";
  return subtype && subtype !== "octet-stream" ? subtype : "";
});

const fileBaseName = computed(() => {
  const name = String(getFileLabel(props.message) || "Attachment");
  if (!fileExtension.value) return name;
  const stripped = name.replace(new RegExp(`\\.${fileExtension.value}$`, "i"), "");
  return stripped || name;
});


</script>

<template>
  <div
    ref="rootEl"
    class="chat-message-bubble"
    :class="[mine ? 'chat-message-bubble--mine' : 'chat-message-bubble--peer', isConsecutive ? 'chat-message-bubble--consecutive' : 'chat-message-bubble--first']"
    :style="{ transform: bubbleTransform, transition: bubbleTransition }"
    @touchstart.passive="handleTouchStart"
    @touchmove="handleTouchMove"
    @touchend.passive="handleTouchEnd"
  >
    <!-- Peer avatar: only on first message of a group -->
    <img
      v-if="!mine && senderAvatar && !isConsecutive"
      :src="avatarDisplaySrc"
      class="chat-message-bubble__image"
      alt=""
      :title="senderName"
      loading="lazy"
      referrerpolicy="no-referrer"
      @error="onAvatarError"
    />
    <div v-else-if="!mine && isConsecutive" class="chat-message-bubble__avatar-spacer" />

    <div
      class="chat-message-bubble__body"
      :class="mine ? 'chat-message-bubble__body--mine' : 'chat-message-bubble__body--peer'"
    >
      <ChatBubbleHoverActions
        :mine="mine"
        :message="message"
        :is-group-message="isGroupMessage"
        :copyable-message-text="copyableMessageText"
        :hover-copied="hoverCopied"
        @react="react"
        @edit="(m) => emit('edit', m)"
        @reply="(m) => emit('reply', m)"
        @copy="copyMessageTextFromHover"
        @info="openMessageInfo"
      />

      <ChatBubbleMediaPreview
        :message="message"
        :blob-url="blobUrl"
        :media-mime="mediaMime"
        :show-external-media-preview="showExternalMediaPreview"
        :show-media-download-tile="showMediaDownloadTile"
        @download="(m) => emit('download', m)"
        @image-load="emit('image-load')"
        @media-error="(m) => emit('media-error', m)"
        @expired="(m) => emit('expired', m)"
        @open-lightbox="lightboxOpen = true"
      />

      <!-- Bubble (Geist sharp card style) -->
      <div
        class="chat-message-bubble__bubble"
        :class="
          useInlineChrome
            ? 'chat-message-bubble__bubble--inline'
            : mine
              ? 'chat-message-bubble__bubble--mine'
              : isMentioned
                ? `chat-message-bubble__bubble--mentioned${mentionPulseActive ? ' chat-message-bubble__bubble--pulse' : ''}`
                : 'chat-message-bubble__bubble--peer'
        "
        @contextmenu.prevent="openMessageInfo"
      >
        <!-- Replied-to Snippet -->
        <div
          v-if="message.replyTo"
          class="chat-message-bubble__reply-snippet"
          :class="useInlineChrome ? 'chat-message-bubble__reply-snippet--inline' : ''"
        >
          <p class="chat-message-bubble__text-replied-to">
            Replied to message
          </p>
          <p class="chat-message-bubble__reply-excerpt">
            {{ message.replyExcerpt || "Audio/Media" }}
          </p>
        </div>

        <!-- Sender name (groups) -->
        <p
          v-if="showSenderName && !mine"
          class="chat-message-bubble__sender-name"
        >
          {{ senderName }}
        </p>

        <ChatBubbleContent
          :message="message"
          :blob-url="blobUrl"
          :is-media-busy="isMediaBusy"
          :preview-unavailable="previewUnavailable"
          :media-progress="mediaProgress"
          :has-failed="hasFailed"
          :show-media-download-tile="showMediaDownloadTile"
          :show-external-media-preview="showExternalMediaPreview"
          @download="(m) => emit('download', m)"
          @retry="(m) => emit('retry', m)"
          @image-load="emit('image-load')"
          @media-error="(m) => emit('media-error', m)"
          @open-lightbox="lightboxOpen = true"
        />
      </div>

      <MediaDecryptStatus
        v-if="showDecryptStatus"
        :progress="mediaProgress"
        :event-id="eventId"
        :file-name="fileBaseName || message.text || ''"
        :file-size="message.media?.size || 0"
        :retryable="true"
        compact
        class="chat-message-bubble__media-decrypt-status"
        @retry="emit('retry', message)"
        @download="emit('download', message)"
      />

      <ChatBubbleMeta
        :mine="mine"
        :message="message"
        :has-full-read="hasFullRead"
        :has-partial-read="hasPartialRead"
        :seen-tick-title="seenTickTitle"
        :seen-by-caption="seenByCaption"
        :is-group-message="isGroupMessage"
        :show-external-media-preview="showExternalMediaPreview"
        @expired="(m) => emit('expired', m)"
      />
    </div>
  </div>

  <!-- Message Info (extracted child component) -->
  <ChatMessageInfoDialog
    :open="showMessageInfo"
    :message="message"
    :mine="mine"
    :event-id="eventId"
    :is-group-message="isGroupMessage"
    :copyable-message-text="copyableMessageText"
    :status-label="statusLabel"
    :status-color-class="statusColorClass"
    :send-error="sendError"
    :next-retry-label="nextRetryLabel"
    :send-attempts="sendAttempts"
    :read-by-names="readByNames"
    :unread-by-names="unreadByNames"
    :unknown-by-names="unknownByNames"
    :full-timestamp="fullTimestamp"
    @close="closeMessageInfo"
    @react="react"
    @retry-send="emit('retry-send', message)"
    @edit="editFromInfo"
  />

  <!-- Lightbox (extracted child component) -->
  <ChatImageLightbox
    :open="lightboxOpen"
    :src="blobUrl"
    :message="message"
    @close="lightboxOpen = false"
    @download="emit('download', message)"
  />
</template>

<style scoped>
@media (hover: hover) {
  .chat-message-bubble__actions:is(:where(.chat-message-bubble):hover *) {
    opacity: 1;
  }
  .chat-message-bubble__meta--hidden:is(:where(.chat-message-bubble):hover *) {
    opacity: 1;
  }
  .chat-message-bubble__image:hover {
    opacity: 1;
  }
}
@media (min-width: 40rem) {
  .chat-message-bubble__body {
    max-width: 72%;
  }
}
@media (min-width: 64rem) {
  .chat-message-bubble__body {
    max-width: 64%;
  }
}
@media (min-width: 80rem) {
  .chat-message-bubble__body {
    max-width: 58%;
  }
}
:deep(.chat-message-bubble__link) {
  text-decoration-line: underline;
  text-underline-offset: 2px;
  opacity: 0.9;
  overflow-wrap: break-word;
  word-break: break-all;
}
:deep(.chat-message-bubble__link:hover) {
  opacity: 1;
}
.chat-message-bubble__body {
  position: relative;
  display: flex;
  width: 100%;
  max-width: calc(100% - 2.75rem);
  min-width: 0;
  flex-direction: column;
}
.chat-message-bubble__bubble {
  position: relative;
  max-width: 100%;
  min-width: 0;
  font-size: 13px;
  line-height: 1.55;
  overflow-wrap: break-word;
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .15s;
}
.chat-message-bubble--consecutive {
  margin-top: 0.25rem;
}
.chat-message-bubble__image {
  margin-top: 0.25rem;
  height: 2rem;
  width: 2rem;
  flex-shrink: 0;
  cursor: pointer;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  object-fit: cover;
  opacity: .95;
  transition-property: opacity;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .15s;
}
.chat-message-bubble__media-decrypt-status {
  margin-top: 0.375rem;
  width: 100%;
  max-width: 24rem;
}
.chat-message-bubble--first {
  margin-top: 0.75rem;
}
.chat-message-bubble__text-replied-to {
  margin-bottom: 0.125rem;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.05em;
  color: var(--app-text-soft);
  text-transform: uppercase;
}
.chat-message-bubble__sender-name {
  margin-bottom: 0.25rem;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.05em;
  color: var(--app-muted);
  text-transform: uppercase;
}
.chat-message-bubble__reply-snippet {
  margin-bottom: 0.5rem;
  border-radius: var(--app-radius-md);
  border-left-style: solid;
  border-left-width: 2px;
  border-color: var(--app-muted);
  background-color: var(--app-surface-inset);
  padding-inline: 0.625rem;
  padding-block: 0.25rem;
  font-size: 0.75rem;
  line-height: 1.5;
}
.chat-message-bubble {
  display: flex;
  max-width: 100%;
  min-width: 0;
  gap: 0.625rem;
}
.chat-message-bubble__avatar-spacer {
  width: 2rem;
  flex-shrink: 0;
}
.chat-message-bubble__reply-excerpt {
  max-width: 12.5rem;
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  color: var(--app-text-soft);
}
.chat-message-bubble__bubble--pulse {
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}
.chat-message-bubble--peer {
  flex-direction: row;
}
.chat-message-bubble--mine {
  flex-direction: row-reverse;
}
.chat-message-bubble__body--mine {
  align-items: flex-end;
}
.chat-message-bubble__body--peer {
  align-items: flex-start;
}
.chat-message-bubble__bubble--mine {
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  padding-inline: 0.875rem;
  padding-block: 0.625rem;
  color: var(--app-text);
  box-shadow: none;
  border-color: color-mix(in srgb, var(--app-primary) 24%, var(--app-border));
  background-color: color-mix(in srgb, var(--app-primary) 9%, var(--app-surface));
}
.chat-message-bubble__bubble--mentioned {
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  background-color: var(--app-warning-soft);
  padding-inline: 0.875rem;
  padding-block: 0.625rem;
  color: var(--app-text);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
  border-color: color-mix(in oklab,var(--app-warning) 40%,transparent);
}
.chat-message-bubble__bubble--peer {
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border);
  background-color: var(--app-surface);
  padding-inline: 0.875rem;
  padding-block: 0.625rem;
  color: var(--app-text);
  box-shadow: none;
}
.chat-message-bubble__bubble--inline {
  padding-inline: 0.25rem;
  padding-block: 0.125rem;
  color: var(--app-text);
}
.chat-message-bubble__success {
  color: var(--app-success);
}
.chat-message-bubble__danger {
  color: var(--app-danger);
}
.chat-message-bubble__info {
  color: var(--app-info);
}
.chat-message-bubble__variant-5 {
  color: var(--app-text-soft);
}
.chat-message-bubble__reply-snippet--inline {
  color: var(--app-text-soft);
}
.chat-message-bubble__muted {
  color: var(--app-text-soft);
}
[data-theme="light"] .chat-message-bubble__reply-snippet--inline {
  color: var(--app-muted);
}
[data-theme="light"] .chat-message-bubble__text-replied-to {
  color: var(--app-muted);
}
[data-theme="light"] .chat-message-bubble__muted {
  color: var(--app-muted);
}
@media (prefers-reduced-motion: reduce) {
  .chat-message-bubble {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
  .chat-message-bubble * {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
  .chat-message-bubble::before {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
  .chat-message-bubble::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}
</style>
