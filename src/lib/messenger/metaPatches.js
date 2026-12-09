import { isCountableChatRow, PREVIEWABLE_MESSAGE_TYPES, messagePreview } from "@/lib/chatListUtils";
import { shortId } from "@/lib/crypto";
import { getActiveConversationId } from "./state.js";
import { tsOf } from "./rows.js";

function shouldCountUnread(roomId, row) {
  if (!roomId || row?.mine) return false;
  if (!isCountableChatRow(row)) return false;
  if (roomId === getActiveConversationId()) return false;
  return true;
}

export function buildRoomMetaPatch(existing, row, peerPubkey, roomId = existing?.roomId) {
  const ts = tsOf(row);
  const preview = messagePreview(row);
  const newer = ts >= Number(existing?.lastMessageTs || 0);
  const countUnread = shouldCountUnread(roomId, row);
  const inbound = PREVIEWABLE_MESSAGE_TYPES.has(row.type);

  return {
    roomId: existing?.roomId || roomId,
    peerPubkey: peerPubkey || existing?.peerPubkey || "",
    type: existing?.type || "dm",
    name: existing?.name || (peerPubkey ? `DM · ${shortId(peerPubkey)}` : existing?.name || ""),
    lastMessageTs: Math.max(Number(existing?.lastMessageTs || 0), ts),
    // Never clobber a real preview with an empty string: an edit/receipt for the
    // newest message should not blank the list row.
    ...(newer && preview
      ? {
          lastMessageText: preview,
          lastMessageMine: Boolean(row.mine),
          lastMessageExpiresAt: Number(row.expiresAt || 0),
        }
      : {}),
    ...(inbound && !row.mine && ts >= Number(existing?.lastInboundTs || 0)
      ? { lastInboundTs: ts }
      : {}),
    ...(countUnread ? { unreadDelta: 1 } : {}),
    updatedAt: Date.now(),
  };
}

export function buildGroupUnreadPatch(groupId, row) {
  if (!groupId || row?.mine || !isCountableChatRow(row)) return {};
  if (groupId === getActiveConversationId()) return {};
  return { unreadDelta: 1 };
}
