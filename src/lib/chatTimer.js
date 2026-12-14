import { RETENTION_DAYS } from "../config/retention.js";
import { readStoredMap, writeStoredMap } from "./storedMap.js";

/**
 * Per-conversation message lifetime ("message timer") for private DMs.
 *
 * The setting is shared with the other party as a `setting` DM event:
 * `{ type: "setting", key: "chat-timer", value: <seconds>, ts }`. The newest
 * event wins, and if none exists both sides use the app default. The value
 * itself only affects events sent after it changes; a message's own
 * `expires_at` stays fixed forever.
 */

export const SETTING_EVENT_TYPE = "setting";
export const CHAT_TIMER_SETTING_KEY = "chat-timer";
export const CHAT_TIMER_STORAGE_KEY = "gupt_chat_timers_v1";
export const CHAT_TIMER_MAX_ROOMS = 200;
export const CHAT_TIMER_MIN_SEC = 60;
export const CHAT_TIMER_DEFAULT_SEC = RETENTION_DAYS * 24 * 60 * 60;

export const CHAT_TIMER_PRESETS = [
  { label: "1 minute", short: "1m", sec: 60 },
  { label: "5 minutes", short: "5m", sec: 5 * 60 },
  { label: "1 hour", short: "1h", sec: 60 * 60 },
  { label: "24 hours", short: "24h", sec: 24 * 60 * 60 },
  { label: "7 days", short: "7d", sec: 7 * 24 * 60 * 60 },
  { label: "30 days", short: "30d", sec: 30 * 24 * 60 * 60 },
  { label: `${RETENTION_DAYS} days`, short: `${RETENTION_DAYS}d`, sec: CHAT_TIMER_DEFAULT_SEC },
];

export function normalizeChatTtlSec(value) {
  const seconds = Math.floor(Number(value) || 0);
  if (!Number.isFinite(seconds) || seconds <= 0) return CHAT_TIMER_DEFAULT_SEC;
  return Math.min(CHAT_TIMER_DEFAULT_SEC, Math.max(CHAT_TIMER_MIN_SEC, seconds));
}

export function chatTimerPreset(sec) {
  const value = normalizeChatTtlSec(sec);
  return CHAT_TIMER_PRESETS.find((preset) => preset.sec === value) || null;
}

export function chatTimerLabel(sec, { long = false } = {}) {
  const preset = chatTimerPreset(sec);
  if (preset) return long ? preset.label : preset.short;
  return `${normalizeChatTtlSec(sec)}s`;
}

/** Order two settings: newer timestamp wins, id breaks ties deterministically. */
export function isNewerChatTimer(next, current) {
  if (!next) return false;
  if (!current) return true;
  const nextTs = Number(next.updatedAt || 0);
  const currentTs = Number(current.updatedAt || 0);
  if (nextTs !== currentTs) return nextTs > currentTs;
  return String(next.eventId || "") > String(current.eventId || "");
}

/** True for any shared-settings control event that must never render as a message. */
export function isSettingEventRow(row) {
  return row?.type === SETTING_EVENT_TYPE;
}

/** Pull the chat timer out of a decrypted row, or null when it is not one. */
export function parseChatTimerRow(row) {
  if (!row || row.type !== SETTING_EVENT_TYPE || row.key !== CHAT_TIMER_SETTING_KEY) return null;
  const updatedAt = Number(row.ts || row.created_at || 0);
  const ttlSec = Number(row.value || 0);
  if (!updatedAt || !Number.isFinite(ttlSec) || ttlSec <= 0) return null;
  return {
    ttlSec: normalizeChatTtlSec(ttlSec),
    updatedAt,
    eventId: String(row.id || ""),
  };
}

/** Newest valid setting among many rows. */
export function latestChatTimer(rows) {
  let best = null;
  for (const row of rows || []) {
    const parsed = parseChatTimerRow(row);
    if (!parsed) continue;
    if (isNewerChatTimer(parsed, best)) best = parsed;
  }
  return best;
}

function readStore() {
  return readStoredMap(CHAT_TIMER_STORAGE_KEY);
}

function writeStore(store) {
  writeStoredMap(CHAT_TIMER_STORAGE_KEY, store);
}

export function readStoredChatTimer(roomId) {
  const id = String(roomId || "");
  if (!id) return null;
  const entry = readStore()[id];
  if (!entry) return null;
  const ttlSec = Number(entry.ttlSec || 0);
  if (!Number.isFinite(ttlSec) || ttlSec <= 0) return null;
  return {
    ttlSec: normalizeChatTtlSec(ttlSec),
    updatedAt: Number(entry.updatedAt || 0),
    eventId: String(entry.eventId || ""),
  };
}

export function writeStoredChatTimer(roomId, setting) {
  const id = String(roomId || "");
  if (!id || !setting) return;
  const store = readStore();
  store[id] = {
    ttlSec: normalizeChatTtlSec(setting.ttlSec),
    updatedAt: Number(setting.updatedAt || 0),
    eventId: String(setting.eventId || ""),
  };
  // Bound the map: one entry per room ever timed, least-recently-updated
  // evicted first (the setting itself also lives on relays as an event).
  const ids = Object.keys(store);
  if (ids.length > CHAT_TIMER_MAX_ROOMS) {
    ids.sort((a, b) => (Number(store[a]?.updatedAt) || 0) - (Number(store[b]?.updatedAt) || 0));
    for (const stale of ids.slice(0, ids.length - CHAT_TIMER_MAX_ROOMS)) {
      delete store[stale];
    }
  }
  writeStore(store);
}

export function readChatTtlSec(roomId) {
  return readStoredChatTimer(roomId)?.ttlSec || CHAT_TIMER_DEFAULT_SEC;
}
