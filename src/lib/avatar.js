import { sha256 } from "@noble/hashes/sha2.js";

/**
 * Deterministic block avatars.
 *
 * A symmetric 5x5 grid of filled squares, derived from the seed hash, drawn
 * on transparency: no plate, no frame, so the blocks sit directly on whatever
 * surface the avatar lands on. Cell colors are deep enough to read on both
 * light and dark surfaces; the center cell is the palette's light tint with
 * a stroke in the main color, so it stays defined on a white surface too.
 *
 * The geometry and palette are part of identity: a seed should keep the same
 * face for as long as the app exists. If the design changes intentionally,
 * update test/avatars.test.js digests in the same change.
 *
 * The image is a self-contained SVG data URI: no dependency, no network (the
 * seed is a public key, so fetching it anywhere would leak the contact graph).
 */

const S = 56,
  G = 5,
  P0 = 8,
  GAP = 10,
  MID = 2,
  ANON = "anonymous",
  CACHE_LIMIT = 400;
const cache = new Map();
// [main, light tint] per palette slot, chosen by the seed hash.
const PALS = [
  ["#3d8bff", "#d7ebff"],
  ["#10b981", "#d1fae5"],
  ["#8b5cf6", "#e9d5ff"],
  ["#d97706", "#fde68a"],
  ["#ef4444", "#fecaca"],
  ["#14b8a6", "#ccfbf1"],
  ["#6366f1", "#dbeafe"],
  ["#ec4899", "#fbcfe8"],
];
const pt = (x, y) => [P0 + x * GAP, P0 + y * GAP];
const bit = (b, i) => (b[i >> 3] >> (i & 7)) & 1;

function activeNodes(bytes) {
  const n = new Set();
  for (let y = 0; y < G; y++)
    for (let x = 0; x <= MID; x++) {
      if (bit(bytes, y * 3 + x)) {
        n.add(`${x},${y}`);
        n.add(`${4 - x},${y}`);
      }
    }
  for (let y = 0; y < G && n.size < 9; y++)
    for (let x = 0; x <= MID && n.size < 9; x++) {
      n.add(`${x},${y}`);
      n.add(`${4 - x},${y}`);
    }
  for (let y = 0; y < G && n.size > 15; y++)
    for (const x of [0, 4, 1, 3]) {
      if (n.size <= 15) break;
      n.delete(`${x},${y}`);
      n.delete(`${4 - x},${y}`);
    }
  n.add("2,2");
  return n;
}

function buildSvg(seed, group) {
  const bytes = sha256(new TextEncoder().encode(seed));
  const [tr, nd] = PALS[bytes[0] % PALS.length];
  const nodes = activeNodes(bytes);

  let cells = "";
  for (const key of [...nodes].sort()) {
    const [x, y] = key.split(",").map(Number);
    const [cx, cy] = pt(x, y);
    const px = cx - 3.5;
    const py = cy - 3.5;
    if (x === MID && y === MID)
      cells += `<rect x='${px}' y='${py}' width='7' height='7' rx='1.5' fill='${nd}' stroke='${tr}' stroke-width='1.2'/>`;
    else
      cells += `<rect x='${px}' y='${py}' width='7' height='7' rx='1.5' fill='${tr}' fill-opacity='.9'/>`;
  }

  const badge = group
    ? `<circle cx='46' cy='46' r='6.5' fill='${tr}'/><path d='M42.5 46h7M46 42.5v7' stroke='#000' stroke-opacity='.8' stroke-width='1.8' stroke-linecap='round'/>`
    : "";
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${S} ${S}' role='img'>${cells}${badge}</svg>`;
}

function toDataUri(svg) {
  return `data:image/svg+xml,${svg.replace(/[%#<>{}|\\^[\]`]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}

function cachedUrl(cacheKey, seed, group) {
  const hit = cache.get(cacheKey);
  if (hit) return hit;
  const uri = toDataUri(buildSvg(seed, group));
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cache.set(cacheKey, uri);
  return uri;
}

export function avatarSvg(seed) {
  return buildSvg(seed ? String(seed) : ANON, false);
}
export function groupAvatarSvg(groupSeed) {
  const id = groupSeed ? String(groupSeed) : ANON;
  return buildSvg(`group:${id}`, true);
}
export function avatarUrl(seed) {
  const key = seed ? String(seed) : ANON;
  return cachedUrl(`p:${key}`, key, false);
}
export function groupAvatarUrl(groupSeed) {
  const id = groupSeed ? String(groupSeed) : ANON;
  return cachedUrl(`g:${id}`, `group:${id}`, true);
}
