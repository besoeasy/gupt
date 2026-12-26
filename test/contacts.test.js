import test from "node:test";
import assert from "node:assert/strict";
import {
  contactDisplaySubtitle,
  contactSearchText,
  contactToVCard,
  findContactByPubkey,
  normalizeContactEmails,
  normalizeContactFields,
  normalizeContactLocation,
  normalizeContactPhones,
  reduceContacts,
  CONTACT_COLLECTION,
  CONTACT_TAG,
} from "../src/lib/contactFields.js";

test("contacts collection constants", () => {
  assert.equal(CONTACT_COLLECTION, "gupt/vault/contacts");
  assert.equal(CONTACT_TAG, "gupt_contact");
});

test("normalizeContactEmails lowercases and rejects junk", () => {
  assert.deepEqual(normalizeContactEmails(["Ada@Example.COM ", "nope", "a@b.co"]), [
    "ada@example.com",
    "a@b.co",
  ]);
});

test("normalizeContactPhones keeps formatting and needs digits", () => {
  assert.deepEqual(normalizeContactPhones(["+1 555 0100", "ab", "  "]), ["+1 555 0100"]);
});

test("normalizeContactFields accepts any key and label/name aliases", () => {
  const out = normalizeContactFields([
    { key: "birthday", value: "1990-01-01" },
    { label: "Signal", value: "@ada" },
    { name: "x", value: "y" },
    { key: "empty", value: "   " },
    "plain string field",
  ]);
  assert.equal(out.length, 4);
  assert.equal(out[0].key, "birthday");
  assert.equal(out[1].key, "Signal");
  assert.equal(out[3].value, "plain string field");
});

test("normalizeContactLocation accepts string and lat/lon", () => {
  assert.deepEqual(normalizeContactLocation("Berlin"), { label: "Berlin" });
  assert.deepEqual(normalizeContactLocation({ label: "Home", lat: 52.5, lon: 13.4 }), {
    label: "Home",
    lat: 52.5,
    lon: 13.4,
  });
  assert.equal(normalizeContactLocation({ lat: 999 }), null);
});

test("reduceContacts tombstone wins and newest wins", () => {
  const items = reduceContacts([
    { id: "a", updatedAt: 1, name: "Old" },
    { id: "a", updatedAt: 2, name: "New" },
    { id: "b", updatedAt: 3, deleted: true },
    { id: "b", updatedAt: 2, name: "Ghost" },
  ]);
  assert.equal(items.length, 1);
  assert.equal(items[0].name, "New");
});

test("contactSearchText spans email, phone, location, fields and notes", () => {
  const hay = contactSearchText({
    name: "Ada",
    emails: ["ada@example.com"],
    phones: ["+1555"],
    location: { label: "Berlin" },
    fields: [{ key: "birthday", value: "1990" }],
    notes: "met at conf",
  });
  for (const needle of ["ada", "ada@example.com", "+1555", "berlin", "birthday", "1990", "conf"]) {
    assert.ok(hay.includes(needle), needle);
  }
});

test("findContactByPubkey matches a saved peer and skips tombstones", () => {
  const pk = "ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c";
  const items = [
    { id: "a", name: "Ada", pubkey: pk },
    { id: "b", name: "Gone", pubkey: pk, deleted: true },
  ];
  assert.equal(findContactByPubkey(items, pk)?.id, "a");
  assert.equal(findContactByPubkey(items, `ed25519:${pk}`)?.id, "a");
  assert.equal(findContactByPubkey(items, ""), null);
  assert.equal(findContactByPubkey(items, "ff".repeat(32)), null);
  assert.equal(findContactByPubkey(null, pk), null);
});

test("display subtitle prefers email, phone, location then a custom field", () => {
  assert.equal(contactDisplaySubtitle({ emails: ["a@b.co"], phones: ["+1"] }), "a@b.co");
  assert.equal(contactDisplaySubtitle({ location: { label: "Oslo" } }), "Oslo");
  assert.equal(contactDisplaySubtitle({ fields: [{ key: "x", value: "handle" }] }), "handle");
  assert.equal(contactDisplaySubtitle(null), "");
});

test("a contact becomes a vCard 3.0 sheet", () => {
  const card = contactToVCard({
    name: "Ada Lovelace",
    emails: ["ada@example.com"],
    phones: ["+1 555 0100"],
    location: { label: "London" },
    notes: "Met at the Analytical Engine demo.",
    tags: ["math", "friend"],
  });
  const lines = card.split("\r\n");
  assert.equal(lines[0], "BEGIN:VCARD");
  assert.equal(lines[1], "VERSION:3.0");
  assert.ok(lines.includes("FN:Ada Lovelace"));
  assert.ok(lines.includes("EMAIL;TYPE=INTERNET:ada@example.com"));
  assert.ok(lines.includes("TEL;TYPE=CELL:+1 555 0100"));
  assert.ok(lines.includes("ADR;TYPE=HOME:;;London;;;;"));
  assert.ok(lines.includes("CATEGORIES:math,friend"));
  assert.equal(lines.at(-1), "END:VCARD");
});

test("vCard values escape separators and newlines", () => {
  const card = contactToVCard({
    name: "Smith; John",
    notes: "line one\nline two, with comma",
  });
  assert.ok(card.includes("FN:Smith\\; John"));
  assert.ok(card.includes("NOTE:line one\\nline two\\, with comma"));
});

test("an unnamed contact produces no card", () => {
  assert.equal(contactToVCard(null), "");
  assert.equal(contactToVCard({ name: "   " }), "");
});
