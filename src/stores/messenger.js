import { api } from "@/lib/api";
import { createLiveSubscription } from "@/lib/relay/liveSubscription";
import { broadcastCacheEvent, initCacheBroadcast } from "@/lib/cacheBroadcast";
import { isCallSignalType } from "@/lib/webrtc";
import { normalizePubkey, shortId } from "@/lib/crypto";
import { findContactByPubkey, getContactsCached } from "@/lib/contacts";
import { useContactsStore } from "@/stores/contacts";
import { debugLog } from "@/lib/debugLog";
import { groupsApi } from "@/lib/groups";
import {
  getRawEventsByIds,
  listUnappliedRawEvents,
  markRawEventsApplied,
  putRoomMeta,
  putStoredGroup,
} from "@/lib/idb";
import { clearAllReplyReminders } from "@/lib/replyReminders";
import { requestEngineSync } from "@/lib/engine";
import { sendReports } from "@/lib/engine/sendReport.js";
import {
  onEngineAcked,
  onEngineIngested,
  startEngineBridge,
  stopEngineBridge,
} from "@/lib/engine/bridge";
import {
  activePubkey,
  chatTimers,
  getActiveConversationId,
  groupMessages,
  groupMeta,
  hydratedGroups,
  hydratedInbox,
  hydratedRooms,
  hydratingGroups,
  hydratingRooms,
  roomMessages,
  roomMeta,
  setActiveConversationId,
  setBackfillPromise,
  setCurrentIdentity,
  setGroupsRebuiltFor,
  setLastBackfillAt,
} from "@/lib/messenger/state.js";
import { outboxStatusById, refreshOutboxStatusById } from "@/lib/messenger/outboxStatus.js";
import { markMessageSynced, retryMessage } from "@/lib/messenger/sendStatus.js";
import {
  loadChatTimer,
  setChatTimer,
  syncChatTimersFromSettings,
} from "@/lib/messenger/chatTimers.js";
import { loadAndApplyPrefsSetting } from "@/lib/prefsSettingsSync.js";
import { expireMessagesNow, startExpirySweep, stopExpirySweep } from "@/lib/messenger/expiry.js";
import {
  hydrateGroup,
  hydrateInbox,
  hydrateRoom,
  refreshGroupFromDexie,
  refreshInboxFromDexie,
  refreshRoomFromDexie,
} from "@/lib/messenger/hydrate.js";
import {
  ingestGroupRow,
  ingestIncomingDirectMessage,
  ingestIncomingGroupMessage,
  ingestRoomRow,
  refreshGroupMeta,
} from "@/lib/messenger/ingest.js";
import {
  backfillFromLocal,
  lastQueuedGroupReadTs,
  reconcile,
  refreshPeer,
  sendDirectMessage,
  sendGroupMessage,
  sendGroupReadReceipt,
} from "@/lib/messenger/sends.js";

const GAP_FILL_MIN_MS = 8_000;

let lastGapFillAt = 0;

async function markConversationSeen(roomId) {
  const id = String(roomId || "");
  if (!id) return;
  const seenAt = Date.now();
  const existing = roomMeta[id] || { roomId: id };
  roomMeta[id] = { ...existing, unreadCount: 0, lastSeenTs: seenAt };
  // Carry identity fields into Dexie — a seen-only patch would otherwise create
  // a peer-less row when the room hasn't been persisted yet.
  await putRoomMeta(id, {
    peerPubkey: existing.peerPubkey || "",
    name: existing.name || "",
    type: existing.type || "dm",
    lastMessageTs: Number(existing.lastMessageTs || 0),
    lastMessageText: existing.lastMessageText || "",
    lastMessageMine: Boolean(existing.lastMessageMine),
    resetUnread: true,
    lastSeenTs: seenAt,
  }).catch(() => {});
  broadcastCacheEvent({ type: "seen", roomId: id });
}

async function markGroupSeen(groupId) {
  const id = String(groupId || "");
  if (!id) return;
  const seenAt = Date.now();
  const existing = groupMeta[id];
  if (!existing) return;
  groupMeta[id] = { ...existing, unreadCount: 0, lastSeenTs: seenAt };
  await putStoredGroup({ ...existing, resetUnread: true, lastSeenTs: seenAt }).catch(() => {});
  broadcastCacheEvent({ type: "group-seen", groupId: id });
}

function setActiveConversation(id) {
  setActiveConversationId(id);
  const peer = roomMeta[getActiveConversationId()]?.peerPubkey;
  if (peer) void refreshPeer(peer);
}

function handleCacheBroadcast(event) {
  if (!event?.type) return;
  switch (event.type) {
    case "room-message":
      void refreshInboxFromDexie(true);
      if (event.roomId) void refreshRoomFromDexie(event.roomId);
      break;
    case "group-message":
      void refreshInboxFromDexie(true);
      if (event.groupId) void refreshGroupFromDexie(event.groupId);
      break;
    case "seen":
      if (event.roomId && roomMeta[event.roomId]) {
        roomMeta[event.roomId] = { ...roomMeta[event.roomId], unreadCount: 0 };
      }
      break;
    case "group-seen":
      if (event.groupId && groupMeta[event.groupId]) {
        groupMeta[event.groupId] = { ...groupMeta[event.groupId], unreadCount: 0 };
      }
      break;
    case "wipe":
      // Another tab switched accounts and wiped the shared cache DB.
      // Stop writing as the old owner, then reload once the other tab has
      // had a moment to finish saving the new vault record.
      void (async () => {
        try {
          const { stopEngineBridge } = await import("@/lib/engine/bridge");
          stopEngineBridge?.();
        } catch {}
        try {
          const { useRabtaSyncStore } = await import("@/stores/rabtaSync");
          useRabtaSyncStore()?.stopWorker?.();
        } catch {}
        setTimeout(() => window.location.reload(), 1500);
      })();
      break;
    default:
      break;
  }
}

export function setupCacheBroadcast() {
  return initCacheBroadcast(handleCacheBroadcast);
}

let callSignalLive = null;
let _callSignalHandler = null;
let dmLive = null;
let directIngestChain = Promise.resolve();

/** Serialize DM ingestion so the live fallback and the engine cannot both
 * see a message as new (double unread count or duplicate notification). */
function enqueueDirectIngest(task) {
  directIngestChain = directIngestChain.then(task).catch((err) => {
    debugLog(`direct ingest failed: ${err?.message || err}`);
  });
  return directIngestChain;
}

export function setCallSignalHandler(fn) {
  _callSignalHandler = fn;
}

function fillSubscriptionGap() {
  const now = Date.now();
  if (now - lastGapFillAt < GAP_FILL_MIN_MS) return;
  lastGapFillAt = now;
  debugLog("gap-fill: asking the engine to resync after live sub restart");
  void requestEngineSync();
  const peer = roomMeta[getActiveConversationId()]?.peerPubkey;
  if (peer) void refreshPeer(peer);
}

/** Live subscription for ephemeral call signals only. */
function startCallSignalSubscription(identity) {
  callSignalLive?.stop?.();
  let liveStartedOnce = false;
  let signalChain = Promise.resolve();

  async function handleSignal(row) {
    if (isCallSignalType(row?.type) && row?.type !== "call-request") {
      if (row.type === "call-offer") {
        const sender = normalizePubkey(row?.sender);
        if (!sender) return;

        // Incoming calls ring only when the caller is in our address book.
        // The caller's device knows our key from the DM; the receiver decides.
        const contactsStore = useContactsStore();
        let isContact = Boolean(contactsStore.contactFor(sender));
        if (!isContact && contactsStore.loadedFor !== identity.pubkeyHex) {
          const cached = await getContactsCached(identity.privkeyHex, identity.pubkeyHex).catch(
            () => null,
          );
          isContact = Boolean(findContactByPubkey(cached?.items || [], sender));
        }
        if (!isContact) {
          debugLog(`call-offer blocked: sender ${shortId(sender)} is not a contact`);
          void api
            .postDirectMessage(identity.privkeyHex, sender, {
              type: "call-reject",
              callId: row.callId,
              reason: "not-contact",
              ts: Date.now(),
            })
            .catch(() => {});
          return;
        }
      }

      // Answers, ICE and hang-ups belong to a call that already rang, so they
      // must not be re-gated by contact state.
      _callSignalHandler?.(row);
      return;
    }

    debugLog(
      `ignored live signal type=${row?.type} id=${row?.id?.slice(0, 12)} sender=${shortId(row?.sender)}`,
    );
  }

  callSignalLive = createLiveSubscription({
    shouldRestart: () => activePubkey.value === identity.pubkeyHex,
    start: async (observer) => {
      if (liveStartedOnce) fillSubscriptionGap();
      liveStartedOnce = true;
      return api.subscribeCallSignals(identity.privkeyHex, identity.pubkeyHex, observer);
    },
    // Serialize signals so an offer finishes hydrating and claims the peer
    // before its ICE or answer signals are checked against that peer.
    next: (row) => {
      signalChain = signalChain
        .then(() => handleSignal(row))
        .catch((err) => {
          debugLog(`call signal failed: ${err?.message || err}`);
        });
      return signalChain;
    },
  });
}

/**
 * Main-thread DM safety net. The replication worker is the primary inbound
 * path; this poll catches replies (notably bot DMs) when a stalled worker
 * leaves them stored on the relay but invisible in the app.
 */
function startDirectMessageSubscription(identity) {
  dmLive?.stop?.();
  const self = normalizePubkey(identity.pubkeyHex);
  dmLive = createLiveSubscription({
    shouldRestart: () => activePubkey.value === self,
    start: async (observer) =>
      api.subscribeDirectMessages(identity.privkeyHex, identity.pubkeyHex, observer),
    next: (row) =>
      enqueueDirectIngest(async () => {
        if (activePubkey.value !== self) return;
        const ageMs = Date.now() - Number(row?.created_at || row?.ts || 0);
        await ingestIncomingDirectMessage(identity, row, { silent: ageMs > 120_000 });
      }),
  });
}

/** Force-reload the inbox (e.g. after creating a group). Group traffic is
 * ingested by the engine bridge, so no separate group subscription is needed. */
function refreshGroupSubscriptions() {
  void hydrateInbox(true);
}

let bootPromise = null;

async function start(identity) {
  setCurrentIdentity(identity);
  await identity.init();
  const next = normalizePubkey(identity.pubkeyHex);
  if (!next || !identity.privkeyHex) return;
  if (activePubkey.value === next && bootPromise) return bootPromise;
  if (activePubkey.value && activePubkey.value !== next) stop();

  activePubkey.value = next;
  bootPromise = (async () => {
    await refreshOutboxStatusById();
    await reconcileEngineRows(identity);
    await hydrateInbox();
    await syncChatTimersFromSettings(identity).catch(() => {});
    void loadAndApplyPrefsSetting(identity, { fetch: true }).catch(() => {});
    startExpirySweep();
    startCallSignalSubscription(identity);
    startDirectMessageSubscription(identity);
    wireEngineBridge(identity);
    // The engine owns relay traffic; rehydrate local groups, then let it pull.
    setLastBackfillAt(Date.now());
    setBackfillPromise(
      backfillFromLocal(identity)
        .catch((err) => {
          debugLog(`backfill failed: ${err?.message || err}`);
        })
        .finally(() => {
          setBackfillPromise(null);
        }),
    );
  })().catch((err) => {
    bootPromise = null;
    throw err;
  });
  return bootPromise;
}

let engineUnsub = null;
let engineAckUnsub = null;

/**
 * Route raw engine rows into rooms/groups. Group events live under origin "group".
 * Group rows are dispatched directly to the group pipeline without routing through
 * DM parsing or DM pipeline checks.
 */
async function ingestEngineRows(identity, rows, { silent = false } = {}) {
  const dmRows = [];
  const groupRows = [];
  let hasSettings = false;
  for (const row of rows || []) {
    if (!row?.event) continue;
    if (row.origin === "group") groupRows.push(row);
    else if (row.origin === "settings") hasSettings = true;
    else if (row.origin === "dm" || !row.origin) dmRows.push(row);
  }

  const tasks = [];

  if (hasSettings) {
    tasks.push(syncChatTimersFromSettings(identity).catch(() => {}));
    tasks.push(loadAndApplyPrefsSetting(identity).catch(() => {}));
  }

  if (groupRows.length) {
    tasks.push(
      (async () => {
        const parsed = await groupsApi.parseStoredGroupRows(groupRows, identity);
        for (const row of parsed) {
          const quiet = typeof silent === "function" ? silent(row) : silent;
          await ingestIncomingGroupMessage(identity, row, { silent: quiet });
        }
      })(),
    );
  }

  if (dmRows.length) {
    tasks.push(
      (async () => {
        const parsed = await api.parseStoredDmRows(dmRows, identity);
        for (const row of parsed) {
          const quiet = typeof silent === "function" ? silent(row) : silent;
          await ingestIncomingDirectMessage(identity, row, { silent: quiet });
        }
      })(),
    );
  }

  if (tasks.length) {
    await Promise.all(tasks);
  }
}

/**
 * On boot, route raw engine rows that were stored while the app was not
 * listening (or before a reload) into rooms/groups. Idempotent.
 */
async function reconcileEngineRows(identity) {
  try {
    const [dmRows, groupRows] = await Promise.all([
      listUnappliedRawEvents({ origin: "dm", limit: 400 }),
      listUnappliedRawEvents({ origin: "group", limit: 400 }),
    ]);
    const rows = [...dmRows, ...groupRows];
    if (!rows.length) return;
    await ingestEngineRows(identity, rows, { silent: true });
    await markRawEventsApplied(rows.map((row) => row.id));
    debugLog(`engine reconcile: ${rows.length} raw row(s)`);
  } catch (err) {
    debugLog(`engine reconcile failed: ${err?.message || err}`);
  }
}

function wireEngineBridge(identity) {
  const self = normalizePubkey(identity.pubkeyHex);
  engineUnsub?.();
  engineAckUnsub?.();
  engineUnsub = onEngineIngested((ids) => {
    if (!ids?.length) return Promise.resolve();
    return enqueueDirectIngest(async () => {
      if (activePubkey.value !== self) return;
      const rows = await getRawEventsByIds(ids);
      if (!rows.length) return;
      const nowMs = Date.now();
      // Backfill stays quiet; a live message caught by the engine still beeps.
      await ingestEngineRows(identity, rows, {
        silent: (row) => Number(row.created_at || row.ts || 0) < nowMs - 120_000,
      });
      await markRawEventsApplied(rows.map((row) => row.id));
    });
  });
  engineAckUnsub = onEngineAcked((ids) => {
    for (const id of ids) markMessageSynced(id);
  });
  startEngineBridge(identity.pubkeyHex);
}

function stop() {
  engineUnsub?.();
  engineUnsub = null;
  engineAckUnsub?.();
  engineAckUnsub = null;
  stopEngineBridge();
  callSignalLive?.stop?.();
  callSignalLive = null;
  dmLive?.stop?.();
  dmLive = null;
  activePubkey.value = "";
  bootPromise = null;
  setBackfillPromise(null);
  setLastBackfillAt(0);
  lastGapFillAt = 0;
  setGroupsRebuiltFor("");
  setActiveConversationId("");
  clearAllReplyReminders();
  outboxStatusById.clear();
  sendReports.clear();

  for (const key of Object.keys(roomMessages)) delete roomMessages[key];
  for (const key of Object.keys(roomMeta)) delete roomMeta[key];
  for (const key of Object.keys(groupMessages)) delete groupMessages[key];
  for (const key of Object.keys(groupMeta)) delete groupMeta[key];
  for (const key of Object.keys(chatTimers)) delete chatTimers[key];
  hydratedRooms.clear();
  hydratedGroups.clear();
  hydratingRooms.clear();
  hydratingGroups.clear();
  lastQueuedGroupReadTs.clear();
  hydratedInbox.value = false;
  stopExpirySweep();
}

export const messenger = {
  api,
  roomMessages,
  roomMeta,
  groupMessages,
  groupMeta,
  chatTimers,
  hydratedInbox,
  hydratingRooms,
  hydratingGroups,
  activePubkey,

  start,
  stop,

  hydrateInbox,
  hydrateRoom,
  hydrateGroup,
  refreshInboxFromDexie,
  refreshRoomFromDexie,
  refreshGroupFromDexie,
  refreshGroupSubscriptions,
  refreshPeer,
  reconcile,
  markConversationSeen,
  markGroupSeen,
  setActiveConversation,
  setChatTimer,
  loadChatTimer,
  expireMessagesNow,

  sendDirectMessage,
  sendGroupMessage,
  sendGroupReadReceipt,
  retryMessage,

  ingestRoomRow,
  ingestGroupRow,
  refreshGroupMeta,

  setCallSignalHandler,
};

export default messenger;
