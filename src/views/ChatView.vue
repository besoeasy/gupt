<script setup>
import { computed } from "vue";
import { useChatView } from "@/composables/useChatView";
import ChatSidebar from "@/components/chatv2/ChatSidebar.vue";
import ChatConversation from "@/components/chatv2/ChatConversation.vue";

const { activeConversationId, activeType, activeRawId, selectConversation, closeConversation } =
  useChatView();

const hasActiveConversation = computed(() => Boolean(activeType.value && activeRawId.value));
</script>

<template>
  <div class="chat-view">
    <main class="chat-view__main">
      <Transition name="chat-pane" mode="out-in">
        <div v-if="!hasActiveConversation" key="sidebar" class="chat-view__pane">
          <ChatSidebar
            :active-conversation-id="activeConversationId"
            @select-conversation="selectConversation"
          />
        </div>

        <div v-else :key="`conversation-${activeConversationId}`" class="chat-view__pane">
          <ChatConversation
            :conversation-type="activeType"
            :conversation-id="activeRawId"
            @back="closeConversation"
          />
        </div>
      </Transition>
    </main>
  </div>
</template>

<style scoped>
/* Ledger pass: the chat shell is a full-height column with no chrome of its own. */

.chat-view {
  position: relative;
  width: 100%;
  height: 100%;
  min-width: 0;
  background: var(--app-bg);
  color: var(--app-text);
  overflow: hidden;
}

.chat-view__main {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  max-width: var(--app-content-max);
  margin-inline: auto;
  overflow: hidden;
}

.chat-view__pane {
  width: 100%;
  height: 100%;
  min-height: 0;
}

.chat-pane-enter-active {
  transition:
    opacity 200ms var(--app-ease-standard),
    transform 260ms var(--app-ease-swift);
}

.chat-pane-leave-active {
  transition:
    opacity 120ms var(--app-ease-in),
    transform 140ms var(--app-ease-in);
}

.chat-pane-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.996);
}

.chat-pane-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.997);
}

@media (prefers-reduced-motion: reduce) {
  .chat-pane-enter-active,
  .chat-pane-leave-active {
    transition: none;
  }
}
</style>
