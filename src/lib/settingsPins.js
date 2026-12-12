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
  normalizePinTargetId,
  normalizeSettingsPin,
  reduceSettingsPins,
  pinnedTargetIds,
} from "./settingsPinsFields.js";

export {
  SETTINGS_COLLECTION,
  SETTINGS_TAG,
  SETTINGS_PIN_KEY,
  normalizePinTargetId,
  normalizeSettingsPin,
  reduceSettingsPins,
  pinnedTargetIds,
} from "./settingsPinsFields.js";

const SETTINGS_KIND = 1;
const SETTINGS_ORIGIN = "settings";

/**
 * User settings as encrypted `gupt/settings` events. Each setting is one
 * item keyed by (key, target): pinning a chat writes { key: "pins",
 * targetId, pinned } with the default 100-day expiry, chained via
 * prevEventId and renewed per-item by the same policy as every vault
 * stream — so a pin set once survives on every device while the account
 * stays active. Unpinning writes pinned:false (not a tombstone) so the
 * choice itself is remembered and renews the same way.
 */

async function publishSettingsPinEvent(privkeyHex, pubkeyHex, payload) {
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

async function decryptSettingsPinEvents(privkeyHex, pubkeyHex, events) {
  const items = [];
  for (const event of events) {
    const encrypted = event.data?.ciphertext
      ? event.data
      : event.tags?.find((t) => t[0] === SETTINGS_TAG)?.[1] || event.data?.content || event.content;
    if (!encrypted) continue;
    try {
      const plaintext = await decryptDm(privkeyHex, pubkeyHex, encrypted);
      const parsed = JSON.parse(plaintext);
      const pin = normalizeSettingsPin(parsed);
      if (!pin) continue;
      pin.id = `${parsed.key || "pins"}:${pin.targetId}`;
      pin.key = parsed.key || "pins";
      pin.eventId = event.id;
      const expiryTag = event.tags?.find((t) => t[0] === "expiration");
      if (expiryTag) {
        pin.expiresAt = Number(expiryTag[1]) * 1000;
        if (pin.expiresAt < Date.now()) continue;
      }
      items.push(pin);
    } catch (err) {
      console.warn("Failed to decrypt a settings pin", err);
    }
  }
  return items;
}

export async function getSettingsPinsCached(privkeyHex, pubkeyHex) {
  const rows = await getRawEventsByOrigin(SETTINGS_ORIGIN).catch(() => []);
  if (!rows.length) return null;
  const events = rows.map((r) => r.event);
  const decrypted = await decryptSettingsPinEvents(privkeyHex, pubkeyHex, events);
  return { items: reduceSettingsPins(decrypted), fresh: false };
}

export async function fetchSettingsPins(privkeyHex, pubkeyHex) {
  const pubkey = normalizePubkey(pubkeyHex);
  if (!pubkey) throw new Error("Invalid pubkey");

  await requestEngineSync();
  const cached = await getSettingsPinsCached(privkeyHex, pubkeyHex);
  return cached?.items || [];
}

/** Set (or clear) whether one chat is pinned. Chains to the previous event. */
export async function setChatPinned(privkeyHex, pubkeyHex, targetId, pinned, { existingItems } = {}) {
  const cleanTarget = normalizePinTargetId(targetId);
  if (!cleanTarget) throw new Error("Choose a chat first.");
  const items =
    existingItems || (await getSettingsPinsCached(privkeyHex, pubkeyHex).catch(() => null))?.items || [];
  const existing = reduceSettingsPins(items).find((i) => i.targetId === cleanTarget);

  const now = Date.now();
  const payload = {
    v: 1,
    key: "pins",
    targetId: cleanTarget,
    pinned: Boolean(pinned),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    prevEventId: existing?.eventId || null,
  };
  return publishSettingsPinEvent(privkeyHex, pubkeyHex, payload);
}

/** Renew one live pin setting (same target, new expiry, prevEventId chain). */
export async function renewSettingsPin(privkeyHex, pubkeyHex, item) {
  const pin = normalizeSettingsPin(item);
  if (!pin?.targetId) throw new Error("Invalid pin setting.");
  const now = Date.now();
  const payload = {
    v: 1,
    key: "pins",
    targetId: pin.targetId,
    pinned: pin.pinned === true,
    createdAt: pin.createdAt || now,
    updatedAt: now,
    prevEventId: item.eventId || null,
  };
  return publishSettingsPinEvent(privkeyHex, pubkeyHex, payload);
}

/** Renew expiring pin settings via the shared vault policy. */
export async function renewExpiringSettingsPins(privkeyHex, pubkeyHex, items, opts = {}) {
  return renewStreamItems(items, (item) => renewSettingsPin(privkeyHex, pubkeyHex, item), opts);
}
