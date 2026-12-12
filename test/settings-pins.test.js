import test from "node:test";
import assert from "node:assert/strict";
import { selectStreamRenewals } from "../src/lib/streamRenewal.js";
import {
  SETTINGS_COLLECTION,
  SETTINGS_TAG,
  normalizeSettingsPin,
  reduceSettingsPins,
  pinnedTargetIds,
} from "../src/lib/settingsPinsFields.js";

test("settings pins constants", () => {
  assert.equal(SETTINGS_COLLECTION, "gupt/settings");
  assert.equal(SETTINGS_TAG, "gupt_setting");
});

test("newest pin state wins per chat; unpin is remembered, not deleted", () => {
  const out = reduceSettingsPins([
    { targetId: "room-a", pinned: true, updatedAt: 1 },
    { targetId: "room-a", pinned: false, updatedAt: 2 },
    { targetId: "room-b", pinned: true, updatedAt: 1 },
    { targetId: "room-c", pinned: true, deleted: true, updatedAt: 3 },
  ]);
  const pinned = pinnedTargetIds(out);
  assert.equal(pinned.has("room-a"), false);
  assert.equal(pinned.has("room-b"), true);
  assert.equal(pinned.has("room-c"), false);
});

test("normalizeSettingsPin rejects junk targets", () => {
  assert.equal(normalizeSettingsPin(null), null);
  assert.equal(normalizeSettingsPin({ pinned: true }), null);
  const pin = normalizeSettingsPin({ targetId: "  room-1 ", pinned: true, updatedAt: 5 });
  assert.equal(pin.targetId, "room-1");
  assert.equal(pin.pinned, true);
});

test("pin renewal policy picks aged pins like every vault stream", () => {
  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const picked = selectStreamRenewals(
    [
      { id: "pins:room-a", pinned: true, eventId: "a".repeat(64), expiresAt: now + DAY, updatedAt: now - 60 * DAY },
      { id: "pins:room-b", pinned: false, eventId: "b".repeat(64), expiresAt: now + DAY, updatedAt: now - 2 * DAY },
    ],
    { now },
  );
  assert.deepEqual(picked.map((p) => p.id), ["pins:room-a"]);
});
