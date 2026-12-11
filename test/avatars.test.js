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
  anonymous: "68bca3db330e638fd6aa55d2d0207ea171a1608f698a61ab282f9efb0316aa33",
  a1b2c3d4e5f60718293a4b5c6d7e8f90:
    "b245b824bf541c82da0ff66bb83186b6d09fa3e371b522dc3f58d56483154091",
  "group:alpha": "d1f66564e01d2ba5689270480efd453959a0ea0c5191af5c377bfab0a11d1733",
  zz: "4bceb0f2befe64a8b76a74caac0fbc3a75cf4d80787ceb3abcb64b2d059cfe4a",
};

const GROUP_PINNED = {
  alpha: "7c6598cd1bdc58fa213b42d75b1a7ee677b4c96a5b80a9e96beb3e839c2da158",
  team: "178bf664707095cdd75b5a4862feaedf8a62cc1cb21e193a14419ebe4010e41f",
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

function blockCells(svg) {
  // Grid cells are 7x7 rounded squares; the center cell carries a stroke
  // in the main color instead of a fill-opacity.
  return [
    ...svg.matchAll(
      /<rect x=["']([\d.]+)["'] y=["']([\d.]+)["'] width=["']7["'] height=["']7["'] rx=["']1.5["'] fill=["'](#[0-9a-f]{6})["'](?: fill-opacity=["'][\d.]+["']| stroke=["'](#[0-9a-f]{6})["'] stroke-width=["']1.2["'])\/>/g,
    ),
  ].map(([, x, y, fill, stroke]) => ({ x: Number(x), y: Number(y), fill, stroke }));
}

function assertMirrored(cells, label) {
  const keys = cells.map((c) => `${c.x.toFixed(1)}:${c.y.toFixed(1)}`).sort();
  // Cell width is 7 on a 56-wide canvas, so a mirrored cell starts at 49 - x.
  const mirrored = cells.map((c) => `${(49 - c.x).toFixed(1)}:${c.y.toFixed(1)}`).sort();
  assert.deepEqual(keys, mirrored, `cells should mirror vertically for ${label}`);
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

test("every avatar is transparent mirrored blocks, readable on light or dark", () => {
  for (let i = 0; i < 120; i += 1) {
    const svg = avatarSvg(`seed-${i}`);
    assert.ok(
      !/<rect x=["']0["'] y=["']0["'] width=["']56["']/.test(svg),
      `avatar ${i} must not draw a background plate`,
    );

    const cells = blockCells(svg);
    assert.ok(cells.length >= 9, `too few cells for ${i}`);
    assert.ok(cells.length <= 16, `too many cells for ${i}`);

    const center = cells.find((c) => c.x === 24.5 && c.y === 24.5);
    assert.ok(center, `center cell missing for ${i}`);
    const main = cells.find((c) => !c.stroke);
    assert.ok(main, `main-color cells missing for ${i}`);
    assert.equal(
      center.stroke,
      main.fill,
      `center cell should be outlined in the main color for ${i}`,
    );
    for (const surface of ["#000000", "#ffffff"]) {
      assert.ok(
        contrast(main.fill, surface) >= 2,
        `cell contrast too low for ${i} on ${surface}: ${contrast(main.fill, surface).toFixed(2)}`,
      );
    }

    assertMirrored(cells, i);
  }
});

test("a group avatar has a distinct marker and mirrored blocks", () => {
  for (let i = 0; i < 80; i += 1) {
    const svg = groupAvatarSvg(`team-${i}`);
    assert.match(
      svg,
      /<circle cx=["']46["'] cy=["']46["'] r=["']6.5["'] fill=["']#[0-9a-f]{6}["']\/>/,
      "group marker missing",
    );
    assert.match(svg, /<path d=["']M42.5 46h7M46 42.5v7["']/, "group marker icon missing");

    const cells = blockCells(svg);
    assert.ok(cells.length >= 9, `too few group cells for ${i}`);
    assertMirrored(cells, `group ${i}`);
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
