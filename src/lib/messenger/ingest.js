import { broadcastCacheEvent } from "@/lib/cacheBroadcast";
import { formatCallEventText } from "@/lib/webrtc";
import { PREVIEWABLE_MESSAGE_TYPES } from "@/lib/chatListUtils";
import { CHAT_TIMER_SETTING_KEY, isSettingEventRow } from "@/lib/chatTimer";
import { dmRoomId, normalizePubkey, shortId } from "@/lib/crypto";
import { debugLog } from "@/lib/debugLog";
import { logSendArrival } from "@/lib/sendTrace";
import { groupsApi } from "@/lib/groups";
import {
  getStoredGroup,
  markRawEventsApplied,
  putRoomMeta,
  putStoredGroup,
  indexRoomMessage,
} from "@/lib/idb";
import { playMessageSound } from "@/lib/notifications";
import { clearReplyReminderDismiss } from "@/lib/replyReminders";
import { chatTimers, groupMessages, groupMeta, roomMessages, roomMeta } from "./state.js";
import { CHAT_TYPES, isChatRow, tsOf, upsertMessage } from "./rows.js";
import { outboxMessageError, outboxMessageStatus } from "./outboxStatus.js";
import { buildGroupUnreadPatch, buildRoomMetaPatch } from "./metaPatches.js";
import { applyChatTimerRow, recordChatTimerInSettings } from "./chatTimers.js";
import { CONTACT_ACCEPT_TYPE } from "../contactLink.js";
import { ensurePeerContactLink } from "../contacts.js";
import { useContactsStore } from "../../stores/contacts.js";

export async function ingestRoomRow(roomId, peerPubkey, row, options = {}) {
  if (!roomId || !row?.id) return false;
  const persist = options.persist !== false;

  const list = roomMessages[roomId] || [];
  const isNew = !list.some((entry) => entry.id === row.id);
  debugLog(
    `ingest room=${shortId(roomId)} id=${row.id?.slice(0, 12)} type=${row.type} mine=${row.mine} isNew=${isNew} persist=${persist} silent=${Boolean(options.silent)}`,
  );
  roomMessages[roomId] = upsertMessage(list, row);

  const existingMeta = roomMeta[roomId] || { roomId };
  const patch = buildRoomMetaPatch(existingMeta, row, peerPubkey, roomId);
  if (!isNew) delete patch.unreadDelta;
  const unreadCount = Math.max(
    0,
    Number(existingMeta?.unreadCount || 0) + Number(patch.unreadDelta || 0),
  );
  const nextMeta = { ...existingMeta, ...patch, unreadCount };
  roomMeta[roomId] = nextMeta;

  if (PREVIEWABLE_MESSAGE_TYPES.has(row.type) && !row.mine) {
    clearReplyReminderDismiss(roomId);
  }

  if (persist) {
    void indexRoomMessage(roomId, row).catch(() => {});
    void putRoomMeta(roomId, patch).catch(() => {});
    broadcastCacheEvent({ type: "room-message", roomId });
  }
  return isNew;
}

export async function ingestIncomingDirectMessage(identity, row, options = {}) {
  if (row?.id) void markRawEventsApplied([row.id]);
  logSendArrival(row?.id, row?.created_at || row?.ts, {
    origin: "dm",
    type: row?.type,
    mine: Boolean(row?.mine),
  });
  const selfPubkey = normalizePubkey(identity.pubkeyHex);
  const peerPubkey = normalizePubkey(row?.peerPubkey);
  if (!selfPubkey || !peerPubkey) return;

  const roomId = await dmRoomId(selfPubkey, peerPubkey);

  // A setting change is a control event: apply it, never render it as a message.
  if (isSettingEventRow(row)) {
    const changed = applyChatTimerRow(roomId, { ...row, peerPubkey });
    if (changed && !row.mine && row.key === CHAT_TIMER_SETTING_KEY) {
      const ttlSec = chatTimers[roomId]?.ttlSec;
      if (ttlSec) void recordChatTimerInSettings(identity, roomId, ttlSec);
    }
    return;
  }

  if (!isChatRow(row)) return;

  const normalizedRow = {
    ...row,
    peerPubkey,
    status: row.mine ? outboxMessageStatus(row.id) : undefined,
    sendError: row.mine ? outboxMessageError(row.id) : undefined,
  };
  if (row.type === "call-event") {
    normalizedRow.text =
      row.text || formatCallEventText(row.outcome, row.media, Number(row.durationSec || 0));
  }
  if (row.type === "call-request") {
    const kind = row.media?.video ? "Video call" : "Voice call";
    normalizedRow.text = row.text || `${kind} request`;
  }
  const inserted = await ingestRoomRow(roomId, peerPubkey, normalizedRow, options);

  if (
    !row.mine &&
    row.type === CONTACT_ACCEPT_TYPE &&
    identity.privkeyHex &&
    identity.pubkeyHex
  ) {
    const saved = await ensurePeerContactLink(
      identity.privkeyHex,
      identity.pubkeyHex,
      peerPubkey,
      { peerAcceptedAt: tsOf(row) },
      { create: false },
    ).catch(() => null);
    if (saved) {
      try {
        useContactsStore().upsert(saved);
      } catch {
        // No active pinia (tests/background tools): the relay/cache still has it.
      }
    }
  }

  if (
    inserted &&
    !options.silent &&
    !row.mine &&
    row.type !== "call-event" &&
    row.type !== "read"
  ) {
    void playMessageSound(
      `type=${row.type} id=${row.id} mine=${row.mine} roomId=${roomId} silent=${options.silent}`,
    );
  }
}

export async function ingestIncomingGroupMessage(identity, row, options = {}) {
  if (row?.id) void markRawEventsApplied([row.id]);
  logSendArrival(row?.id, row?.created_at || row?.ts, {
    origin: "group",
    type: row?.type,
    groupId: row?.groupId,
  });
  const selfPubkey = normalizePubkey(identity.pubkeyHex);
  const groupId = String(row?.groupId || "");
  if (!selfPubkey || !groupId) return;

  const fromMessage = await groupsApi.applyGroupFromMessage(identity, row).catch(() => null);
  if (!fromMessage?.groupId) return;

  groupMeta[fromMessage.groupId] = {
    ...(groupMeta[fromMessage.groupId] || {}),
    ...fromMessage,
  };

  const mine = row.sender === selfPubkey;
  const existedBefore = (groupMessages[fromMessage.groupId] || []).some((m) => m.id === row.id);
  debugLog(
    `group ingest groupId=${fromMessage.groupId} type=${row.type} sender=${shortId(row.sender)} mine=${mine} silent=${Boolean(options.silent)}`,
  );
  ingestGroupRow(
    fromMessage.groupId,
    {
      ...row,
      mine,
      peerPubkey: row.peerPubkey || selfPubkey,
      status: mine ? outboxMessageStatus(row.id) : row.status,
      sendError: mine ? outboxMessageError(row.id) : undefined,
    },
    options,
  );

  if (
    !options.silent &&
    !mine &&
    !existedBefore &&
    CHAT_TYPES.has(row.type) &&
    row.type !== "read"
  ) {
    void playMessageSound(
      `type=${row.type} id=${row.id} groupId=${fromMessage.groupId} mine=${mine}`,
    );
  }
}

export function ingestGroupRow(groupId, row, options = {}) {
  if (!groupId || !row?.id) return;
  const kind = Number(row.kind ?? row.created_at_kind ?? 0);
  if (kind >= 20000 && kind <= 29999) return;
  if (row.isEphemeral || !isChatRow(row)) return;
  const persist = options.persist !== false;

  let list = groupMessages[groupId] || [];

  // Replace a pending optimistic copy with its confirmed self-echo so the UI
  // never shows two copies during the send throttle window. The temp id is
  // random, so match the pending row by content instead.
  if (row.mine && row.status !== "pending") {
    const pendingMatch = list.find(
      (entry) =>
        entry.mine &&
        entry.status === "pending" &&
        entry.type === row.type &&
        String(entry.text ?? "") === String(row.text ?? "") &&
        String(entry.replyTo || "") === String(row.replyTo || "") &&
        JSON.stringify(entry.media || null) === JSON.stringify(row.media || null),
    );
    if (pendingMatch) {
      list = list.filter((entry) => entry.id !== pendingMatch.id);
    }
  }

  const isNew = !list.some((entry) => entry.id === row.id);
  groupMessages[groupId] = upsertMessage(list, row);

  const existingMeta = groupMeta[groupId];
  if (existingMeta) {
    const ts = tsOf(row);
    const isReceipt = row.type === "read";
    const bumpLastMessage = !isReceipt && ts > Number(existingMeta.lastMessageTs || 0);
    const unreadPatch = isNew ? buildGroupUnreadPatch(groupId, row) : {};
    const unreadCount = Math.max(
      0,
      Number(existingMeta.unreadCount || 0) + Number(unreadPatch.unreadDelta || 0),
    );
    const nextMeta = {
      ...existingMeta,
      ...(bumpLastMessage ? { lastMessageTs: ts } : {}),
      unreadCount,
      updatedAt: Date.now(),
    };
    groupMeta[groupId] = nextMeta;
    if (persist) {
      void putStoredGroup({
        groupId,
        ...(bumpLastMessage ? { lastMessageTs: ts } : {}),
        ...unreadPatch,
        updatedAt: nextMeta.updatedAt,
      }).catch(() => {});
      broadcastCacheEvent({ type: "group-message", groupId });
    }
  }
}

export async function refreshGroupMeta(groupId) {
  if (!groupId) return;
  const meta = await getStoredGroup(groupId).catch(() => null);
  if (meta && !meta.isRemoved) groupMeta[groupId] = meta;
  else if (meta?.isRemoved) delete groupMeta[groupId];
}
