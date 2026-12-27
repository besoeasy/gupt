import test from "node:test";
import assert from "node:assert/strict";
import {
  CONTACT_ACCEPT_TYPE,
  CONTACT_NUDGE_STORAGE_KEY,
  CONTACT_REQUEST_STORAGE_KEY,
  CONTACT_REQUEST_TYPE,
  contactHasMe,
  contactLinkState,
  contactLinksEqual,
  contactNudgeMode,
  countContactNudgeMessages,
  dismissContactNudge,
  findPendingIncomingRequest,
  isContactNudgeDismissed,
  isContactRequestHandled,
  markContactRequestHandled,
  mergeContactLink,
  normalizeContactLink,
} from "../src/lib/contactLink.js";

function installStorage(entries = {}) {
  const store = new Map(Object.entries(entries));
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  return store;
}

test("normalizeContactLink keeps positive timestamps and clamps junk", () => {
  assert.deepEqual(normalizeContactLink(null), {
    v: 1,
    requestedAt: 0,
    acceptedAt: 0,
    peerRequestedAt: 0,
    peerAcceptedAt: 0,
  });
  assert.deepEqual(
    normalizeContactLink({ requestedAt: "1000", peerAcceptedAt: -5, acceptedAt: "nope" }),
    { v: 1, requestedAt: 1000, acceptedAt: 0, peerRequestedAt: 0, peerAcceptedAt: 0 },
  );
});

test("mergeContactLink takes the newest timestamp per field", () => {
  const merged = mergeContactLink(
    { requestedAt: 100, acceptedAt: 0 },
    { requestedAt: 50, peerRequestedAt: 300 },
  );
  assert.equal(merged.requestedAt, 100);
  assert.equal(merged.peerRequestedAt, 300);
  assert.equal(contactLinksEqual(merged, { requestedAt: 100, peerRequestedAt: 300 }), true);
});

test("contactHasMe requires a completed handshake", () => {
  assert.equal(contactHasMe({ peerAcceptedAt: 100 }), true);
  assert.equal(contactHasMe({ peerRequestedAt: 100, acceptedAt: 200 }), true);
  assert.equal(contactHasMe({ peerRequestedAt: 100 }), false);
  assert.equal(contactHasMe({ requestedAt: 100 }), false);
});

test("contactLinkState covers incoming, stranger, unconfirmed, pending and connected", () => {
  assert.equal(contactLinkState({ isContact: false }), "stranger");
  assert.equal(
    contactLinkState({ isContact: false, hasIncomingRequest: true }),
    "incoming",
  );
  assert.equal(
    contactLinkState({ isContact: true, hasIncomingRequest: true }),
    "incoming",
  );
  assert.equal(contactLinkState({ isContact: true, link: {} }), "unconfirmed");
  assert.equal(
    contactLinkState({ isContact: true, link: { requestedAt: 10 } }),
    "pending",
  );
  assert.equal(
    contactLinkState({ isContact: true, link: { requestedAt: 10, peerAcceptedAt: 20 } }),
    "connected",
  );
  assert.equal(
    contactLinkState({
      isContact: true,
      link: { peerRequestedAt: 10, acceptedAt: 20 },
    }),
    "connected",
  );
});

test("nudge counts only real messages I sent", () => {
  const messages = [
    { mine: true, type: "text" },
    { mine: true, type: "voice" },
    { mine: true, type: "media" },
    { mine: true, type: "location" },
    { mine: true, type: "call-event" },
    { mine: true, type: "edit" },
    { mine: false, type: "text" },
    { mine: true, type: CONTACT_REQUEST_TYPE },
  ];
  assert.equal(countContactNudgeMessages(messages), 4);
});

test("contactNudgeMode suggests add or request after seven sent messages", () => {
  const base = { sentCount: 7, isContact: false, link: {}, hasIncomingRequest: false };
  assert.equal(contactNudgeMode(base), "add");
  assert.equal(contactNudgeMode({ ...base, sentCount: 6 }), "");
  assert.equal(contactNudgeMode({ ...base, hasIncomingRequest: true }), "");
  assert.equal(contactNudgeMode({ ...base, isContact: true, link: {} }), "request");
  assert.equal(
    contactNudgeMode({ ...base, isContact: true, link: { requestedAt: 10 } }),
    "",
  );
  assert.equal(
    contactNudgeMode({ ...base, isContact: true, link: { peerAcceptedAt: 10 } }),
    "",
  );
  assert.equal(contactNudgeMode({ ...base, dismissed: true }), "");
  assert.equal(contactNudgeMode({ ...base, isGroup: true }), "");
});

test("findPendingIncomingRequest picks the newest unhandled request", () => {
  const rows = [
    { id: "old", type: CONTACT_REQUEST_TYPE, ts: 100, mine: false },
    { id: "new", type: CONTACT_REQUEST_TYPE, ts: 300, mine: false },
    { id: "mine", type: CONTACT_REQUEST_TYPE, ts: 400, mine: true },
    { id: "accept", type: CONTACT_ACCEPT_TYPE, ts: 500, mine: false },
  ];
  assert.equal(findPendingIncomingRequest(rows)?.id, "new");
  assert.equal(
    findPendingIncomingRequest(rows, { isHandled: (id) => id === "new" })?.id,
    "old",
  );
  assert.equal(
    findPendingIncomingRequest(rows, { isHandled: () => true }),
    null,
  );
});

test("nudge dismissal and handled requests persist in versioned maps", () => {
  const store = installStorage();
  assert.equal(isContactNudgeDismissed("ACCOUNT", "PEER"), false);
  dismissContactNudge("ACCOUNT", "PEER");
  assert.equal(isContactNudgeDismissed("account", "peer"), true);
  const nudgeRaw = JSON.parse(store.get(CONTACT_NUDGE_STORAGE_KEY));
  assert.equal(nudgeRaw.v, 1);
  assert.ok(nudgeRaw.w);

  assert.equal(isContactRequestHandled("row-1"), false);
  markContactRequestHandled("row-1", "ignored");
  assert.equal(isContactRequestHandled("row-1"), true);
  const requestRaw = JSON.parse(store.get(CONTACT_REQUEST_STORAGE_KEY));
  assert.equal(requestRaw.v, 1);
  assert.equal(requestRaw.data["row-1"].reason, "ignored");
});
