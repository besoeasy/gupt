<script setup>
import { CircleAlert, Check, CheckCheck } from "@/icons";
import { formatTime } from "@/lib/chatUtils";
import MessageExpiryCountdown from "@/components/chatv2/MessageExpiryCountdown.vue";

defineProps({
  mine: { type: Boolean, default: false },
  message: { type: Object, required: true },
  hasFullRead: { type: Boolean, default: false },
  hasPartialRead: { type: Boolean, default: false },
  seenTickTitle: { type: String, default: "" },
  seenByCaption: { type: String, default: "" },
  isGroupMessage: { type: Boolean, default: false },
  showExternalMediaPreview: { type: Boolean, default: false },
});

const emit = defineEmits(["expired"]);
</script>

<template>
  <div
    class="message-meta chat-message-bubble__meta"
    :class="[
      mine ? 'chat-message-bubble__meta--mine' : 'chat-message-bubble__meta--peer',
      mine
        ? 'chat-message-bubble__meta--end'
        : 'chat-message-bubble__meta--hidden',
    ]"
  >
    <p class="chat-message-bubble__time">
      {{ formatTime(message.ts) }}
    </p>

    <Transition name="tick-pop" mode="out-in">
      <span
        v-if="mine && message.status === 'pending'"
        key="pending"
        class="chat-message-bubble__text-in-send"
        title="In send queue"
      >
        <span
          class="chat-message-bubble__send-dot-ring"
        />
        <span class="chat-message-bubble__send-dot-core" />
      </span>

      <span
        v-else-if="mine && (hasFullRead || message.status === 'delivered')"
        key="read"
        class="chat-message-bubble__tick-read"
        :title="seenTickTitle"
      >
        <CheckCheck class="chat-message-bubble__check-check" :stroke-width="2.2" />
      </span>

      <span
        v-else-if="mine && hasPartialRead"
        key="partial"
        class="chat-message-bubble__tick-partial"
        :title="seenTickTitle"
      >
        <CheckCheck class="chat-message-bubble__check-check-2" :stroke-width="2.2" />
      </span>

      <span
        v-else-if="mine && message.status === 'sent'"
        key="sent"
        class="chat-message-bubble__text-sent-to"
        title="Sent to relays"
      >
        <Check class="chat-message-bubble__check-2" :stroke-width="2.2" />
      </span>

      <span
        v-else-if="mine && message.status === 'failed'"
        key="failed"
        class="chat-message-bubble__text-failed-to"
        title="Failed to send"
      >
        <CircleAlert class="chat-message-bubble__circle-alert" :stroke-width="2" />
      </span>
    </Transition>

    <!-- Time left before this message disappears (short chat timers).
         Pictures show the same badge on the picture itself, so skip it
         here to avoid two clocks for one message. -->
    <MessageExpiryCountdown
      v-if="!showExternalMediaPreview"
      :expires-at="Number(message.expiresAt || 0)"
      :started-at="Number(message.ts || 0)"
      @expired="emit('expired', message)"
    />
  </div>
  <p
    v-if="!mine && isGroupMessage && seenByCaption"
    class="chat-message-bubble__seen-caption"
    :title="seenByCaption"
  >
    {{ seenByCaption }}
  </p>
</template>

<style scoped>
@media (hover: hover) {
  .chat-message-bubble__meta--hidden:is(:where(.chat-message-bubble):hover *) {
    opacity: 1;
  }
}
.tick-pop-enter-active {
  transition:
    opacity 140ms var(--app-ease-standard),
    transform 220ms var(--app-ease-spring);
}

.tick-pop-leave-active {
  transition:
    opacity 90ms var(--app-ease-in),
    transform 100ms var(--app-ease-in);
}

.tick-pop-enter-from {
  opacity: 0;
  transform: scale(0.45);
}

.tick-pop-leave-to {
  opacity: 0;
  transform: scale(0.7);
}

.chat-message-bubble__send-dot-ring {
  position: absolute;
  display: inline-flex;
  height: 0.625rem;
  width: 0.625rem;
  animation: ping 1s cubic-bezier(0, 0, 0.2, 1) infinite;
  border-radius: 9999px;
  background-color: var(--app-text-soft);
  opacity: .75;
}
.chat-message-bubble__text-in-send {
  position: relative;
  display: flex;
  height: 0.5rem;
  width: 0.5rem;
  align-items: center;
  justify-content: center;
}
.chat-message-bubble__send-dot-core {
  position: relative;
  display: inline-flex;
  height: 0.375rem;
  width: 0.375rem;
  border-radius: 9999px;
  background-color: var(--app-text);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
}
.chat-message-bubble__seen-caption {
  margin-top: 0.125rem;
  max-width: 100%;
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  padding-inline: 0.25rem;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
}
.chat-message-bubble__meta {
  margin-top: 0.25rem;
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding-inline: 0.25rem;
}
.chat-message-bubble__check-check {
  height: 0.75rem;
  width: 0.75rem;
}
.chat-message-bubble__check-check-2 {
  height: 0.75rem;
  width: 0.75rem;
}
.chat-message-bubble__check-2 {
  height: 0.75rem;
  width: 0.75rem;
}
.chat-message-bubble__circle-alert {
  height: 0.75rem;
  width: 0.75rem;
}
@media (prefers-reduced-motion: reduce) {
  .tick-pop-enter-active,
  .tick-pop-leave-active {
    transition: none;
  }
}
.chat-message-bubble__meta--mine {
  justify-content: flex-end;
}
.chat-message-bubble__meta--peer {
  justify-content: flex-start;
}
.chat-message-bubble__time {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
  -webkit-user-select: none;
  user-select: none;
}
.chat-message-bubble__text-failed-to {
  color: var(--app-danger);
}
.chat-message-bubble__tick-read {
  color: var(--app-info);
}
.chat-message-bubble__tick-partial {
  color: var(--app-muted);
}
.chat-message-bubble__text-sent-to {
  color: var(--app-muted);
}
.chat-message-bubble__meta--hidden {
  opacity: 0;
}
.chat-message-bubble__meta--end {
  opacity: .8;
}
.chat-message-bubble__meta--hidden:has([data-expiry]) {
  opacity: 1;
}
[data-theme="light"] .chat-message-bubble__time {
  color: var(--app-muted);
}
[data-theme="light"] .chat-message-bubble__seen-caption {
  color: var(--app-muted);
}
@media (hover: none) {
  .chat-message-bubble__meta--hidden {
    opacity: 1;
  }
}
</style>
