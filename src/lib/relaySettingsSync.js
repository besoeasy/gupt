import { readConfiguredRelays, saveConfiguredRelays } from "../config/servers.js";
import {
  getSettingsCached,
  fetchSettings,
  saveRelaysSetting,
  latestRelaysBackup,
  relaysBackupDue,
} from "./settings.js";

function sameList(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((value, index) => value === b[index]);
}

/**
 * Relay-list sync over the encrypted settings stream.
 *
 * - On every change (add/remove/reset) the new list is saved as a
 *   `relays` setting event.
 * - On sign-in the newest backup is applied locally when it differs and
 *   is newer than what this device has, so relays follow the account
 *   across devices.
 * - If no backup exists yet, or the newest is older than 30 days, the
 *   current list is saved (the heartbeat; the renewal sweep also
 *   re-saves stale backups — see settings.js).
 */

let applyingRemote = false;

export async function backupRelaysNow(privkeyHex, pubkeyHex, { existingItems } = {}) {
  if (!privkeyHex || !pubkeyHex) return null;
  const relays = readConfiguredRelays();
  if (!relays.length) return null;
  try {
    return await saveRelaysSetting(privkeyHex, pubkeyHex, relays, { existingItems });
  } catch (err) {
    console.warn("Failed to back up relays setting", err);
    return null;
  }
}

export async function loadAndApplyRelaysSetting(privkeyHex, pubkeyHex) {
  if (!privkeyHex || !pubkeyHex) return { applied: false, backedUp: false };
  try {
    const cached = await getSettingsCached(privkeyHex, pubkeyHex).catch(() => null);
    let backup = latestRelaysBackup(cached?.items || []);

    if (!backup) {
      const fetched = await fetchSettings(privkeyHex, pubkeyHex).catch(() => []);
      backup = latestRelaysBackup(fetched);
    }

    const local = readConfiguredRelays();

    if (backup?.relays?.length && !sameList(backup.relays, local)) {
      applyingRemote = true;
      try {
        saveConfiguredRelays(backup.relays);
      } finally {
        applyingRemote = false;
      }
      return { applied: true, backedUp: false, relays: backup.relays };
    }

    if (relaysBackupDue(backup)) {
      const saved = await backupRelaysNow(privkeyHex, pubkeyHex);
      return { applied: false, backedUp: Boolean(saved), relays: local };
    }

    return { applied: false, backedUp: false, relays: local };
  } catch (err) {
    console.warn("Failed to sync relays setting", err);
    return { applied: false, backedUp: false };
  }
}

/** True while a remote backup is being applied (change hook should skip). */
export function isApplyingRemoteRelays() {
  return applyingRemote;
}
