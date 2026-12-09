<script setup>
import { Square } from "@/icons";
import { formatDuration } from "@/lib/chatUtils";

defineProps({
  audioLevels: { type: Array, default: () => [] },
  recordingSeconds: { type: Number, default: 0 },
});

const emit = defineEmits(["cancel-recording", "toggle-recording"]);
</script>

<template>
  <div
    class="chat-compose-bar__recording"
  >
    <div class="chat-compose-bar__recording-meter">
      <!-- Live Real-Time Equalizer Waveform -->
      <div class="chat-compose-bar__waveform">
        <span
          v-for="(lvl, i) in audioLevels.length ? audioLevels : new Array(24).fill(0.15)"
          :key="i"
          class="chat-compose-bar__waveform-bar"
          :style="{ height: `${Math.max(4, Math.round(lvl * 24))}px` }"
        />
      </div>

      <span class="chat-compose-bar__recording-time">
        {{ formatDuration(recordingSeconds) }}
      </span>
    </div>

    <div class="chat-compose-bar__recording-actions">
      <button
        type="button"
        @click="emit('cancel-recording')"
        class="chat-compose-bar__record-cancel"
      >
        Cancel
      </button>
      <button
        type="button"
        @click="emit('toggle-recording')"
        class="chat-compose-bar__record-send"
      >
        <Square class="chat-compose-bar__square" />
        Send
      </button>
    </div>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .chat-compose-bar__record-cancel:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .chat-compose-bar__record-send:hover {
    background-color: var(--app-danger);
  }
}
@media (min-width: 40rem) {
  .chat-compose-bar__waveform-bar {
    width: 0.25rem;
  }
  .chat-compose-bar__waveform {
    gap: 0.25rem;
  }
  .chat-compose-bar__recording-meter {
    gap: 0.75rem;
  }
}
.chat-compose-bar__recording {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  padding: 0.625rem;
  border-color: color-mix(in oklab,var(--app-danger) 30%,transparent);
  background-color: color-mix(in oklab,var(--app-bg-soft) 80%,transparent);
}
.chat-compose-bar__recording-meter {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 0.625rem;
}
.chat-compose-bar__waveform {
  display: flex;
  height: 1.5rem;
  flex-shrink: 0;
  align-items: center;
  gap: 0.125rem;
}
.chat-compose-bar__recording-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.5rem;
}
.chat-compose-bar__record-send {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  gap: 0.375rem;
  border-radius: var(--app-radius-lg);
  background-color: var(--app-danger);
  padding-inline: 0.875rem;
  padding-block: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--color-white);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__square {
  height: 0.75rem;
  width: 0.75rem;
  fill: currentColor;
}
.chat-compose-bar__waveform-bar {
  width: 0.1875rem;
  border-radius: 9999px;
  background-color: var(--app-danger);
  transition-property: all;
  transition-duration: 75ms;
  transition-timing-function: cubic-bezier(0, 0, 0.2, 1);
}
.chat-compose-bar__recording-time {
  flex-shrink: 0;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-danger);
  font-variant-numeric: tabular-nums;
}
.chat-compose-bar__record-cancel {
  cursor: pointer;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface);
  padding-inline: 0.75rem;
  padding-block: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
</style>
