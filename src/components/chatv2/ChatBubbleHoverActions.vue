<script setup>
import { Check, Copy, Info, Pencil, Reply } from "@/icons";
import ChatReactionPicker from "@/components/chatv2/ChatReactionPicker.vue";

defineProps({
  mine: { type: Boolean, default: false },
  message: { type: Object, required: true },
  isGroupMessage: { type: Boolean, default: false },
  copyableMessageText: { type: String, default: "" },
  hoverCopied: { type: Boolean, default: false },
});

const emit = defineEmits(["react", "edit", "reply", "copy", "info"]);
</script>

<template>
  <div
    class="chat-message-bubble__actions"
    :class="mine ? 'chat-message-bubble__actions--mine' : 'chat-message-bubble__actions--peer'"
  >
    <!-- Reaction picker trigger -->
    <ChatReactionPicker :mine="mine" @react="emit('react', $event)" />
    <!-- Edit (own text messages) -->
    <button
      v-if="mine && message.type === 'text' && !isGroupMessage"
      type="button"
      @click="emit('edit', message)"
      class="chat-message-bubble__button-edit-message"
      title="Edit message"
    >
      <Pencil class="chat-message-bubble__pencil" :stroke-width="1.8" />
    </button>
    <button
      type="button"
      @click="emit('reply', message)"
      class="chat-message-bubble__button-reply"
      title="Reply"
    >
      <Reply class="chat-message-bubble__reply" :stroke-width="1.8" />
    </button>
    <button
      v-if="copyableMessageText"
      type="button"
      @click="emit('copy')"
      class="chat-message-bubble__copy-text"
      :title="hoverCopied ? 'Copied!' : 'Copy text'"
    >
      <Check v-if="hoverCopied" class="chat-message-bubble__check" :stroke-width="2" />
      <Copy v-else class="chat-message-bubble__copy" :stroke-width="1.8" />
    </button>
    <button
      type="button"
      @click="emit('info')"
      class="chat-message-bubble__button-info"
      title="Message info"
      aria-label="Message info"
    >
      <Info class="chat-message-bubble__info-icon" :stroke-width="1.8" />
    </button>
  </div>
</template>

<style scoped>
/* The action bar is hover-revealed for pointers, but its buttons stay in the
   tab order: show it whenever it holds keyboard focus. */
.chat-message-bubble__actions:focus-within {
  opacity: 1;
}
@media (hover: hover) {
  .chat-message-bubble__actions:is(:where(.chat-message-bubble):hover *) {
    opacity: 1;
  }
  .chat-message-bubble__button-edit-message:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-message-bubble__button-reply:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .chat-message-bubble__copy-text:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
}
.chat-message-bubble__actions {
  position: absolute;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 0.125rem;
  border-radius: var(--app-radius-sm);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border);
  padding: 0.125rem;
  opacity: 0;
  box-shadow: none;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  transition-property: opacity;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .15s;
  background-color: var(--app-surface);
}
.chat-message-bubble__actions--mine {
  right: 100%;
  margin-right: 0.5rem;
}
.chat-message-bubble__actions--peer {
  left: 100%;
  margin-left: 0.5rem;
}
.chat-message-bubble__button-edit-message {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-md);
  padding: 0.25rem;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-message-bubble__button-reply {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-md);
  padding: 0.25rem;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-message-bubble__copy-text {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-md);
  padding: 0.25rem;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-message-bubble__button-info {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-md);
  padding: 0.25rem;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-message-bubble__info-icon {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-message-bubble__pencil {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-message-bubble__reply {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-message-bubble__check {
  height: 0.875rem;
  width: 0.875rem;
  color: var(--app-success);
}
.chat-message-bubble__copy {
  height: 0.875rem;
  width: 0.875rem;
}
[data-theme="light"] .chat-message-bubble__button-edit-message {
  color: var(--app-muted);
}
[data-theme="light"] .chat-message-bubble__button-reply {
  color: var(--app-muted);
}
[data-theme="light"] .chat-message-bubble__copy-text {
  color: var(--app-muted);
}
.chat-message-bubble__button-edit-message {
  border-radius: 4px;
}
.chat-message-bubble__button-reply {
  border-radius: 4px;
}
.chat-message-bubble__copy-text {
  border-radius: 4px;
}
.chat-message-bubble__button-edit-message:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 1px;
}
.chat-message-bubble__button-reply:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 1px;
}
.chat-message-bubble__copy-text:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 1px;
}
</style>
