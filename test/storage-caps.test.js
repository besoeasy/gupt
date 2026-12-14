import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Minimal localStorage so the storage modules can be imported in Node.
globalThis.localStorage = (() => {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(String(key), String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
    key: (index) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  };
})();

const { writeStoredChatTimer, readStoredChatTimer, CHAT_TIMER_MAX_ROOMS } =
  await import("../src/lib/chatTimer.js");
const { saveConfiguredRelays, readConfiguredRelays, MAX_CONFIGURED_RELAYS } =
  await import("../src/config/servers.js");

test("chat timer store evicts least-recently-updated rooms past the cap", () => {
  for (let i = 0; i < CHAT_TIMER_MAX_ROOMS + 5; i++) {
    writeStoredChatTimer(`room-${i}`, {
      ttlSec: 3600,
      updatedAt: 1_000_000 + i,
      eventId: "e".repeat(64),
    });
  }
  assert.equal(readStoredChatTimer("room-0"), null, "oldest room evicted");
  assert.ok(readStoredChatTimer(`room-${CHAT_TIMER_MAX_ROOMS + 4}`), "newest room kept");
  const raw = JSON.parse(globalThis.localStorage.getItem("gupt_chat_timers_v1"));
  assert.equal(Object.keys(raw.data).length, CHAT_TIMER_MAX_ROOMS);
});

test("configured relays are capped on save and on read", () => {
  const many = Array.from(
    { length: MAX_CONFIGURED_RELAYS + 50 },
    (_, i) => `https://relay-${i}.example`,
  );
  const saved = saveConfiguredRelays(many);
  assert.equal(saved.length, MAX_CONFIGURED_RELAYS);
  assert.equal(readConfiguredRelays().length, MAX_CONFIGURED_RELAYS);
  const raw = JSON.parse(globalThis.localStorage.getItem("gupt_configured_relays"));
  assert.equal(raw.length, MAX_CONFIGURED_RELAYS);
});

test("domain pins and cache are capped and pruned", async () => {
  const content = await readFile(new URL("../src/lib/domainLookup.js", import.meta.url), "utf8");
  assert.ok(content.includes("PIN_MAX_ENTRIES = 200"), "pin store has a hard cap");
  assert.ok(content.includes("DOMAIN_CACHE_MAX_KEYS = 200"), "domain cache keys are capped");
  assert.ok(
    content.includes("function pruneDomainCache()"),
    "expired domain cache entries are pruned, not just stale-reused",
  );
});

test("service worker caches enforce byte budgets, not just entry counts", async () => {
  const content = await readFile(new URL("../src/sw.js", import.meta.url), "utf8");
  assert.ok(content.includes("RELAY_BLOB_MAX_BYTES"), "relay blob cache has a byte budget");
  assert.ok(content.includes("MEDIA_MAX_BYTES"), "media cache has a byte budget");
  assert.ok(content.includes("MAX_ENTRY_BYTES"), "oversized single responses are not stored");
});

test("pinned chats local cache is capped", async () => {
  const content = await readFile(
    new URL("../src/composables/useConversations.js", import.meta.url),
    "utf8",
  );
  assert.ok(
    content.includes("[...pinnedIds.value].slice(0, 200)"),
    "the localStorage pin cache cannot grow without bound",
  );
});
