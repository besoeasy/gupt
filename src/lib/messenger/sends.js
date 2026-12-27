import { api } from "@/lib/api";
import { isSettingEventRow, readChatTtlSec } from "@/lib/chatTimer";
import { CONTACT_LINK_ROW_TYPES } from "../contactLink.js";
import { dmRoomId, normalizePubkey, shortId } from "@/lib/crypto";
import { debugLog } from "@/lib/debugLog";
import { logSendStage, startSendTrace } from "@/lib/sendTrace";
import { groupsApi } from "@/lib/groups";
import { listStoredGroups } from "@/lib/idb";
import { publishLocal, requestEngineSync } from "@/lib/engine";
import {
  getBackfillPromise,
  getCurrentIdentity,
  getGroupsRebuiltFor,
  getLastBackfillAt,
  groupMessages,
  groupMeta,
  hydratedGroups,
  hydratedRooms,
  roomMessages,
  setBackfillPromise,
  setGroupsRebuiltFor,
  setLastBackfillAt,
} from "./state.js";
import { markMessageStatus, removeMessage, snapshotIdentity, upsertMessage } from "./rows.js";
import { watchRelayAck } from "./sendStatus.js";
import {
  hydrateGroup,
  hydrateRoom,
  refreshInboxFromDexie,
  refreshRoomFromDexie,
} from "./hydrate.js";
import { ingestGroupRow, ingestRoomRow, refreshGroupMeta } from "./ingest.js";

const BACKFILL_THROTTLE_MS = 30_000;

function makeOptimisticDmRow(identity, payload) {
  const ts = Number(payload?.ts || Date.now());
  return {
    ...payload,
    id: payload.id || shortId(),
    sender: identity.pubkeyHex || "",
    mine: true,
    ts,
    created_at: ts,
    status: "pending",
  };
}

export async function sendDirectMessage(identity, peerPubkey, payload, opts = {}) {
  const startedAt = Date.now();
  const sender = snapshotIdentity(identity);
  const peer = normalizePubkey(peerPubkey);
  const self = sender.pubkeyHex;
  if (!peer) throw new Error("Invalid conversation pubkey");

  const roomId = await dmRoomId(self, peer);
  const type = String(payload?.type || "text");
  const ephemeral = type.startsWith("call-");
  // Every DM in a room follows that room's timer; control events and contact
  // handshake rows keep the default retention so a short timer cannot erase a
  // pending request before it is seen.
  const ttlSec =
    isSettingEventRow(payload) || CONTACT_LINK_ROW_TYPES.has(type) ? 0 : readChatTtlSec(roomId);

  const { id, event, publish } = await api.prepareDirectMessage(sender.privkeyHex, peer, payload, {
    ttlSec,
  });
  startSendTrace(id, startedAt);
  logSendStage(id, "dm-prepared", { peer: shortId(peer), type, ttlSec });
  const optimistic = makeOptimisticDmRow(sender, {
    ...payload,
    id,
    ...(Number(event?.expires_at || 0) > 0 ? { expiresAt: Number(event.expires_at) * 1000 } : {}),
  });

  // Optimistic first: the bubble renders (and the composer unlocks) before
  // the IndexedDB write, so a busy store or worker cycle never holds the UI.
  // The row already carries the confirmed event id, so the later write needs
  // no replacement pass.
  await ingestRoomRow(roomId, peer, optimistic, { persist: true });
  logSendStage(id, "dm-rendered");

  if (opts.onOptimistic) {
    try {
      opts.onOptimistic(optimistic);
    } catch (err) {}
  }

  // Call signals are ephemeral: direct relay publish, never Dexie.
  if (ephemeral) {
    await publish();
    logSendStage(id, "dm-signal-published");
    return { id };
  }

  // Local-first: the write is done once Dexie has it. The worker mirrors.
  try {
    await publishLocal(event, {
      origin: "dm",
      peerPubkey: peer,
      roomId,
      type,
    });
  } catch (err) {
    logSendStage(id, "dm-store-failed", { error: err?.message || String(err) });
    const list = roomMessages[roomId] || [];
    roomMessages[roomId] = markMessageStatus(list, id, "failed");
    throw err;
  }

  watchRelayAck(id);
  logSendStage(id, "dm-awaiting-ack");
  return { id };
}

export async function sendGroupMessage(identity, groupId, payload, opts = {}) {
  if (!groupId) throw new Error("Missing groupId");
  const startedAt = Date.now();
  const sender = snapshotIdentity(identity);
  const self = sender.pubkeyHex;

  // Build the single group event before rendering, so the optimistic row,
  // the stored event and every reply/reaction share one event id.
  const prepared = await groupsApi.prepareGroupMessage(sender, groupId, payload);
  const messagePayload = prepared.messagePayload;
  const tempId = prepared.id;
  const ts = Number(messagePayload?.ts || Date.now());
  startSendTrace(tempId, startedAt);
  logSendStage(tempId, "group-prepared", { groupId, type: payload?.type || "text" });

  const optimistic = {
    id: tempId,
    groupId,
    sender: self,
    type: payload?.type || "text",
    text: String(payload?.text || ""),
    template: payload?.template,
    ts,
    media: payload?.media || null,
    durationMs: Number(payload?.durationMs || 0),
    lat: payload?.lat ?? undefined,
    lon: payload?.lon ?? undefined,
    accuracy: payload?.accuracy ?? undefined,
    approximate: payload?.approximate ?? undefined,
    label: payload?.label ?? undefined,
    replyTo: payload?.replyTo || undefined,
    replyExcerpt: payload?.replyExcerpt || undefined,
    emoji: payload?.emoji || undefined,
    status: "pending",
    mine: true,
    expiresAt: Number(prepared.event?.expires_at || 0) * 1000 || undefined,
  };

  if (opts.onOptimistic) {
    try {
      opts.onOptimistic(optimistic);
    } catch (err) {}
  }

  ingestGroupRow(groupId, optimistic, { persist: false });

  try {
    const msg = await groupsApi.sendGroupMessage(sender, groupId, payload, { prepared });
    logSendStage(msg?.id || tempId, "group-queued");

    const list = groupMessages[groupId] || [];
    let next = removeMessage(list, tempId);
    next = upsertMessage(next, { ...(msg || optimistic), mine: true, status: "pending" });
    groupMessages[groupId] = next;

    await refreshGroupMeta(groupId);

    // Local write is done; the worker upgrades the copy once a relay has it.
    watchRelayAck(msg?.id || tempId);

    const confirmed = { ...(msg || optimistic), status: "pending" };
    if (opts.onConfirmed) opts.onConfirmed(confirmed);
    return confirmed;
  } catch (err) {
    logSendStage(tempId, "group-store-failed", { error: err?.message || String(err) });
    const list = groupMessages[groupId] || [];
    groupMessages[groupId] = markMessageStatus(list, tempId, "failed");
    throw err;
  }
}

export const lastQueuedGroupReadTs = new Map();

export function sendGroupReadReceipt(identity, groupId, lastReadTs) {
  const id = String(groupId || "");
  const ts = Number(lastReadTs || 0);
  if (!id || !ts || !identity?.privkeyHex) return false;
  const prev = lastQueuedGroupReadTs.get(id) || 0;
  if (ts <= prev) return false;
  lastQueuedGroupReadTs.set(id, ts);
  let sender = null;
  try {
    sender = snapshotIdentity(identity);
  } catch {
    return false;
  }
  void groupsApi.sendGroupMessage(sender, id, { type: "read", lastReadTs: ts }).catch(() => {});
  return true;
}

export async function refreshPeer(peerPubkey) {
  const identity = getCurrentIdentity();
  const self = normalizePubkey(identity?.pubkeyHex);
  const peer = normalizePubkey(peerPubkey);
  if (!identity?.privkeyHex || !self || !peer) return;
  const roomId = await dmRoomId(self, peer);
  if (!hydratedRooms.has(roomId)) await hydrateRoom(roomId);
  else await refreshRoomFromDexie(roomId);
  void requestEngineSync();
}

export async function backfillFromLocal(identity) {
  const self = normalizePubkey(identity.pubkeyHex);
  if (!self || !identity.privkeyHex) return;

  debugLog(`backfill start (local) self=${shortId(self)}`);
  if (getGroupsRebuiltFor() !== self) {
    setGroupsRebuiltFor(self);
    await groupsApi.syncAll(identity).catch(() => null);
  }

  const allGroups = await listStoredGroups().catch(() => []);
  for (const g of allGroups) {
    if (!g?.groupId) continue;
    groupMeta[g.groupId] = g;
    if (hydratedGroups.has(g.groupId)) {
      hydratedGroups.delete(g.groupId);
      await hydrateGroup(g.groupId);
    }
  }
  void requestEngineSync();
}

export async function reconcile(identity) {
  await identity.init?.();
  const self = normalizePubkey(identity.pubkeyHex);
  if (!self || !identity.privkeyHex) return;

  await refreshInboxFromDexie(true);

  const elapsed = Date.now() - getLastBackfillAt();
  if (elapsed < BACKFILL_THROTTLE_MS) return;

  if (getBackfillPromise()) return getBackfillPromise();

  setLastBackfillAt(Date.now());
  const promise = backfillFromLocal(identity)
    .catch(() => null)
    .finally(() => {
      setBackfillPromise(null);
    });
  setBackfillPromise(promise);
  return getBackfillPromise();
}
