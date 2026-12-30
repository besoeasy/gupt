import { normalizePubkey } from "./crypto.js";

export const CALL_TRUST_THRESHOLD = 7;

export const TRUST_ADVANCING_TYPES = new Set([
  "text",
  "voice",
  "media",
  "location",
  "call-event",
  "call-request",
]);

/** A live message that advances call trust in either direction. */
export function isTrustAdvancingMessage(message, { now = Date.now() } = {}) {
  if (!message || !TRUST_ADVANCING_TYPES.has(message.type)) return false;
  const expiresAt = Number(message.expiresAt || 0);
  return !(expiresAt > 0 && expiresAt <= now);
}

/** Messages I sent that the peer can count as trust proof. */
export function countSentTrustMessages(messages, options = {}) {
  let count = 0;
  for (const message of messages || []) {
    if (message?.mine && isTrustAdvancingMessage(message, options)) count++;
  }
  return count;
}

/** Live messages received from one peer that advance call trust. */
export function countPeerTrustMessages(messages, peerPubkey, options = {}) {
  const peer = normalizePubkey(peerPubkey);
  if (!peer) return 0;
  let count = 0;
  for (const message of messages || []) {
    if (
      message &&
      !message.mine &&
      normalizePubkey(message.sender) === peer &&
      isTrustAdvancingMessage(message, options)
    ) {
      count++;
    }
  }
  return count;
}
