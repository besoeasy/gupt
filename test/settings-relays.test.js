import test from "node:test";
import assert from "node:assert/strict";
import {
  RELAYS_BACKUP_INTERVAL_MS,
  normalizeRelayList,
  normalizeSettingsRelays,
  latestRelaysBackup,
  relaysBackupDue,
} from "../src/lib/settingsFields.js";

test("normalizeRelayList trims, validates and dedupes", () => {
  const list = normalizeRelayList([
    " https://rabta.gupt.app/ ",
    "https://rabta.space",
    "https://rabta.space/",
    "not-a-url",
    42,
    "http://localhost:3232",
  ]);
  assert.deepEqual(list, ["https://rabta.gupt.app", "https://rabta.space", "http://localhost:3232"]);
});

test("normalizeSettingsRelays requires at least one valid relay", () => {
  assert.equal(normalizeSettingsRelays(null), null);
  assert.equal(normalizeSettingsRelays({ relays: [] }), null);
  const item = normalizeSettingsRelays({ relays: ["https://a.example"], updatedAt: 7 });
  assert.equal(item.key, "relays");
  assert.deepEqual(item.relays, ["https://a.example"]);
  assert.equal(item.updatedAt, 7);
});

test("latestRelaysBackup picks the newest live backup", () => {
  const backup = latestRelaysBackup([
    { key: "pins", targetId: "room-a", pinned: true, updatedAt: 99 },
    { key: "relays", relays: ["https://new.example"], updatedAt: 10 },
    { key: "relays", relays: ["https://old.example"], updatedAt: 5 },
  ]);
  assert.deepEqual(backup.relays, ["https://new.example"]);
  assert.equal(latestRelaysBackup([]), null);
});

test("30-day heartbeat: due when missing or older than 30 days", () => {
  const now = Date.now();
  assert.equal(RELAYS_BACKUP_INTERVAL_MS, 30 * 24 * 60 * 60 * 1000);
  assert.equal(relaysBackupDue(null, now), true);
  assert.equal(relaysBackupDue({ updatedAt: now - 29 * 24 * 60 * 60 * 1000 }, now), false);
  assert.equal(relaysBackupDue({ updatedAt: now - 31 * 24 * 60 * 60 * 1000 }, now), true);
});
