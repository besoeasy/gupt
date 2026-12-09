<script setup>
import ChatComposeFooter from "@/components/chatv2/ChatComposeFooter.vue";
import ChatComposeMenus from "@/components/chatv2/ChatComposeMenus.vue";
import ChatComposePreview from "@/components/chatv2/ChatComposePreview.vue";

const text = defineModel({ type: String, default: "" });
const templateMode = defineModel("templateMode", { type: String, default: "auto" });

defineProps({
  disabled: { type: Boolean, default: false },
  canAnchor: { type: Boolean, default: false },
  showFormatMenu: { type: Boolean, default: false },
  showTimerMenu: { type: Boolean, default: false },
  showAttachMenu: { type: Boolean, default: false },
  showPreview: { type: Boolean, default: false },
  formatActions: { type: Array, default: () => [] },
  modeOptions: { type: Array, default: () => [] },
  formatHint: { type: String, default: "" },
  previewInfo: { type: Object, default: null },
  timerSec: { type: Number, default: 0 },
  timerLabel: { type: String, default: "" },
  timerIsDefault: { type: Boolean, default: false },
  showTimer: { type: Boolean, default: false },
  els: { type: Object, required: true },
  onFormatToggle: { type: Function, required: true },
  onTimerToggle: { type: Function, required: true },
  onAttachToggle: { type: Function, required: true },
  closeFormatMenu: { type: Function, required: true },
  closeTimerMenu: { type: Function, required: true },
  toggleAttachMenu: { type: Function, required: true },
  toggleFormatMenu: { type: Function, required: true },
  toggleTimerMenu: { type: Function, required: true },
  togglePreview: { type: Function, required: true },
  applyFormat: { type: Function, required: true },
  triggerFileInput: { type: Function, required: true },
  triggerImageInput: { type: Function, required: true },
  triggerLocationShare: { type: Function, required: true },
  onFileChange: { type: Function, required: true },
  onImageChange: { type: Function, required: true },
  onPaste: { type: Function, required: true },
  handleKeydown: { type: Function, required: true },
  handleSend: { type: Function, required: true },
});

const emit = defineEmits(["toggle-recording", "select-timer"]);
</script>

<template>
  <div
    class="chat-compose-bar__input-card"
  >
      <ChatComposeMenus
        v-model:template-mode="templateMode"
        :can-anchor="canAnchor"
        :show-format-menu="showFormatMenu"
        :show-timer-menu="showTimerMenu"
        :format-actions="formatActions"
        :mode-options="modeOptions"
        :format-hint="formatHint"
        :timer-sec="timerSec"
        :els="els"
        :on-format-toggle="onFormatToggle"
        :on-timer-toggle="onTimerToggle"
        :close-format-menu="closeFormatMenu"
        :close-timer-menu="closeTimerMenu"
        :apply-format="applyFormat"
        @select-timer="emit('select-timer', $event)"
      />

    <!-- Formatting preview -->
    <ChatComposePreview
      v-if="showPreview && text.trim()"
      :text="text"
      :template-mode="templateMode"
      :preview-info="previewInfo"
    />

    <!-- Textarea input -->
    <textarea
      :ref="els.setTextarea"
      v-model="text"
      :disabled="disabled"
      rows="1"
      placeholder="Type a message..."
      class="chat-compose-bar__field-type-a"
      @keydown="handleKeydown"
      @paste="onPaste"
    />

      <ChatComposeFooter
        v-model="text"
        :disabled="disabled"
        :can-anchor="canAnchor"
        :show-format-menu="showFormatMenu"
        :show-timer-menu="showTimerMenu"
        :show-attach-menu="showAttachMenu"
        :show-preview="showPreview"
        :template-mode="templateMode"
        :timer-label="timerLabel"
        :timer-is-default="timerIsDefault"
        :show-timer="showTimer"
        :els="els"
        :toggle-attach-menu="toggleAttachMenu"
        :toggle-format-menu="toggleFormatMenu"
        :toggle-timer-menu="toggleTimerMenu"
        :toggle-preview="togglePreview"
        :trigger-file-input="triggerFileInput"
        :trigger-image-input="triggerImageInput"
        :trigger-location-share="triggerLocationShare"
        :on-file-change="onFileChange"
        :on-image-change="onImageChange"
        :handle-send="handleSend"
        @toggle-recording="emit('toggle-recording')"
      />
  </div>
</template>

<style scoped>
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
.chat-compose-bar__field-type-a::placeholder {
  color: var(--app-muted);
}
.chat-compose-bar__input-card:focus-within {
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.chat-compose-bar__field-type-a:focus-visible {
}
.chat-compose-bar__field-type-a:disabled {
  opacity: .5;
}
.chat-compose-bar__input-card {
  box-shadow: none;
}
@media (prefers-reduced-motion: reduce) {
  .chat-compose-bar__input-card {
    transition: none;
  }
}
</style>
