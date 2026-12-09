<script setup>
import RoboAvatar from "@/components/RoboAvatar.vue";

defineProps({
  isActive: { type: Boolean, default: false },
  isIncoming: { type: Boolean, default: false },
  isStarting: { type: Boolean, default: false },
  isVideoCall: { type: Boolean, default: false },
  peerPubkey: { type: String, default: "" },
  peerLabel: { type: String, default: "" },
  stateLabel: { type: String, default: "" },
  callError: { type: String, default: "" },
  peerAvatarSrc: { type: String, default: "" },
  localVideoEl: { type: Object, default: null },
  localHasVideo: { type: Boolean, default: false },
  cameraOff: { type: Boolean, default: false },
  isScreenSharing: { type: Boolean, default: false },
});
</script>

<template>
  <main class="call__main">
    <div v-if="!isActive && !isIncoming && !isStarting" class="call__idle">
      <RoboAvatar
        v-if="peerPubkey"
        :pubkey="peerPubkey"
        :src="peerAvatarSrc"
        size="xxl"
        :hoverable="false"
      />
      <p v-if="callError" class="call__error">{{ callError }}</p>
      <p class="call__hint">
        Start a voice or video call from the conversation screen, or wait for an incoming call.
      </p>
    </div>

    <div v-else-if="isStarting && !isActive && !isIncoming" class="call__idle">
      <RoboAvatar
        v-if="peerPubkey"
        :pubkey="peerPubkey"
        :src="peerAvatarSrc"
        size="xxl"
        :hoverable="false"
      />
      <p class="call__starting">
        <span class="call__starting-dot" aria-hidden="true" />
        Starting call…
      </p>
    </div>

    <div v-else-if="isIncoming || !isVideoCall" class="call__contact">
      <RoboAvatar
        v-if="peerPubkey"
        :pubkey="peerPubkey"
        :src="peerAvatarSrc"
        size="hero"
        :hoverable="false"
        class="call__avatar"
      />
      <div class="call__contact-text">
        <h1 class="call__contact-name">{{ peerLabel }}</h1>
        <p class="call__contact-state">{{ stateLabel }}</p>
      </div>
    </div>

    <!-- Local PiP on video / screen share calls -->
    <div v-if="isActive && (isVideoCall || isScreenSharing)" class="call__pip">
      <video
        v-show="localHasVideo && (!cameraOff || isScreenSharing)"
        :ref="(el) => (localVideoEl.value = el)"
        autoplay
        playsinline
        muted
        class="call__local-video"
        :class="isScreenSharing ? '' : 'call__local-video--mirror'"
      />
      <div
        v-if="(!localHasVideo || cameraOff) && !isScreenSharing"
        class="call__pip-note"
      >
        Camera off
      </div>
    </div>
  </main>
</template>

<style scoped>
/* ---- Main ---- */
.call__main {
  position: relative;
  z-index: 10;
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  max-width: 60rem;
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
}
.call__idle {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--app-space-4);
  max-width: 24rem;
  text-align: center;
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}
.call__error {
  margin: 0;
  padding: 7px 11px;
  border: 1px solid color-mix(in oklab, var(--app-danger) 30%, var(--app-border));
  border-radius: var(--app-radius-sm);
  background: var(--app-danger-soft);
  font-size: 11px;
  line-height: 1.55;
  color: var(--app-danger);
}
.call__hint {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted-2);
}
.call__starting {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
.call__starting-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--app-warning);
  animation: ledger-dot-pulse 1.4s var(--app-ease-standard) infinite;
}
.call__contact {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--app-space-4);
  text-align: center;
  animation: ledger-rise 460ms var(--app-ease-emphasized) both;
}
.call__contact-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.call__contact-name {
  margin: 0;
  font-size: var(--app-text-display);
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: var(--app-tracking-display);
  color: var(--app-text);
}
.call__contact-state {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.call__pip {
  position: absolute;
  right: var(--app-space-4);
  bottom: 78px;
  z-index: 20;
  width: 104px;
  height: 142px;
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  overflow: hidden;
  box-shadow: 0 18px 40px -24px rgba(0, 0, 0, 0.6);
  animation: ledger-rise 360ms var(--app-ease-emphasized) both;
}
.call__local-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.call__local-video--mirror {
  transform: scaleX(-1);
}
.call__pip-note {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
@media (min-width: 40rem) {
  .call__pip {
    right: var(--app-space-6);
    bottom: 92px;
    width: 128px;
    height: 172px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .call__idle {
    animation: none;
  }
  .call__contact {
    animation: none;
  }
  .call__pip {
    animation: none;
  }
  .call__starting-dot {
    animation: none;
  }
}
</style>
