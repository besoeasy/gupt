import { readStoredMap, writeStoredMap } from "./storedMap.js";

export const CONTACT_REQUEST_TYPE = "contact-request";
export const CONTACT_ACCEPT_TYPE = "contact-accept";
export const CONTACT_LINK_ROW_TYPES = new Set([CONTACT_REQUEST_TYPE, CONTACT_ACCEPT_TYPE]);

export const CONTACT_NUDGE_THRESHOLD = 7;
export const CONTACT_NUDGE_TYPES = new Set(["text", "voice", "media", "location"]);
export const CONTACT_NUDGE_STORAGE_KEY = "gupt_contact_nudges";
export const CONTACT_REQUEST_STORAGE_KEY = "gupt_contact_requests";

function tsValue(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function emptyContactLink() {
  return { v: 1, requestedAt: 0, acceptedAt: 0, peerRequestedAt: 0, peerAcceptedAt: 0 };
}

export function normalizeContactLink(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    v: 1,
    requestedAt: tsValue(src.requestedAt),
    acceptedAt: tsValue(src.acceptedAt),
    peerRequestedAt: tsValue(src.peerRequestedAt),
    peerAcceptedAt: tsValue(src.peerAcceptedAt),
  };
}

export function mergeContactLink(base, patch) {
  const a = normalizeContactLink(base);
  const b = normalizeContactLink(patch);
  return {
    v: 1,
    requestedAt: Math.max(a.requestedAt, b.requestedAt),
    acceptedAt: Math.max(a.acceptedAt, b.acceptedAt),
    peerRequestedAt: Math.max(a.peerRequestedAt, b.peerRequestedAt),
    peerAcceptedAt: Math.max(a.peerAcceptedAt, b.peerAcceptedAt),
  };
}

export function contactLinksEqual(a, b) {
  const left = normalizeContactLink(a);
  const right = normalizeContactLink(b);
  return (
    left.requestedAt === right.requestedAt &&
    left.acceptedAt === right.acceptedAt &&
    left.peerRequestedAt === right.peerRequestedAt &&
    left.peerAcceptedAt === right.peerAcceptedAt
  );
}

/**
 * Proof the peer added us AND the handshake is complete on both sides:
 * - they accepted our request (`peerAcceptedAt`), or
 * - they requested us and we accepted (`peerRequestedAt` + `acceptedAt`).
 */
export function contactHasMe(link) {
  const normalized = normalizeContactLink(link);
  return Boolean(
    normalized.peerAcceptedAt || (normalized.peerRequestedAt > 0 && normalized.acceptedAt > 0),
  );
}

/**
 * Relationship state from the local address book + handshake record:
 * - incoming: peer's request is waiting in the thread (even if already saved)
 * - stranger: not saved and no request
 * - unconfirmed: saved locally, no proof they added us
 * - pending: saved locally, we sent a request and heard nothing back
 * - connected: handshake complete both ways
 */
export function contactLinkState({ isContact = false, link = null, hasIncomingRequest = false } = {}) {
  const normalized = normalizeContactLink(link);
  if (hasIncomingRequest && !contactHasMe(normalized)) return "incoming";
  if (!isContact) return "stranger";
  if (contactHasMe(normalized)) return "connected";
  if (normalized.requestedAt > 0) return "pending";
  return "unconfirmed";
}

/** Count only real messages I sent; reactions, edits and call rows do not nudge. */
export function countContactNudgeMessages(messages) {
  let count = 0;
  for (const message of messages || []) {
    if (!message?.mine) continue;
    if (CONTACT_NUDGE_TYPES.has(message.type)) count++;
  }
  return count;
}

export function contactNudgeMode({
  isGroup = false,
  isContact = false,
  link = null,
  hasIncomingRequest = false,
  dismissed = false,
  sentCount = 0,
} = {}) {
  if (isGroup || dismissed || sentCount < CONTACT_NUDGE_THRESHOLD) return "";
  const state = contactLinkState({ isContact, link, hasIncomingRequest });
  if (state === "stranger") return "add";
  if (state === "unconfirmed") return "request";
  return "";
}

/** Newest unhandled incoming request row, or null. */
export function findPendingIncomingRequest(messages, { isHandled } = {}) {
  let latest = null;
  let latestTs = 0;
  for (const message of messages || []) {
    if (!message || message.mine) continue;
    if (message.type !== CONTACT_REQUEST_TYPE) continue;
    if (typeof isHandled === "function" && isHandled(message.id)) continue;
    const ts = tsValue(message.ts || message.created_at);
    if (!latest || ts >= latestTs) {
      latest = message;
      latestTs = ts;
    }
  }
  return latest;
}

function accountPeerKey(account, peer) {
  return `${String(account || "").toLowerCase()}:${String(peer || "").toLowerCase()}`;
}

export function isContactNudgeDismissed(account, peer) {
  if (!account || !peer) return false;
  return Boolean(readStoredMap(CONTACT_NUDGE_STORAGE_KEY)[accountPeerKey(account, peer)]);
}

export function dismissContactNudge(account, peer) {
  if (!account || !peer) return;
  const data = readStoredMap(CONTACT_NUDGE_STORAGE_KEY);
  data[accountPeerKey(account, peer)] = Date.now();
  const keys = Object.keys(data);
  if (keys.length > 500) {
    keys.sort((a, b) => Number(data[a] || 0) - Number(data[b] || 0));
    for (const stale of keys.slice(0, keys.length - 500)) delete data[stale];
  }
  writeStoredMap(CONTACT_NUDGE_STORAGE_KEY, data);
}

export function isContactRequestHandled(rowId) {
  if (!rowId) return false;
  return Boolean(readStoredMap(CONTACT_REQUEST_STORAGE_KEY)[String(rowId)]);
}

export function markContactRequestHandled(rowId, reason = "handled") {
  if (!rowId) return;
  const data = readStoredMap(CONTACT_REQUEST_STORAGE_KEY);
  data[String(rowId)] = { at: Date.now(), reason: String(reason || "handled") };
  const keys = Object.keys(data);
  if (keys.length > 1000) {
    keys.sort((a, b) => Number(data[a]?.at || 0) - Number(data[b]?.at || 0));
    for (const stale of keys.slice(0, keys.length - 1000)) delete data[stale];
  }
  writeStoredMap(CONTACT_REQUEST_STORAGE_KEY, data);
}

export function markContactRequestsHandled(rowIds, reason = "handled") {
  for (const id of rowIds || []) markContactRequestHandled(id, reason);
}
