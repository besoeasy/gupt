import { CACHE_DB_REGISTRY_KEY, clearAllCaches } from "./idb.js";
import { clearDecryptCache } from "./decryptCache.js";
import { PENDING_ROUTE_KEY } from "./entryPoint.js";
import { clearEngineCache } from "./engine/core.js";
import { broadcastCacheEvent } from "./cacheBroadcast.js";
import { clearRabtaHttpCache } from "./rabta/index.js";

/**
 * Clear all localStorage items, preserving the user's theme preference. The
 * unsent-message outbox lives in IndexedDB (not localStorage), so a storage
 * wipe cannot strand it.
 *
 * The pending post-login route is preserved too, like the theme and the DB
 * registry: it is not cache, it is written before login (forced sign-in,
 * signed-out profile message) and consumed once after it by
 * `resumeTarget()`. Clearing it here — inside the login it precedes — made
 * that resume dead code. Its TTL and validity checks stay in entryPoint.js.
 */
export function clearLocalCache({ preserveTheme = true } = {}) {
  if (typeof localStorage === "undefined") return;
  const theme = preserveTheme ? localStorage.getItem("gupt-theme") : null;
  const dbRegistry = localStorage.getItem(CACHE_DB_REGISTRY_KEY);
  const pendingRoute = localStorage.getItem(PENDING_ROUTE_KEY);
  localStorage.clear();
  if (theme) {
    localStorage.setItem("gupt-theme", theme);
  }
  if (dbRegistry) {
    localStorage.setItem(CACHE_DB_REGISTRY_KEY, dbRegistry);
  }
  if (pendingRoute) {
    localStorage.setItem(PENDING_ROUTE_KEY, pendingRoute);
  }
}

/**
 * Clear all browser Cache Storage API caches (e.g. service worker / PWA HTTP caches).
 */
export async function clearBrowserCacheStorage() {
  if (typeof caches === "undefined" || !caches?.keys) return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch {
    // Ignore environments where Cache Storage is restricted or disabled
  }
}

/**
 * Comprehensive cache wipe executed every time an account logs in or switches,
 * ensuring the application starts completely fresh from decentralized Rabta relays.
 * The remembered device is not touched: it lives in `gupt_vault_v1`, a database
 * this function never opens.
 */
export async function wipeAllCachesForFreshLogin() {
  // 1. Stop background sync and messenger listeners so in-flight tasks do not write old state
  try {
    const { messenger } = await import("@/stores/messenger");
    messenger?.stop?.();
  } catch {}

  try {
    const { stopEngineBridge } = await import("@/lib/engine/bridge");
    stopEngineBridge?.();
  } catch {}

  // 2. Clear in-memory caches
  try {
    clearDecryptCache();
  } catch {}

  try {
    clearEngineCache();
  } catch {}

  try {
    clearRabtaHttpCache();
  } catch {}

  // 3. Reset Pinia stores (profiles, rabtaSync, replication) only if an active Pinia instance exists
  try {
    const { getActivePinia } = await import("pinia");
    const activePinia = getActivePinia?.();
    if (activePinia) {
      try {
        const { useProfileStore } = await import("@/stores/profiles");
        useProfileStore?.(activePinia)?.clear?.();
      } catch {}

      try {
        const { useContactsStore } = await import("@/stores/contacts");
        useContactsStore?.(activePinia)?.clear?.();
      } catch {}

      try {
        const { useRabtaSyncStore } = await import("@/stores/rabtaSync");
        useRabtaSyncStore?.(activePinia)?.reset?.();
      } catch {}

      try {
        const { useReplicationStore } = await import("@/stores/replication");
        useReplicationStore?.(activePinia)?.stopWorker?.();
      } catch {}
    }
  } catch {}

  // 4. Wipe all IndexedDB object stores (media, rooms, groups, profiles, cursors, search, events, blobs, meta/watermarks)
  try {
    await clearAllCaches();
  } catch (err) {
    console.warn("Failed to clear IndexedDB caches:", err);
  }

  // 5. Clear application localStorage (preserves gupt-theme and the pending
  //    post-login route, which resumeTarget consumes right after this wipe)
  clearLocalCache({ preserveTheme: true });

  // 6. Clear browser Cache Storage API caches
  await clearBrowserCacheStorage();

  // 7. Tell other tabs: their workers must stop writing the previous
  // owner's rows into the freshly wiped database. Receivers reload after
  // a short delay (enough for this tab's vault save to land).
  broadcastCacheEvent({ type: "wipe" });
}
