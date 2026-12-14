import test from "node:test";
import assert from "node:assert/strict";
import {
  CHAT_TIMER_DEFAULT_SEC,
  CHAT_TIMER_SETTING_KEY,
  isSettingEventRow,
  latestChatTimer,
  parseChatTimerRow,
} from "../src/lib/chatTimer.js";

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
