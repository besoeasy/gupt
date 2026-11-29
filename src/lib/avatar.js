import { sha256 } from "@noble/hashes/sha2.js";

/**
 * Deterministic "circuit sigil" avatars.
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
const PALS = [
  ["#0f1726", "#5da9ff", "#d7ebff"],
  ["#111827", "#34d399", "#d1fae5"],
  ["#1b1328", "#a78bfa", "#e9d5ff"],
  ["#21150d", "#f59e0b", "#fde68a"],
  ["#1c1212", "#f87171", "#fecaca"],
  ["#0f2020", "#2dd4bf", "#ccfbf1"],
  ["#171b2d", "#60a5fa", "#dbeafe"],
  ["#1f1720", "#f472b6", "#fbcfe8"],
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
  const [bg, tr, nd] = PALS[bytes[0] % PALS.length];
  const nodes = activeNodes(bytes);
  const has = (x, y) => nodes.has(`${x},${y}`);
  const seen = new Set();
  let d = "";
  const add = (x1, y1, x2, y2) => {
    const k = x1 < x2 || (x1 === x2 && y1 < y2) ? `${x1}${y1}${x2}${y2}` : `${x2}${y2}${x1}${y1}`;
    if (seen.has(k)) return;
    seen.add(k);
    const [a, b] = pt(x1, y1),
      [c, e] = pt(x2, y2);
    if (x1 === x2 || y1 === y2) d += `M${a} ${b}L${c} ${e}`;
    else if (bit(bytes, (x1 + y1 * 5 + x2) % 64))
      d += `M${a} ${b}L${(a + c) / 2} ${b}L${(a + c) / 2} ${e}L${c} ${e}`;
    else d += `M${a} ${b}L${a} ${(b + e) / 2}L${c} ${(b + e) / 2}L${c} ${e}`;
  };
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++) {
      if (!has(x, y)) continue;
      if (x < 4 && has(x + 1, y)) add(x, y, x + 1, y);
      if (y < 4 && has(x, y + 1)) add(x, y, x, y + 1);
      if (x < 4 && y < 4 && has(x + 1, y + 1) && bit(bytes, 20 + x + y * 5))
        add(x, y, x + 1, y + 1);
    }
  if (seen.size < 6)
    for (let y = 0; y < G; y++)
      for (let x = 0; x < 4; x++) if (has(x, y) && has(x + 1, y)) add(x, y, x + 1, y);

  let t = "",
    n = "";
  for (const key of [...nodes].sort()) {
    const [x, y] = key.split(",").map(Number),
      [cx, cy] = pt(x, y);
    const r = bit(bytes, 40 + x + y * 5) ? 3 : 2;
    const c = `<circle cx='${cx}' cy='${cy}' r='${r}'/>`;
    if (bit(bytes, 50 + x + y * 5)) n += c;
    else t += c;
  }
  const [cx, cy] = pt(2, 2);
  const core = `<circle cx='${cx}' cy='${cy}' r='5' fill='none' stroke='${nd}' stroke-opacity='.9' stroke-width='1.8'/><circle cx='${cx}' cy='${cy}' r='2' fill='${nd}'/>`;
  const body = `<path d='${d}' fill='none' stroke='${tr}' stroke-opacity='0.82' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/><g fill='${tr}' fill-opacity='0.95'>${t}</g><g fill='${nd}' fill-opacity='0.95'>${n}</g>${core}`;

  if (group)
    return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${S} ${S}' role='img'><rect x='3' y='3' width='50' height='50' rx='16' fill='${bg}'/><rect x='3' y='3' width='50' height='50' rx='16' fill='none' stroke='${tr}' stroke-opacity='.35' stroke-width='2'/>${body}<circle cx='46' cy='46' r='6.5' fill='${tr}'/><path d='M42.5 46h7M46 42.5v7' stroke='${bg}' stroke-width='1.8' stroke-linecap='round'/></svg>`;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${S} ${S}' role='img'><rect width='${S}' height='${S}' rx='16' fill='${bg}'/><rect x='1' y='1' width='54' height='54' rx='15' fill='none' stroke='${tr}' stroke-opacity='.18'/>${body}</svg>`;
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
