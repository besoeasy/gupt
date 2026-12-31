import { normalizeBookmarkTags, normalizeBookmarkUrl } from "./bookmarkUtils.js";

const SKIP_FOLDER_NAMES = new Set([
  "bookmarks",
  "bookmarks bar",
  "bookmarks menu",
  "other bookmarks",
  "mobile bookmarks",
  "imported",
  "bookmark bar",
]);

function decodeHtmlEntities(text) {
  return String(text || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => {
      const code = Number.parseInt(n, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    });
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function readAttr(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const m = String(tag || "").match(re);
  if (!m) return "";
  return decodeHtmlEntities(m[1] ?? m[2] ?? m[3] ?? "");
}

function folderTag(name) {
  const clean = String(name || "").trim();
  if (!clean) return "";
  if (SKIP_FOLDER_NAMES.has(clean.toLowerCase())) return "";
  return clean;
}

/**
 * Parse a Netscape Bookmark HTML file (Chrome/Firefox/Edge export).
 * Returns { entries, total, skipped } where entries are { title, url, tags }.
 * No external packages; works on the raw HTML string.
 */
export function parseBookmarkHtml(html) {
  const source = String(html || "");
  if (!source.trim()) return { entries: [], total: 0, skipped: 0 };
  return parseBookmarkHtmlStructured(source);
}

function parseBookmarkHtmlStructured(source) {
  const tokenRe = /<\s*(\/)?\s*(DL|H3|A)\b([^>]*)>/gi;
  const folderStack = [];
  const entries = [];
  const seenUrls = new Set();
  let total = 0;
  let skipped = 0;
  // When we see an H3, the next DL opens that folder.
  let pendingFolderName = null;

  for (const match of source.matchAll(tokenRe)) {
    const raw = match[0];
    const closing = !!match[1];
    const name = String(match[2] || "").toUpperCase();
    const attrs = match[3] || "";

    if (name === "H3" && !closing) {
      const after = source.slice(match.index + raw.length);
      const end = after.search(/<\s*\/\s*H3\s*>/i);
      const inner = end >= 0 ? after.slice(0, end) : "";
      pendingFolderName = stripTags(inner);
      continue;
    }

    if (name === "DL") {
      if (closing) {
        if (folderStack.length) folderStack.pop();
      } else {
        const nameToPush = pendingFolderName;
        pendingFolderName = null;
        folderStack.push(nameToPush);
      }
      continue;
    }

    if (name === "A" && !closing) {
      // If an <A> appears directly after <H3> without a <DL> (malformed), clear pending.
      pendingFolderName = null;
      const href = readAttr(raw, "HREF");
      const after = source.slice(match.index + raw.length);
      const end = after.search(/<\s*\/\s*A\s*>/i);
      const inner = end >= 0 ? after.slice(0, end) : "";
      const title = stripTags(inner);

      total += 1;
      const url = normalizeBookmarkUrl(href);
      if (!url) {
        skipped += 1;
        continue;
      }
      if (seenUrls.has(url)) {
        skipped += 1;
        continue;
      }
      seenUrls.add(url);

      const folderTags = folderStack.map(folderTag).filter(Boolean);
      const tags = normalizeBookmarkTags(folderTags);
      entries.push({ title: title || "", url, tags });
      continue;
    }
  }

  return { entries, total, skipped };
}
