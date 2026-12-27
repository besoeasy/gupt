const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "gclsrc",
  "dclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "igshid",
  "si",
]);

/** Normalize URL for storage and dedupe. */
export function normalizeBookmarkUrl(raw) {
  const input = String(raw || "").trim();
  if (!input) return "";
  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    try {
      parsed = new URL(`https://${input}`);
    } catch {
      return "";
    }
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";

  parsed.hash = "";
  parsed.hostname = parsed.hostname.toLowerCase();
  if (parsed.hostname.startsWith("www.")) {
    parsed.hostname = parsed.hostname.slice(4);
  }

  const keys = [...parsed.searchParams.keys()];
  for (const key of keys) {
    const lower = key.toLowerCase();
    if (lower.startsWith("utm_") || TRACKING_PARAMS.has(lower)) {
      parsed.searchParams.delete(key);
    }
  }

  let path = parsed.pathname || "/";
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  parsed.pathname = path || "/";

  return parsed.toString();
}

export function bookmarkHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "") || url;
  } catch {
    return url || "";
  }
}

/** Normalize user tags: lowercase, trimmed, unique, spaces → -, no empty. */
export function normalizeBookmarkTags(tags) {
  if (!Array.isArray(tags)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of tags) {
    const t = String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32);
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

/** Parse a comma-separated tag string into normalized tags. */
export function parseBookmarkTagsInput(raw) {
  return normalizeBookmarkTags(
    String(raw || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  );
}
