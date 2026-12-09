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
import { useCallStore } from "@/stores/calls";
import { useProfileStore } from "@/stores/profiles";

const route = useRoute();
const router = useRouter();
const callStore = useCallStore();
const pendingStart = ref(false);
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

    <!-- Remote video -->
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

    <!-- Audio / idle backdrop -->
    <div v-else class="call__stage call__stage--audio" />

    <!-- Top bar -->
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

    <!-- Center content -->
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
      :set-local-video-el="(el) => (localVideoEl.value = el)"
      :local-has-video="callStore.localHasVideo"
      :camera-off="callStore.cameraOff"
      :is-screen-sharing="callStore.isScreenSharing"
    />

    <div v-if="callStore.connectivityWarning && callState !== 'connected'" class="call__alert">
      <AppAlertBanner :message="callStore.connectivityWarning" />
    </div>

    <div v-if="callStore.callError" class="call__alert">
      <AppAlertBanner :message="callStore.callError" />
    </div>

    <!-- Controls -->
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

    <!-- SAS Verification Modal -->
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
/* ---- Stage ---- */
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
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  text-align: center;
  color: color-mix(in oklab, var(--app-text) 60%, transparent);
}
/* ---- Alerts ---- */
.call__alert {
  position: relative;
  z-index: 20;
  width: 100%;
  max-width: 60rem;
  margin-inline: auto;
  padding-inline: var(--app-space-4);
}
</style>
