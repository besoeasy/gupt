import { normalizeChatTtlSec } from "./chatTimer.js";

export const SETTINGS_COLLECTION = "gupt/settings";
export const SETTINGS_TAG = "gupt_setting";
export const SETTINGS_PIN_KEY = "pins";
export const SETTINGS_RELAYS_KEY = "relays";
export const SETTINGS_TIMER_KEY = "timer";
export const SETTINGS_PREFS_KEY = "prefs";

/** How often a relays backup re-saves itself even without changes. */
export const RELAYS_BACKUP_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;

function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Chat/room id a pin applies to (room id for DMs, group id for groups). */
export function normalizePinTargetId(value) {
  return String(value || "")
    .trim()
    .slice(0, 128);
}

/** Collapse pin events: newest live state per target wins; deletes remove. */
export function reduceSettingsPins(items) {
  const byTarget = new Map();
  for (const item of items || []) {
    if (item?.key && item.key !== SETTINGS_PIN_KEY) continue;
    if (!item?.targetId) continue;
    const prev = byTarget.get(item.targetId);
    if (!prev || (item.updatedAt || 0) >= (prev.updatedAt || 0)) {
      byTarget.set(item.targetId, item);
    }
  }
  return [...byTarget.values()];
}

/** Currently pinned target ids from a reduced stream. */
export function pinnedTargetIds(items) {
  return new Set(
    reduceSettingsPins(items)
      .filter((i) => i.pinned === true && !i.deleted)
      .map((i) => i.targetId),
  );
}

/** Normalize one decrypted pin payload. */
export function normalizeSettingsPin(raw) {
  if (!raw || typeof raw !== "object") return null;
  const targetId = normalizePinTargetId(raw.targetId);
  if (!targetId) return null;
  return {
    key: SETTINGS_PIN_KEY,
    targetId,
    pinned: raw.pinned === true,
    deleted: raw.deleted === true,
    createdAt: finiteOr(raw.createdAt, 0) || null,
    updatedAt: finiteOr(raw.updatedAt, 0) || 0,
    prevEventId: raw.prevEventId ? String(raw.prevEventId) : null,
  };
}

/** Normalize one decrypted per-chat timer payload. */
export function normalizeSettingsTimer(raw) {
  if (!raw || typeof raw !== "object") return null;
  const targetId = normalizePinTargetId(raw.targetId);
  if (!targetId) return null;
  return {
    key: SETTINGS_TIMER_KEY,
    targetId,
    ttlSec: normalizeChatTtlSec(raw.ttlSec),
    deleted: raw.deleted === true,
    createdAt: finiteOr(raw.createdAt, 0) || null,
    updatedAt: finiteOr(raw.updatedAt, 0) || 0,
    prevEventId: raw.prevEventId ? String(raw.prevEventId) : null,
  };
}

/** Collapse timer events: newest live state per chat wins; deletes remove. */
export function reduceSettingsTimers(items) {
  const byTarget = new Map();
  for (const item of items || []) {
    if (item?.key !== SETTINGS_TIMER_KEY) continue;
    if (!item?.targetId) continue;
    const prev = byTarget.get(item.targetId);
    if (!prev || (item.updatedAt || 0) >= (prev.updatedAt || 0)) {
      byTarget.set(item.targetId, item);
    }
  }
  return [...byTarget.values()];
}

/** Normalize one decrypted app-prefs payload (theme + sound). */
export function normalizeSettingsPrefs(raw) {
  if (!raw || typeof raw !== "object") return null;
  const theme = raw.theme === "light" || raw.theme === "dark" ? raw.theme : null;
  const soundEnabled = typeof raw.soundEnabled === "boolean" ? raw.soundEnabled : null;
  if (!theme && soundEnabled === null) return null;
  return {
    key: SETTINGS_PREFS_KEY,
    theme,
    soundEnabled,
    deleted: raw.deleted === true,
    createdAt: finiteOr(raw.createdAt, 0) || null,
    updatedAt: finiteOr(raw.updatedAt, 0) || 0,
    prevEventId: raw.prevEventId ? String(raw.prevEventId) : null,
  };
}

/** Newest live prefs item, or null when none/empty. */
export function latestSettingsPrefs(items) {
  const prefs = (items || []).filter((i) => i?.key === SETTINGS_PREFS_KEY && !i.deleted);
  if (!prefs.length) return null;
  return prefs.reduce((best, item) =>
    (item.updatedAt || 0) >= (best.updatedAt || 0) ? item : best,
  );
}

/** Normalize a relay URL list for the backup payload (max 32 entries). */
export function normalizeRelayList(values) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(values) ? values : []) {
    if (typeof raw !== "string") continue;
    const url = raw.trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= 32) break;
  }
  return out;
}

/** Normalize one decrypted relays payload. */
export function normalizeSettingsRelays(raw) {
  if (!raw || typeof raw !== "object") return null;
  const relays = normalizeRelayList(raw.relays);
  if (!relays.length) return null;
  return {
    key: SETTINGS_RELAYS_KEY,
    relays,
    deleted: raw.deleted === true,
    createdAt: finiteOr(raw.createdAt, 0) || null,
    updatedAt: finiteOr(raw.updatedAt, 0) || 0,
    prevEventId: raw.prevEventId ? String(raw.prevEventId) : null,
  };
}

/** Newest live relays backup, or null when none/empty. */
export function latestRelaysBackup(items) {
  const backups = (items || []).filter((i) => i?.key === SETTINGS_RELAYS_KEY && i.relays?.length);
  if (!backups.length) return null;
  return backups.reduce((best, item) =>
    (item.updatedAt || 0) >= (best.updatedAt || 0) ? item : best,
  );
}

/**
 * Does this relays backup need a fresh save? True when missing, or when it
 * is older than the 30-day heartbeat. Change-driven saves happen on every
 * relay edit; this is only the safety net for quiet accounts.
 */
export function relaysBackupDue(item, nowMs = Date.now()) {
  if (!item) return true;
  const updatedAt = Number(item.updatedAt) || Number(item.createdAt) || 0;
  if (!updatedAt) return true;
  return nowMs - updatedAt >= RELAYS_BACKUP_INTERVAL_MS;
}

/** Split a mixed settings stream by key. */
export function splitSettingsItems(items) {
  const list = Array.isArray(items) ? items : [];
  return {
    pins: reduceSettingsPins(list),
    relays: latestRelaysBackup(list),
    timers: reduceSettingsTimers(list),
    prefs: latestSettingsPrefs(list),
  };
}
