import { PREVIEWABLE_MESSAGE_TYPES, latestPreviewRow, messagePreview } from "@/lib/chatListUtils";
import { CHAT_TIMER_EVENT_TYPE } from "@/lib/chatTimer";
import { shortId } from "@/lib/crypto";
import { decryptLocalGroupRows } from "@/lib/groups";
import {
  getRoomMeta,
  getStoredGroup,
  listGroupEvents,
  listRoomEvents,
  listRoomMeta,
  listStoredGroups,
  putRoomMeta,
} from "@/lib/idb";
import { decryptRows } from "@/lib/decryptCache";
import { requestEngineSync } from "@/lib/engine";
import {
  getCurrentIdentity,
  groupMessages,
  groupMeta,
  hydratedGroups,
  hydratedInbox,
  hydratedRooms,
  hydratingGroups,
  hydratingRooms,
  roomHydrationPromises,
  roomMessages,
  roomMeta,
} from "./state.js";
import { tsOf } from "./rows.js";
import { applyChatTimerRows, loadChatTimer } from "./chatTimers.js";
import { syncRoomMetaPreview } from "./expiry.js";

const BACKGROUND_HYDRATE_ROOMS = 5;
const BACKGROUND_PREVIEW_BACKFILL_ROOMS = 12;

// ---------------------------------------------------------------------------
// Hydration (Dexie → store)
// ---------------------------------------------------------------------------

export async function hydrateInbox(force = false) {
  if (hydratedInbox.value && !force) return;
  const [rooms, groups] = await Promise.all([
    listRoomMeta().catch(() => []),
    listStoredGroups().catch(() => []),
  ]);
  for (const meta of rooms) {
    if (!meta?.roomId) continue;
    const expiredPreview =
      Number(meta.lastMessageExpiresAt || 0) > 0 && Number(meta.lastMessageExpiresAt) <= Date.now();
    if (expiredPreview) {
      // The row's last message is gone from every relay; clear the preview now
      // and hydrate it in the background to surface any older survivor.
      const patch = {
        lastMessageTs: 0,
        lastMessageText: "",
        lastMessageMine: false,
        lastMessageExpiresAt: 0,
        unreadCount: 0,
        resetPreview: true,
      };
      roomMeta[meta.roomId] = { ...meta, ...patch };
      void putRoomMeta(meta.roomId, patch).catch(() => {});
    } else {
      roomMeta[meta.roomId] = meta;
    }
  }
  const liveGroupIds = new Set();
  for (const meta of groups) {
    if (!meta?.groupId || meta.isRemoved) continue;
    liveGroupIds.add(meta.groupId);
    groupMeta[meta.groupId] = meta;
  }
  // Drop removed/deleted groups from the reactive map.
  for (const key of Object.keys(groupMeta)) {
    if (!liveGroupIds.has(key)) delete groupMeta[key];
  }
  hydratedInbox.value = true;
  void backgroundHydrateTopRooms();
}

async function backgroundHydrateTopRooms() {
  const rooms = Object.values(roomMeta).sort(
    (a, b) => Number(b.lastMessageTs || 0) - Number(a.lastMessageTs || 0),
  );
  const newest = rooms.slice(0, BACKGROUND_HYDRATE_ROOMS);
  // Rooms without a stored preview hydrate too, so their list row heals from
  // the message cache instead of showing the room hash until first open.
  const missingPreview = rooms
    .filter((room) => !room?.lastMessageText)
    .slice(0, BACKGROUND_PREVIEW_BACKFILL_ROOMS);
  const seen = new Set();
  for (const room of [...missingPreview, ...newest]) {
    if (!room?.roomId || seen.has(room.roomId)) continue;
    seen.add(room.roomId);
    if (!hydratedRooms.has(room.roomId)) void hydrateRoom(room.roomId);
  }
}

export async function refreshInboxFromDexie(force = true) {
  await hydrateInbox(force);
}

export async function refreshRoomFromDexie(roomId) {
  const id = String(roomId || "");
  if (!id) return;
  hydratedRooms.delete(id);
  await hydrateRoom(id);
}

export async function refreshGroupFromDexie(groupId) {
  const id = String(groupId || "");
  if (!id) return;
  hydratedGroups.delete(id);
  await hydrateGroup(id);
}

async function loadRoomMessages(roomId) {
  const rawRows = await listRoomEvents(roomId).catch(() => []);
  if (rawRows.length && getCurrentIdentity()?.privkeyHex) {
    const decrypted = await decryptRows(
      getCurrentIdentity().privkeyHex,
      getCurrentIdentity().pubkeyHex,
      rawRows,
    ).catch(() => []);
    applyChatTimerRows(roomId, decrypted);
    // Timer changes are control events, not bubbles.
    return decrypted.filter((row) => row.type !== CHAT_TIMER_EVENT_TYPE);
  }
  return [];
}

async function loadGroupMessages(groupId) {
  const rawRows = await listGroupEvents(groupId).catch(() => []);
  if (rawRows.length && getCurrentIdentity()?.privkeyHex) {
    return decryptLocalGroupRows(
      getCurrentIdentity().privkeyHex,
      getCurrentIdentity().pubkeyHex,
      rawRows,
    ).catch(() => []);
  }
  return [];
}

export async function hydrateRoom(roomId) {
  if (!roomId) return;
  let pending = roomHydrationPromises.get(roomId);
  if (!pending) {
    if (hydratedRooms.has(roomId)) {
      void requestEngineSync();
      return;
    }
    hydratedRooms.add(roomId);
    hydratingRooms.add(roomId);
    pending = loadRoomFromCache(roomId)
      .catch((err) => {
        hydratedRooms.delete(roomId);
        throw err;
      })
      .finally(() => {
        hydratingRooms.delete(roomId);
        roomHydrationPromises.delete(roomId);
      });
    roomHydrationPromises.set(roomId, pending);
  }
  await pending;
  void requestEngineSync();
}

async function loadRoomFromCache(roomId) {
  const [meta, msgs] = await Promise.all([
    getRoomMeta(roomId).catch(() => null),
    loadRoomMessages(roomId),
  ]);
  if (meta) roomMeta[roomId] = meta;
  loadChatTimer(roomId);

  const existing = roomMessages[roomId] || [];
  const seen = new Set(existing.map((m) => m.id));
  const merged = existing.slice();
  let added = false;
  let mergeSkipped = 0;
  for (const m of msgs) {
    if (!seen.has(m.id)) {
      merged.push(m);
      seen.add(m.id);
      added = true;
    } else {
      mergeSkipped++;
    }
  }
  if (added) {
    merged.sort((a, b) => tsOf(a) - tsOf(b) || String(a.id).localeCompare(String(b.id)));
  }
  roomMessages[roomId] = merged;
  // The cached preview can point at a message that has since expired.
  void syncRoomMetaPreview(roomId, merged);

  const existingMeta = roomMeta[roomId] || { roomId };
  if (!existingMeta.lastInboundTs && merged.length) {
    let lastInboundTs = 0;
    for (const row of merged) {
      if (!row.mine && PREVIEWABLE_MESSAGE_TYPES.has(row.type)) {
        lastInboundTs = Math.max(lastInboundTs, tsOf(row));
      }
    }
    if (lastInboundTs > 0) {
      const patch = { lastInboundTs };
      roomMeta[roomId] = { ...existingMeta, ...patch };
      void putRoomMeta(roomId, patch).catch(() => {});
    }
  }

  // Heal rows cached before the preview field was persisted: show the real last
  // message instead of falling back to the room hash in the chat list.
  if (!roomMeta[roomId]?.lastMessageText && merged.length) {
    const latest = latestPreviewRow(merged);
    const preview = messagePreview(latest);
    if (preview) {
      const patch = {
        lastMessageTs: tsOf(latest),
        lastMessageText: preview,
        lastMessageMine: Boolean(latest.mine),
        lastMessageExpiresAt: Number(latest.expiresAt || 0),
      };
      roomMeta[roomId] = { ...roomMeta[roomId], ...patch };
      void putRoomMeta(roomId, patch).catch(() => {});
    }
  }

  if (!roomMeta[roomId]?.peerPubkey && merged.length) {
    const peer =
      merged.find((row) => row.peerPubkey)?.peerPubkey ||
      merged.find((row) => !row.mine && row.sender)?.sender ||
      "";
    if (peer) {
      const patch = {
        peerPubkey: peer,
        name: roomMeta[roomId]?.name || `DM · ${shortId(peer)}`,
        type: "dm",
      };
      roomMeta[roomId] = { ...(roomMeta[roomId] || { roomId }), ...patch };
      void putRoomMeta(roomId, patch).catch(() => {});
    }
  }
}

export async function hydrateGroup(groupId) {
  if (!groupId || hydratedGroups.has(groupId)) return;
  hydratedGroups.add(groupId);
  hydratingGroups.add(groupId);
  try {
    const meta = await getStoredGroup(groupId).catch(() => null);
    if (meta) groupMeta[groupId] = meta;
    const msgs = await loadGroupMessages(groupId);

    const existing = groupMessages[groupId] || [];
    const seen = new Set(existing.map((m) => m.id));
    const merged = existing.slice();
    let added = false;
    for (const m of msgs) {
      if (!seen.has(m.id)) {
        merged.push(m);
        seen.add(m.id);
        added = true;
      }
    }
    if (added) {
      merged.sort((a, b) => tsOf(a) - tsOf(b) || String(a.id).localeCompare(String(b.id)));
    }
    groupMessages[groupId] = merged;
  } finally {
    hydratingGroups.delete(groupId);
  }
}
