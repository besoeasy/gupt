<script setup>
import { computed } from "vue";
import { messagePlainText } from "@/lib/messageFormat";

const props = defineProps({
  replyingTo: { type: Object, default: null },
});

const emit = defineEmits(["cancel-reply"]);

const replyPreview = computed(() => {
  const message = props.replyingTo;
  if (!message) return "";
  return messagePlainText(message).trim() || message.replyExcerpt || "Attachment";
});
</script>

<template>
  <div
    class="chat-compose-bar__reply-banner"
  >
    <div class="chat-compose-bar__reply-text">
      <p class="chat-compose-bar__text-replying-to">
        Replying to message
      </p>
      <p class="chat-compose-bar__reply-preview">
        {{ replyPreview }}
      </p>
    </div>
    <button
      type="button"
      @click="emit('cancel-reply')"
      class="chat-compose-bar__reply-close"
    >
      <X class="chat-compose-bar__x" :stroke-width="1.8" />
    </button>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .chat-compose-bar__reply-close:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
}
.chat-compose-bar__reply-banner {
  margin-bottom: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  border-radius: var(--app-radius-sm);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border);
  background-color: var(--app-surface-soft);
  padding-inline: 0.75rem;
  padding-block: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.5;
}
.chat-compose-bar__reply-close {
  display: inline-flex;
  height: 1.25rem;
  width: 1.25rem;
  flex-shrink: 0;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-md);
  color: var(--app-muted);
}
.chat-compose-bar__x {
  height: 0.75rem;
  width: 0.75rem;
}
.chat-compose-bar__reply-text {
  min-width: 0;
  flex: 1;
}
.chat-compose-bar__reply-preview {
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  color: var(--app-text-soft);
}
.chat-compose-bar__text-replying-to {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.05em;
  color: var(--app-text-soft);
  text-transform: uppercase;
}
[data-theme="light"] .chat-compose-bar__text-replying-to {
  color: var(--app-muted);
}
</style>
