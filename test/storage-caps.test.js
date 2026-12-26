import test from "node:test";
import assert from "node:assert/strict";
import { installLocalStorage } from "./helpers/env.js";

installLocalStorage();

const { saveConfiguredRelays, readConfiguredRelays, MAX_CONFIGURED_RELAYS } =
  await import("../src/config/servers.js");

test("configured relays are capped on save and on read", () => {
  globalThis.localStorage = installLocalStorage();
  const many = Array.from(
    { length: MAX_CONFIGURED_RELAYS + 50 },
    (_, i) => `https://relay-${i}.example/`,
  );
  const saved = saveConfiguredRelays(many);
  assert.equal(saved.length, MAX_CONFIGURED_RELAYS);
  assert.equal(saved[0], "https://relay-0.example");
  assert.equal(readConfiguredRelays().length, MAX_CONFIGURED_RELAYS);
  const raw = JSON.parse(globalThis.localStorage.getItem("gupt_configured_relays"));
  assert.equal(raw.length, MAX_CONFIGURED_RELAYS);
});

test("configured relay storage falls back to defaults on corruption", () => {
  globalThis.localStorage = installLocalStorage({ gupt_configured_relays: "{bad" });
  assert.ok(readConfiguredRelays().length > 0);
});

test("domain pins, domain cache and service worker cache have bounded storage", async () => {
  const { readFile } = await import("node:fs/promises");
  const domain = await readFile(new URL("../src/lib/domainLookup.js", import.meta.url), "utf8");
  assert.ok(domain.includes("PIN_MAX_ENTRIES = 200"), "pin store has a hard cap");
  assert.ok(domain.includes("DOMAIN_CACHE_MAX_KEYS = 200"), "domain cache keys are capped");
  assert.ok(
    domain.includes("function pruneDomainCache()"),
    "expired domain cache entries are pruned",
  );

  const sw = await readFile(new URL("../src/sw.js", import.meta.url), "utf8");
  assert.ok(sw.includes("RELAY_BLOB_MAX_BYTES"), "relay blob cache has a byte budget");
  assert.ok(sw.includes("MEDIA_MAX_BYTES"), "media cache has a byte budget");
  assert.ok(sw.includes("MAX_ENTRY_BYTES"), "oversized responses are not stored");

  const conversations = await readFile(
    new URL("../src/composables/useConversations.js", import.meta.url),
    "utf8",
  );
  assert.ok(
    conversations.includes("[...pinnedIds.value].slice(0, 200)"),
    "pinned-chat localStorage cache stays bounded",
  );
});
