<script setup>
import {
  Eye,
  ImagePlus,
  MapPin,
  Mic,
  Paperclip,
  Plus,
  SendHorizontal,
  Timer,
  Type,
} from "@/icons";

const text = defineModel({ type: String, default: "" });

defineProps({
  disabled: { type: Boolean, default: false },
  canAnchor: { type: Boolean, default: false },
  showFormatMenu: { type: Boolean, default: false },
  showTimerMenu: { type: Boolean, default: false },
  showAttachMenu: { type: Boolean, default: false },
  showPreview: { type: Boolean, default: false },
  templateMode: { type: String, default: "auto" },
  timerLabel: { type: String, default: "" },
  timerIsDefault: { type: Boolean, default: false },
  showTimer: { type: Boolean, default: false },
  els: { type: Object, required: true },
  toggleAttachMenu: { type: Function, required: true },
  toggleFormatMenu: { type: Function, required: true },
  toggleTimerMenu: { type: Function, required: true },
  togglePreview: { type: Function, required: true },
  triggerFileInput: { type: Function, required: true },
  triggerImageInput: { type: Function, required: true },
  triggerLocationShare: { type: Function, required: true },
  onFileChange: { type: Function, required: true },
  onImageChange: { type: Function, required: true },
  handleSend: { type: Function, required: true },
});

const emit = defineEmits(["toggle-recording"]);
</script>

<template>
  <div class="chat-compose-bar__footer">
    <div class="chat-compose-bar__footer-actions">
      <button
        type="button"
        @click="toggleAttachMenu"
        :ref="els.setAttachButton"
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
        :ref="els.setAttachMenu"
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
        :ref="els.setFormatButton"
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
        :ref="els.setTimerButton"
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
      :ref="els.setImageInput"
      type="file"
      accept="image/*"
      multiple
      class="chat-compose-bar__field-file"
      @change="onImageChange"
    />
    <input :ref="els.setFileInput" type="file" multiple class="chat-compose-bar__field-file-2" @change="onFileChange" />

    <div class="chat-compose-bar__footer-send">
      <Transition name="send-swap" mode="out-in">
        <button
          v-if="!text.trim()"
          key="voice"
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
          key="send"
          type="button"
          @click="handleSend"
          :disabled="disabled"
          class="chat-compose-bar__button-send-message"
          title="Send Message"
        >
          <span>Send</span>
          <SendHorizontal class="chat-compose-bar__send-horizontal-2" :stroke-width="2.2" />
        </button>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .chat-compose-bar__button-message-timer--success:hover {
    border-color: color-mix(in oklab,var(--app-success) 60%,transparent);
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
}
@media (min-width: 40rem) {
  .chat-compose-bar__footer-hint {
    display: inline-block;
  }
}
.chat-compose-bar__attach-menu {
  position: absolute;
  bottom: 100%;
  left: 0;
  z-index: 30;
  margin-bottom: 0.5rem;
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
/* Never set display on a closed popover: the UA hides it with display:none,
   and an author rule would win, leaving the menu permanently visible.
   Fallback mode has no popover attribute, so v-show controls it there. */
.chat-compose-bar__attach-menu:not([popover]),
.chat-compose-bar__attach-menu:popover-open {
  display: flex;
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
  .chat-compose-bar__attach-menu {
    position: fixed;
    inset: auto;
    margin: 0 0 0.5rem;
    color: var(--app-text);
    overflow: visible;
    position-area: block-start span-inline-start;
    position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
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

.send-swap-enter-active {
  transition:
    opacity 140ms var(--app-ease-standard),
    transform 220ms var(--app-ease-spring);
}

.send-swap-leave-active {
  transition:
    opacity 90ms var(--app-ease-in),
    transform 100ms var(--app-ease-in);
}

.send-swap-enter-from {
  opacity: 0;
  transform: scale(0.82) translateY(3px);
}

.send-swap-leave-to {
  opacity: 0;
  transform: scale(0.9) translateY(-2px);
}

@media (prefers-reduced-motion: reduce) {
  .send-swap-enter-active,
  .send-swap-leave-active {
    transition: none;
  }
}
.chat-compose-bar__footer-hint {
  display: none;
  padding-left: 0.25rem;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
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
  font-size: var(--app-text-label);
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
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-bg);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__send-horizontal-2 {
  height: 14px;
  width: 14px;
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
</style>
