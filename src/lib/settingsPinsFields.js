export const SETTINGS_COLLECTION = "gupt/settings";
export const SETTINGS_TAG = "gupt_setting";
export const SETTINGS_PIN_KEY = "pins";

function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Chat/room id a pin applies to (room id for DMs, group id for groups). */
export function normalizePinTargetId(value) {
  return String(value || "").trim().slice(0, 128);
}

/** Collapse pin events: newest live state per target wins; deletes remove. */
export function reduceSettingsPins(items) {
  const byTarget = new Map();
  for (const item of items || []) {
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
    targetId,
    pinned: raw.pinned === true,
    deleted: raw.deleted === true,
    createdAt: finiteOr(raw.createdAt, 0) || null,
    updatedAt: finiteOr(raw.updatedAt, 0) || 0,
    prevEventId: raw.prevEventId ? String(raw.prevEventId) : null,
  };
}
