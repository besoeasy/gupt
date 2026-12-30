<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppAlertBanner from "@/components/AppAlertBanner.vue";
import CallCenter from "@/components/call/CallCenter.vue";
import CallControls from "@/components/call/CallControls.vue";
import CallHeader from "@/components/call/CallHeader.vue";
import CallSasModal from "@/components/call/CallSasModal.vue";
import { formatCallDuration, useCallDuration } from "@/composables/useCallDuration";
import { useCallMediaElements } from "@/composables/useCallMediaElements";
import { useCallNavigation } from "@/composables/useCallNavigation";
import { normalizePubkey } from "@/lib/crypto";
import { sendContactRequest } from "@/lib/contactRequests";
import { useCallStore } from "@/stores/calls";
import { useIdentityStore } from "@/stores/identity";
import { useProfileStore } from "@/stores/profiles";

const route = useRoute();
const router = useRouter();
const callStore = useCallStore();
const identity = useIdentityStore();
const pendingStart = ref(false);
const sendingContactRequest = ref(false);
const showSasModal = ref(false);
const { displayName, profilePicture, prefetch } = useProfileStore();
const { returnToConversation } = useCallNavigation();

const canScreenShare = computed(
  () => typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getDisplayMedia),
);

const peerPubkey = computed(() => normalizePubkey(String(route.params.peerPubkey || "")));
const peerLabel = computed(() => (peerPubkey.value ? displayName(peerPubkey.value) : "Contact"));
const peerAvatarSrc = computed(() => (peerPubkey.value ? profilePicture(peerPubkey.value) : ""));

const callState = computed(() => callStore.callState);
const callMedia = computed(() => callStore.callMedia);
const isRequesting = computed(() => Boolean(route.query.requesting));
const requestingMode = computed(() => route.query.requesting || "");

const isCallForPeer = computed(() => {
  if (!peerPubkey.value) return false;
  const activePeer = normalizePubkey(callStore.activePeerPubkey);
  return !activePeer || activePeer === peerPubkey.value;
});

const isIncoming = computed(() => callState.value === "incoming" && isCallForPeer.value);
const isActive = computed(
  () =>
    isCallForPeer.value &&
    (isRequesting.value ||
      ["requesting-media", "outgoing", "connecting", "connected"].includes(callState.value)),
);
const isStarting = computed(
  () => pendingStart.value || isRequesting.value || callState.value === "requesting-media",
);
const showCallControls = computed(() => isActive.value || isStarting.value);
const isVideoCall = computed(
  () =>
    requestingMode.value === "video" ||
    callMedia.value.video ||
    callStore.localHasVideo ||
    callStore.remoteHasVideo,
);

const { durationSeconds } = useCallDuration(callState);

const qualityLabel = computed(() => {
  const q = callStore.callQuality;
  if (!q) return "";
  const parts = [];
  if (q.rtt != null) parts.push(`${q.rtt}ms`);
  if (q.packetLoss != null) parts.push(`${q.packetLoss}% loss`);
  if (q.localType && q.remoteType) parts.push(`${q.localType}→${q.remoteType}`);
  if (q.quality && q.quality !== "good") parts.push(q.quality);
  return parts.join(" · ");
});

const stateLabel = computed(() => {
  if (isRequesting.value) {
    return requestingMode.value === "video" ? "Requesting video call…" : "Requesting call…";
  }
  switch (callState.value) {
    case "requesting-media":
      return "Setting up microphone and camera…";
    case "outgoing":
      return callMedia.value.video ? "Calling with video…" : "Calling…";
    case "connecting":
      return "Connecting…";
    case "connected":
      return qualityLabel.value
        ? `${formatCallDuration(durationSeconds.value)} · ${qualityLabel.value}`
        : formatCallDuration(durationSeconds.value);
    case "incoming":
      return callMedia.value.video ? "Incoming video call" : "Incoming voice call";
    default:
      return "No active call";
  }
});

const localVideoEl = ref(null);
const remoteVideoEl = ref(null);
const remoteAudioEl = ref(null);

function setLocalVideoEl(el) {
  localVideoEl.value = el;
}

useCallMediaElements({
  localVideoEl,
  remoteVideoEl,
  remoteAudioEl,
  localCallStream: computed(() => callStore.localCallStream),
  remoteCallStream: computed(() => callStore.remoteCallStream),
});

async function answer() {
  if (!peerPubkey.value) return;
  try {
    await callStore.acceptIncomingCall();
  } catch (e) {
    callStore.callError = e?.message || "Unable to answer call.";
  }
}

function decline() {
  callStore.declineIncomingCall();
  void returnToConversation(peerPubkey.value);
}

function hangup() {
  callStore.hangup();
}

async function goBack() {
  if (callStore.callState === "idle") {
    callStore.hangup();
    await returnToConversation(peerPubkey.value);
    return;
  }
  hangup();
}

watch(
  () => callStore.callState,
  (state, previous) => {
    if (state === "idle" && previous && previous !== "idle" && route.path.startsWith("/call/")) {
      if (callStore.callError) return;
      void returnToConversation(peerPubkey.value);
    }
  },
);

watch(
  peerPubkey,
  (pk) => {
    if (pk) void prefetch([pk]);
  },
  { immediate: true },
);

async function sendContactRequestFromCall() {
  if (sendingContactRequest.value || !peerPubkey.value) return;
  sendingContactRequest.value = true;
  try {
    await sendContactRequest(identity, peerPubkey.value, {
      name: displayName(peerPubkey.value),
    });
    callStore.callError = "";
    callStore.callErrorCode = "";
    await returnToConversation(peerPubkey.value);
  } catch (e) {
    callStore.callError = e?.message || "Could not send contact request.";
  } finally {
    sendingContactRequest.value = false;
  }
}

async function maybeAutoStartFromQuery() {
  if (route.query.requesting) {
    await router.replace({ path: route.path });
    return;
  }

  const mode = String(route.query.start || "");
  if (mode !== "audio" && mode !== "video") return;
  if (!peerPubkey.value || callStore.callState !== "idle" || callStore.callError) return;

  pendingStart.value = true;
  try {
    const check = await callStore.runConnectivityCheck();
    if (!check.ok) {
      callStore.callError = check.warning || "Network check failed. Calls may not connect.";
      return;
    }
    if (mode === "video") await callStore.startVideoCall(peerPubkey.value);
    else await callStore.startAudioCall(peerPubkey.value);
  } catch (e) {
    callStore.callError = e?.message || "Unable to start the call.";
    callStore.callErrorCode = /contact/i.test(callStore.callError) ? "not-contact" : "";
  } finally {
    pendingStart.value = false;
    if (route.query.start) {
      await router.replace({ path: route.path });
    }
  }
}

onMounted(() => {
  void maybeAutoStartFromQuery();
});

onBeforeUnmount(() => {
  if (remoteAudioEl.value) remoteAudioEl.value.srcObject = null;
});
</script>

<template>
  <div class="call">
    <audio v-if="isActive" ref="remoteAudioEl" autoplay playsinline class="call__audio" />

    <div v-if="isActive && isVideoCall" class="call__stage call__stage--video">
      <video
        v-show="callStore.remoteHasVideo"
        ref="remoteVideoEl"
        autoplay
        playsinline
        class="call__remote-video"
      />
      <div v-if="!callStore.remoteHasVideo" class="call__stage-note">
        {{ callState === "connected" ? "Waiting for remote video…" : "Video will appear here." }}
      </div>
    </div>

    <div v-else class="call__stage call__stage--audio" />

    <CallHeader
      :peer-label="peerLabel"
      :state-label="stateLabel"
      :call-state="callState"
      :is-incoming="isIncoming"
      :show-sas="callState === 'connected' && !!callStore.callSas"
      :sas-verified="callStore.sasVerified"
      :sas-emojis="callStore.callSas?.emojis || []"
      @back="goBack"
      @open-sas="showSasModal = true"
    />

    <CallCenter
      :is-active="isActive"
      :is-incoming="isIncoming"
      :is-starting="isStarting"
      :is-video-call="isVideoCall"
      :peer-pubkey="peerPubkey"
      :peer-label="peerLabel"
      :state-label="stateLabel"
      :call-error="callStore.callError"
      :peer-avatar-src="peerAvatarSrc"
      :set-local-video-el="setLocalVideoEl"
      :local-has-video="callStore.localHasVideo"
      :camera-off="callStore.cameraOff"
      :is-screen-sharing="callStore.isScreenSharing"
    />

    <div v-if="callStore.connectivityWarning && callState !== 'connected'" class="call__alert">
      <AppAlertBanner :message="callStore.connectivityWarning" />
    </div>

    <div v-if="callStore.callError" class="call__alert">
      <AppAlertBanner :message="callStore.callError" />
      <button
        v-if="callStore.callErrorCode === 'not-contact' && peerPubkey"
        type="button"
        class="call__retry"
        :disabled="sendingContactRequest"
        @click="sendContactRequestFromCall"
      >
        {{ sendingContactRequest ? "Sending…" : "Send contact request" }}
      </button>
    </div>

    <CallControls
      :is-incoming="isIncoming"
      :show-call-controls="showCallControls"
      :is-active="isActive"
      :can-screen-share="canScreenShare"
      :is-video-call="isVideoCall"
      @answer="answer"
      @decline="decline"
      @hangup="hangup"
    />

    <CallSasModal
      :open="showSasModal && !!callStore.callSas"
      :peer-label="peerLabel"
      @close="showSasModal = false"
    />
  </div>
</template>

<style scoped>
/* Ledger pass: the call is a full-bleed stage with a hairline command rail. */
.call {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100dvh;
  background: var(--app-bg);
  color: var(--app-text);
  overflow: hidden;
}
.call__audio {
  display: none;
}
.call__stage {
  position: absolute;
  inset: 0;
}
.call__stage--video {
  background: #000;
}
.call__stage--audio {
  background:
    radial-gradient(
      120% 80% at 50% 0%,
      color-mix(in oklab, var(--app-surface-soft) 82%, transparent) 0%,
      transparent 60%
    ),
    linear-gradient(to bottom, var(--app-surface) 0%, var(--app-bg) 46%, #000 100%);
}
.call__remote-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.call__stage-note {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding-inline: var(--app-space-5);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  text-align: center;
  color: color-mix(in oklab, var(--app-text) 60%, transparent);
}
.call__alert {
  position: relative;
  z-index: 20;
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding-inline: var(--app-gutter);
}

.call__retry {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  margin-top: 8px;
  padding-inline: 12px;
  border: 1px solid var(--app-text);
  border-radius: var(--app-radius-sm);
  background: var(--app-text);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-bg);
  cursor: pointer;
}

.call__retry:disabled {
  opacity: 0.5;
  cursor: default;
}

.call__retry:focus-visible {
  outline: 2px solid transparent;
  box-shadow: var(--app-focus-ring);
}
</style>
