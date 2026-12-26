<script setup>
import ChatMessageBody from "@/components/chatv2/ChatMessageBody.vue";

defineProps({
  text: { type: String, default: "" },
  templateMode: { type: String, default: "auto" },
  previewInfo: { type: Object, default: null },
});
</script>

<template>
  <div
    class="chat-compose-bar__preview"
  >
    <div class="chat-compose-bar__preview-head">
      <span class="chat-compose-bar__preview-label">Preview</span>
      <span v-if="templateMode === 'auto' && !previewInfo" class="chat-compose-bar__text-no-formatting">
        No formatting detected
      </span>
      <span v-else-if="templateMode === 'plain'" class="chat-compose-bar__text-sent-as">
        Sent as plain text
      </span>
    </div>
    <ChatMessageBody
      v-if="previewInfo"
      :nodes="previewInfo.nodes"
      class="chat-compose-bar__chat-message-body"
    />
    <p v-else class="chat-compose-bar__preview-plain">
      {{ text }}
    </p>
  </div>
</template>

<style scoped>
.chat-compose-bar__preview {
  margin-bottom: 0.25rem;
  max-height: 10rem;
  overflow-y: auto;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-tint-soft);
  padding-inline: 0.75rem;
  padding-block: 0.5rem;
}
.chat-compose-bar__preview-head {
  margin-bottom: 0.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.chat-compose-bar__preview-label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.05em;
  color: var(--app-muted);
  text-transform: uppercase;
}
.chat-compose-bar__chat-message-body {
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--app-text);
}
.chat-compose-bar__preview-plain {
  font-size: 0.8125rem;
  line-height: 1.625;
  overflow-wrap: break-word;
  white-space: pre-wrap;
  color: var(--app-text-soft);
}
.chat-compose-bar__text-no-formatting {
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
}
.chat-compose-bar__text-sent-as {
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
}
[data-theme="light"] .chat-compose-bar__preview-plain {
  color: var(--app-muted);
}
[data-theme="light"] .chat-compose-bar__text-no-formatting {
  color: var(--app-text-soft);
}
[data-theme="light"] .chat-compose-bar__text-sent-as {
  color: var(--app-text-soft);
}
</style>
