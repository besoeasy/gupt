<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRouter } from "vue-router";

import AppAlertBanner from "@/components/AppAlertBanner.vue";
import AppConfirmDialog from "@/components/AppConfirmDialog.vue";
import AppSkeleton from "@/components/AppSkeleton.vue";
import CallEventLine from "@/components/chat/CallEventLine.vue";
import CallRequestCard from "@/components/chat/CallRequestCard.vue";
import NewMessagesPill from "@/components/chat/NewMessagesPill.vue";
import LoadOlderButton from "@/components/LoadOlderButton.vue";
import RoboAvatar from "@/components/RoboAvatar.vue";

import ChatConversationHeader from "@/components/chatv2/ChatConversationHeader.vue";
import ChatConversationInfoDrawer from "@/components/chatv2/ChatConversationInfoDrawer.vue";
import ChatMessageList from "@/components/chatv2/ChatMessageList.vue";
import ChatMessageBubble from "@/components/chatv2/ChatMessageBubble.vue";
import ChatComposeBar from "@/components/chatv2/ChatComposeBar.vue";

import { useChatScroll } from "@/composables/useChatScroll";
import { useConversationCompose } from "@/composables/useConversationCompose";
import { useProfileStore } from "@/stores/profiles";
import { useLastSeen } from "@/composables/useLastSeen";
import { useEnrichedConversation } from "@/composables/useEnrichedConversation";
import { useConversationActions } from "@/composables/useConversationActions";
import { useConversationMessages } from "@/composables/useConversationMessages";
import { useConversationReceipts } from "@/composables/useConversationReceipts";
import { useConversationSend } from "@/composables/useConversationSend";
import { usePeerContact } from "@/composables/usePeerContact";
import { useCallStore } from "@/stores/calls";
import { useCallNavigation } from "@/composables/useCallNavigation";
import { useIdentityStore } from "@/stores/identity";

import { collectMemberSeenAt } from "@/lib/chatListUtils";
import { buildReplyMeta } from "@/lib/chatUtils";
import { CHAT_TIMER_DEFAULT_SEC, chatTimerLabel as formatChatTimer } from "@/lib/chatTimer";
import { formatTimeAgo } from "@/lib/lastSeen";
import { normalizePubkey } from "@/lib/crypto";
import { avatarUrl, groupAvatarUrl } from "@/lib/avatar";
import { groupDisplayName } from "@/lib/groupIdentity";
import { putDecCached } from "@/lib/idb";
import { sendNtfyPing } from "@/lib/ping";
import { messenger } from "@/stores/messenger";
import { startAppSync } from "@/lib/sync";

const props = defineProps({
  conversationType: { type: String, required: true }, // "dm" or "group"
  conversationId: { type: String, required: true }, // roomId or groupId
});

const emit = defineEmits(["back"]);

const router = useRouter();
const identity = useIdentityStore();
const profileStore = useProfileStore();
const { displayName, profilePicture, prefetch } = profileStore;
const initPromise = identity.init().then(() => void startAppSync(identity));

const inputText = ref("");
const templateMode = ref("auto");
const error = ref("");
const replyingTo = ref(null);
const editingMessage = ref(null);
const drawerOpen = ref(false);

const composeRef = ref(null);
const messageListRef = ref(null);

const {
  unseenCount,
  onScroll,
  scrollToBottomAfterLayout,
  onMessagesUpdated,
  onLayoutResize,
  settleAtBottom,
  captureScrollHeight,
  restoreScrollAfterPrepend,
} = useChatScroll(() => messageListRef.value?.$el ?? null);

const callStore = useCallStore();
const { openCallSurface } = useCallNavigation();


// DM vs Group Computation
const isGroup = computed(() => props.conversationType === "group");
const targetId = computed(() => props.conversationId);

const chatTimerSec = computed(() =>
  Number(messenger.chatTimers[targetId.value]?.ttlSec || CHAT_TIMER_DEFAULT_SEC),
);
const chatTimerText = computed(() => formatChatTimer(chatTimerSec.value));

async function updateChatTimer(sec) {
  if (isGroup.value || !targetId.value) return;
  try {
    await messenger.setChatTimer(identity, targetId.value, sec);
    error.value = "";
  } catch (err) {
    error.value = err?.message || "Could not update the message timer.";
  }
}

// Hydration Watcher
watch(
  [targetId, isGroup],
  ([id, grp]) => {
    if (!id) return;
    if (grp) {
      void messenger.hydrateGroup(id);
      messenger.setActiveConversation(id);
      void messenger.markGroupSeen(id);
    } else {
      void messenger.hydrateRoom(id);
      messenger.setActiveConversation(id);
      void messenger.markConversationSeen(id);
    }
  },
  { immediate: true },
);

// DM Room & Peer Info
const roomInfo = computed(() =>
  !isGroup.value ? messenger.roomMeta[targetId.value] || null : null,
);
const rawDmMessages = computed(() =>
  !isGroup.value ? messenger.roomMessages[targetId.value] || [] : [],
);

const peerPubkey = computed(() => {
  if (isGroup.value) return "";
  const fromMeta = roomInfo.value?.peerPubkey ?? "";
  if (fromMeta) return fromMeta;
  const rows = rawDmMessages.value;
  return (
    rows.find((r) => r.peerPubkey)?.peerPubkey ||
    rows.find((r) => !r.mine && r.sender)?.sender ||
    ""
  );
});

const {
  lastSeenLabel,
  loading: lastSeenLoading,
  refresh: refreshLastSeen,
} = useLastSeen(peerPubkey);

const {
  loading: loadingEnrichment,
  relayEventCount,
  lastActivitySec,
  peerBio,
  peerWebsite,
  relayLatencyMs,
  relayNodeId,
  syncParity,
  syncParityLabel,
  refreshEnrichedData,
} = useEnrichedConversation(
  targetId,
  isGroup,
  peerPubkey,
  computed(() => messages.value.length),
);

const groupTitle = computed(() =>
  isGroup.value ? groupDisplayName(targetId.value, Object.keys(messenger.groupMeta)) : "Group",
);

const roomTitle = computed(() => {
  if (isGroup.value) return groupTitle.value;
  return peerPubkey.value ? displayName(peerPubkey.value) : roomInfo.value?.name || "Conversation";
});

// Group Info
const group = computed(() => (isGroup.value ? messenger.groupMeta[targetId.value] || null : null));
const rawGroupMessages = computed(() =>
  isGroup.value ? messenger.groupMessages[targetId.value] || [] : [],
);
const groupAvatarSrc = computed(() =>
  groupAvatarUrl(group.value?.groupId || targetId.value || "group"),
);
const groupMemberCount = computed(() =>
  Number(group.value?.memberCount || group.value?.members?.length || 0),
);
const selfPubkey = computed(() => normalizePubkey(identity.pubkeyHex) || "");

const isActiveMember = computed(() =>
  isGroup.value
    ? Boolean(selfPubkey.value && group.value?.members?.includes(selfPubkey.value)) &&
      !group.value?.removedAt
    : true,
);

watch(
  peerPubkey,
  (pk) => {
    if (!pk || isGroup.value) return;
    void prefetch([pk]);
    void messenger.refreshPeer(pk);
  },
  { immediate: true },
);

const { contactSaving, contactSaved, isPeerContact, handleAddContact, openPeerProfile } =
  usePeerContact({
    identity,
    peerPubkey,
    isGroup,
    displayName,
    initPromise,
    drawerOpen,
    router,
    onError: (msg) => {
      error.value = msg;
    },
  });

watch(
  () => group.value?.members,
  (members) => {
    if (!isGroup.value || !members?.length) return;
    void prefetch(members);
  },
  { immediate: true },
);

watch(
  () => rawDmMessages.value.filter((row) => !row.mine).length,
  (count, prev) => {
    if (count > (prev || 0)) void refreshLastSeen();
  },
);

const memberSeenAt = computed(() =>
  isGroup.value ? collectMemberSeenAt(rawGroupMessages.value, selfPubkey.value) : new Map(),
);

function memberSeenLabel(pubkey) {
  if (pubkey === selfPubkey.value) return "You";
  const ts = memberSeenAt.value.get(pubkey);
  // Receipts expire after 30 days, so an absent one is "no record", not proof
  // that the member never read.
  if (!ts) return "No recent read";
  return `Seen ${formatTimeAgo(Math.floor(ts / 1000))}`;
}

const {
  messages,
  visibleMessages,
  visibleMessagesWithSeparators,
  hasMoreToLoad,
  hasMoreOlder,
  loadingOlder,
  messagesLoading,
  oldestTs,
  sentCount,
  isTrusted,
  loadOlderMessages,
} = useConversationMessages({
  isGroup,
  targetId,
  rawDmMessages,
  rawGroupMessages,
  group,
  selfPubkey,
  peerPubkey,
  identity,
  initPromise,
  displayName,
  onError: (msg) => {
    error.value = msg;
  },
  captureScrollHeight,
  restoreScrollAfterPrepend,
});

// Compose hook
const {
  uploadLoading,
  uploadStatus,
  batchConfirmCount,
  resolveBatchConfirm,
  cancelUpload,
  isRecording,
  recordingSeconds,
  audioLevels,
  cancelVoiceRecording,
  handleToggleRecording,
  handleFileSelected,
  locationDraft,
  handleRequestLocation,
  setLocationPrecision,
  cancelLocation,
  handleSendLocation,
  downloadMedia,
  retryMedia,
  mediaBlobUrls,
  mediaProgress,
  decryptFailed,
  previewUnsupported,
  preloadMedia,
  setMediaVisible,
  handleMediaDecodeError,
  messageMemoDeps,
  cleanupCompose,
} = useConversationCompose({
  initPromise,
  onError: (msg) => {
    error.value = msg;
  },
  getReplyMeta: () => buildReplyMeta(replyingTo.value),
  clearReply: () => {
    replyingTo.value = null;
  },
  deliverEncryptedPayload: async (payload, { rawBuf, mimeType }) => {
    // Seed the decrypted bytes into the cache and let the normal render path
    // pick them up. Binding the blob URL here instead would skip
    // decryptMediaAttachment entirely, so a sent attachment would render from a
    // private shortcut: no mediaProgress, no key/nonce/blobHash validation, and none
    // of the fetch retry that an attachment received from someone else gets.
    // Seeding makes both directions hit the same cache branch of the pipeline.
    const mime = mimeType || payload?.media?.mime;
    // Await the cache write before rendering: preloadMedia reads it immediately,
    // and a miss would send us back to the relays for bytes already in memory.
    const bindBlob = async (row) => {
      if (!row?.id || !rawBuf) return;
      await putDecCached(row.id, rawBuf, mime);
      preloadMedia(row);
    };

    if (isGroup.value) {
      await messenger.sendGroupMessage(identity, targetId.value, payload, {
        onOptimistic(row) {
          void bindBlob(row);
        },
        onConfirmed(confirmed) {
          void bindBlob(confirmed);
        },
      });
    } else {
      if (!peerPubkey.value) throw new Error("No recipient for this conversation.");
      // The optimistic DM row already carries the confirmed event id, so
      // seeding it here covers the published row too.
      await messenger.sendDirectMessage(identity, peerPubkey.value, payload, {
        onOptimistic(row) {
          void bindBlob(row);
        },
      });
    }
  },
});

// Mentions for groups
const mentionableUsers = computed(() => {
  if (!isGroup.value || !group.value?.members) return [];
  return group.value.members
    .filter((pk) => pk !== selfPubkey.value)
    .map((pk) => ({ pubkey: pk, name: displayName(pk) }))
    .filter((u) => Boolean(u.name));
});

// Call helpers
const callState = computed(() => callStore.callState);
const canStartCall = computed(
  () =>
    Boolean(peerPubkey.value) &&
    isTrusted.value &&
    callState.value === "idle" &&
    !sending.value &&
    !uploadLoading.value &&
    !isRecording.value,
);

const pingSending = ref(false);
const pingSent = ref(false);
const pingCooldown = ref(false);
let pingSentTimer = null;
let pingCooldownTimer = null;

const canPing = computed(
  () => !isGroup.value && Boolean(peerPubkey.value) && Boolean(identity.pubkeyHex),
);

const pingLabel = computed(() => {
  if (pingSent.value) return "Ping sent";
  if (pingCooldown.value) return "Ping sent · wait a bit";
  if (pingSending.value) return "Sending ping…";
  return "Ping · wake them via ntfy";
});

async function handlePing() {
  if (!canPing.value || pingCooldown.value || pingSending.value) return;
  await initPromise;
  pingSending.value = true;
  error.value = "";
  try {
    await sendNtfyPing({
      peerPubkey: peerPubkey.value,
      senderPubkeyHex: identity.pubkeyHex,
      senderName: identity.profileName,
    });
    pingSent.value = true;
    pingCooldown.value = true;
    clearTimeout(pingSentTimer);
    clearTimeout(pingCooldownTimer);
    pingSentTimer = setTimeout(() => {
      pingSent.value = false;
    }, 3000);
    pingCooldownTimer = setTimeout(
      () => {
        pingCooldown.value = false;
      },
      5 * 60 * 1000,
    );
  } catch (err) {
    error.value = err.message || "Failed to send ping.";
  } finally {
    pingSending.value = false;
  }
}

const {
  handleAcceptCallRequest,
  handleDeclineCallRequest,
  handleMediaVisibility,
  isConsecutive,
  handleMessageExpired,
  handleRetrySend,
  handleMediaError,
  startAudioCall,
  startVideoCall,
} = useConversationActions({
  identity,
  initPromise,
  isGroup,
  targetId,
  peerPubkey,
  selfPubkey,
  callStore,
  openCallSurface,
  setMediaVisible,
  handleMediaDecodeError,
  onError: (msg) => {
    error.value = msg;
  },
});

const { sending, handleReply, handleEdit, cancelReply, handleReact, sendMessage } =
  useConversationSend({
    identity,
    initPromise,
    isGroup,
    targetId,
    peerPubkey,
    inputText,
    templateMode,
    replyingTo,
    editingMessage,
    composeRef,
    uploadLoading,
    isRecording,
    onError: (msg) => {
      error.value = msg;
    },
  });

// Watchers
watch(
  visibleMessages,
  (rows, prevRows = []) => {
    // Note: Viewport-aware preloading via @visible on ChatMessageBubble
    // replaces the eager full-history iteration, preventing 100 simultaneous downloads.
    onMessagesUpdated(rows, prevRows, { loadingOlder: loadingOlder.value });
  },
  { immediate: true },
);

useConversationReceipts({
  messages,
  isGroup,
  targetId,
  peerPubkey,
  identity,
  group,
  selfPubkey,
  isActiveMember,
});

onBeforeUnmount(() => {
  messenger.setActiveConversation("");
  cleanupCompose();
  clearTimeout(pingSentTimer);
  clearTimeout(pingCooldownTimer);
});
</script>

<template>
  <div class="chat-conversation__shell">
    <!-- Header -->
    <ChatConversationHeader
      :is-group="isGroup"
      :title="roomTitle"
      :peer-pubkey="peerPubkey"
      :peer-avatar="profilePicture(peerPubkey)"
      :group-avatar="groupAvatarSrc"
      :group-id="group?.groupId || targetId"
      :last-seen-label="lastSeenLabel"
      :last-seen-loading="lastSeenLoading"
      :sent-count="sentCount"
      :is-trusted="isTrusted"
      :member-count="groupMemberCount"
      :can-start-call="canStartCall"
      :timer-label="!isGroup && chatTimerSec !== CHAT_TIMER_DEFAULT_SEC ? chatTimerText : ''"
      :can-ping="canPing"
      :ping-label="pingLabel"
      :ping-sent="pingSent"
      :ping-cooldown="pingCooldown"
      :ping-sending="pingSending"
      @back="emit('back')"
      @start-audio-call="startAudioCall"
      @start-video-call="startVideoCall"
      @ping="handlePing"
      @toggle-drawer="drawerOpen = !drawerOpen"
    />

    <!-- Main Container -->
    <div class="chat-conversation__body">
      <section class="chat-conversation__thread">
        <ChatMessageList
          ref="messageListRef"
          :items="visibleMessagesWithSeparators"
          :item-memo-deps="
            (item, index) => [
              ...messageMemoDeps(item, index),
              item?.sender ? displayName(item.sender) : '',
              item?.sender ? !!profileStore.profiles[item.sender]?.name : false,
            ]
          "
          @scroll="onScroll"
          @reach-top="loadOlderMessages"
          @layout-resize="onLayoutResize"
        >
          <template #header>
            <div v-if="isGroup" class="chat-conversation__group-intro">
              <div class="chat-conversation__group-avatar">
                <RoboAvatar :src="groupAvatarSrc" size="xl" />
              </div>
              <p class="chat-conversation__group-title">
                {{ groupTitle }}
              </p>
              <p class="chat-conversation__group-lede">
                Private encrypted group chat — each message is one event encrypted to every member.
              </p>
            </div>
          </template>

          <template #before-list>
            <AppAlertBanner v-if="error" :message="error" class="chat-conversation__alert" />
            <LoadOlderButton
              v-if="hasMoreToLoad && oldestTs"
              :loading="loadingOlder"
              @click="loadOlderMessages"
            />
          </template>

          <template #empty>
            <div v-if="messagesLoading" class="chat-conversation__loading" role="status">
              <span class="chat-conversation__visually-hidden">Loading messages…</span>
              <div class="chat-conversation__skeleton-row chat-conversation__skeleton-row--center" aria-hidden="true">
                <AppSkeleton class="chat-conversation__skeleton-pill" />
              </div>
              <div class="chat-conversation__skeleton-row chat-conversation__skeleton-row--start" aria-hidden="true">
                <AppSkeleton class="chat-conversation__skeleton-bar--wide" />
              </div>
              <div class="chat-conversation__skeleton-row chat-conversation__skeleton-row--end" aria-hidden="true">
                <AppSkeleton class="chat-conversation__skeleton-bar--narrow" />
              </div>
              <div class="chat-conversation__skeleton-row chat-conversation__skeleton-row--start" aria-hidden="true">
                <AppSkeleton class="chat-conversation__skeleton-bar--tall" />
              </div>
              <div class="chat-conversation__skeleton-row chat-conversation__skeleton-row--end" aria-hidden="true">
                <AppSkeleton class="chat-conversation__skeleton-bar--half" />
              </div>
            </div>
            <div v-else class="chat-conversation__empty">
              No messages yet. Say hello!
            </div>
          </template>

          <template #item="{ item, prevItem }">
            <div v-if="item.__dateSeparator" class="chat-conversation__date-rule">
              <span
                class="chat-conversation__date-label"
              >
                {{ item.label }}
              </span>
            </div>
            <CallEventLine v-else-if="item.type === 'call-event'" :message="item" />
            <CallRequestCard
              v-else-if="item.type === 'call-request'"
              :message="item"
              @accept="handleAcceptCallRequest"
              @decline="handleDeclineCallRequest"
            />
            <div v-else :id="'msg-' + item.id">
              <ChatMessageBubble
                :message="item"
                :mine="item.mine || item.sender === selfPubkey"
                :is-consecutive="isConsecutive(item, prevItem)"
                :blob-url="mediaBlobUrls[item.id] || null"
                :media-progress="mediaProgress[item.id] || null"
                :has-failed="!!decryptFailed[item.id]"
                :preview-unavailable="!!previewUnsupported[item.id]"
                :show-sender-name="
                  isGroup ||
                  (!(item.mine || item.sender === selfPubkey) &&
                    !!profileStore.profiles[item.sender]?.name)
                "
                :sender-name="displayName(item.sender)"
                :sender-avatar="profilePicture(item.sender) || avatarUrl(item.sender)"
                @download="downloadMedia"
                @retry="retryMedia"
                @retry-send="handleRetrySend"
                @reply="handleReply"
                @react="handleReact"
                @edit="handleEdit"
                @image-load="onLayoutResize"
                @visible="preloadMedia"
                @media-visibility="handleMediaVisibility"
                @media-error="handleMediaError"
                @expired="handleMessageExpired"
              />
            </div>
          </template>
        </ChatMessageList>

        <NewMessagesPill :count="unseenCount" @click="scrollToBottomAfterLayout('smooth')" />

        <ChatComposeBar
          ref="composeRef"
          v-model="inputText"
          v-model:template-mode="templateMode"
          :disabled="!isActiveMember || uploadLoading"
          :is-recording="isRecording"
          :recording-seconds="recordingSeconds"
          :audio-levels="audioLevels"
          :upload-status="uploadStatus"
          :mentionable-users="mentionableUsers"
          :replying-to="replyingTo"
          :location-draft="locationDraft"
          :show-timer="!isGroup"
          :timer-sec="chatTimerSec"
          @send="sendMessage"
          @update:timer="updateChatTimer"
          @file-selected="handleFileSelected"
          @toggle-recording="handleToggleRecording"
          @cancel-recording="cancelVoiceRecording"
          @cancel-reply="cancelReply"
          @cancel-upload="cancelUpload"
          @request-location="handleRequestLocation"
          @set-location-precision="setLocationPrecision"
          @send-location="handleSendLocation"
          @cancel-location="cancelLocation"
        />
      </section>

      <!-- Enriched Conversation Info Drawer (Live Rabta Telemetry for DMs and Groups) -->
      <ChatConversationInfoDrawer
        :open="drawerOpen"
        :is-group="isGroup"
        :title="roomTitle"
        :peer-pubkey="peerPubkey"
        :peer-avatar="profilePicture(peerPubkey)"
        :group-avatar="groupAvatarSrc"
        :group="group"
        :display-name="displayName"
        :last-seen-label="lastSeenLabel"
        :last-activity-sec="lastActivitySec"
        :peer-bio="peerBio"
        :peer-website="peerWebsite"
        :relay-event-count="relayEventCount"
        :relay-latency-ms="relayLatencyMs"
        :relay-node-id="relayNodeId"
        :sync-parity="syncParity"
        :sync-parity-label="syncParityLabel"
        :loading-enrichment="loadingEnrichment"
        :member-seen-at="memberSeenAt"
        :self-pubkey="selfPubkey"
        :timer-sec="chatTimerSec"
        :is-contact="isPeerContact"
        :contact-saving="contactSaving"
        :contact-saved="contactSaved"
        @close="drawerOpen = false"
        @refresh="refreshEnrichedData"
        @update:timer="updateChatTimer"
        @add-contact="handleAddContact"
        @view-profile="openPeerProfile"
      />

      <AppConfirmDialog
        :open="batchConfirmCount > 0"
        title="Send many files?"
        :message="`Send ${batchConfirmCount} files? Each file is sent as a separate message.`"
        confirm-label="Send"
        tone="neutral"
        @confirm="resolveBatchConfirm(true)"
        @cancel="resolveBatchConfirm(false)"
      />
    </div>
  </div>
</template>

<style scoped>
.chat-conversation__shell {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: var(--app-bg);
  color: var(--app-text);
}

.chat-conversation__body {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.chat-conversation__thread {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.chat-conversation__group-intro {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
  padding-block: 1.5rem;
  text-align: center;
}

.chat-conversation__group-avatar {
  overflow: hidden;
  border: 1px solid var(--app-surface-raised);
  border-radius: 18px;
}

.chat-conversation__group-title {
  font-size: 0.9375rem;
  font-weight: 500;
  line-height: 1.55;
  letter-spacing: -0.025em;
  color: var(--app-text);
}

.chat-conversation__group-lede {
  max-width: 24rem;
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--app-muted);
}

.chat-conversation__alert {
  margin-bottom: 0.75rem;
}

.chat-conversation__loading {
  padding-inline: 0.25rem;
}

.chat-conversation__loading > :not(:last-child) {
  margin-bottom: 0.75rem;
}

.chat-conversation__visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.chat-conversation__skeleton-row {
  display: flex;
}

.chat-conversation__skeleton-row--start {
  justify-content: flex-start;
}

.chat-conversation__skeleton-row--center {
  justify-content: center;
}

.chat-conversation__skeleton-row--end {
  justify-content: flex-end;
}

.chat-conversation__skeleton-pill {
  width: 5rem;
  height: 1rem;
  border-radius: 9999px;
}

.chat-conversation__skeleton-bar--wide {
  width: 60%;
  height: 3rem;
  border-radius: 22px;
  border-bottom-left-radius: var(--app-radius-md);
}

.chat-conversation__skeleton-bar--narrow {
  width: 40%;
  height: 2.5rem;
  border-radius: 22px;
  border-bottom-right-radius: var(--app-radius-md);
}

.chat-conversation__skeleton-bar--tall {
  width: 66.6667%;
  height: 4rem;
  border-radius: 22px;
  border-bottom-left-radius: var(--app-radius-md);
}

.chat-conversation__skeleton-bar--half {
  width: 50%;
  height: 2.5rem;
  border-radius: 22px;
  border-bottom-right-radius: var(--app-radius-md);
}

.chat-conversation__empty {
  padding-block: 3rem;
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.5;
  letter-spacing: 0.06em;
  text-align: center;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.chat-conversation__date-rule {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--app-space-3);
  margin-block: var(--app-space-6);
  padding-inline: 0.25rem;
}

.chat-conversation__date-rule::before,
.chat-conversation__date-rule::after {
  content: "";
  flex: 1;
  height: 1px;
  background-color: var(--app-border);
}

.chat-conversation__date-label {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  white-space: nowrap;
  user-select: none;
  color: var(--app-muted-2);
}

[data-theme="light"] .chat-conversation__date-label,
[data-theme="light"] .chat-conversation__empty {
  color: var(--app-muted);
}
</style>

