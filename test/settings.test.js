import test from "node:test";
import assert from "node:assert/strict";
import { selectStreamRenewals } from "../src/lib/streamRenewal.js";
import {
  RELAYS_BACKUP_INTERVAL_MS,
  SETTINGS_COLLECTION,
  SETTINGS_PREFS_KEY,
  SETTINGS_RELAYS_KEY,
  SETTINGS_TAG,
  SETTINGS_TIMER_KEY,
  latestRelaysBackup,
  latestSettingsPrefs,
  normalizeRelayList,
  normalizeSettingsPin,
  normalizeSettingsPrefs,
  normalizeSettingsRelays,
  normalizeSettingsTimer,
  pinnedTargetIds,
  reduceSettingsPins,
  reduceSettingsTimers,
  relaysBackupDue,
  splitSettingsItems,
} from "../src/lib/settingsFields.js";

test("settings collection and key constants are stable", () => {
  assert.equal(SETTINGS_COLLECTION, "gupt/settings");
  assert.equal(SETTINGS_TAG, "gupt_setting");
  assert.equal(SETTINGS_PREFS_KEY, "prefs");
  assert.equal(SETTINGS_RELAYS_KEY, "relays");
  assert.equal(SETTINGS_TIMER_KEY, "timer");
});

test("newest pin state wins per chat and tombstones remove it", () => {
  const out = reduceSettingsPins([
    { key: "pins", targetId: "room-a", pinned: true, updatedAt: 1 },
    { key: "pins", targetId: "room-a", pinned: false, updatedAt: 2 },
    { key: "pins", targetId: "room-b", pinned: true, updatedAt: 1 },
    { key: "pins", targetId: "room-c", pinned: true, deleted: true, updatedAt: 3 },
  ]);
  const pinned = pinnedTargetIds(out);
  assert.equal(pinned.has("room-a"), false);
  assert.equal(pinned.has("room-b"), true);
  assert.equal(pinned.has("room-c"), false);
  assert.equal(normalizeSettingsPin(null), null);
  assert.equal(normalizeSettingsPin({ pinned: true }), null);
  assert.equal(normalizeSettingsPin({ targetId: "  room-1 ", pinned: true }).targetId, "room-1");
});

test("pin renewal picks aged live items like other streams", () => {
  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const picked = selectStreamRenewals(
    [
      {
        id: "pins:room-a",
        pinned: true,
        eventId: "a".repeat(64),
        expiresAt: now + DAY,
        updatedAt: now - 60 * DAY,
      },
      {
        id: "pins:room-b",
        pinned: false,
        eventId: "b".repeat(64),
        expiresAt: now + DAY,
        updatedAt: now - 2 * DAY,
      },
    ],
    { now },
  );
  assert.deepEqual(
    picked.map((p) => p.id),
    ["pins:room-a"],
  );
});

test("relay list backup normalizes, picks newest and renews every 30 days", () => {
  assert.deepEqual(
    normalizeRelayList([
      " https://rabta.gupt.app/ ",
      "https://rabta.space",
      "https://rabta.space/",
      "not-a-url",
      42,
      "http://localhost:3232",
    ]),
    ["https://rabta.gupt.app", "https://rabta.space", "http://localhost:3232"],
  );
  assert.equal(normalizeSettingsRelays({ relays: [] }), null);
  const backup = latestRelaysBackup([
    { key: "pins", targetId: "room-a", pinned: true, updatedAt: 99 },
    { key: "relays", relays: ["https://new.example"], updatedAt: 10 },
    { key: "relays", relays: ["https://old.example"], updatedAt: 5 },
  ]);
  assert.equal(backup.relays[0], "https://new.example");
  const now = Date.now();
  assert.equal(RELAYS_BACKUP_INTERVAL_MS, 30 * 24 * 60 * 60 * 1000);
  assert.equal(relaysBackupDue(null, now), true);
  assert.equal(relaysBackupDue({ updatedAt: now - 29 * 24 * 60 * 60 * 1000 }, now), false);
  assert.equal(relaysBackupDue({ updatedAt: now - 31 * 24 * 60 * 60 * 1000 }, now), true);
});

test("prefs payloads normalize and newest prefs wins", () => {
  assert.deepEqual(normalizeSettingsPrefs({ theme: "light", soundEnabled: false, updatedAt: 5 }), {
    key: SETTINGS_PREFS_KEY,
    theme: "light",
    soundEnabled: false,
    deleted: false,
    createdAt: null,
    updatedAt: 5,
    prevEventId: null,
  });
  assert.equal(normalizeSettingsPrefs({ theme: "solarized", soundEnabled: "yes" }), null);
  assert.equal(normalizeSettingsPrefs(null), null);
  const latest = latestSettingsPrefs([
    { key: SETTINGS_PREFS_KEY, theme: "dark", soundEnabled: true, updatedAt: 10 },
    { key: SETTINGS_PREFS_KEY, theme: "light", soundEnabled: false, updatedAt: 20 },
    { key: "pins", targetId: "room-1", pinned: true, updatedAt: 99 },
  ]);
  assert.equal(latest.theme, "light");
  assert.equal(latest.soundEnabled, false);
  assert.equal(latestSettingsPrefs([{ key: SETTINGS_PREFS_KEY, deleted: true }]), null);
});

test("per-chat timers reduce per target and split from a mixed stream", () => {
  const item = normalizeSettingsTimer({ targetId: "room-1", ttlSec: 5, updatedAt: 10 });
  assert.equal(item.key, SETTINGS_TIMER_KEY);
  assert.equal(item.ttlSec, 60);
  const latest = reduceSettingsTimers([
    { key: SETTINGS_TIMER_KEY, targetId: "room-1", ttlSec: 300, updatedAt: 10 },
    { key: SETTINGS_TIMER_KEY, targetId: "room-1", ttlSec: 3600, updatedAt: 20 },
    { key: SETTINGS_TIMER_KEY, targetId: "room-2", ttlSec: 60, updatedAt: 5 },
    { key: "pins", targetId: "room-3", pinned: true, updatedAt: 50 },
  ]);
  assert.equal(latest.length, 2);
  assert.equal(latest.find((i) => i.targetId === "room-1").ttlSec, 3600);
  const split = splitSettingsItems([
    { key: SETTINGS_TIMER_KEY, targetId: "room-1", ttlSec: 60, updatedAt: 1 },
    { key: SETTINGS_PREFS_KEY, theme: "dark", soundEnabled: true, updatedAt: 1 },
    { key: "pins", targetId: "room-2", pinned: true, updatedAt: 5 },
  ]);
  assert.equal(split.timers.length, 1);
  assert.equal(split.prefs.theme, "dark");
  assert.equal(split.pins.length, 1);
});
