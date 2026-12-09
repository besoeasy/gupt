import { hasSendTrace, logSendStage, startSendTrace } from "@/lib/sendTrace";
import { isEventReplicated, retryOutboxEvent } from "@/lib/idb";
import { waitForRelayAck } from "@/lib/engine";
import {
  SEND_VISIBLE_TIMEOUT_MS,
  getSendReport,
  markSendComplete,
  markSendTimedOut,
  trackSend,
} from "@/lib/engine/sendReport.js";
import { wakeEngine } from "@/lib/engine/bridge";
import { groupMessages, roomMessages } from "./state.js";
import { markMessageStatus } from "./rows.js";
import { outboxStatusById, rememberOutboxFailed, rememberOutboxPending } from "./outboxStatus.js";

/** First relay ack upgrades the bubble. The visible timeout below only flips
 * the label to failed; the durable outbox row keeps retrying, and a later ack
 * still upgrades the message to sent. */
export function watchRelayAck(id) {
  rememberOutboxPending(id);
  trackSend(id);
  waitForRelayAck(id, SEND_VISIBLE_TIMEOUT_MS)
    .then(() => markMessageSynced(id))
    .catch(async () => {
      if (await isEventReplicated(id).catch(() => false)) {
        markMessageSynced(id);
        return;
      }
      const report = getSendReport(id);
      if (report?.state === "complete") {
        markMessageSynced(id);
        return;
      }
      logSendStage(id, "ack-timeout", { waitedMs: SEND_VISIBLE_TIMEOUT_MS });
      markSendTimedOut(id);
      markMessageFailed(id, getSendReport(id)?.error || "No relay responded in time");
    });
}

function markMessageFailed(id, reason = "") {
  const patch = { sendError: String(reason || "No relay responded") };
  logSendStage(id, "send-failed", { error: patch.sendError });
  rememberOutboxFailed(id, patch.sendError);
  let touched = false;
  for (const [roomId, list] of Object.entries(roomMessages)) {
    const row = list.find((m) => m.id === id && m.mine);
    if (!row || row.status === "failed") continue;
    roomMessages[roomId] = markMessageStatus(list, id, "failed", patch);
    touched = true;
  }
  for (const [groupId, list] of Object.entries(groupMessages)) {
    const row = list.find((m) => m.id === id && m.mine);
    if (!row || row.status === "failed") continue;
    groupMessages[groupId] = markMessageStatus(list, id, "failed", patch);
    touched = true;
  }
  return touched;
}

/** Manual retry from Message Info: reset the queue row and wake the worker. */
export async function retryMessage(id) {
  const key = String(id || "");
  if (!key) return false;
  const ok = await retryOutboxEvent(key).catch(() => false);
  if (!ok) return false;
  if (!hasSendTrace(key)) startSendTrace(key);
  logSendStage(key, "retry-requested");
  for (const [roomId, list] of Object.entries(roomMessages)) {
    const row = list.find((m) => m.id === key && m.mine);
    if (!row) continue;
    roomMessages[roomId] = markMessageStatus(list, key, "pending", { sendError: null });
  }
  for (const [groupId, list] of Object.entries(groupMessages)) {
    const row = list.find((m) => m.id === key && m.mine);
    if (!row) continue;
    groupMessages[groupId] = markMessageStatus(list, key, "pending", { sendError: null });
  }
  trackSend(key);
  rememberOutboxPending(key);
  wakeEngine(key);
  watchRelayAck(key);
  return true;
}

export function markMessageSynced(id) {
  const acked = Object.values(getSendReport(id)?.relays || {}).filter(
    (relay) => relay.state === "ok",
  );
  logSendStage(
    id,
    "dm-sent",
    acked.length ? { relays: acked.map((relay) => `${relay.host} ${relay.latencyMs}ms`) } : null,
  );
  outboxStatusById.delete(String(id || ""));
  markSendComplete(id);
  let touched = false;
  for (const [roomId, list] of Object.entries(roomMessages)) {
    const row = list.find((m) => m.id === id && m.mine);
    if (!row || row.status === "sent") continue;
    roomMessages[roomId] = markMessageStatus(list, id, "sent", { sendError: null });
    touched = true;
  }
  for (const [groupId, list] of Object.entries(groupMessages)) {
    const row = list.find((m) => m.id === id && m.mine);
    if (!row || row.status === "sent") continue;
    groupMessages[groupId] = markMessageStatus(list, id, "sent", { sendError: null });
    touched = true;
  }
  return touched;
}
