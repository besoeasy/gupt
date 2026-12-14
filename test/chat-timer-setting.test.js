import test from "node:test";
import assert from "node:assert/strict";
import {
  CHAT_TIMER_DEFAULT_SEC,
  CHAT_TIMER_SETTING_KEY,
  isSettingEventRow,
  latestChatTimer,
  parseChatTimerRow,
} from "../src/lib/chatTimer.js";
import {
  SETTINGS_TIMER_KEY,
  normalizeSettingsTimer,
  reduceSettingsTimers,
  splitSettingsItems,
} from "../src/lib/settingsFields.js";

test("chat timer parses from the shared setting event", () => {
  const parsed = parseChatTimerRow({
    id: "event-a",
    type: "setting",
    key: CHAT_TIMER_SETTING_KEY,
    value: 3600,
    ts: 1000,
  });
  assert.deepEqual(parsed, { ttlSec: 3600, updatedAt: 1000, eventId: "event-a" });
  assert.equal(isSettingEventRow({ type: "setting", key: "other", value: 1 }), true);
});

test("other setting keys and invalid values are ignored", () => {
  assert.equal(parseChatTimerRow({ type: "setting", key: "other", value: 3600, ts: 1 }), null);
  assert.equal(
    parseChatTimerRow({ type: "setting", key: CHAT_TIMER_SETTING_KEY, value: 0, ts: 1 }),
    null,
  );
  assert.equal(
    parseChatTimerRow({ type: "text", key: CHAT_TIMER_SETTING_KEY, value: 3600, ts: 1 }),
    null,
  );
});

test("timer is clamped into the allowed range", () => {
  assert.equal(
    parseChatTimerRow({ type: "setting", key: CHAT_TIMER_SETTING_KEY, value: 5, ts: 1 }).ttlSec,
    60,
  );
  assert.equal(
    parseChatTimerRow({
      type: "setting",
      key: CHAT_TIMER_SETTING_KEY,
      value: CHAT_TIMER_DEFAULT_SEC * 10,
      ts: 1,
    }).ttlSec,
    CHAT_TIMER_DEFAULT_SEC,
  );
});

test("newest setting event wins", () => {
  const latest = latestChatTimer([
    { id: "a", type: "setting", key: CHAT_TIMER_SETTING_KEY, value: 300, ts: 100 },
    { id: "b", type: "setting", key: CHAT_TIMER_SETTING_KEY, value: 3600, ts: 200 },
  ]);
  assert.equal(latest.ttlSec, 3600);
  assert.equal(latest.eventId, "b");
});

test("per-chat timer setting items normalize and reduce newest per chat", () => {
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
  assert.equal(latest.find((i) => i.targetId === "room-2").ttlSec, 60);
  const split = splitSettingsItems([{ key: SETTINGS_TIMER_KEY, targetId: "room-1", ttlSec: 60 }]);
  assert.equal(split.timers.length, 1);
});
