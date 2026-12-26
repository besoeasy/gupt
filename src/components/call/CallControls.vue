<script setup>
import {
  FlipHorizontal2,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneCall,
  PhoneOff,
  Video,
  VideoOff,
} from "@/icons";
import { useCallStore } from "@/stores/calls";

defineProps({
  isIncoming: { type: Boolean, default: false },
  showCallControls: { type: Boolean, default: false },
  isActive: { type: Boolean, default: false },
  canScreenShare: { type: Boolean, default: false },
  isVideoCall: { type: Boolean, default: false },
});

const emit = defineEmits(["answer", "decline", "hangup"]);
const callStore = useCallStore();
</script>

<template>
  <footer class="call__footer">
    <div v-if="isIncoming" class="call__incoming-actions">
      <button type="button" class="call__action call__action--answer" title="Answer" @click="emit('answer')">
        <PhoneCall class="call__action-icon" :stroke-width="1.9" aria-hidden="true" />
        <span class="call__action-label">Answer</span>
      </button>
      <button type="button" class="call__action call__action--decline" title="Decline" @click="emit('decline')">
        <PhoneOff class="call__action-icon" :stroke-width="1.9" aria-hidden="true" />
        <span class="call__action-label">Decline</span>
      </button>
    </div>

    <div v-else-if="showCallControls" class="call__controls">
      <button
        v-if="isActive"
        type="button"
        class="call__control"
        :class="callStore.micMuted ? 'call__control--off' : ''"
        :title="callStore.micMuted ? 'Unmute' : 'Mute'"
        :aria-pressed="callStore.micMuted"
        @click="callStore.toggleMic()"
      >
        <MicOff v-if="callStore.micMuted" class="call__control-icon" :stroke-width="1.9" aria-hidden="true" />
        <Mic v-else class="call__control-icon" :stroke-width="1.9" aria-hidden="true" />
        <span class="call__control-label">{{ callStore.micMuted ? "Unmute" : "Mute" }}</span>
      </button>

      <button
        v-if="isActive"
        type="button"
        class="call__control"
        :class="callStore.cameraOff ? 'call__control--off' : ''"
        :title="callStore.cameraOff ? 'Turn camera on' : 'Turn camera off'"
        :aria-pressed="callStore.cameraOff"
        @click="callStore.toggleCamera()"
      >
        <VideoOff v-if="callStore.cameraOff" class="call__control-icon" :stroke-width="1.9" aria-hidden="true" />
        <Video v-else class="call__control-icon" :stroke-width="1.9" aria-hidden="true" />
        <span class="call__control-label">{{ callStore.cameraOff ? "Camera on" : "Camera off" }}</span>
      </button>

      <button
        v-if="isActive && canScreenShare"
        type="button"
        class="call__control"
        :class="callStore.isScreenSharing ? 'call__control--on' : ''"
        :title="callStore.isScreenSharing ? 'Stop sharing screen' : 'Share screen'"
        :aria-pressed="callStore.isScreenSharing"
        @click="callStore.toggleScreenShare()"
      >
        <MonitorOff v-if="callStore.isScreenSharing" class="call__control-icon" :stroke-width="1.9" aria-hidden="true" />
        <MonitorUp v-else class="call__control-icon" :stroke-width="1.9" aria-hidden="true" />
        <span class="call__control-label">{{ callStore.isScreenSharing ? "Stop share" : "Share" }}</span>
      </button>

      <button
        v-if="isActive && isVideoCall"
        type="button"
        class="call__control call__control--icon"
        :class="callStore.switchingCamera ? 'call__control--busy' : ''"
        title="Switch camera"
        :disabled="callStore.switchingCamera"
        @click="callStore.switchCamera()"
      >
        <FlipHorizontal2
          class="call__control-icon"
          :class="callStore.switchingCamera ? 'call__control-icon--spin' : ''"
          :stroke-width="1.9"
          aria-hidden="true"
        />
        <span class="call__control-label">Flip</span>
      </button>

      <button type="button" class="call__hangup" title="End call" @click="emit('hangup')">
        <PhoneOff class="call__hangup-icon" :stroke-width="1.9" aria-hidden="true" />
        <span class="call__hangup-label">End</span>
      </button>
    </div>
  </footer>
</template>

<style scoped>
.call__footer {
  position: relative;
  z-index: 20;
  width: 100%;
  padding: var(--app-space-3) var(--app-gutter)
    calc(var(--app-space-4) + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid color-mix(in oklab, var(--app-border) 70%, transparent);
  background: color-mix(in oklab, var(--app-bg) 78%, transparent);
  backdrop-filter: blur(14px);
}
.call__incoming-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  max-width: 36rem;
  margin-inline: auto;
}
.call__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  max-width: 36rem;
  margin-inline: auto;
}
.call__action {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 52px;
  height: 52px;
  padding-inline: 10px;
  border-radius: var(--app-radius-md);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}
.call__control {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 52px;
  height: 52px;
  padding-inline: 10px;
  border-radius: var(--app-radius-md);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}
.call__hangup {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 52px;
  height: 52px;
  padding-inline: 10px;
  border-radius: var(--app-radius-md);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}
.call__control {
  border: 1px solid var(--app-border);
  background: transparent;
  color: var(--app-text-soft);
}
.call__control--off {
  border-color: color-mix(in oklab, var(--app-danger) 32%, var(--app-border));
  background: var(--app-danger-soft);
  color: var(--app-danger);
}
.call__control--on {
  border-color: color-mix(in oklab, var(--app-success) 32%, var(--app-border));
  background: var(--app-success-soft);
  color: var(--app-success);
}
.call__control--busy {
  opacity: 0.6;
  cursor: default;
}
.call__action--answer {
  border: 1px solid color-mix(in oklab, var(--app-success) 44%, transparent);
  background: var(--app-success);
  color: #000;
}
.call__action--decline {
  border: 1px solid color-mix(in oklab, var(--app-danger) 50%, transparent);
  background: var(--app-danger);
  color: var(--color-white);
}
.call__hangup {
  border: 1px solid color-mix(in oklab, var(--app-danger) 50%, transparent);
  background: var(--app-danger);
  color: var(--color-white);
}
.call__action:active {
  transform: translateY(1px);
}
.call__control:active {
  transform: translateY(1px);
}
.call__hangup:active {
  transform: translateY(1px);
}
.call__action-icon {
  width: 16px;
  height: 16px;
}
.call__control-icon {
  width: 16px;
  height: 16px;
}
.call__hangup-icon {
  width: 16px;
  height: 16px;
}
.call__action-label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  opacity: 0.78;
}
.call__control-label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  opacity: 0.78;
}
.call__hangup-label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  opacity: 0.78;
}
.call__control-icon--spin {
  animation: spin 1s linear infinite;
}
@media (min-width: 40rem) {
  .call__action {
    min-width: 64px;
    height: 58px;
    padding-inline: 12px;
  }
  .call__control {
    min-width: 64px;
    height: 58px;
    padding-inline: 12px;
  }
  .call__hangup {
    min-width: 64px;
    height: 58px;
    padding-inline: 12px;
  }
}
@media (max-width: 25rem) {
  .call__control-label {
    display: none;
  }
  .call__control {
    min-width: 48px;
  }
}
@media (hover: hover) {
  .call__control:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .call__control--off:hover {
    border-color: var(--app-danger);
    color: var(--app-danger);
  }
  .call__control--on:hover {
    border-color: var(--app-success);
    color: var(--app-success);
  }
  .call__action--answer:hover {
    background: color-mix(in oklab, var(--app-success) 86%, #000);
  }
  .call__action--decline:hover {
    background: color-mix(in oklab, var(--app-danger) 86%, #000);
  }
  .call__hangup:hover {
    background: color-mix(in oklab, var(--app-danger) 86%, #000);
  }
}
@media (pointer: coarse) {
  .call__action {
    min-height: var(--app-touch-h);
  }
  .call__control {
    min-height: var(--app-touch-h);
  }
  .call__hangup {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .call__action {
    transition: none;
  }
  .call__control {
    transition: none;
  }
  .call__hangup {
    transition: none;
  }
}
</style>
