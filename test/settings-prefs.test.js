import test from "node:test";
import assert from "node:assert/strict";
import {
  SETTINGS_PREFS_KEY,
  latestSettingsPrefs,
  normalizeSettingsPrefs,
  splitSettingsItems,
} from "../src/lib/settingsFields.js";

test("prefs payloads normalize with validated fields", () => {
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
  assert.equal(normalizeSettingsPrefs({ soundEnabled: true }).theme, null);
});

test("newest prefs head wins and merges into split items", () => {
  const latest = latestSettingsPrefs([
    { key: SETTINGS_PREFS_KEY, theme: "dark", soundEnabled: true, updatedAt: 10 },
    { key: SETTINGS_PREFS_KEY, theme: "light", soundEnabled: false, updatedAt: 20 },
    { key: "pins", targetId: "room-1", pinned: true, updatedAt: 99 },
  ]);
  assert.equal(latest.theme, "light");
  assert.equal(latest.soundEnabled, false);
  assert.equal(latestSettingsPrefs([{ key: SETTINGS_PREFS_KEY, deleted: true }]), null);
  const split = splitSettingsItems([
    { key: SETTINGS_PREFS_KEY, theme: "dark", soundEnabled: true, updatedAt: 1 },
  ]);
  assert.equal(split.prefs.theme, "dark");
});
