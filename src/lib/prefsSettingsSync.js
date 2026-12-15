import {
  fetchSettings,
  getSettingsCached,
  latestSettingsPrefs,
  savePrefsSetting,
} from "./settings.js";
import { useSettingsStore } from "@/stores/settings.js";
import { useThemeStore } from "@/stores/theme.js";

/**
 * Theme/sound sync over the encrypted settings stream.
 *
 * - Every local change is saved as a `prefs` setting event by the settings
 *   store's watcher (deduped in `recordPrefsSetting`).
 * - On sign-in (and whenever fresh settings events land) the newest synced
 *   prefs are applied to both stores remotely; localStorage remains the
 *   pre-login boot cache and is rewritten by the stores as usual.
 * - With no synced prefs yet, the current device values are saved once so
 *   the next device starts from them.
 */

let applyingRemote = false;

export async function loadAndApplyPrefsSetting(identity, { fetch = false } = {}) {
  const privkeyHex = identity?.privkeyHex;
  const pubkeyHex = identity?.pubkeyHex;
  if (!privkeyHex || !pubkeyHex) return { applied: false, backedUp: false };
  try {
    const cached = await getSettingsCached(privkeyHex, pubkeyHex).catch(() => null);
    let item = latestSettingsPrefs(cached?.items || []);

    if (!item && fetch) {
      const fetched = await fetchSettings(privkeyHex, pubkeyHex).catch(() => []);
      item = latestSettingsPrefs(fetched);
    }

    if (item) {
      applyingRemote = true;
      try {
        useSettingsStore().applyRemotePrefs(item);
      } finally {
        applyingRemote = false;
      }
      return { applied: true, backedUp: false, prefs: item };
    }

    const current = {
      theme: useThemeStore().isDark ? "dark" : "light",
      soundEnabled: useSettingsStore().soundEnabled,
    };
    const saved = await savePrefsSetting(privkeyHex, pubkeyHex, current, {
      existingItems: cached?.items,
    }).catch(() => null);
    return { applied: false, backedUp: Boolean(saved), prefs: current };
  } catch (err) {
    console.warn("Failed to sync prefs setting", err);
    return { applied: false, backedUp: false };
  }
}

/** True while a remote prefs backup is being applied (echo saves skip). */
export function isApplyingRemotePrefs() {
  return applyingRemote;
}
