import { computed, watch, onBeforeUnmount } from "vue";
import { latestVisibleChatTs } from "@/lib/chatListUtils";
import { messenger } from "@/stores/messenger";

// Read receipts for the open conversation: DM receipts fire once per peer
// message (skipping the backlog on first load and anything over an hour
// old); group receipts debounce through the messenger's read-receipt queue.
export function useConversationReceipts({
  messages,
  isGroup,
  targetId,
  peerPubkey,
  identity,
  group,
  selfPubkey,
  isActiveMember,
}) {
  const processedReceiptIds = new Set();
  const ONE_HOUR_MS = 60 * 60 * 1000;
  const GROUP_RECEIPT_DEBOUNCE_MS = 1500;

  watch(
    () => messages.value.length,
    (newLen, oldLen) => {
      if (isGroup.value || !peerPubkey.value || !identity.pubkeyHex) return;
      const msgs = messages.value;
      if (!msgs || msgs.length === 0) return;

      const peerMsgs = msgs.filter(
        (m) =>
          !m.mine &&
          (m.type === "text" ||
            m.type === "media" ||
            m.type === "voice" ||
            m.type === "call-event"),
      );

      if (oldLen === undefined) {
        for (let i = 0; i < peerMsgs.length - 1; i++) {
          processedReceiptIds.add(peerMsgs[i].id);
        }
      }

      const peer = peerPubkey.value;
      const now = Date.now();
      const sender = { privkeyHex: identity.privkeyHex, pubkeyHex: identity.pubkeyHex };

      for (const m of peerMsgs) {
        if (!processedReceiptIds.has(m.id)) {
          processedReceiptIds.add(m.id);
          const msgTs = Number(m.ts || m.created_at || 0);
          if (msgTs && now - msgTs > ONE_HOUR_MS) {
            continue;
          }
          void messenger
            .sendDirectMessage(sender, peer, {
              type: "read",
              replyTo: m.id,
              ts: Date.now(),
            })
            .catch(() => {});
        }
      }
    },
    { immediate: true },
  );

  const lastVisibleMsgTs = computed(() => latestVisibleChatTs(messages.value));

  let groupReceiptTimer = null;
  let pendingGroupReceipt = null;

  function clearGroupReceiptTimer() {
    if (groupReceiptTimer) {
      clearTimeout(groupReceiptTimer);
      groupReceiptTimer = null;
    }
  }

  function flushGroupReadReceipt() {
    const pending = pendingGroupReceipt;
    pendingGroupReceipt = null;
    clearGroupReceiptTimer();
    if (!pending?.groupId || !pending.lastReadTs || !identity.pubkeyHex) return;
    messenger.sendGroupReadReceipt(identity, pending.groupId, pending.lastReadTs);
  }

  function scheduleGroupReadReceipt(groupId, lastReadTs) {
    const now = Date.now();
    if (!groupId || !lastReadTs || now - lastReadTs > ONE_HOUR_MS) return;
    pendingGroupReceipt = { groupId, lastReadTs };
    if (groupReceiptTimer) return;
    groupReceiptTimer = setTimeout(() => {
      groupReceiptTimer = null;
      flushGroupReadReceipt();
    }, GROUP_RECEIPT_DEBOUNCE_MS);
  }

  watch(
    [isGroup, targetId, lastVisibleMsgTs, () => identity.pubkeyHex, isActiveMember],
    ([grp, id, lastReadTs, pk, active], previous) => {
      const prevId = previous?.[1];
      if (prevId && prevId !== id) flushGroupReadReceipt();
      if (!grp || !id || !pk || !active) return;
      const others = (group.value?.members || []).filter((m) => m && m !== selfPubkey.value);
      if (!others.length) return;
      scheduleGroupReadReceipt(id, lastReadTs);
    },
    { immediate: true },
  );

  onBeforeUnmount(() => {
    flushGroupReadReceipt();
  });
}
