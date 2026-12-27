import { decCachedKey } from "../mediaDecCache.js";
import { db, now, toNumber } from "./core.js";
import { dequeueOutboxEvents } from "./outbox.js";
import {
  buildMessageSearchRecord,
  getFresh,
  normalizeRoomMeta,
  normalizeStoredGroup,
  tokenizeSearchText,
} from "./entries.js";

export async function indexRoomMessage(roomId, row) {
  const record = await buildMessageSearchRecord({ ...row, roomId });
  if (!record) return;
  await db.messageSearch.put(record);
}

export async function deleteRoomMessage(messageId) {
  const key = String(messageId || "");
  if (!key) return;
  await Promise.all([
    db.messageSearch.delete(key),
    db.rawEvents.delete(key),
    db.mediaCache.delete(decCachedKey(key)),
    // The durable payload copy dies with the message too (deleteRawEvent
    // already dequeues; the room path must not leave a copy behind to be
    // pushed after the local row expired).
    dequeueOutboxEvents([key]).catch(() => {}),
  ]);
}

export async function deleteRawEvent(id) {
  if (!id) return;
  const key = String(id);
  await db.rawEvents.delete(key);
  await dequeueOutboxEvents([key]).catch(() => {});
}

export async function putRoomMeta(roomId, patch) {
  const id = String(roomId || "");
  if (!id) return;
  await db.roomMeta.mutate(id, (existing) => {
    const normalized = normalizeRoomMeta(id, patch, existing);
    return normalized ? { put: normalized, result: normalized } : { result: null };
  });
}

export async function getRoomMeta(roomId) {
  const id = String(roomId || "");
  if (!id) return null;
  return getFresh(db.roomMeta, id);
}

export async function listRoomMeta() {
  const rows = await db.roomMeta.where("expiresAt").above(now()).sortBy("lastMessageTs");
  return rows.reverse();
}

export async function getStoredGroup(groupId) {
  const id = String(groupId || "");
  if (!id) return null;
  return getFresh(db.groups, id);
}

export async function putStoredGroup(group) {
  if (!group?.groupId) return;
  const id = String(group.groupId);
  await db.groups.mutate(id, (existing) => {
    const normalized = normalizeStoredGroup(group, existing);
    return normalized ? { put: normalized, result: normalized } : { result: null };
  });
}

export async function listStoredGroups() {
  const rows = await db.groups.where("expiresAt").above(now()).sortBy("lastMessageTs");
  return rows.reverse();
}

export async function indexGroupMessage(message) {
  const record = await buildMessageSearchRecord(message);
  if (!record) return;
  await db.messageSearch.put(record);
}

export function filterMessageSearchResults(
  hits,
  tokens = [],
  { sinceTs = null, limitPerContact = null, currentTime = now() } = {},
) {
  let valid = (hits || []).filter((h) => toNumber(h.expiresAt, 0) > currentTime);

  if (tokens.length > 1) {
    valid = valid.filter((h) => {
      const itemTokens = new Set(h.tokens || []);
      return tokens.every((t) => itemTokens.has(t));
    });
  }

  if (typeof sinceTs === "number" && sinceTs > 0) {
    valid = valid.filter((h) => toNumber(h.ts, 0) >= sinceTs);
  }

  valid.sort((a, b) => toNumber(b.ts, 0) - toNumber(a.ts, 0));

  if (typeof limitPerContact === "number" && limitPerContact > 0) {
    const contactCounts = new Map();
    valid = valid.filter((h) => {
      const key = h.roomId || h.groupId || "general";
      const count = contactCounts.get(key) || 0;
      if (count >= limitPerContact) return false;
      contactCounts.set(key, count + 1);
      return true;
    });
  }

  return valid;
}

export async function searchMessages(query, { sinceTs = null, limitPerContact = null } = {}) {
  const tokens = tokenizeSearchText(query);
  if (!tokens.length) return [];
  const hits = await db.messageSearch.where("tokens").equals(tokens[0]).toArray();
  return filterMessageSearchResults(hits, tokens, { sinceTs, limitPerContact });
}
