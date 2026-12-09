<script setup>
import { ref, computed, watch, nextTick } from "vue";
import { isComposingKeydown } from "@/lib/composeInput";
import {
  CHAT_TIMER_DEFAULT_SEC,
  chatTimerLabel,
} from "@/lib/chatTimer";
import { useComposeBarMenus } from "@/composables/useComposeBarMenus";
import { useComposeBarMentions } from "@/composables/useComposeBarMentions";
import { useComposeBarFiles } from "@/composables/useComposeBarFiles";
import { useComposeBarFormat } from "@/composables/useComposeBarFormat";
import ChatComposeReplyBanner from "@/components/chatv2/ChatComposeReplyBanner.vue";
import ChatComposeMentionMenu from "@/components/chatv2/ChatComposeMentionMenu.vue";
import ChatComposeUploadStatus from "@/components/chatv2/ChatComposeUploadStatus.vue";
import ChatComposeRecordingBar from "@/components/chatv2/ChatComposeRecordingBar.vue";
import ChatComposeLocationDraft from "@/components/chatv2/ChatComposeLocationDraft.vue";
import ChatComposeInputCard from "@/components/chatv2/ChatComposeInputCard.vue";

const props = defineProps({
  templateMode: { type: String, default: "auto" },
  disabled: { type: Boolean, default: false },
  isRecording: { type: Boolean, default: false },
  recordingSeconds: { type: Number, default: 0 },
  audioLevels: { type: Array, default: () => [] },
  uploadStatus: { type: Object, default: null },
  mentionableUsers: { type: Array, default: () => [] },
  replyingTo: { type: Object, default: null },
  locationDraft: { type: Object, default: null },
  /** Show the per-conversation message timer picker (private DMs only). */
  showTimer: { type: Boolean, default: false },
  timerSec: { type: Number, default: CHAT_TIMER_DEFAULT_SEC },
});

const emit = defineEmits([
  "update:templateMode",
  "update:timer",
  "send",
  "file-selected",
  "toggle-recording",
  "cancel-recording",
  "cancel-reply",
  "cancel-upload",
  "request-location",
  "set-location-precision",
  "send-location",
  "cancel-location",
]);

const textareaRef = ref(null);

const text = defineModel({ type: String, default: "" });

const templateMode = computed({
  get: () => props.templateMode,
  set: (val) => emit("update:templateMode", val),
});

// Popover menus, their triggers and the formatting preview panel. The menu
// element/button refs stay bound from this template; the composable owns the
// open/close state, popover dismissal and the outside-pointer fallback.
const {
  canAnchor,
  formatMenuRef,
  timerMenuRef,
  attachMenuRef,
  formatButtonRef,
  timerButtonRef,
  attachButtonRef,
  showFormatMenu,
  showTimerMenu,
  showAttachMenu,
  showPreview,
  onFormatToggle,
  onTimerToggle,
  onAttachToggle,
  closeFormatMenu,
  closeTimerMenu,
  closeAttachMenu,
  toggleFormatMenu,
  toggleTimerMenu,
  toggleAttachMenu,
  togglePreview,
} = useComposeBarMenus({
  textareaRef,
  isRecording: () => props.isRecording,
});

const {
  showMentions,
  filteredMentions,
  selectedMentionIdx,
  checkMentions,
  insertMention,
  handleMentionKeydown,
} = useComposeBarMentions({
  text,
  textareaRef,
  mentionableUsers: () => props.mentionableUsers,
});

const {
  fileInputRef,
  imageInputRef,
  triggerFileInput,
  triggerImageInput,
  onFileChange,
  onImageChange,
  onPaste,
} = useComposeBarFiles({
  closeAttachMenu,
  onFilesSelected: (files) =>
    emit("file-selected", files.length === 1 ? files[0] : files),
});

const { formatActions, formatHint, modeOptions, applyFormat, previewInfo } =
  useComposeBarFormat({
    text,
    textareaRef,
    templateMode,
    showPreview,
    closeFormatMenu,
    adjustTextareaHeight,
  });

// Element setters for the input card child: functional-ref callbacks that
// assign the parent-owned refs the composables read from.
const els = {
  setFormatMenu: (el) => (formatMenuRef.value = el),
  setTimerMenu: (el) => (timerMenuRef.value = el),
  setAttachMenu: (el) => (attachMenuRef.value = el),
  setFormatButton: (el) => (formatButtonRef.value = el),
  setTimerButton: (el) => (timerButtonRef.value = el),
  setAttachButton: (el) => (attachButtonRef.value = el),
  setTextarea: (el) => (textareaRef.value = el),
  setImageInput: (el) => (imageInputRef.value = el),
  setFileInput: (el) => (fileInputRef.value = el),
};

const timerLabel = computed(() => chatTimerLabel(props.timerSec));
const timerIsDefault = computed(() => props.timerSec === CHAT_TIMER_DEFAULT_SEC);

function selectTimer(sec) {
  closeTimerMenu();
  emit("update:timer", sec);
}

function triggerLocationShare() {
  closeAttachMenu();
  emit("request-location");
}

function adjustTextareaHeight() {
  // Supporting browsers grow the field from its content in CSS; only measure
  // in the ones that ignore field-sizing.
  if (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content")) return;
  const el = textareaRef.value;
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${Math.min(Math.max(el.scrollHeight, 40), 140)}px`;
}

watch(text, () => {
  nextTick(() => adjustTextareaHeight());
  checkMentions();
});

function handleKeydown(e) {
  // Enter that confirms an IME candidate must not send the message.
  if (isComposingKeydown(e)) return;

  if ((e.metaKey || e.ctrlKey) && !e.altKey) {
    const key = e.key.toLowerCase();
    const shortcut =
      key === "b"
        ? "bold"
        : key === "i"
          ? "italic"
          : key === "k"
            ? "link"
            : key === "e"
              ? "code"
              : null;
    if (shortcut) {
      e.preventDefault();
      applyFormat(shortcut);
      return;
    }
  }

  if (handleMentionKeydown(e)) return;

  if (e.key === "Escape") {
    if (showTimerMenu.value) {
      closeTimerMenu();
      return;
    }
    if (showFormatMenu.value) {
      closeFormatMenu();
      return;
    }
    if (showPreview.value) {
      showPreview.value = false;
      return;
    }
  }

  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    handleSend();
  }
}

function handleSend() {
  if (!text.value.trim() || props.disabled) return;
  emit("send");
  showMentions.value = false;
  showPreview.value = false;
  closeFormatMenu();
  closeTimerMenu();
  nextTick(() => adjustTextareaHeight());
}

defineExpose({
  focus: () => textareaRef.value?.focus?.(),
  onPaste,
});
</script>

<template>
  <div class="chat-compose-bar">
    <!-- Replying Banner -->
    <ChatComposeReplyBanner
      v-if="replyingTo"
      :replying-to="replyingTo"
      @cancel-reply="emit('cancel-reply')"
    />

    <!-- Mentions Dropdown -->
    <ChatComposeMentionMenu
      v-if="showMentions && filteredMentions.length"
      :users="filteredMentions"
      :selected-index="selectedMentionIdx"
      @select="insertMention"
    />

    <!-- Upload Status Banner -->
    <ChatComposeUploadStatus
      v-if="uploadStatus"
      :status="uploadStatus"
      @cancel-upload="emit('cancel-upload')"
    />

    <!-- Voice Recording Mode -->
    <ChatComposeRecordingBar
      v-if="isRecording"
      :audio-levels="audioLevels"
      :recording-seconds="recordingSeconds"
      @cancel-recording="emit('cancel-recording')"
      @toggle-recording="emit('toggle-recording')"
    />

    <!-- Location Draft -->
    <ChatComposeLocationDraft
      v-else-if="locationDraft"
      :location-draft="locationDraft"
      @cancel-location="emit('cancel-location')"
      @send-location="emit('send-location')"
      @set-location-precision="(precision) => emit('set-location-precision', precision)"
    />

    <!-- Normal Input Card Container (Geist command-style input) -->
    <ChatComposeInputCard
      v-else
      v-model="text"
      v-model:template-mode="templateMode"
      :disabled="disabled"
      :can-anchor="canAnchor"
      :show-format-menu="showFormatMenu"
      :show-timer-menu="showTimerMenu"
      :show-attach-menu="showAttachMenu"
      :show-preview="showPreview"
      :format-actions="formatActions"
      :mode-options="modeOptions"
      :format-hint="formatHint"
      :preview-info="previewInfo"
      :timer-sec="timerSec"
      :timer-label="timerLabel"
      :timer-is-default="timerIsDefault"
      :show-timer="showTimer"
      :els="els"
      :on-format-toggle="onFormatToggle"
      :on-timer-toggle="onTimerToggle"
      :on-attach-toggle="onAttachToggle"
      :close-format-menu="closeFormatMenu"
      :close-timer-menu="closeTimerMenu"
      :toggle-attach-menu="toggleAttachMenu"
      :toggle-format-menu="toggleFormatMenu"
      :toggle-timer-menu="toggleTimerMenu"
      :toggle-preview="togglePreview"
      :apply-format="applyFormat"
      :trigger-file-input="triggerFileInput"
      :trigger-image-input="triggerImageInput"
      :trigger-location-share="triggerLocationShare"
      :on-file-change="onFileChange"
      :on-image-change="onImageChange"
      :on-paste="onPaste"
      :handle-keydown="handleKeydown"
      :handle-send="handleSend"
      @toggle-recording="emit('toggle-recording')"
      @select-timer="selectTimer"
    />
  </div>
</template>

<style scoped>
@media (min-width: 40rem) {
  .chat-compose-bar {
    padding-inline: 1rem;
  }
}
.chat-compose-bar {
  position: relative;
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  padding: 0.75rem;
}
.chat-compose-bar__enter-from-class {
  translate: 0 -0.25rem;
  opacity: 0;
}
.chat-compose-bar__leave-from-class {
  translate: 0 -0.25rem;
  opacity: 0;
}
.chat-compose-bar__enter-from-class-2 {
  translate: 0 -0.25rem;
  opacity: 0;
}
.chat-compose-bar__leave-from-class-2 {
  translate: 0 -0.25rem;
  opacity: 0;
}
.chat-compose-bar__enter-from-class-3 {
  translate: 0 -0.25rem;
  opacity: 0;
}
.chat-compose-bar__leave-from-class-3 {
  translate: 0 -0.25rem;
  opacity: 0;
}
.chat-compose-bar__enter-active-class {
  transition-property: all;
  transition-duration: .15s;
  transition-timing-function: cubic-bezier(0, 0, 0.2, 1);
}
.chat-compose-bar__leave-active-class {
  transition-property: all;
  transition-duration: .1s;
  transition-timing-function: var(--app-ease-in);
}
.chat-compose-bar__enter-active-class-2 {
  transition-property: all;
  transition-duration: .15s;
  transition-timing-function: cubic-bezier(0, 0, 0.2, 1);
}
.chat-compose-bar__leave-active-class-2 {
  transition-property: all;
  transition-duration: .1s;
  transition-timing-function: var(--app-ease-in);
}
.chat-compose-bar__enter-active-class-3 {
  transition-property: all;
  transition-duration: .15s;
  transition-timing-function: cubic-bezier(0, 0, 0.2, 1);
}
.chat-compose-bar__leave-active-class-3 {
  transition-property: all;
  transition-duration: .1s;
  transition-timing-function: var(--app-ease-in);
}
</style>
