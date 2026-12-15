import { finalizeEvent } from "./crypto.js";
import { hexToBytes } from "@noble/hashes/utils.js";
import { encryptDm, decryptDm, normalizePubkey } from "./crypto.js";
import { getRawEventsByOrigin } from "./idb";
import { publishLocal, requestEngineSync } from "./engine";
import { renewStreamItems } from "./streamRenewal.js";
import { STREAM_EXPIRY_SECONDS } from "@/config/retention";
import {
  SETTINGS_COLLECTION,
  SETTINGS_TAG,
  SETTINGS_PIN_KEY,
  SETTINGS_RELAYS_KEY,
  SETTINGS_TIMER_KEY,
  SETTINGS_PREFS_KEY,
  normalizePinTargetId,
  normalizeRelayList,
  normalizeSettingsPin,
  normalizeSettingsRelays,
  normalizeSettingsTimer,
  normalizeSettingsPrefs,
  reduceSettingsPins,
  reduceSettingsTimers,
  pinnedTargetIds,
  latestRelaysBackup,
  latestSettingsPrefs,
  relaysBackupDue,
  splitSettingsItems,
} from "./settingsFields.js";
import { normalizeChatTtlSec } from "./chatTimer.js";

export {
  SETTINGS_COLLECTION,
  SETTINGS_TAG,
  SETTINGS_PIN_KEY,
  SETTINGS_RELAYS_KEY,
  SETTINGS_TIMER_KEY,
  SETTINGS_PREFS_KEY,
  RELAYS_BACKUP_INTERVAL_MS,
  normalizePinTargetId,
  normalizeRelayList,
  normalizeSettingsPin,
  normalizeSettingsRelays,
  normalizeSettingsTimer,
  normalizeSettingsPrefs,
  reduceSettingsPins,
  reduceSettingsTimers,
  pinnedTargetIds,
  latestRelaysBackup,
  latestSettingsPrefs,
  relaysBackupDue,
  splitSettingsItems,
} from "./settingsFields.js";
export { SETTINGS_RELAYS_KEY as RELAYS_SETTINGS_KEY } from "./settingsFields.js";

const SETTINGS_KIND = 1;
const SETTINGS_ORIGIN = "settings";

/**
 * User settings as encrypted `gupt/settings` events. Each setting is one
 * item keyed by `key`:
 *
 * - `pins` (per chat): { key:"pins", targetId, pinned } — chat pins.
 * - `timer` (per chat): { key:"timer", targetId, ttlSec } — the DM message
 *   timer, so it follows the account across devices and renews like pins.
 * - `prefs`: { key:"prefs", theme, soundEnabled } — app appearance/sound,
 *   so the UI follows the account across devices. localStorage stays the
 *   pre-login boot cache; this stream is the truth once signed in.
 * - `relays`: { key:"relays", relays:[urls] } — the user's configured
 *   server list, backed up encrypted so it follows the account across
 *   devices. Saved on every relay change and re-saved at most every
 *   30 days (see renewExpiringSettings).
 *
 * Everything uses the default 100-day expiry, chains via prevEventId,
 * and renews per-item through the shared vault policy.
 */

async function publishSettingsEvent(privkeyHex, pubkeyHex, payload) {
  const encryptedPayload = await encryptDm(privkeyHex, pubkeyHex, JSON.stringify(payload));
  const expiryTimestamp = Math.floor(Date.now() / 1000) + STREAM_EXPIRY_SECONDS;
  const event = finalizeEvent(
    {
      collection: SETTINGS_COLLECTION,
      labels: [SETTINGS_TAG, pubkeyHex],
      data: {
        v: 1,
        nonce: encryptedPayload.nonce,
        ciphertext: encryptedPayload.ciphertext,
      },
      created_at: Math.floor(Date.now() / 1000),
      expires_at: expiryTimestamp,
      kind: SETTINGS_KIND,
      tags: [
        ["p", pubkeyHex],
        ["t", SETTINGS_TAG],
        [SETTINGS_TAG, String(encryptedPayload)],
        ["expiration", String(expiryTimestamp)],
      ],
      content: "Setting : https://github.com/besoeasy/gupt",
    },
    hexToBytes(privkeyHex),
  );

  await publishLocal(event, { origin: SETTINGS_ORIGIN });
  return { ...payload, eventId: event.id, expiresAt: expiryTimestamp * 1000 };
}

async function decryptSettingsEvents(privkeyHex, pubkeyHex, events) {
  const items = [];
  for (const event of events) {
    const encrypted = event.data?.ciphertext
      ? event.data
      : event.tags?.find((t) => t[0] === SETTINGS_TAG)?.[1] || event.data?.content || event.content;
    if (!encrypted) continue;
    try {
      const plaintext = await decryptDm(privkeyHex, pubkeyHex, encrypted);
      const parsed = JSON.parse(plaintext);
      const key = String(parsed?.key || "");
      let item = null;
      if (key === SETTINGS_RELAYS_KEY) {
        item = normalizeSettingsRelays(parsed);
        if (item) item.id = SETTINGS_RELAYS_KEY;
      } else if (key === SETTINGS_TIMER_KEY) {
        item = normalizeSettingsTimer(parsed);
        if (item) item.id = `${SETTINGS_TIMER_KEY}:${item.targetId}`;
      } else if (key === SETTINGS_PREFS_KEY) {
        item = normalizeSettingsPrefs(parsed);
        if (item) item.id = SETTINGS_PREFS_KEY;
      } else {
        item = normalizeSettingsPin(parsed);
        if (item) item.id = `${SETTINGS_PIN_KEY}:${item.targetId}`;
      }
      if (!item) continue;
      item.key = key || SETTINGS_PIN_KEY;
      item.eventId = event.id;
      const expiryTag = event.tags?.find((t) => t[0] === "expiration");
      // Tagless legacy events still carry the signed expires_at; without
      // this fallback such heads get no item.expiresAt, are never selected
      // for renewal, and would silently vanish at envelope expiry.
      const envelopeExpirySec = Number(event.expires_at);
      const expiresAtMs = expiryTag
        ? Number(expiryTag[1]) * 1000
        : Number.isFinite(envelopeExpirySec) && envelopeExpirySec > 0
          ? envelopeExpirySec * 1000
          : 0;
      if (expiresAtMs) {
        item.expiresAt = expiresAtMs;
        if (item.expiresAt < Date.now()) continue;
      }
      items.push(item);
    } catch (err) {
      console.warn("Failed to decrypt a settings item", err);
    }
  }
  return items;
}

export async function getSettingsCached(privkeyHex, pubkeyHex) {
  const rows = await getRawEventsByOrigin(SETTINGS_ORIGIN).catch(() => []);
  if (!rows.length) return null;
  const events = rows.map((r) => r.event);
  const decrypted = await decryptSettingsEvents(privkeyHex, pubkeyHex, events);
  return { items: decrypted, fresh: false };
}

export async function fetchSettings(privkeyHex, pubkeyHex) {
  const pubkey = normalizePubkey(pubkeyHex);
  if (!pubkey) throw new Error("Invalid pubkey");

  await requestEngineSync();
  const cached = await getSettingsCached(privkeyHex, pubkeyHex);
  return cached?.items || [];
}

/** Back-compat wrappers for the pins-only callers. */
export async function getSettingsPinsCached(privkeyHex, pubkeyHex) {
  const cached = await getSettingsCached(privkeyHex, pubkeyHex);
  if (!cached) return null;
  return { items: reduceSettingsPins(cached.items), fresh: cached.fresh };
}

export async function fetchSettingsPins(privkeyHex, pubkeyHex) {
  const items = await fetchSettings(privkeyHex, pubkeyHex);
  return reduceSettingsPins(items);
}

/** Set (or clear) whether one chat is pinned. Chains to the previous event. */
export async function setChatPinned(
  privkeyHex,
  pubkeyHex,
  targetId,
  pinned,
  { existingItems } = {},
) {
  const cleanTarget = normalizePinTargetId(targetId);
  if (!cleanTarget) throw new Error("Choose a chat first.");
  const items =
    existingItems ||
    (await getSettingsCached(privkeyHex, pubkeyHex).catch(() => null))?.items ||
    [];
  const existing = reduceSettingsPins(items).find((i) => i.targetId === cleanTarget);

  const now = Date.now();
  const payload = {
    v: 1,
    key: SETTINGS_PIN_KEY,
    targetId: cleanTarget,
    pinned: Boolean(pinned),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    prevEventId: existing?.eventId || null,
  };
  return publishSettingsEvent(privkeyHex, pubkeyHex, payload);
}

/** Save one chat's message timer as an encrypted per-chat settings event. */
export async function setChatTimerSetting(
  privkeyHex,
  pubkeyHex,
  targetId,
  ttlSec,
  { existingItems } = {},
) {
  const cleanTarget = normalizePinTargetId(targetId);
  if (!cleanTarget) throw new Error("Choose a chat first.");
  const items =
    existingItems ||
    (await getSettingsCached(privkeyHex, pubkeyHex).catch(() => null))?.items ||
    [];
  const existing = reduceSettingsTimers(items).find((i) => i.targetId === cleanTarget);

  const now = Date.now();
  const payload = {
    v: 1,
    key: SETTINGS_TIMER_KEY,
    targetId: cleanTarget,
    ttlSec: normalizeChatTtlSec(ttlSec),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    prevEventId: existing?.eventId || null,
  };
  return publishSettingsEvent(privkeyHex, pubkeyHex, payload);
}

/** Save app prefs (theme/sound) as one encrypted singleton settings event. */
export async function savePrefsSetting(privkeyHex, pubkeyHex, prefs, { existingItems } = {}) {
  const items =
    existingItems ||
    (await getSettingsCached(privkeyHex, pubkeyHex).catch(() => null))?.items ||
    [];
  const existing = latestSettingsPrefs(items);
  const theme =
    prefs?.theme === "light" || prefs?.theme === "dark" ? prefs.theme : existing?.theme || null;
  const soundEnabled =
    typeof prefs?.soundEnabled === "boolean"
      ? prefs.soundEnabled
      : (existing?.soundEnabled ?? null);
  if (!theme && soundEnabled === null) throw new Error("Nothing to save.");

  const now = Date.now();
  const payload = {
    v: 1,
    key: SETTINGS_PREFS_KEY,
    theme,
    soundEnabled,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    prevEventId: existing?.eventId || null,
  };
  return publishSettingsEvent(privkeyHex, pubkeyHex, payload);
}

/**
 * Persist prefs only when they differ from the synced head. Applying a
 * remote prefs event re-fires the local watchers; this dedupe is what
 * stops that echo from publishing a duplicate event.
 */
export async function recordPrefsSetting(privkeyHex, pubkeyHex, prefs) {
  if (!privkeyHex || !pubkeyHex) return null;
  const cached = await getSettingsCached(privkeyHex, pubkeyHex).catch(() => null);
  const existing = latestSettingsPrefs(cached?.items || []);
  const theme = prefs?.theme === "light" || prefs?.theme === "dark" ? prefs.theme : null;
  const soundEnabled = typeof prefs?.soundEnabled === "boolean" ? prefs.soundEnabled : null;
  if (existing && existing.theme === theme && existing.soundEnabled === soundEnabled) {
    return existing;
  }
  return savePrefsSetting(
    privkeyHex,
    pubkeyHex,
    { theme, soundEnabled },
    {
      existingItems: cached?.items,
    },
  );
}

/**
 * Back up the user's relay list as an encrypted settings event. Called on
 * every relay change; the 30-day heartbeat below re-saves it when quiet.
 */
export async function saveRelaysSetting(privkeyHex, pubkeyHex, relays, { existingItems } = {}) {
  const cleanRelays = normalizeRelayList(relays);
  if (!cleanRelays.length) throw new Error("Add at least one server first.");
  const items =
    existingItems ||
    (await getSettingsCached(privkeyHex, pubkeyHex).catch(() => null))?.items ||
    [];
  const existing = latestRelaysBackup(items);

  const now = Date.now();
  const payload = {
    v: 1,
    key: SETTINGS_RELAYS_KEY,
    relays: cleanRelays,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    prevEventId: existing?.eventId || null,
  };
  return publishSettingsEvent(privkeyHex, pubkeyHex, payload);
}

/** Renew one live setting item (same key/target, new expiry, chained). */
export async function renewSettingsItem(privkeyHex, pubkeyHex, item) {
  const now = Date.now();
  if (item?.key === SETTINGS_RELAYS_KEY) {
    const relays = normalizeSettingsRelays(item);
    if (!relays) throw new Error("Invalid relays setting.");
    return publishSettingsEvent(privkeyHex, pubkeyHex, {
      v: 1,
      key: SETTINGS_RELAYS_KEY,
      relays: relays.relays,
      createdAt: relays.createdAt || now,
      updatedAt: now,
      prevEventId: item.eventId || null,
    });
  }
  if (item?.key === SETTINGS_TIMER_KEY) {
    const timer = normalizeSettingsTimer(item);
    if (!timer?.targetId) throw new Error("Invalid timer setting.");
    return publishSettingsEvent(privkeyHex, pubkeyHex, {
      v: 1,
      key: SETTINGS_TIMER_KEY,
      targetId: timer.targetId,
      ttlSec: timer.ttlSec,
      createdAt: timer.createdAt || now,
      updatedAt: now,
      prevEventId: item.eventId || null,
    });
  }
  if (item?.key === SETTINGS_PREFS_KEY) {
    const prefs = normalizeSettingsPrefs(item);
    if (!prefs) throw new Error("Invalid prefs setting.");
    return publishSettingsEvent(privkeyHex, pubkeyHex, {
      v: 1,
      key: SETTINGS_PREFS_KEY,
      theme: prefs.theme,
      soundEnabled: prefs.soundEnabled,
      createdAt: prefs.createdAt || now,
      updatedAt: now,
      prevEventId: item.eventId || null,
    });
  }
  const pin = normalizeSettingsPin(item);
  if (!pin?.targetId) throw new Error("Invalid pin setting.");
  return publishSettingsEvent(privkeyHex, pubkeyHex, {
    v: 1,
    key: SETTINGS_PIN_KEY,
    targetId: pin.targetId,
    pinned: pin.pinned === true,
    createdAt: pin.createdAt || now,
    updatedAt: now,
    prevEventId: item.eventId || null,
  });
}

/** Back-compat name used by earlier pins-only callers. */
export const renewSettingsPin = renewSettingsItem;

/**
 * Renew expiring settings via the shared vault policy, with one guard:
 * the relays backup only re-saves when it is missing or older than the
 * 30-day heartbeat (change-driven saves already cover edits). Pins,
 * per-chat timers and prefs keep the standard aged/missing policy.
 */
export async function renewExpiringSettings(privkeyHex, pubkeyHex, items, opts = {}) {
  const list = Array.isArray(items) ? items : [];
  const pins = list.filter((i) => !i?.key || i.key === SETTINGS_PIN_KEY);
  const timers = list.filter((i) => i?.key === SETTINGS_TIMER_KEY);
  const prefsItems = list.filter((i) => i?.key === SETTINGS_PREFS_KEY);
  const relaysItem = latestRelaysBackup(list);
  const now = opts.now ?? Date.now();

  const results = [];
  if (prefsItems.length) {
    const renewedPrefs = await renewStreamItems(
      prefsItems,
      (item) => renewSettingsItem(privkeyHex, pubkeyHex, item),
      opts,
    );
    results.push(...renewedPrefs);
  }
  if (pins.length) {
    const renewedPins = await renewStreamItems(
      pins,
      (item) => renewSettingsItem(privkeyHex, pubkeyHex, item),
      opts,
    );
    results.push(...renewedPins);
  }
  if (timers.length) {
    const renewedTimers = await renewStreamItems(
      timers,
      (item) => renewSettingsItem(privkeyHex, pubkeyHex, item),
      opts,
    );
    results.push(...renewedTimers);
  }
  if (relaysItem && relaysBackupDue(relaysItem, now)) {
    try {
      const renewed = await renewSettingsItem(privkeyHex, pubkeyHex, relaysItem);
      if (renewed?.id || renewed?.key) {
        const idx = results.findIndex((i) => i?.key === SETTINGS_RELAYS_KEY);
        if (idx >= 0) results[idx] = renewed;
        else results.push(renewed);
      }
    } catch (err) {
      console.warn("Failed to renew relays setting", err);
    }
  } else if (relaysItem) {
    results.push(relaysItem);
  }
  results.renewedCount = results.filter((i) => i && i.eventId && i.updatedAt >= now - 1000).length;
  return results;
}

/** Back-compat name used by the replication sweep. */
export const renewExpiringSettingsPins = renewExpiringSettings;
