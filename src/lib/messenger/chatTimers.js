import { api } from "@/lib/api";
import {
  CHAT_TIMER_SETTING_KEY,
  SETTING_EVENT_TYPE,
  isNewerChatTimer,
  latestChatTimer,
  normalizeChatTtlSec,
  parseChatTimerRow,
  readStoredChatTimer,
  writeStoredChatTimer,
} from "@/lib/chatTimer";
import { normalizePubkey, shortId } from "@/lib/crypto";
import { debugLog } from "@/lib/debugLog";
import { publishLocal } from "@/lib/engine";
import { chatTimers, roomMessages, roomMeta } from "./state.js";
import { snapshotIdentity } from "./rows.js";
import { watchRelayAck } from "./sendStatus.js";

// ---------------------------------------------------------------------------
// Per-conversation message timer
// ---------------------------------------------------------------------------

/**
 * Apply a timer event, newest wins. Both sides send these, and clock order is
 * the only ordering everyone agrees on; the event id breaks exact ties.
 */
export function applyChatTimerRow(roomId, row) {
  const parsed = parseChatTimerRow(row);
  if (!parsed) return false;
  const current = chatTimers[roomId] || readStoredChatTimer(roomId);
  if (!isNewerChatTimer(parsed, current)) {
    if (current && !chatTimers[roomId]) chatTimers[roomId] = current;
    return false;
  }
  chatTimers[roomId] = parsed;
  writeStoredChatTimer(roomId, parsed);
  debugLog(`chat timer room=${shortId(roomId)} ttl=${parsed.ttlSec}s`);
  return true;
}

export function applyChatTimerRows(roomId, rows) {
  const latest = latestChatTimer(rows);
  if (latest) applyChatTimerRow(roomId, latest);
}

/** Pick up the persisted timer for a room as soon as it is opened. */
export function loadChatTimer(roomId) {
  if (!roomId || chatTimers[roomId]) return;
  const stored = readStoredChatTimer(roomId);
  if (stored) chatTimers[roomId] = stored;
}

/** Change the timer and tell the other party. Local write happens immediately. */
export async function setChatTimer(identity, roomId, ttlSec) {
  const id = String(roomId || "");
  if (!id) throw new Error("Missing conversation");
  const sender = snapshotIdentity(identity);
  const peer = normalizePubkey(
    roomMeta[id]?.peerPubkey || (roomMessages[id] || []).find((row) => row.peerPubkey)?.peerPubkey,
  );
  if (!peer) throw new Error("Unknown conversation peer");

  const value = normalizeChatTtlSec(ttlSec);
  const ts = Date.now();
  const payload = { type: SETTING_EVENT_TYPE, key: CHAT_TIMER_SETTING_KEY, value, ts };
  // The control event itself keeps the full retention window.
  const { id: eventId, event } = await api.prepareDirectMessage(sender.privkeyHex, peer, payload);

  applyChatTimerRow(id, { ...payload, id: eventId, sender: sender.pubkeyHex, mine: true });
  await publishLocal(event, {
    origin: "dm",
    peerPubkey: peer,
    roomId: id,
    type: SETTING_EVENT_TYPE,
  });
  watchRelayAck(eventId);
  return { id: eventId, ttlSec: value };
}
