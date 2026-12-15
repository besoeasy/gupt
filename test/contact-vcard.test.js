import test from "node:test";
import assert from "node:assert/strict";
import { contactToVCard } from "../src/lib/contactFields.js";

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
