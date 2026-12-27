import { normalizePubkey } from "./crypto.js";

/**
 * Normalize, dedupe and drop self from author pubkeys for a scoped feed query.
 * Contacts may carry mixed-case or prefixed keys, and a contact record can be
 * saved against our own key — neither belongs in the relay filter.
 */
export function normalizeFeedAuthors(authors, selfPubkey = "") {
  const self = normalizePubkey(selfPubkey);
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(authors) ? authors : []) {
    const key = normalizePubkey(raw);
    if (!key || key === self || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}
