// Rabta engine core — clean, deterministic relay replication.
// Completely free from legacy 1-hour window ledgers and heuristic hunting.
//
// Storage contract (implemented by createEngineStore):
//   listUnsyncedEvents(limit)                        -> rows: { id, event, syncAttempts, relayStates }
//   recordOutboxRelayState(eventId, relay, patch)
//   scheduleOutboxRetry(eventId, { nextDue, error, partial }) -> { expired }
//   completeOutboxEvent(eventId)
//   retryOutboxEvent(eventId)
//   getOutboxStatus()                                  -> { pending, stuck, failed, failedIds, ... }
//   hasEventIds(ids)                                 -> Set of ids already stored
//   getEventsByIds(ids)                              -> rows
//   putInboundEvent(event, selfHex)                  -> boolean stored
//   getBlobBytes(hash)                               -> bytes | null
//   hasLocalBlob(hash)                               -> boolean
//   putBlobBytes(hash, bytes, opts)                  -> stored
//   getWatermark(key)                                -> number (timestamp sec)
//   setWatermark(key, ts)
//   countLocalEvents({ startSec, endSec, owner, label }) -> number

export const ENGINE_OUT_LIMIT = 25;
export const ENGINE_PUSH_CONCURRENCY = 4;
export const ENGINE_PULL_PAGE = 50;
export const ENGINE_SWEEP_PAGE = 100;
export const ENGINE_SWEEP_PAGES_PER_CYCLE = 24;
export const ENGINE_SWEEP_TIME_BUDGET_MS = 1500;
export const ENGINE_SWEEP_FORCE_PAGES = 96;
export const ENGINE_SWEEP_FORCE_TIME_BUDGET_MS = 5000;
export const ENGINE_SWEEP_INTERVAL_MS = 10 * 60 * 1000;
export const ENGINE_PULL_BLOB_LIMIT = 6;
export const ENGINE_PRIORITY_PUSH_TIMEOUT_MS = 10000;
export const ENGINE_BLOB_HEDGE_MS = 1500;

export const ENGINE_CHAT_COLLECTION = "gupt/chat/dm";
export const ENGINE_GROUP_COLLECTION = "gupt/chat/group";
export const ENGINE_MEGA_COLLECTION_GLOB = "gupt/*";

export const ENGINE_APP_COLLECTIONS = [
  { origin: "profile", collection: "gupt/profiles" },
  { origin: "notes", collection: "gupt/vault/notes" },
  { origin: "contacts", collection: "gupt/vault/contacts" },
  { origin: "tasks", collection: "gupt/vault/tasks" },
  { origin: "bookmarks", collection: "gupt/vault/bookmarks" },
  { origin: "passwords", collection: "gupt/vault/passwords" },
  { origin: "feed", collection: "gupt/feed" },
  { origin: "invites", collection: "gupt/invites" },
  { origin: "settings", collection: "gupt/settings" },
];
export const ENGINE_ORIGINS = ["dm", "group", ...ENGINE_APP_COLLECTIONS.map((c) => c.origin)];

export const ENGINE_RETRY_BASE_MS = 1000;
export const ENGINE_REQUEST_RETRIES = 3;
export const ENGINE_PARTIAL_RETRY_MS = 5 * 60 * 1000;
export const ENGINE_PARTIAL_RETRY_BASE_MS = 3000;
export const ENGINE_PARTIAL_RETRY_FACTOR = 4;
