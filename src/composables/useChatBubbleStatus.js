import { computed } from "vue";
import { formatSeenByTitle } from "@/lib/chatListUtils";
import { RABTA_EVENT_ID_RE } from "@/lib/rabta";
import { getSendReport, relayAttemptsOf, sendReports } from "@/lib/engine/sendReport.js";

// Everything a bubble reports about delivery: rabta event id resolution,
// live send diagnostics from the replication worker, read-by sets, and the
// status label/color the info dialog and meta row render. `message` and
// `mine` are getters for the owning component's props.
export function useChatBubbleStatus({ message, mine }) {
  const isGroupMessage = computed(() => Boolean(message()?.groupId));
  const clientMsgId = computed(() => String(message()?.id || "").trim());
  const envelopeId = computed(() => String(message()?.wrapId || "").trim());

  const eventId = computed(() => {
    if (isGroupMessage.value) return clientMsgId.value || "—";
    const wrapId = envelopeId.value;
    if (RABTA_EVENT_ID_RE.test(wrapId)) return wrapId;
    if (RABTA_EVENT_ID_RE.test(clientMsgId.value)) return clientMsgId.value;
    return wrapId || clientMsgId.value || "—";
  });

  /** Live send diagnostics for this bubble, fed by the replication worker. */
  const sendKey = computed(() => String(eventId.value || "").toLowerCase());
  const sendReport = computed(() => {
    if (!RABTA_EVENT_ID_RE.test(sendKey.value)) return null;
    // Touch the reactive map so worker updates re-render the report.
    void sendReports.get(sendKey.value)?.updatedAt;
    void sendReports.size;
    return getSendReport(sendKey.value);
  });
  const sendAttempts = computed(() => relayAttemptsOf(sendReport.value));
  const sendError = computed(() => String(sendReport.value?.error || ""));
  const nextRetryLabel = computed(() => {
    const at = Number(sendReport.value?.nextRetryAt) || 0;
    if (!at || at >= Number.MAX_SAFE_INTEGER) return "";
    const delta = Math.max(0, at - Date.now());
    if (delta <= 0) return "retrying now";
    const seconds = Math.ceil(delta / 1000);
    if (seconds < 60) return `retrying in ${seconds}s`;
    return `retrying in ${Math.ceil(seconds / 60)}m`;
  });

  const readByNames = computed(() => message()?.readByNames || []);
  const unreadByNames = computed(() => message()?.unreadByNames || []);
  const unknownByNames = computed(() => message()?.unknownByNames || []);
  const hasFullRead = computed(() => Boolean(message()?.readByPeer || message()?.readByAll));
  const hasPartialRead = computed(
    () => !hasFullRead.value && (message()?.readBy?.length || 0) > 0,
  );
  const seenTickTitle = computed(() => {
    const named = formatSeenByTitle(readByNames.value, hasFullRead.value);
    if (named) return named;
    if (hasFullRead.value) return "Delivered & Seen";
    return "Delivered";
  });

  const seenByCaption = computed(() =>
    formatSeenByTitle(readByNames.value, Boolean(message()?.readByAll)),
  );

  const statusLabel = computed(() => {
    const status = message()?.status;
    if (status === "pending") {
      if (sendReport.value?.state === "timedOut") return "Still trying — no relay answered yet";
      return "In send queue";
    }
    if (status === "sent") {
      const named = formatSeenByTitle(readByNames.value, hasFullRead.value);
      if (named) return named;
      if (hasFullRead.value) return "Delivered & Read";
      return "Sent to relays";
    }
    if (status === "failed") return "Failed to send";
    return mine() ? "Delivered" : "Received";
  });

  const statusColorClass = computed(() => {
    const status = message()?.status;
    if (status === "pending") return "chat-message-bubble__muted";
    if (status === "sent") {
      if (hasFullRead.value) return "chat-message-bubble__info";
      if (hasPartialRead.value) return "chat-message-bubble__muted";
      return "chat-message-bubble__success";
    }
    if (status === "failed") return "chat-message-bubble__danger";
    return "chat-message-bubble__variant-5";
  });

  const fullTimestamp = computed(() => {
    const ts = Number(message()?.ts || message()?.created_at || 0);
    if (!ts) return "—";
    return new Date(ts).toLocaleString();
  });

  return {
    isGroupMessage,
    eventId,
    sendAttempts,
    sendError,
    nextRetryLabel,
    readByNames,
    unreadByNames,
    unknownByNames,
    hasFullRead,
    hasPartialRead,
    seenTickTitle,
    seenByCaption,
    statusLabel,
    statusColorClass,
    fullTimestamp,
  };
}
