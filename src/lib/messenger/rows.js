import { normalizePubkey } from "@/lib/crypto";

/**
 * Freeze the signing identity at prepare time. Sends sit in a queue and run
 * later; without a snapshot a queued group fan-out would read the identity
 * again at flush time and get signed by whichever account is active then —
 * landing under a different room than the one it was shown in.
 */
export function snapshotIdentity(identity) {
  const privkeyHex = identity?.privkeyHex;
  const pubkeyHex = normalizePubkey(identity?.pubkeyHex);
  if (!privkeyHex || !pubkeyHex) {
    throw new Error("No account is loaded. Open /welcome to restore one.");
  }
  return Object.freeze({ privkeyHex, pubkeyHex });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

import { CONTACT_ACCEPT_TYPE, CONTACT_REQUEST_TYPE } from "../contactLink.js";

export const CHAT_TYPES = new Set([
  "text",
  "voice",
  "media",
  "location",
  "like",
  "react",
  "edit",
  "call-event",
  "call-request",
  "read",
  CONTACT_REQUEST_TYPE,
  CONTACT_ACCEPT_TYPE,
]);
export const TRUST_ADVANCING_TYPES = new Set([
  "text",
  "voice",
  "media",
  "location",
  "call-event",
  "call-request",
]);
export const CALL_TRUST_THRESHOLD = 7;

export function isChatRow(row) {
  if (!row?.type) return false;
  const kind = Number(row.kind ?? row.created_at_kind ?? 0);
  if (kind >= 20000 && kind <= 29999) return false;
  if (row.isEphemeral) return false;
  return CHAT_TYPES.has(row.type);
}

export function tsOf(row) {
  return Number(row?.ts || row?.created_at || 0);
}

/** Insert or merge a row into a sorted message array. Returns a new array. */
export function upsertMessage(list, row) {
  const idx = list.findIndex((entry) => entry.id === row.id);
  if (idx >= 0) {
    const merged = { ...list[idx], ...row };
    // Preserve "sent"/"failed" status when the relay echo lacks one.
    if (!row.status && list[idx].status) merged.status = list[idx].status;
    const next = list.slice();
    next[idx] = merged;
    return next;
  }
  const next = list.slice();
  next.push(row);
  next.sort((a, b) => tsOf(a) - tsOf(b) || String(a.id).localeCompare(String(b.id)));
  return next;
}

export function removeMessage(list, id) {
  return list.filter((entry) => entry.id !== id);
}

export function markMessageStatus(list, id, status, patch = null) {
  const idx = list.findIndex((entry) => entry.id === id);
  if (idx < 0) return list;
  const next = list.slice();
  next[idx] = { ...next[idx], status, ...(patch || {}) };
  return next;
}
