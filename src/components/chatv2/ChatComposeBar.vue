<script setup>
import { ref, computed, watch, nextTick } from "vue";
import {
  Mic,
  Paperclip,
  ImagePlus,
  Plus,
  SendHorizontal,
  X,
  MapPin,
  Type,
  Eye,
  Timer,
} from "@/icons";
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
import ChatComposePreview from "@/components/chatv2/ChatComposePreview.vue";
import ChatTimerPresetGrid from "@/components/chatv2/ChatTimerPresetGrid.vue";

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
    <div
      v-else
      class="chat-compose-bar__input-card"
    >
      <!-- Formatting menu -->
      <div
        ref="formatMenuRef"
        id="compose-format-menu"
        :popover="canAnchor ? 'auto' : undefined"
        v-show="canAnchor || showFormatMenu"
        class="chat-compose-bar__format-menu"
        @toggle="onFormatToggle"
      >
          <div class="chat-compose-bar__format-head">
            <span class="chat-compose-bar__format-title">
              Format
            </span>
            <button
              type="button"
              @click="closeFormatMenu"
              class="chat-compose-bar__button-close-formatting"
              title="Close formatting menu"
              aria-label="Close formatting menu"
            >
              <X class="chat-compose-bar__x-3" :stroke-width="1.8" />
            </button>
          </div>

          <div class="chat-compose-bar__format-actions">
            <button
              v-for="action in formatActions"
              :key="action.id"
              type="button"
              @click="applyFormat(action.id)"
              :title="`${action.label} · ${action.hint}`"
              :aria-label="action.label"
              class="chat-compose-bar__format-action"
            >
              <component :is="action.icon" class="chat-compose-bar__format-icon" :stroke-width="1.8" />
            </button>
          </div>

          <div class="chat-compose-bar__format-rendering">
            <p class="chat-compose-bar__format-rendering-label">
              Rendering
            </p>
            <div
              class="chat-compose-bar__format-modes"
            >
              <button
                v-for="mode in modeOptions"
                :key="mode.id"
                type="button"
                @click="templateMode = mode.id"
                class="chat-compose-bar__render-option"
                :class="
                  templateMode === mode.id
                    ? 'chat-compose-bar__render-option--selected'
                    : 'chat-compose-bar__render-option--muted'
                "
              >
                {{ mode.label }}
              </button>
            </div>
            <p class="chat-compose-bar__format-rendering-hint">
              Auto renders only strong constructs. Formatted forces rendering; Plain sends the text
              untouched.
            </p>
          </div>

          <p
            class="chat-compose-bar__format-hint"
          >
            {{ formatHint }}
          </p>
      </div>

      <!-- Message timer picker (opens from the timer chip in the footer) -->
      <div
        ref="timerMenuRef"
        id="compose-timer-menu"
        :popover="canAnchor ? 'auto' : undefined"
        v-show="canAnchor || showTimerMenu"
        class="chat-compose-bar__timer-menu"
        @toggle="onTimerToggle"
      >
          <div class="chat-compose-bar__timer-head">
            <span class="chat-compose-bar__timer-title">
              Message Timer
            </span>
            <button
              type="button"
              @click="closeTimerMenu"
              class="chat-compose-bar__button-close-message"
              title="Close message timer menu"
              aria-label="Close message timer menu"
            >
              <X class="chat-compose-bar__x-4" :stroke-width="1.8" />
            </button>
          </div>

          <ChatTimerPresetGrid :model-value="timerSec" :columns="4" @select="selectTimer" />

          <p class="chat-compose-bar__timer-hint">
            New messages disappear after the chosen time. Both sides share the latest change.
          </p>
      </div>

      <!-- Formatting preview -->
      <ChatComposePreview
        v-if="showPreview && text.trim()"
        :text="text"
        :template-mode="templateMode"
        :preview-info="previewInfo"
      />

      <!-- Textarea input -->
      <textarea
        ref="textareaRef"
        v-model="text"
        :disabled="disabled"
        rows="1"
        placeholder="Type a message..."
        class="chat-compose-bar__field-type-a"
        @keydown="handleKeydown"
        @paste="onPaste"
      />

      <!-- Action Footer Row -->
      <div class="chat-compose-bar__footer">
        <!-- Left: Attachments (Plus toggle) -->
        <div class="chat-compose-bar__footer-actions">
          <button
            type="button"
            @click="toggleAttachMenu"
            ref="attachButtonRef"
            :disabled="disabled"
            :class="
              showAttachMenu
                ? 'chat-compose-bar__button-attach-image--selected'
                : 'chat-compose-bar__button-attach-image--muted'
            "
            class="chat-compose-bar__button-attach-image"
            title="Attach image or file"
            aria-label="Attach image or file"
            :popovertarget="canAnchor ? 'compose-attach-menu' : undefined"
            :aria-expanded="showAttachMenu"
          >
            <Plus class="chat-compose-bar__plus" :stroke-width="1.8" />
          </button>

          <div
            ref="attachMenuRef"
            id="compose-attach-menu"
            :popover="canAnchor ? 'auto' : undefined"
            v-show="canAnchor || showAttachMenu"
            class="chat-compose-bar__attach-menu"
            @toggle="onAttachToggle"
          >
            <button
              type="button"
              @click="triggerImageInput"
              class="chat-compose-bar__button-send-images"
              title="Send images"
            >
              <ImagePlus class="chat-compose-bar__image-plus" :stroke-width="1.8" />
              Image
            </button>
            <button
              type="button"
              @click="triggerFileInput"
              class="chat-compose-bar__button-attach-files"
              title="Attach files"
            >
              <Paperclip class="chat-compose-bar__paperclip" :stroke-width="1.8" />
              File
            </button>
            <button
              type="button"
              @click="triggerLocationShare"
              class="chat-compose-bar__button-share-your"
              title="Share your location"
            >
              <MapPin class="chat-compose-bar__map-pin-2" :stroke-width="1.8" />
              Location
            </button>
          </div>

          <button
            type="button"
            @click="toggleFormatMenu"
            ref="formatButtonRef"
            :disabled="disabled"
            :class="
              showFormatMenu || templateMode !== 'auto'
                ? 'chat-compose-bar__button-format-message--selected'
                : 'chat-compose-bar__button-format-message--muted'
            "
            class="chat-compose-bar__button-format-message"
            title="Format message"
            aria-label="Format message"
            :popovertarget="canAnchor ? 'compose-format-menu' : undefined"
            :aria-expanded="showFormatMenu"
          >
            <Type class="chat-compose-bar__type" :stroke-width="1.8" />
            <span
              v-if="templateMode !== 'auto'"
              class="chat-compose-bar__format-badge"
            />
          </button>

          <button
            v-if="text.trim()"
            type="button"
            @click="togglePreview"
            :class="
              showPreview
                ? 'chat-compose-bar__button-preview-formatting--selected'
                : 'chat-compose-bar__button-preview-formatting--muted'
            "
            class="chat-compose-bar__button-preview-formatting"
            title="Preview formatting"
            aria-label="Preview formatting"
            :aria-pressed="showPreview"
          >
            <Eye class="chat-compose-bar__eye" :stroke-width="1.8" />
          </button>

          <!-- Message timer: how long messages sent from now on survive -->
          <button
            v-if="showTimer"
            type="button"
            @click="toggleTimerMenu"
            ref="timerButtonRef"
            :disabled="disabled"
            :class="
              showTimerMenu
                ? 'chat-compose-bar__button-message-timer--selected'
                : timerIsDefault
                  ? 'chat-compose-bar__button-message-timer--muted'
                  : 'chat-compose-bar__button-message-timer--success'
            "
            class="chat-compose-bar__button-message-timer"
            title="Message timer"
            aria-label="Message timer"
            :popovertarget="canAnchor ? 'compose-timer-menu' : undefined"
            :aria-expanded="showTimerMenu"
          >
            <Timer class="chat-compose-bar__timer" :stroke-width="1.8" />
            <span>{{ timerLabel }}</span>
          </button>

          <span class="chat-compose-bar__footer-hint">
            ↵ Enter to send
          </span>
        </div>

        <input
          ref="imageInputRef"
          type="file"
          accept="image/*"
          multiple
          class="chat-compose-bar__field-file"
          @change="onImageChange"
        />
        <input ref="fileInputRef" type="file" multiple class="chat-compose-bar__field-file-2" @change="onFileChange" />

        <!-- Right: Voice note or Send button -->
        <div class="chat-compose-bar__footer-send">
          <button
            v-if="!text.trim()"
            type="button"
            @click="emit('toggle-recording')"
            :disabled="disabled"
            class="chat-compose-bar__button-voice-note"
            title="Voice Note"
          >
            <Mic class="chat-compose-bar__mic" :stroke-width="1.8" />
          </button>

          <button
            v-else
            type="button"
            @click="handleSend"
            :disabled="disabled"
            class="chat-compose-bar__button-send-message"
            title="Send Message"
          >
            <span>Send</span>
            <SendHorizontal class="chat-compose-bar__send-horizontal-2" :stroke-width="2.2" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .chat-compose-bar__button-message-timer--success:hover {
    border-color: color-mix(in oklab,var(--app-success) 60%,transparent);
  }
  .chat-compose-bar__format-action:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-compose-bar__button-attach-image--muted:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface);
    color: var(--app-text);
  }
  .chat-compose-bar__button-format-message--muted:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface);
    color: var(--app-text);
  }
  .chat-compose-bar__button-preview-formatting--muted:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface);
    color: var(--app-text);
  }
  .chat-compose-bar__button-message-timer--muted:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface);
    color: var(--app-text);
  }
  .chat-compose-bar__button-voice-note:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-compose-bar__button-send-message:hover {
    background-color: var(--app-text);
  }
  .chat-compose-bar__button-close-formatting:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-compose-bar__button-close-message:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-compose-bar__button-send-images:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-compose-bar__button-attach-files:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-compose-bar__button-share-your:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-compose-bar__render-option--muted:hover {
    color: var(--app-text);
  }
}
@media (min-width: 40rem) {
  .chat-compose-bar__footer-hint {
    display: inline-block;
  }
  .chat-compose-bar {
    padding-inline: 1rem;
  }
}
.chat-compose-bar__format-menu {
  position: absolute;
  bottom: 100%;
  left: 0;
  z-index: 30;
  margin-bottom: 0.5rem;
  width: 19rem;
  max-width: calc(100dvw - 1.5rem);
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-bg-soft);
  padding: 0.5rem;
  box-shadow: var(--app-shadow);
}
.chat-compose-bar__timer-menu {
  position: absolute;
  bottom: 100%;
  left: 0;
  z-index: 30;
  margin-bottom: 0.5rem;
  width: 17rem;
  max-width: calc(100dvw - 2rem);
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-bg-soft);
  padding: 0.5rem;
  box-shadow: var(--app-shadow);
}
.chat-compose-bar__attach-menu {
  position: absolute;
  bottom: 100%;
  left: 0;
  z-index: 30;
  margin-bottom: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-bg-soft);
  padding: 0.25rem;
  box-shadow: var(--app-shadow);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}
/* Popover mode: menus live in the top layer, tethered to their trigger with
   anchor positioning where the browser supports it. Without it they keep the
   absolute placement above. */
.chat-compose-bar__button-attach-image {
  anchor-name: --compose-attach;
}
.chat-compose-bar__button-format-message {
  anchor-name: --compose-format;
}
.chat-compose-bar__button-message-timer {
  anchor-name: --compose-timer;
}
@supports (position-area: block-start) {
  .chat-compose-bar__format-menu {
    position: fixed;
    inset: auto;
    margin: 0 0 0.5rem;
    color: var(--app-text);
    overflow: visible;
    position-area: block-start span-inline-start;
    position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
  }
  .chat-compose-bar__timer-menu {
    position: fixed;
    inset: auto;
    margin: 0 0 0.5rem;
    color: var(--app-text);
    overflow: visible;
    position-area: block-start span-inline-start;
    position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
  }
  .chat-compose-bar__attach-menu {
    position: fixed;
    inset: auto;
    margin: 0 0 0.5rem;
    color: var(--app-text);
    overflow: visible;
    position-area: block-start span-inline-start;
    position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
  }
  .chat-compose-bar__format-menu {
    position-anchor: --compose-format;
  }
  .chat-compose-bar__timer-menu {
    position-anchor: --compose-timer;
  }
  .chat-compose-bar__attach-menu {
    position-anchor: --compose-attach;
  }
}
.chat-compose-bar__format-badge {
  position: absolute;
  top: -0.125rem;
  right: -0.125rem;
  height: 0.375rem;
  width: 0.375rem;
  border-radius: 9999px;
  background-color: var(--app-success);
}
.chat-compose-bar {
  position: relative;
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  padding: 0.75rem;
}
.chat-compose-bar__input-card {
  position: relative;
  display: flex;
  flex-direction: column;
  border-radius: var(--app-radius-md);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border);
  padding: 0.5rem;
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
  transition-property: all;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .15s;
  background-color: var(--app-surface);
}
.chat-compose-bar__footer-actions {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.chat-compose-bar__button-format-message {
  position: relative;
  display: inline-flex;
  height: 28px;
  width: 28px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-sm);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-tint);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__format-rendering-hint {
  margin-top: 0.375rem;
  padding-inline: 0.25rem;
  font-size: 10px;
  line-height: 1.625;
  color: var(--app-muted);
}
.chat-compose-bar__timer-hint {
  margin-top: 0.375rem;
  padding-inline: 0.25rem;
  font-size: 10px;
  line-height: 1.625;
  color: var(--app-muted);
}
.chat-compose-bar__format-rendering {
  margin-top: 0.5rem;
  border-top-style: solid;
  border-top-width: 1px;
  border-color: var(--app-border-quiet);
  padding-top: 0.5rem;
}
.chat-compose-bar__format-hint {
  margin-top: 0.5rem;
  border-top-style: solid;
  border-top-width: 1px;
  border-color: var(--app-border-quiet);
  padding-inline: 0.25rem;
  padding-top: 0.5rem;
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.625;
  overflow-wrap: break-word;
  color: var(--app-muted);
}
.chat-compose-bar__format-rendering-label {
  margin-bottom: 0.25rem;
  padding-inline: 0.25rem;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.05em;
  color: var(--app-muted);
  text-transform: uppercase;
}
.chat-compose-bar__format-head {
  margin-bottom: 0.375rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-inline: 0.25rem;
}
.chat-compose-bar__timer-head {
  margin-bottom: 0.375rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-inline: 0.25rem;
}
.chat-compose-bar__field-type-a {
  box-sizing: border-box;
  /* Grow with the message, capped; the script measures only where this is
     unsupported. Width stays fixed so wrapping never shifts horizontally. */
  field-sizing: content;
  max-height: 140px;
  min-height: 40px;
  width: 100%;
  resize: none;
  background-color: transparent;
  padding-inline: 10px;
  padding-block: 0.25rem;
  font-size: var(--app-text-body);
  line-height: 1.55;
  color: var(--app-text);
}
.chat-compose-bar__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-inline: 0.25rem;
  padding-top: 0.25rem;
}
.chat-compose-bar__footer-send {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}
.chat-compose-bar__format-actions {
  display: grid;
  grid-template-columns: repeat(4,minmax(0,1fr));
  gap: 0.25rem;
}
.chat-compose-bar__format-modes {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  gap: 0.125rem;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-tint);
  padding: 0.125rem;
}
.chat-compose-bar__footer-hint {
  display: none;
  padding-left: 0.25rem;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--app-muted-2);
  -webkit-user-select: none;
  user-select: none;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.chat-compose-bar__field-file {
  display: none;
}
.chat-compose-bar__field-file-2 {
  display: none;
}
.chat-compose-bar__button-close-formatting {
  display: inline-flex;
  height: 1.25rem;
  width: 1.25rem;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-md);
  color: var(--app-muted);
}
.chat-compose-bar__format-action {
  display: inline-flex;
  height: 2rem;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-tint);
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__button-close-message {
  display: inline-flex;
  height: 1.25rem;
  width: 1.25rem;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-md);
  color: var(--app-muted);
}
.chat-compose-bar__button-attach-image {
  display: inline-flex;
  height: 28px;
  width: 28px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-sm);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-tint);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__button-send-images {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  gap: 0.5rem;
  border-radius: var(--app-radius-md);
  padding-inline: 0.625rem;
  padding-block: 0.375rem;
  text-align: left;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  white-space: nowrap;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__button-attach-files {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  gap: 0.5rem;
  border-radius: var(--app-radius-md);
  padding-inline: 0.625rem;
  padding-block: 0.375rem;
  text-align: left;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  white-space: nowrap;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__button-share-your {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  gap: 0.5rem;
  border-radius: var(--app-radius-md);
  padding-inline: 0.625rem;
  padding-block: 0.375rem;
  text-align: left;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  white-space: nowrap;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__button-preview-formatting {
  display: inline-flex;
  height: 28px;
  width: 28px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-sm);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-tint);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__button-message-timer {
  display: inline-flex;
  height: 28px;
  cursor: pointer;
  align-items: center;
  gap: 0.25rem;
  border-radius: var(--app-radius-sm);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-tint);
  padding-inline: 0.375rem;
  font-family: var(--font-mono);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__button-voice-note {
  display: inline-flex;
  height: 30px;
  width: 30px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-sm);
  border-style: solid;
  border-width: 1px;
  border-color: transparent;
  background-color: var(--app-text);
  color: var(--app-bg);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__button-send-message {
  display: inline-flex;
  height: 30px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  border-radius: var(--app-radius-sm);
  background-color: var(--app-text);
  padding-inline: 12px;
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-bg);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__x-3 {
  height: 0.75rem;
  width: 0.75rem;
}
.chat-compose-bar__x-4 {
  height: 0.75rem;
  width: 0.75rem;
}
.chat-compose-bar__send-horizontal-2 {
  height: 14px;
  width: 14px;
}
.chat-compose-bar__format-icon {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-compose-bar__plus {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-compose-bar__image-plus {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-compose-bar__paperclip {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-compose-bar__map-pin-2 {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-compose-bar__type {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-compose-bar__eye {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-compose-bar__timer {
  height: 0.875rem;
  width: 0.875rem;
  flex-shrink: 0;
}
.chat-compose-bar__mic {
  height: 0.875rem;
  width: 0.875rem;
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
.chat-compose-bar__render-option {
  cursor: pointer;
  border-radius: var(--app-radius-md);
  padding-inline: 0.5rem;
  padding-block: 0.25rem;
  font-size: 11px;
  font-weight: 500;
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__button-message-timer--success {
  color: var(--app-success);
  border-color: color-mix(in oklab,var(--app-success) 40%,transparent);
  background-color: color-mix(in oklab,var(--app-success) 10%,transparent);
}
.chat-compose-bar__button-attach-image--selected {
  border-color: var(--app-border-strong);
  background-color: var(--app-surface-raised);
  color: var(--app-text);
}
.chat-compose-bar__button-format-message--selected {
  border-color: var(--app-border-strong);
  background-color: var(--app-surface-raised);
  color: var(--app-text);
}
.chat-compose-bar__button-preview-formatting--selected {
  border-color: var(--app-border-strong);
  background-color: var(--app-surface-raised);
  color: var(--app-text);
}
.chat-compose-bar__button-message-timer--selected {
  border-color: var(--app-border-strong);
  background-color: var(--app-surface-raised);
  color: var(--app-text);
}
.chat-compose-bar__render-option--selected {
  background-color: var(--app-surface-raised);
  color: var(--app-text);
}
.chat-compose-bar__format-title {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.05em;
  color: var(--app-muted);
  text-transform: uppercase;
}
.chat-compose-bar__timer-title {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.05em;
  color: var(--app-muted);
  text-transform: uppercase;
}
.chat-compose-bar__render-option--muted {
  color: var(--app-text-soft);
}
.chat-compose-bar__button-attach-image--muted {
  color: var(--app-text-soft);
}
.chat-compose-bar__button-format-message--muted {
  color: var(--app-text-soft);
}
.chat-compose-bar__button-preview-formatting--muted {
  color: var(--app-text-soft);
}
.chat-compose-bar__button-message-timer--muted {
  color: var(--app-text-soft);
}
.chat-compose-bar__field-type-a::placeholder {
  color: var(--app-muted);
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
.chat-compose-bar__input-card:focus-within {
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.chat-compose-bar__field-type-a:focus-visible {
}
.chat-compose-bar__button-send-message:active {
  scale: 95% 95%;
}
.chat-compose-bar__button-attach-image:disabled {
  opacity: .4;
}
.chat-compose-bar__button-format-message:disabled {
  opacity: .4;
}
.chat-compose-bar__button-message-timer:disabled {
  opacity: .4;
}
.chat-compose-bar__button-voice-note:disabled {
  opacity: .4;
}
.chat-compose-bar__button-send-message:disabled {
  opacity: .4;
}
.chat-compose-bar__field-type-a:disabled {
  opacity: .5;
}
[data-theme="light"] .chat-compose-bar__format-action {
  color: var(--app-muted);
}
[data-theme="light"] .chat-compose-bar__render-option--muted {
  color: var(--app-muted);
}
[data-theme="light"] .chat-compose-bar__button-attach-image--muted {
  color: var(--app-muted);
}
[data-theme="light"] .chat-compose-bar__button-format-message--muted {
  color: var(--app-muted);
}
[data-theme="light"] .chat-compose-bar__button-preview-formatting--muted {
  color: var(--app-muted);
}
[data-theme="light"] .chat-compose-bar__button-message-timer--muted {
  color: var(--app-muted);
}
[data-theme="light"] .chat-compose-bar__footer-hint {
  color: var(--app-text-soft);
}
.chat-compose-bar__input-card {
  box-shadow: none;
}
.chat-compose-bar__button-send-message {
  box-shadow: none;
}
.chat-compose-bar__button-attach-image:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}
.chat-compose-bar__button-format-message:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}
.chat-compose-bar__button-preview-formatting:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}
.chat-compose-bar__button-message-timer:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}
.chat-compose-bar__button-voice-note:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}
.chat-compose-bar__button-send-message:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}
.chat-compose-bar__button-send-message {
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
}
.chat-compose-bar__button-voice-note {
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
}
@media (hover: hover) {
  .chat-compose-bar__button-send-message:hover {
    background-color: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
  .chat-compose-bar__button-voice-note:hover {
    background-color: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
  .chat-compose-bar__button-attach-image:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .chat-compose-bar__button-format-message:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .chat-compose-bar__button-preview-formatting:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .chat-compose-bar__button-message-timer:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
}
@media (pointer: coarse) {
  .chat-compose-bar__button-attach-image {
    min-height: var(--app-touch-h);
  }
  .chat-compose-bar__button-format-message {
    min-height: var(--app-touch-h);
  }
  .chat-compose-bar__button-preview-formatting {
    min-height: var(--app-touch-h);
  }
  .chat-compose-bar__button-message-timer {
    min-height: var(--app-touch-h);
  }
  .chat-compose-bar__button-voice-note {
    min-height: var(--app-touch-h);
  }
  .chat-compose-bar__button-send-message {
    min-height: var(--app-touch-h);
  }
  .chat-compose-bar__button-attach-image {
    min-width: var(--app-touch-h);
  }
  .chat-compose-bar__button-format-message {
    min-width: var(--app-touch-h);
  }
  .chat-compose-bar__button-preview-formatting {
    min-width: var(--app-touch-h);
  }
  .chat-compose-bar__button-voice-note {
    min-width: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .chat-compose-bar__input-card {
    transition: none;
  }
}
</style>
