import test from "node:test";
import assert from "node:assert/strict";
import { installLocalStorage } from "./helpers/env.js";
import {
  CHAT_TIMER_DEFAULT_SEC,
  CHAT_TIMER_MAX_ROOMS,
  CHAT_TIMER_MIN_SEC,
  CHAT_TIMER_PRESETS,
  CHAT_TIMER_SETTING_KEY,
  chatTimerLabel,
  isNewerChatTimer,
  isSettingEventRow,
  latestChatTimer,
  normalizeChatTtlSec,
  parseChatTimerRow,
  readChatTtlSec,
  readStoredChatTimer,
  writeStoredChatTimer,
} from "../src/lib/chatTimer.js";

installLocalStorage();

test("chat timer presets cover 1 minute to 100 days", () => {
  assert.equal(CHAT_TIMER_MIN_SEC, 60);
  assert.equal(CHAT_TIMER_DEFAULT_SEC, 100 * 24 * 60 * 60);
  assert.deepEqual(
    CHAT_TIMER_PRESETS.map((preset) => preset.sec),
    [60, 300, 3600, 86400, 604800, 2592000, 8640000],
  );
  assert.equal(chatTimerLabel(60), "1m");
  assert.equal(chatTimerLabel(3600), "1h");
  assert.equal(chatTimerLabel(CHAT_TIMER_DEFAULT_SEC, { long: true }), "100 days");
});

test("custom values are clamped inside the TTL window", () => {
  assert.equal(normalizeChatTtlSec(1), 60);
  assert.equal(normalizeChatTtlSec(90), 90);
  assert.equal(normalizeChatTtlSec(CHAT_TIMER_DEFAULT_SEC * 2), CHAT_TIMER_DEFAULT_SEC);
  assert.equal(normalizeChatTtlSec(""), CHAT_TIMER_DEFAULT_SEC);
});

test("timer is read from the shared keyed setting event", () => {
  const parsed = parseChatTimerRow({
    id: "event-a",
    type: "setting",
    key: CHAT_TIMER_SETTING_KEY,
    value: 30,
    ts: 1000,
  });
  assert.deepEqual(parsed, { ttlSec: 60, updatedAt: 1000, eventId: "event-a" });
  assert.equal(isSettingEventRow({ type: "setting", key: "other", value: 1 }), true);
  assert.equal(parseChatTimerRow({ type: "setting", key: "other", value: 3600, ts: 1 }), null);
  assert.equal(parseChatTimerRow({ type: "text", key: CHAT_TIMER_SETTING_KEY, value: 1 }), null);
  assert.equal(parseChatTimerRow({ type: "setting", key: CHAT_TIMER_SETTING_KEY, value: 0 }), null);
});

test("newest setting event wins with deterministic tie-breaks", () => {
  const latest = latestChatTimer([
    { id: "a", type: "setting", key: CHAT_TIMER_SETTING_KEY, value: 300, ts: 100 },
    { id: "b", type: "setting", key: CHAT_TIMER_SETTING_KEY, value: 3600, ts: 200 },
    { id: "c", type: "setting", key: CHAT_TIMER_SETTING_KEY, value: 60, ts: 200 },
  ]);
  assert.equal(latest.ttlSec, 60);
  assert.equal(latest.eventId, "c");
  assert.equal(
    isNewerChatTimer(
      { ttlSec: 60, updatedAt: 200, eventId: "d" },
      { ttlSec: 3600, updatedAt: 200, eventId: "c" },
    ),
    true,
  );
});

test("stored timers round-trip per room and default otherwise", () => {
  assert.equal(readChatTtlSec("room-1"), CHAT_TIMER_DEFAULT_SEC);
  writeStoredChatTimer("room-1", { ttlSec: 300, updatedAt: 5, eventId: "x" });
  assert.deepEqual(readStoredChatTimer("room-1"), { ttlSec: 300, updatedAt: 5, eventId: "x" });
  assert.equal(readChatTtlSec("room-1"), 300);
  assert.equal(readChatTtlSec("room-2"), CHAT_TIMER_DEFAULT_SEC);
});

test("timer store evicts least-recently-updated rooms past the cap", () => {
  for (let i = 0; i < CHAT_TIMER_MAX_ROOMS + 5; i++) {
    writeStoredChatTimer(`cap-${i}`, {
      ttlSec: 3600,
      updatedAt: 1_000_000 + i,
      eventId: "e".repeat(64),
    });
  }
  assert.equal(readStoredChatTimer("cap-0"), null, "oldest room evicted");
  assert.ok(readStoredChatTimer(`cap-${CHAT_TIMER_MAX_ROOMS + 4}`), "newest room kept");
  const raw = JSON.parse(globalThis.localStorage.getItem("gupt_chat_timers_v1"));
  assert.equal(Object.keys(raw.data).length, CHAT_TIMER_MAX_ROOMS);
});
