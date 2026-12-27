import { messenger } from "@/stores/messenger";
import { CONTACT_LINK_ROW_TYPES } from "@/lib/contactLink";

// Bubble and header actions for a conversation: media visibility/error
// plumbing into the compose hook, expiry and retry handling, consecutive
// grouping, and call start/accept/decline.
export function useConversationActions({
  initPromise,
  isGroup,
  targetId,
  peerPubkey,
  selfPubkey,
  callStore,
  openCallSurface,
  setMediaVisible,
  handleMediaDecodeError,
  onError,
}) {
  function handleAcceptCallRequest(message) {
    callStore.acceptCallRequest(message);
    void openCallSurface(message.sender);
  }

  function handleDeclineCallRequest(message) {
    callStore.declineCallRequest(message);
  }

  /** A bubble reports when its attachment enters or leaves the viewport, which
   *  drives the quiet 8 s retry for attachments that failed to load. */
  function handleMediaVisibility(payload) {
    if (!payload?.message) return;
    setMediaVisible(payload.message, Boolean(payload.visible));
  }

  /** A visible countdown reached zero. Drop the message now instead of leaving
   *  an expired copy on screen until the ten-second sweep gets to it. */
  function isConsecutive(item, prev) {
    if (!item || !prev) return false;
    if (item.__dateSeparator || prev.__dateSeparator) return false;
    if (item.type === "call-event" || item.type === "call-request") return false;
    if (prev.type === "call-event" || prev.type === "call-request") return false;
    if (CONTACT_LINK_ROW_TYPES.has(item.type) || CONTACT_LINK_ROW_TYPES.has(prev.type)) return false;
    if (
      (item.mine || item.sender === selfPubkey.value) !==
      (prev.mine || prev.sender === selfPubkey.value)
    )
      return false;
    if ((item.sender || "") !== (prev.sender || "")) return false;
    const dt = Number(item.ts || 0) - Number(prev.ts || 0);
    return dt >= 0 && dt < 5 * 60 * 1000;
  }

  function handleMessageExpired(message) {
    if (isGroup.value || !message?.id) return;
    void messenger.expireMessagesNow(targetId.value, message.id, Number(message.expiresAt || 0));
  }

  /** Manual resend from Message Info after the queue marked a message failed. */
  async function handleRetrySend(message) {
    if (!message?.id) return;
    const ok = await messenger.retryMessage(message.id);
    if (!ok) onError("This message is no longer in the send queue.");
  }

  /** The browser could not decode an attachment it was given: repair the cached
   *  copy once, then fall back to the retry card. */
  function handleMediaError(message) {
    if (!message?.id) return;
    void handleMediaDecodeError(message);
  }

  async function startAudioCall() {
    if (!peerPubkey.value) return;
    await initPromise;
    try {
      await Promise.all([
        callStore.startAudioCall(peerPubkey.value),
        openCallSurface(peerPubkey.value, { requesting: "audio" }),
      ]);
    } catch (e) {
      onError(e.message || "Unable to start call.");
    }
  }

  async function startVideoCall() {
    if (!peerPubkey.value) return;
    await initPromise;
    try {
      await Promise.all([
        callStore.startVideoCall(peerPubkey.value),
        openCallSurface(peerPubkey.value, { requesting: "video" }),
      ]);
    } catch (e) {
      onError(e.message || "Unable to start video call.");
    }
  }

  return {
    handleAcceptCallRequest,
    handleDeclineCallRequest,
    handleMediaVisibility,
    isConsecutive,
    handleMessageExpired,
    handleRetrySend,
    handleMediaError,
    startAudioCall,
    startVideoCall,
  };
}
