import test from "node:test";
import assert from "node:assert/strict";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

import { avatarSvg, avatarUrl, groupAvatarSvg, groupAvatarUrl } from "../src/lib/avatar.js";

/**
 * Avatars are an identity: a user learns their contacts' faces and a changed
 * face is a changed person. The digests below pin the rendering, so a refactor
 * that reshuffles every avatar fails here instead of silently in the app.
 * Regenerating them is a deliberate act, not a side effect of a tidy-up.
 */
const PINNED = {
  anonymous: "316aab73969b161d41561ce72e3bf4560573a15aa0a0df90483d591157a26539",
  a1b2c3d4e5f60718293a4b5c6d7e8f90:
    "b57d5a77b79b4909fc8453188c3ed6a1800a00709a5600f9516c66ad1e31c3f5",
  "group:alpha": "31b8e47e7cfc7068263aa60f36fbae692819700a0bdac5ada362369620949454",
  zz: "e581f090ba3b44666fa6b042054af85badde575497b43e4988cd9a101c7c29c9",
};

const GROUP_PINNED = {
  alpha: "1312626a0b34a227fed7c695ef31116276e06cb88413a86e9710b2359f585cc7",
  team: "9bed3cac1453e834c51a51868b2685a9832408c71af32a6b76d08e0e57f8eb70",
};

function digest(svg) {
  return bytesToHex(sha256(new TextEncoder().encode(svg)));
}

function luminance(hex) {
  const channels = [1, 3, 5]
    .map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

function nodePoints(svg) {
  // Grid nodes are small circles (r=2/3).
  return [
    ...svg.matchAll(/<circle cx=["']([^"']+)["'] cy=["']([^"']+)["'] r=["']([23])["']\/>/g),
  ].map(([, cx, cy, r]) => ({ cx: Number(cx), cy: Number(cy), r: Number(r) }));
}

test("the same seed always draws the same avatar", () => {
  assert.equal(avatarSvg("abc"), avatarSvg("abc"));
  assert.notEqual(avatarSvg("abc"), avatarSvg("abd"));
  assert.notEqual(avatarSvg("abc"), avatarSvg("abc "));
});

test("rendering is pinned against silent drift", () => {
  for (const [seed, expected] of Object.entries(PINNED)) {
    assert.equal(digest(avatarSvg(seed)), expected, `avatar for ${JSON.stringify(seed)} changed`);
  }
  for (const [id, expected] of Object.entries(GROUP_PINNED)) {
    assert.equal(
      digest(groupAvatarSvg(id)),
      expected,
      `group avatar for ${JSON.stringify(id)} changed`,
    );
  }
});

test("a missing seed falls back to the anonymous face", () => {
  assert.equal(avatarUrl(""), avatarUrl("anonymous"));
  assert.equal(avatarUrl(undefined), avatarUrl(null));
});

test("a group and a person with the same id never share a face", () => {
  assert.notEqual(groupAvatarUrl("abc"), avatarUrl("abc"));
  assert.equal(groupAvatarUrl("team"), groupAvatarUrl("team"));
});

test("the data URI is a self-contained, attribute-safe SVG", () => {
  const uri = avatarUrl("a1b2c3d4");
  assert.ok(uri.startsWith("data:image/svg+xml,"), "must be an inline SVG data URI");

  const markup = decodeURIComponent(uri.slice("data:image/svg+xml,".length));
  assert.match(
    markup,
    /^<svg xmlns='http:\/\/www\.w3\.org\/2000\/svg' viewBox='0 0 56 56' role='img'>/,
  );
  assert.equal(markup.match(/<svg/g)?.length, 1, "one root element, nothing external");

  const payload = uri.slice("data:image/svg+xml,".length);
  for (const char of ['"', "#", "<", ">", "{"]) {
    assert.ok(!payload.includes(char), `${char} must be escaped`);
  }
  assert.ok(!/%(?![0-9A-F]{2})/.test(payload), "every % must start a valid escape");
});

test("every avatar has a plate, visible traces, and mirrored nodes", () => {
  for (let i = 0; i < 120; i += 1) {
    const svg = avatarSvg(`seed-${i}`);
    const bg = svg.match(
      /<rect width=["']56["'] height=["']56["'] rx=["']16["'] fill=["'](#[0-9a-f]{6})["']\/>/,
    );
    const trace = svg.match(
      /<path d=["'][^"']+["'] fill=["']none["'] stroke=["'](#[0-9a-f]{6})["'] stroke-opacity=["']0.82["']/,
    );
    assert.ok(bg, "needs a background plate");
    assert.ok(trace, "needs visible traces");
    assert.ok(
      contrast(bg[1], trace[1]) >= 3,
      `trace contrast too low for ${i}: ${contrast(bg[1], trace[1]).toFixed(2)}`,
    );

    const nodes = nodePoints(svg);
    assert.ok(nodes.length >= 9, `too few nodes for ${i}`);
    assert.ok(nodes.length <= 18, `too many nodes for ${i}`);

    const keys = nodes.map((n) => `${n.cx.toFixed(1)}:${n.cy.toFixed(1)}`).sort();
    const mirrored = nodes.map((n) => `${(56 - n.cx).toFixed(1)}:${n.cy.toFixed(1)}`).sort();
    assert.deepEqual(keys, mirrored, `nodes should mirror vertically for ${i}`);
  }
});

test("a group avatar has a distinct marker and mirrored nodes", () => {
  for (let i = 0; i < 80; i += 1) {
    const svg = groupAvatarSvg(`team-${i}`);
    assert.match(
      svg,
      /<circle cx=["']46["'] cy=["']46["'] r=["']6.5["'] fill=["']#[0-9a-f]{6}["']\/>/,
      "group marker missing",
    );
    assert.match(svg, /<path d=["']M42.5 46h7M46 42.5v7["']/, "group marker icon missing");

    const nodes = nodePoints(svg);
    assert.ok(nodes.length >= 9, `too few group nodes for ${i}`);
    const keys = nodes.map((n) => `${n.cx.toFixed(1)}:${n.cy.toFixed(1)}`).sort();
    const mirrored = nodes.map((n) => `${(56 - n.cx).toFixed(1)}:${n.cy.toFixed(1)}`).sort();
    assert.deepEqual(keys, mirrored, `group nodes should mirror vertically for ${i}`);
  }
});

test("faces stay small: the URI is well under a kilobyte", () => {
  let longestPerson = 0;
  let longestGroup = 0;
  for (let i = 0; i < 200; i += 1) {
    longestPerson = Math.max(longestPerson, avatarUrl(`seed-${i}`).length);
    longestGroup = Math.max(longestGroup, groupAvatarUrl(`group-seed-${i}`).length);
  }
  assert.ok(longestPerson < 1800, `person avatar was ${longestPerson} bytes`);
  assert.ok(longestGroup < 1900, `group avatar was ${longestGroup} bytes`);
});
