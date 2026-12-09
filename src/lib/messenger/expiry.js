import { countUnreadMessages, latestPreviewRow, messagePreview } from "@/lib/chatListUtils";
import { rowsToExpireAt, splitExpiredMessages } from "@/lib/messageExpiry";
import { putRoomMeta, putStoredGroup, deleteRoomMessage, deleteEngineBlob } from "@/lib/idb";
import {
  getActiveConversationId,
  groupMessages,
  groupMeta,
  roomMessages,
  roomMeta,
} from "./state.js";
import { tsOf } from "./rows.js";

const EXPIRY_SWEEP_INTERVAL_MS = 10_000;
let expirySweepId = null;

export function startExpirySweep() {
  if (expirySweepId || typeof setInterval === "undefined") return;
  expirySweepId = setInterval(() => {
    void sweepExpiredMessages();
  }, EXPIRY_SWEEP_INTERVAL_MS);
}

export function stopExpirySweep() {
  if (!expirySweepId) return;
  clearInterval(expirySweepId);
  expirySweepId = null;
}

/** Remove rows from a room and from the cache, then refresh the list row. */
async function dropRows(roomId, rows) {
  if (!rows.length) return 0;
  const gone = new Set(rows.map((row) => String(row.id)));
  const kept = (roomMessages[roomId] || []).filter((row) => !gone.has(String(row.id)));
  roomMessages[roomId] = kept;
  for (const row of rows) void deleteRoomMessage(row.id).catch(() => {});
  await syncRoomMetaPreview(roomId, kept);
  void purgeMediaForRows(rows);
  return rows.length;
}

/** Drop one room's rows past their own deadline from the store and the cache. */
async function dropExpiredRows(roomId, rows, nowMs = Date.now()) {
  const { expired } = splitExpiredMessages(rows, nowMs);
  return dropRows(roomId, expired);
}

/**
 * Drop one group's rows from the store and the cache. The group list sorts on
 * `lastMessageTs` and prefers a persisted unread count, so both have to follow
 * the surviving rows or an expired message keeps the group pinned with a badge
 * for something that is no longer there.
 */
async function dropGroupRows(groupId, rows) {
  if (!rows.length) return 0;
  const gone = new Set(rows.map((row) => String(row.id)));
  const kept = (groupMessages[groupId] || []).filter((row) => !gone.has(String(row.id)));
  groupMessages[groupId] = kept;
  for (const row of rows) void deleteRoomMessage(row.id).catch(() => {});
  void purgeMediaForRows(rows);
  await syncGroupMetaAfterDrop(groupId, kept);
  return rows.length;
}

/** Recompute the list-row facts that the removed rows used to provide. */
async function syncGroupMetaAfterDrop(groupId, kept) {
  const meta = groupMeta[groupId];
  if (!meta) return;
  // Receipts carry their own timestamp; letting one win would freeze the age.
  const latestTs = kept.reduce(
    (max, row) => (row?.type === "read" ? max : Math.max(max, tsOf(row))),
    0,
  );
  const unreadCount =
    groupId === getActiveConversationId()
      ? 0
      : countUnreadMessages(kept, Number(meta.lastSeenTs || 0), 0);
  const patch = {};
  if (latestTs < Number(meta.lastMessageTs || 0)) patch.lastMessageTs = latestTs;
  if (unreadCount !== Number(meta.unreadCount || 0)) patch.unreadCount = unreadCount;
  if (!Object.keys(patch).length) return;
  groupMeta[groupId] = { ...meta, ...patch };
  await putStoredGroup({
    groupId,
    ...patch,
    ...(patch.lastMessageTs !== undefined ? { resetLastMessage: true } : {}),
  }).catch(() => {});
}

async function dropExpiredGroupRows(groupId, rows, nowMs = Date.now()) {
  const { expired } = splitExpiredMessages(rows, nowMs);
  return dropGroupRows(groupId, expired);
}

/**
 * Drop locally cached rows past their own deadline and refresh the list row.
 * Groups have no preview to refresh, but their expired rows otherwise stay in
 * memory for the life of the session because the display filter only hides
 * them.
 */
async function sweepExpiredMessages() {
  for (const [roomId, list] of Object.entries(roomMessages)) {
    if (!Array.isArray(list) || !list.length) continue;
    await dropExpiredRows(roomId, list);
  }
  for (const [groupId, list] of Object.entries(groupMessages)) {
    if (!Array.isArray(list) || !list.length) continue;
    await dropExpiredGroupRows(groupId, list);
  }
}

/**
 * A visible countdown just reached zero. Remove the message right now instead
 * of leaving an expired copy on screen until the next sweep — the timer
 * promised the reader it would be gone.
 *
 * A row cached before deadlines were stamped on it carries no `expiresAt`, so
 * the bubble passes the deadline it counted down from. Trust that only when it
 * really has passed.
 */
export async function expireMessagesNow(roomId, messageId = "", deadlineMs = 0) {
  const id = String(roomId || "");
  const list = roomMessages[id];
  if (!id || !Array.isArray(list) || !list.length) return 0;

  const expired = rowsToExpireAt(list, {
    messageId,
    deadlineMs,
    nowMs: Date.now(),
  });
  return dropRows(id, expired);
}

function rowBlobHashes(row) {
  const hashes = new Set();
  const add = (value) => {
    const hash = String(value || "")
      .trim()
      .toLowerCase();
    if (/^[0-9a-f]{64}$/.test(hash)) hashes.add(hash);
  };
  const items = Array.isArray(row?.media) ? row.media : row?.media ? [row.media] : [];
  for (const media of items) {
    for (const part of Array.isArray(media?.parts) ? media.parts : []) add(part);
    add(media?.hash);
  }
  return hashes;
}

/** Media blobs are shared by hash; delete only those no live message uses. */
async function purgeMediaForRows(rows) {
  const candidates = new Set();
  for (const row of rows) for (const hash of rowBlobHashes(row)) candidates.add(hash);
  if (!candidates.size) return;
  const stillUsed = new Set();
  for (const list of [...Object.values(roomMessages), ...Object.values(groupMessages)]) {
    for (const row of list || []) {
      for (const hash of rowBlobHashes(row)) stillUsed.add(hash);
    }
  }
  for (const hash of candidates) {
    if (!stillUsed.has(hash)) await deleteEngineBlob(hash).catch(() => {});
  }
}

/**
 * Recompute the list row from the surviving messages. `resetPreview` lets the
 * cache clear a stale preview when every message in a room has expired.
 */
export async function syncRoomMetaPreview(roomId, rows) {
  const meta = roomMeta[roomId];
  if (!meta) return;
  const latest = latestPreviewRow(rows);
  const preview = messagePreview(latest);
  const latestTs = latest ? tsOf(latest) : 0;
  const metaExpiry = Number(meta.lastMessageExpiresAt || 0);
  const stale =
    latestTs < Number(meta.lastMessageTs || 0) ||
    (!preview && meta.lastMessageText) ||
    (metaExpiry > 0 && metaExpiry <= Date.now());
  if (!stale) return;

  const unreadCount =
    roomId === getActiveConversationId()
      ? 0
      : countUnreadMessages(rows, Number(meta.lastSeenTs || 0), 0);
  const patch = {
    lastMessageTs: latestTs,
    lastMessageText: preview,
    lastMessageMine: Boolean(latest?.mine),
    lastMessageExpiresAt: Number(latest?.expiresAt || 0),
    unreadCount,
    resetPreview: true,
  };
  roomMeta[roomId] = { ...meta, ...patch };
  await putRoomMeta(roomId, patch).catch(() => {});
}
