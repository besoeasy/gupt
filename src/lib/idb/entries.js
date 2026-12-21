import { compressTextForCache, decompressTextFromCache } from "../messageCompression.js";
import {
  PROFILE_TTL_MS,
  RELAY_STATS_RETENTION_MS,
  STORE_SPECS,
  STAGED_UPLOAD_MAX_AGE_MS,
  createExpiry,
  db,
  estimateValueBytes,
  getMaxCacheAgeMs,
  isFresh,
  now,
  toNumber,
} from "./core.js";

function sanitizeProfileField(value, maxLen) {
  return String(value ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim()
    .slice(0, maxLen);
}

function profileTtl() {
  return PROFILE_TTL_MS;
}

const CACHE_TABLE_LABELS = {
  mediaCache: "Media cache",
  roomMeta: "Room metadata",
  groups: "Groups",
  rawEvents: "Events",
  engineBlobs: "Blobs",
};

function getPrimaryKey(tableName, entry) {
  // The store's own keyPath is authoritative (engineBlobs key on `hash`,
  // profiles on `pubkey`, relayStats on `relay`); assuming key/id here made
  // summarizeTable silently skip deleting stale rows in those stores.
  const keyPath = STORE_SPECS[tableName]?.keyPath;
  if (typeof keyPath === "string") {
    const key = entry?.[keyPath];
    if (key !== undefined && key !== null && key !== "") return key;
  }
  switch (tableName) {
    case "groups":
      return entry.groupId;
    case "roomMeta":
      return entry.roomId;
    default:
      return entry.key || entry.id;
  }
}

export function tokenizeSearchText(text) {
  return [
    ...new Set(
      String(text || "")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length >= 2),
    ),
  ];
}

async function prepareTextForStorage(text) {
  return compressTextForCache(text);
}

async function prepareTextForRead(text) {
  return decompressTextFromCache(text);
}

async function hydrateMessageText(row) {
  if (!row || row.type !== "text" || row.text == null) return row;
  return { ...row, text: await prepareTextForRead(row.text) };
}

export async function buildMessageSearchRecord(source) {
  const id = String(source?.id || "").trim();
  if (!id || source?.type !== "text") return null;

  const text = await prepareTextForRead(source.text);
  const tokens = tokenizeSearchText(text);
  if (!tokens.length) return null;

  const ts = toNumber(source.ts, now());
  const baseExpiry = createExpiry(ts);
  // Respect a shorter per-message deadline (chat timer) in search too.
  const sourceExpiry = toNumber(source.expiresAt, 0);
  const expiresAt =
    sourceExpiry > 0 ? Math.min(baseExpiry.expiresAt, sourceExpiry) : baseExpiry.expiresAt;
  return {
    id,
    roomId: String(source.roomId || ""),
    groupId: String(source.groupId || ""),
    ts,
    tokens,
    expiresAt,
    text: source.text,
    sender: source.sender || "",
    mine: Boolean(source.mine),
  };
}

function getEntryActivityTimestamp(tableName, entry) {
  switch (tableName) {
    case "mediaCache":
      return Math.max(
        toNumber(entry?.lastAccessedAt, 0),
        toNumber(entry?.createdAt, 0),
        toNumber(entry?.ts, 0),
      );
    case "roomMeta":
      return Math.max(
        toNumber(entry?.lastMessageTs, 0),
        toNumber(entry?.updatedAt, 0),
        toNumber(entry?.createdAt, 0),
      );
    case "groups":
      return Math.max(
        toNumber(entry?.lastMessageTs, 0),
        toNumber(entry?.updatedAt, 0),
        toNumber(entry?.createdAt, 0),
      );
    case "profiles":
      return Math.max(toNumber(entry?.fetchedAt, 0), toNumber(entry?.createdAt, 0));
    default:
      return Math.max(
        toNumber(entry?.createdAt, 0),
        toNumber(entry?.ts, 0),
        toNumber(entry?.updatedAt, 0),
      );
  }
}

function getEntryExpiryTimestamp(tableName, entry) {
  const activityTimestamp = getEntryActivityTimestamp(tableName, entry);
  const storedExpiry = toNumber(entry?.expiresAt, 0);

  if (!activityTimestamp) return storedExpiry;

  if (tableName === "mediaCache" && entry?.type === "staged") {
    return Math.max(storedExpiry, activityTimestamp + STAGED_UPLOAD_MAX_AGE_MS);
  }

  switch (tableName) {
    case "mediaCache":
      return Math.max(storedExpiry, activityTimestamp + getMaxCacheAgeMs());
    case "profiles":
      return storedExpiry || activityTimestamp + PROFILE_TTL_MS;
    case "relayStats":
      return storedExpiry || activityTimestamp + RELAY_STATS_RETENTION_MS;
    default:
      return storedExpiry || activityTimestamp + getMaxCacheAgeMs();
  }
}

function isEntryExpired(tableName, entry, currentTime = now()) {
  return getEntryExpiryTimestamp(tableName, entry) <= currentTime;
}

export async function purgeExpiredEntriesForTable(tableName) {
  const table = db.table(tableName);
  if (!table) return 0;
  const indexed = await table.where("expiresAt").belowOrEqual(now()).delete();
  // Rows written without a stored expiresAt never enter the expiresAt
  // index, so the delete above cannot see them (legacy engine blobs were
  // all stored with expiresAt=null). Sweep the two blob stores by
  // computed expiry too, collecting keys without retaining the rows.
  // Legacy rawEvents rows stored with expiresAt = MAX_SAFE_INTEGER (the
  // retired never-expire vault branch) are unreachable by the index delete
  // above. Heal only those sentinel rows, and only once the event's own
  // signed expires_at has passed — at that point no relay serves the event
  // either, so reconcile cannot resurrect it. Fetched via the expiresAt
  // index (sentinel values only), never a full-table scan.
  if (tableName === "rawEvents") {
    const ts = now();
    const retentionMs = getMaxCacheAgeMs();
    const ceiling = ts + retentionMs * 4;
    const horizonCutoff = ts - retentionMs * 4;
    const staleKeys = new Set();
    const collect = (row) => {
      if (!row?.id) return;
      const envSec = Number(row?.event?.expires_at);
      const envMs = Number.isFinite(envSec) && envSec > 0 ? envSec * 1000 : 0;
      // A live envelope expiry inside the ceiling always wins: the relay
      // still serves this event, so deleting locally would resurrect via
      // reconcile or lose the only local copy.
      if (envMs > ts && envMs <= ceiling) return;
      if (envMs > 0) {
        staleKeys.add(row.id);
        return;
      }
      // No envelope expiry: delete sentinel/far-future rows only once the
      // row's own creation is far behind us (or implausibly future-dated),
      // so recent tagless legacy rows survive until they age out.
      const createdAt = toNumber(row?.createdAt, 0);
      if (createdAt > 0 && (createdAt <= horizonCutoff || createdAt > ts + retentionMs)) {
        staleKeys.add(row.id);
      }
    };
    // Sentinel (MAX_SAFE_INTEGER) and signer-far-future expiries sit above
    // the ceiling in the expiresAt index.
    const farFuture = await table
      .where("expiresAt")
      .above(ceiling)
      .toArray()
      .catch(() => []);
    for (const row of farFuture) collect(row);
    // Rows created beyond the horizon whose envelope has passed (or which
    // never had one) are dead under every policy; collect their ids via
    // cursor without retaining the rows.
    await table
      .where("createdAt")
      .belowOrEqual(horizonCutoff)
      .each((row) => collect(row))
      .catch(() => {});
    if (staleKeys.size) {
      await table.bulkDelete([...staleKeys]).catch(() => {});
    }
    return indexed + staleKeys.size;
  }
  if (tableName !== "mediaCache" && tableName !== "engineBlobs") return indexed;
  const staleKeys = [];
  await table
    .each((entry) => {
      if (isEntryExpired(tableName, entry)) {
        const key = getPrimaryKey(tableName, entry);
        if (key) staleKeys.push(key);
      }
    })
    .catch(() => {});
  if (staleKeys.length) {
    await table.bulkDelete(staleKeys).catch(() => {});
  }
  return indexed + staleKeys.length;
}

export async function summarizeTable(tableName) {
  const rows = await db.table(tableName).toArray();
  const currentTime = now();
  const freshRows = rows.filter((entry) => !isEntryExpired(tableName, entry, currentTime));
  const staleKeys = rows
    .filter((entry) => isEntryExpired(tableName, entry, currentTime))
    .map((entry) => getPrimaryKey(tableName, entry))
    .filter(Boolean);
  if (staleKeys.length) {
    await db.table(tableName).bulkDelete(staleKeys);
  }

  const totalBytes = freshRows.reduce((total, entry) => total + estimateValueBytes(entry), 0);
  const newestCreatedAt = freshRows.reduce(
    (latest, entry) => Math.max(latest, toNumber(entry.createdAt, 0)),
    0,
  );
  const newestExpiresAt = freshRows.reduce(
    (latest, entry) => Math.max(latest, toNumber(entry.expiresAt, 0)),
    0,
  );

  return {
    table: tableName,
    label: CACHE_TABLE_LABELS[tableName] || tableName,
    entries: freshRows.length,
    estimatedBytes: totalBytes,
    newestCreatedAt,
    newestExpiresAt,
  };
}

async function normalizeCacheMessage(roomId, row) {
  if (!row?.id || !roomId) return null;

  const createdAt = toNumber(row.created_at || row.ts, now());
  const expiry = createExpiry(createdAt);
  if (expiry.expiresAt <= now()) return null;

  return {
    id: String(row.id),
    roomId: String(roomId),
    ts: createdAt,
    createdAt,
    expiresAt: expiry.expiresAt,
    sender: row.sender || "",
    recipient: row.recipient || "",
    mine: Boolean(row.mine),
    text: row.text != null ? await prepareTextForStorage(row.text) : null,
    type: row.type || "text",
    status: row.status || "delivered",
    readByPeer: Boolean(row.readByPeer),
    readByAll: Boolean(row.readByAll),
    editedAt: row.editedAt ? toNumber(row.editedAt) : null,
    replyTo: row.replyTo || null,
    replyExcerpt: row.replyExcerpt || null,
    reactions: Array.isArray(row.reactions) ? row.reactions : [],
    media: row.media || null,
    template: Boolean(row.template),
  };
}

/**
 * Pure: merge a room-meta patch into the stored row. Exported for tests — this
 * is the only place preview/type/seen fields are allowed to be dropped, and
 * losing them makes the chat list fall back to the room hash.
 */
export function normalizeRoomMeta(roomId, patch = {}, existing = null) {
  if (!roomId) return null;

  const patchTs = toNumber(patch?.lastMessageTs, toNumber(patch?.lastMessage?.ts, 0));
  const existingTs = toNumber(existing?.lastMessageTs, 0);
  const resetPreview = Boolean(patch?.resetPreview);
  const lastMessageTs = resetPreview ? Math.max(0, patchTs) : Math.max(existingTs, patchTs);

  // Only overwrite the preview when the patch carries a newer message; an
  // empty preview must never erase the last real one. `resetPreview` is the
  // one exception, used when a room's messages all expired.
  const nextPreview = patch?.lastMessageText !== undefined ? String(patch.lastMessageText) : null;
  const shouldUpdateLastMessage = resetPreview
    ? true
    : nextPreview !== null && patchTs >= existingTs && Boolean(nextPreview);
  const lastMessageText = shouldUpdateLastMessage
    ? nextPreview || ""
    : existing?.lastMessageText || "";
  const lastMessageMine = shouldUpdateLastMessage
    ? Boolean(patch?.lastMessageMine)
    : Boolean(existing?.lastMessageMine);

  const updatedAt = Math.max(
    toNumber(existing?.updatedAt, 0),
    toNumber(patch?.updatedAt, now()),
    now(),
  );
  const expiry = createExpiry(lastMessageTs || updatedAt);
  if (expiry.expiresAt <= now()) return null;

  const unreadCount = patch?.resetUnread
    ? 0
    : patch?.unreadCount !== undefined
      ? Math.max(0, toNumber(patch.unreadCount, 0))
      : Math.max(0, toNumber(existing?.unreadCount, 0) + toNumber(patch?.unreadDelta, 0));

  const textField = (value, fallback) =>
    typeof value === "string" && value ? value : fallback || "";

  return {
    roomId: String(roomId),
    peerPubkey: textField(patch?.peerPubkey, existing?.peerPubkey),
    name: textField(patch?.name, existing?.name),
    type: textField(patch?.type, existing?.type || "dm"),
    about: textField(patch?.about, existing?.about),
    picture: textField(patch?.picture, existing?.picture),
    website: textField(patch?.website, existing?.website),
    banner: textField(patch?.banner, existing?.banner),
    botRole: patch?.botRole !== undefined ? patch.botRole : (existing?.botRole ?? null),
    botSystemPrompt:
      patch?.botSystemPrompt !== undefined
        ? patch.botSystemPrompt
        : (existing?.botSystemPrompt ?? null),
    botModel: patch?.botModel !== undefined ? patch.botModel : (existing?.botModel ?? null),
    botGreeting:
      patch?.botGreeting !== undefined ? patch.botGreeting : (existing?.botGreeting ?? null),
    botAutoReply:
      patch?.botAutoReply !== undefined
        ? Boolean(patch.botAutoReply)
        : (existing?.botAutoReply ?? null),
    createdAt: toNumber(existing?.createdAt, updatedAt),
    updatedAt,
    lastMessageTs,
    lastMessageText,
    lastMessageMine,
    lastMessageExpiresAt: shouldUpdateLastMessage
      ? toNumber(patch?.lastMessageExpiresAt, 0)
      : Math.max(
          toNumber(existing?.lastMessageExpiresAt, 0),
          toNumber(patch?.lastMessageExpiresAt, 0),
        ),
    lastInboundTs: Math.max(
      toNumber(existing?.lastInboundTs, 0),
      toNumber(patch?.lastInboundTs, 0),
    ),
    unreadCount,
    lastSeenTs:
      patch?.lastSeenTs !== undefined
        ? toNumber(patch.lastSeenTs, now())
        : toNumber(existing?.lastSeenTs, 0),
    // resetPreview (expiry sweep) must drop the embedded message object
    // too, not just its text/preview fields, or the expired message
    // survives inside the room row.
    lastMessage: resetPreview
      ? null
      : patch?.lastMessage !== undefined
        ? patch.lastMessage
        : existing?.lastMessage || null,
    expiresAt: expiry.expiresAt,
  };
}

/** Pure: merge a group patch into the stored row, keeping unread/seen state. */
export function normalizeStoredGroup(group = {}, existing = null) {
  const groupId = String(group?.groupId || existing?.groupId || "").trim();
  if (!groupId) return null;

  const createdAt = Math.max(0, toNumber(group?.createdAt, existing?.createdAt || now()));
  const updatedAt = Math.max(
    toNumber(existing?.updatedAt, 0),
    toNumber(group?.updatedAt, now()),
    now(),
  );
  const lastMessageTs = group?.resetLastMessage
    ? Math.max(0, toNumber(group?.lastMessageTs, 0))
    : Math.max(
        toNumber(existing?.lastMessageTs, 0),
        toNumber(group?.lastMessageTs, toNumber(group?.lastMessage?.ts, 0)),
      );
  // Roll the TTL forward from the latest activity so active groups never stale-expire.
  const activityTs = lastMessageTs || updatedAt;
  const unreadCount = group?.resetUnread
    ? 0
    : group?.unreadCount !== undefined
      ? Math.max(0, toNumber(group.unreadCount, 0))
      : Math.max(0, toNumber(existing?.unreadCount, 0) + toNumber(group?.unreadDelta, 0));
  const lastSeenTs =
    group?.lastSeenTs !== undefined
      ? toNumber(group.lastSeenTs, now())
      : toNumber(existing?.lastSeenTs, 0);

  const { unreadDelta, resetUnread, resetLastMessage, ...clean } = { ...existing, ...group };

  return {
    ...clean,
    groupId,
    name: clean.name || "Group",
    members: Array.isArray(clean.members) ? clean.members : [],
    admins: Array.isArray(clean.admins) ? clean.admins : [],
    createdAt,
    updatedAt,
    lastMessageTs,
    // resetLastMessage drops the embedded object inherited via ...clean.
    lastMessage: group?.resetLastMessage ? null : (clean.lastMessage ?? null),
    unreadCount,
    lastSeenTs,
    expiresAt: activityTs + getMaxCacheAgeMs(),
  };
}

export async function getFresh(table, key) {
  const entry = await table.get(key);
  return isFresh(entry) ? entry : null;
}

function formatStoredProfile(row) {
  if (!row) return null;
  return {
    name: sanitizeProfileField(row.name, 100),
    about: sanitizeProfileField(row.about, 500),
    website: sanitizeProfileField(row.website, 500),
    status: sanitizeProfileField(row.status, 150),
    picture: row.picture ? String(row.picture).trim() : "",
    banner: row.banner ? String(row.banner).trim() : "",
    fetchedAt: toNumber(row.fetchedAt, 0),
    expiresAt: toNumber(row.expiresAt, 0),
  };
}

export async function getStoredProfile(pubkey) {
  if (!pubkey) return null;
  const row = await getFresh(db.profiles, String(pubkey).toLowerCase());
  return formatStoredProfile(row);
}

export async function peekStoredProfile(pubkey) {
  if (!pubkey) return null;
  const row = await db.profiles.get(String(pubkey).toLowerCase());
  return formatStoredProfile(row);
}

export async function putStoredProfile(pubkey, profile, ttlMs = null) {
  if (!pubkey) return;
  const key = String(pubkey).toLowerCase();
  const currentTs = now();
  // toNumber(null, fallback) is 0 (Number(null) is finite), so a missing
  // TTL must branch explicitly or profiles expire at the moment of writing.
  const effectiveTtl = ttlMs == null ? profileTtl() : toNumber(ttlMs, PROFILE_TTL_MS);
  await db.profiles.put({
    pubkey: key,
    name: sanitizeProfileField(profile?.name, 100),
    about: sanitizeProfileField(profile?.about, 500),
    website: sanitizeProfileField(profile?.website, 500),
    status: sanitizeProfileField(profile?.status, 150),
    picture: profile?.picture ? String(profile.picture).trim().slice(0, 4096) : "",
    banner: profile?.banner ? String(profile.banner).trim().slice(0, 4096) : "",
    fetchedAt: currentTs,
    expiresAt: currentTs + effectiveTtl,
  });
}

/**
 * Pure: pick the oldest-accessed entries to drop until the total fits the
 * budget. Entries look like `{ key, table, size, lastAccessedAt }`.
 */
