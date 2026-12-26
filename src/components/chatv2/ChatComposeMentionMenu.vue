<script setup>
import RoboAvatar from "@/components/RoboAvatar.vue";

defineProps({
  users: { type: Array, default: () => [] },
  selectedIndex: { type: Number, default: 0 },
});

const emit = defineEmits(["select"]);
</script>

<template>
  <div
    class="chat-compose-bar__mentions"
  >
    <div class="chat-compose-bar__mentions-heading">
      Mention Member
    </div>
    <button
      v-for="(user, idx) in users"
      :key="user.pubkey"
      type="button"
      @click="emit('select', user)"
      class="chat-compose-bar__mention-option"
      :class="
        idx === selectedIndex
          ? 'chat-compose-bar__mention-option--selected'
          : 'chat-compose-bar__mention-option--muted'
      "
    >
      <RoboAvatar :pubkey="user.pubkey" size="xs" />
      <span class="chat-compose-bar__mention-name">{{ user.name }}</span>
    </button>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .chat-compose-bar__mention-option--muted:hover {
    background-color: var(--app-surface);
    color: var(--app-text);
  }
}
.chat-compose-bar__mentions {
  position: absolute;
  bottom: 100%;
  left: 1rem;
  z-index: 30;
  margin-bottom: 0.5rem;
  width: 16rem;
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-bg-soft);
  padding: 0.375rem;
  box-shadow: var(--app-shadow);
}
.chat-compose-bar__mention-option {
  display: flex;
  width: 100%;
  cursor: pointer;
  align-items: center;
  gap: 0.5rem;
  border-radius: var(--app-radius-lg);
  padding-inline: 0.625rem;
  padding-block: 0.375rem;
  text-align: left;
  font-size: 0.75rem;
  line-height: 1.5;
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__mention-name {
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  font-weight: 500;
}
.chat-compose-bar__mention-option--selected {
  background-color: var(--app-surface-raised);
  color: var(--app-text);
}
.chat-compose-bar__mentions-heading {
  padding-inline: 0.5rem;
  padding-block: 0.25rem;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.05em;
  color: var(--app-muted);
  text-transform: uppercase;
}
.chat-compose-bar__mention-option--muted {
  color: var(--app-text-soft);
}
[data-theme="light"] .chat-compose-bar__mention-option--muted {
  color: var(--app-muted);
}
</style>
