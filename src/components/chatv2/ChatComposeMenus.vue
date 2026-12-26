<script setup>
import { X } from "@/icons";
import ChatTimerPresetGrid from "@/components/chatv2/ChatTimerPresetGrid.vue";

const templateMode = defineModel("templateMode", { type: String, default: "auto" });

defineProps({
  canAnchor: { type: Boolean, default: false },
  showFormatMenu: { type: Boolean, default: false },
  showTimerMenu: { type: Boolean, default: false },
  formatActions: { type: Array, default: () => [] },
  modeOptions: { type: Array, default: () => [] },
  formatHint: { type: String, default: "" },
  timerSec: { type: Number, default: 0 },
  els: { type: Object, required: true },
  onFormatToggle: { type: Function, required: true },
  onTimerToggle: { type: Function, required: true },
  closeFormatMenu: { type: Function, required: true },
  closeTimerMenu: { type: Function, required: true },
  applyFormat: { type: Function, required: true },
});

const emit = defineEmits(["select-timer"]);
</script>

<template>
  <div
    :ref="els.setFormatMenu"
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

  <div
    :ref="els.setTimerMenu"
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

      <ChatTimerPresetGrid :model-value="timerSec" :columns="4" @select="emit('select-timer', $event)" />

      <p class="chat-compose-bar__timer-hint">
        New messages disappear after the chosen time. Both sides share the latest change.
      </p>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .chat-compose-bar__format-action:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-compose-bar__button-close-formatting:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-compose-bar__button-close-message:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-compose-bar__render-option--muted:hover {
    color: var(--app-text);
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
  .chat-compose-bar__format-menu {
    position-anchor: --compose-format;
  }
  .chat-compose-bar__timer-menu {
    position-anchor: --compose-timer;
  }
}
.chat-compose-bar__format-rendering-hint {
  margin-top: 0.375rem;
  padding-inline: 0.25rem;
  font-size: var(--app-text-label);
  line-height: 1.625;
  color: var(--app-muted);
}
.chat-compose-bar__timer-hint {
  margin-top: 0.375rem;
  padding-inline: 0.25rem;
  font-size: var(--app-text-label);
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
  font-size: var(--app-text-label);
  line-height: 1.625;
  overflow-wrap: break-word;
  color: var(--app-muted);
}
.chat-compose-bar__format-rendering-label {
  margin-bottom: 0.25rem;
  padding-inline: 0.25rem;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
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
.chat-compose-bar__x-3 {
  height: 0.75rem;
  width: 0.75rem;
}
.chat-compose-bar__x-4 {
  height: 0.75rem;
  width: 0.75rem;
}
.chat-compose-bar__format-icon {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-compose-bar__render-option {
  cursor: pointer;
  border-radius: var(--app-radius-md);
  padding-inline: 0.5rem;
  padding-block: 0.25rem;
  font-size: var(--app-text-label);
  font-weight: 500;
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__render-option--selected {
  background-color: var(--app-surface-raised);
  color: var(--app-text);
}
.chat-compose-bar__format-title {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.05em;
  color: var(--app-muted);
  text-transform: uppercase;
}
.chat-compose-bar__timer-title {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: 0.05em;
  color: var(--app-muted);
  text-transform: uppercase;
}
.chat-compose-bar__render-option--muted {
  color: var(--app-text-soft);
}
[data-theme="light"] .chat-compose-bar__format-action {
  color: var(--app-muted);
}
[data-theme="light"] .chat-compose-bar__render-option--muted {
  color: var(--app-muted);
}
</style>
