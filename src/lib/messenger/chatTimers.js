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
import { getSettingsCached, reduceSettingsTimers, setChatTimerSetting } from "@/lib/settings";
import { chatTimers, roomMessages, roomMeta } from "./state.js";
import { snapshotIdentity } from "./rows.js";
import { watchRelayAck } from "./sendStatus.js";

// ---------------------------------------------------------------------------
// Per-conversation message timer
// ---------------------------------------------------------------------------

function adoptChatTimer(roomId, parsed) {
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

/**
 * Apply a timer event, newest wins. Both sides send these, and clock order is
 * the only ordering everyone agrees on; the event id breaks exact ties.
 */
export function applyChatTimerRow(roomId, row) {
  const parsed = parseChatTimerRow(row);
  if (!parsed) return false;
  return adoptChatTimer(roomId, parsed);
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

/**
 * Apply the account's synced per-chat timers from the encrypted `gupt/settings`
 * stream. Returns how many rooms changed.
 */
export async function syncChatTimersFromSettings(identity) {
  const privkeyHex = identity?.privkeyHex;
  const pubkeyHex = normalizePubkey(identity?.pubkeyHex);
  if (!privkeyHex || !pubkeyHex) return 0;
  const cached = await getSettingsCached(privkeyHex, pubkeyHex).catch(() => null);
  let applied = 0;
  for (const item of reduceSettingsTimers(cached?.items || [])) {
    if (item.deleted || !item.targetId) continue;
    const parsed = {
      ttlSec: normalizeChatTtlSec(item.ttlSec),
      updatedAt: Number(item.updatedAt || 0),
      eventId: String(item.eventId || ""),
    };
    if (!parsed.updatedAt || !parsed.eventId) continue;
    if (adoptChatTimer(item.targetId, parsed)) applied++;
  }
  return applied;
}

/** Mirror one chat's timer into the account's synced settings stream. */
export async function recordChatTimerInSettings(identity, roomId, ttlSec) {
  if (!identity?.privkeyHex || !identity?.pubkeyHex) return null;
  const id = String(roomId || "");
  if (!id) return null;
  const value = normalizeChatTtlSec(ttlSec);
  try {
    const cached = await getSettingsCached(identity.privkeyHex, identity.pubkeyHex).catch(
      () => null,
    );
    const existing = reduceSettingsTimers(cached?.items || []).find((item) => item.targetId === id);
    if (existing && existing.ttlSec === value) return existing;
    return await setChatTimerSetting(identity.privkeyHex, identity.pubkeyHex, id, value, {
      existingItems: cached?.items,
    });
  } catch (err) {
    debugLog(`chat timer settings save failed: ${err?.message || err}`);
    return null;
  }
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
  // Per-chat account setting: syncs across the user's devices and renews.
  await recordChatTimerInSettings(sender, id, value);
  return { id: eventId, ttlSec: value };
}
