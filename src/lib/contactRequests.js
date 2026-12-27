import { normalizePubkey } from "./crypto.js";
import { ensurePeerContactLink } from "./contacts.js";
import {
  CONTACT_ACCEPT_TYPE,
  CONTACT_REQUEST_TYPE,
  markContactRequestsHandled,
} from "./contactLink.js";
import { messenger } from "../stores/messenger.js";
import { useContactsStore } from "../stores/contacts.js";

function rememberContact(saved) {
  if (!saved) return;
  try {
    useContactsStore().upsert(saved);
  } catch {
    // Store not mounted (tests): the contact record still lives in the cache.
  }
}

function requireIdentity(identity) {
  if (!identity?.privkeyHex || !identity?.pubkeyHex) {
    throw new Error("Unlock your identity first.");
  }
}

/**
 * Add the peer to my contacts (if needed), mark the outgoing request in the
 * handshake record, then send the `contact-request` DM row.
 */
export async function sendContactRequest(identity, peerPubkey, { name = "", now = Date.now() } = {}) {
  requireIdentity(identity);
  const peer = normalizePubkey(peerPubkey);
  if (!peer) throw new Error("Invalid contact key.");
  const saved = await ensurePeerContactLink(
    identity.privkeyHex,
    identity.pubkeyHex,
    peer,
    { requestedAt: now },
    { create: true, name },
  );
  rememberContact(saved);
  await messenger.sendDirectMessage(identity, peer, {
    type: CONTACT_REQUEST_TYPE,
    ts: now,
  });
  return saved;
}

/**
 * Accept the peer's incoming request: save them, record their proof in the
 * handshake, mark the thread cards handled, and return `contact-accept`.
 */
export async function acceptContactRequest(
  identity,
  peerPubkey,
  { name = "", requestTs = 0, requestIds = [], now = Date.now() } = {},
) {
  requireIdentity(identity);
  const peer = normalizePubkey(peerPubkey);
  if (!peer) throw new Error("Invalid contact key.");
  const stamp = Number(requestTs) > 0 ? Number(requestTs) : now;
  const saved = await ensurePeerContactLink(
    identity.privkeyHex,
    identity.pubkeyHex,
    peer,
    { acceptedAt: now, peerRequestedAt: stamp },
    { create: true, name },
  );
  rememberContact(saved);
  markContactRequestsHandled(requestIds, "accepted");
  await messenger.sendDirectMessage(identity, peer, {
    type: CONTACT_ACCEPT_TYPE,
    ts: now,
  });
  return saved;
}
