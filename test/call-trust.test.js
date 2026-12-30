import test from "node:test";
import assert from "node:assert/strict";
import {
  CALL_TRUST_THRESHOLD,
  TRUST_ADVANCING_TYPES,
  countPeerTrustMessages,
  countSentTrustMessages,
  isTrustAdvancingMessage,
} from "../src/lib/trustMessages.js";

const ALICE = "a".repeat(64);
const BOB = "b".repeat(64);

function text(overrides = {}) {
  return { type: "text", sender: ALICE, mine: false, ts: Date.now(), ...overrides };
}

test("call trust counts only live trust-advancing message types", () => {
  assert.equal(CALL_TRUST_THRESHOLD, 7);
  for (const type of ["text", "voice", "media", "location", "call-event", "call-request"]) {
    assert.ok(TRUST_ADVANCING_TYPES.has(type));
  }
  assert.equal(isTrustAdvancingMessage(text({ type: "contact-request" })), false);
  assert.equal(isTrustAdvancingMessage(text({ type: "contact-accept" })), false);
  assert.equal(isTrustAdvancingMessage(text({ type: "react" })), false);
  assert.equal(isTrustAdvancingMessage(text({ type: "edit" })), false);
  assert.equal(
    isTrustAdvancingMessage(text({ expiresAt: Date.now() - 1 })),
    false,
    "expired messages must not count",
  );
});

test("sender and receiver trust counts match after seven messages", () => {
  const sent = Array.from({ length: 7 }, (_, index) =>
    text({ mine: true, ts: 1000 + index, peerPubkey: BOB }),
  );
  const received = sent.map((message) => ({ ...message, mine: false, sender: ALICE }));

  assert.equal(countSentTrustMessages(sent), 7);
  assert.equal(countPeerTrustMessages(received, ALICE), 7);
  assert.equal(countPeerTrustMessages(received, BOB), 0);
});

test("peer trust ignores my rows, other senders, contact rows and expiry", () => {
  const now = 10_000;
  const msgs = [
    text({ sender: ALICE, mine: false, ts: now }),
    text({ sender: ALICE.toUpperCase(), mine: false, ts: now }),
    text({ sender: ALICE, mine: true, ts: now }),
    text({ sender: BOB, mine: false, ts: now }),
    text({ sender: ALICE, mine: false, type: "contact-request", ts: now }),
    text({ sender: ALICE, mine: false, expiresAt: now - 1, ts: now }),
    text({ sender: ALICE, mine: false, type: "voice", ts: now }),
  ];

  assert.equal(countPeerTrustMessages(msgs, ALICE, { now }), 3);
  assert.equal(countPeerTrustMessages(msgs, "junk", { now }), 0);
});

test("sender trust excludes contact rows and expired messages", () => {
  const now = 50_000;
  const msgs = [
    text({ mine: true, expiresAt: now + 5000 }),
    text({ mine: true, type: "location" }),
    text({ mine: true, type: "contact-request" }),
    text({ mine: true, type: "contact-accept" }),
    text({ mine: true, expiresAt: now - 1 }),
    text({ mine: false }),
  ];

  assert.equal(countSentTrustMessages(msgs, { now }), 2);
});
