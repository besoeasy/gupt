import { deleteAllAppDatabases } from "@/lib/idb";
import { VAULT_DB_NAME } from "./keyVault.js";

/**
 * Stop the workers that would otherwise re-open a database mid-delete and
 * block it. The page reloads right after the purge, so no store resets or
 * in-memory caches need clearing here.
 */
async function stopBackgroundWork() {
  try {
    const { closeVault } = await import("./keyVault.js");
    await closeVault();
  } catch {}
  try {
    const { messenger } = await import("@/stores/messenger");
    messenger?.stop?.();
  } catch {}
  try {
    const { stopEngineBridge } = await import("@/lib/engine/bridge");
    stopEngineBridge?.();
  } catch {}
  try {
    const { getActivePinia } = await import("pinia");
    const pinia = getActivePinia?.();
    if (pinia) {
      const { useReplicationStore } = await import("@/stores/replication");
      useReplicationStore(pinia)?.stopWorker?.();
      const { useRabtaSyncStore } = await import("@/stores/rabtaSync");
      useRabtaSyncStore(pinia)?.stopWorker?.();
    }
  } catch {}
}

/**
 * Factory reset for a service-worker update. By design nothing survives and
 * nothing migrates: every IndexedDB database (cache and vault), all of
 * localStorage and sessionStorage, and every Cache Storage entry goes, so
 * the reload boots the new build from empty state. The caller reloads.
 */
export async function purgeAllAppStateForUpdate() {
  await stopBackgroundWork();
  await deleteAllAppDatabases([VAULT_DB_NAME]).catch(() => {});
  try {
    localStorage.clear();
  } catch {}
  try {
    sessionStorage.clear();
  } catch {}
  try {
    if (typeof caches !== "undefined" && caches?.keys) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // Ignore environments where Cache Storage is restricted or disabled.
  }
}
