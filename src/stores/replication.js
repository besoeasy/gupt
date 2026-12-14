import { ref } from "vue";
import { defineStore } from "pinia";
import { requestEngineSync } from "@/lib/engine";
import { clearDecryptCache } from "@/lib/decryptCache";
import { useIdentityStore } from "@/stores/identity";
import { getBookmarksCached, renewExpiringBookmarks } from "@/lib/bookmarks";
import { getNotesCached, renewExpiringNotes } from "@/lib/notes";
import { getPasswordsCached, renewExpiringPasswords } from "@/lib/passwords";
import { getContactsCached, renewExpiringContacts } from "@/lib/contacts";
import { getTasksCached, renewExpiringTasks } from "@/lib/tasks";
import { getRoutineCached, renewExpiringRoutineDefinitions } from "@/lib/routine";
import { getSettingsCached, renewExpiringSettings } from "@/lib/settings";
import { getKnownRelays } from "@/lib/relay/selection";
import { auditStreamItems, summarizeAudits } from "@/lib/durability";

const BASE_INTERVAL_MS = 15_000;
const MAX_INTERVAL_MS = 120_000;
const HISTORY_CAP = 5;
const FAILURE_THRESHOLD = 0.8;
const JITTER_RATIO = 0.25;
// Copy audits are cheap (conditional GETs) but not free; verify each stream's
// newest heads at most this often.
const STREAM_AUDIT_INTERVAL_MS = 30 * 60 * 1000;

let intervalId = null;
let visibilityHandler = null;
let onlineHandler = null;
let inFlight = false;
let currentIntervalMs = BASE_INTERVAL_MS;
let consecutiveFailures = 0;

export const useReplicationStore = defineStore("replication", () => {
  const active = ref(false);
  const lastTickAt = ref(null);
  const published = ref(0);
  const errors = ref(0);
  const history = ref([]);
  const durability = ref(null);
  const lastAuditByStream = new Map();

  const identityStore = useIdentityStore();

  function getEffectiveInterval() {
    const connection =
      typeof navigator !== "undefined" && navigator.connection ? navigator.connection : null;
    if (connection && connection.saveData) return currentIntervalMs * 3;
    return currentIntervalMs;
  }

  function jitter(ms) {
    const spread = ms * JITTER_RATIO;
    return ms + (Math.random() * 2 - 1) * spread;
  }

  function scheduleNext(identity) {
    if (intervalId) clearInterval(intervalId);
    const ms = jitter(getEffectiveInterval());
    intervalId = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      runMaintenance(identity);
    }, ms);
  }

  function applyBackoff(identity, publishedCount, errorCount) {
    const total = publishedCount + errorCount;
    if (total > 0 && errorCount / total > FAILURE_THRESHOLD) {
      consecutiveFailures++;
      if (currentIntervalMs < MAX_INTERVAL_MS) {
        currentIntervalMs = Math.min(currentIntervalMs * 2, MAX_INTERVAL_MS);
        scheduleNext(identity);
      }
    } else if (publishedCount > 0) {
      consecutiveFailures = 0;
      if (currentIntervalMs !== BASE_INTERVAL_MS) {
        currentIntervalMs = BASE_INTERVAL_MS;
        scheduleNext(identity);
      }
    }
  }

  // Vault events expire on relays, so the oldest live items get re-encrypted
  // and republished through the engine well before their TTL runs out.
  // Before renewing, the newest heads are audited: an item with no live copy
  // left on any relay is renewed first, even if it is not old yet.
  async function renewStreams(identity) {
    if (!identity?.pubkeyHex) return { renewed: 0, errors: 0 };
    const { privkeyHex, pubkeyHex } = identity;
    const relays = getKnownRelays();
    const streams = [
      ["bookmarks", getBookmarksCached, renewExpiringBookmarks],
      ["notes", getNotesCached, renewExpiringNotes],
      ["passwords", getPasswordsCached, renewExpiringPasswords],
      ["contacts", getContactsCached, renewExpiringContacts],
      ["tasks", getTasksCached, renewExpiringTasks],
      // Routine entries deliberately never renew (health data fades at
      // 100 days); only tracker definitions/goals ride the vault policy.
      ["routine", getRoutineCached, renewExpiringRoutineDefinitions],
      // Chat pins, timers and relays are settings, not history: they renew
      // like vault items so they survive on every device while the account
      // stays active.
      ["settings", getSettingsCached, renewExpiringSettings],
    ];
    let renewed = 0;
    let errorCount = 0;
    const audits = [];
    for (const [name, getCached, renewExpiring] of streams) {
      try {
        const cached = await getCached(privkeyHex, pubkeyHex);
        if (!cached?.items?.length) continue;
        const now = Date.now();
        const auditDue =
          relays.length > 0 && now - (lastAuditByStream.get(name) || 0) >= STREAM_AUDIT_INTERVAL_MS;
        if (auditDue) lastAuditByStream.set(name, now);
        const res = await renewExpiring(privkeyHex, pubkeyHex, cached.items, {
          audit: auditDue
            ? async (items) => {
                const result = await auditStreamItems(items, relays);
                audits.push(...result.audits);
                return result.missingEventIds;
              }
            : undefined,
        });
        renewed += res?.renewedCount || 0;
      } catch (err) {
        console.warn("[maintenance] stream renewal failed:", err);
        errorCount++;
      }
    }
    if (audits.length) {
      durability.value = { checkedAt: Date.now(), ...summarizeAudits(audits) };
    }
    return { renewed, errors: errorCount };
  }

  async function runMaintenance(identity) {
    if (!identity) throw new Error("[maintenance] run requires the identity store.");
    if (inFlight) return;
    inFlight = true;
    active.value = true;
    try {
      const result = await renewStreams(identity);
      const entry = {
        published: result.renewed,
        errors: result.errors,
        at: Date.now(),
        ok: result.errors === 0,
      };
      history.value = [...history.value, entry].slice(-HISTORY_CAP);
      lastTickAt.value = entry.at;
      published.value = entry.published;
      errors.value = entry.errors;
      applyBackoff(identity, entry.published, entry.errors);
    } catch (err) {
      console.warn("[maintenance] tick failed:", err);
      const entry = { published: 0, errors: 1, at: Date.now(), ok: false };
      history.value = [...history.value, entry].slice(-HISTORY_CAP);
      lastTickAt.value = entry.at;
      applyBackoff(identity, 0, 1);
    } finally {
      inFlight = false;
    }
  }

  function startWorker(identity) {
    if (!identity) throw new Error("[maintenance] startWorker requires the identity store.");
    if (intervalId) return;
    currentIntervalMs = BASE_INTERVAL_MS;
    consecutiveFailures = 0;
    runMaintenance(identity);
    scheduleNext(identity);

    visibilityHandler = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        runMaintenance(identity);
      }
    };
    onlineHandler = () => {
      runMaintenance(identity);
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", visibilityHandler);
      window.addEventListener("online", onlineHandler);
    }
  }

  function stopWorker() {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
    if (typeof document !== "undefined") {
      if (visibilityHandler) {
        document.removeEventListener("visibilitychange", visibilityHandler);
        visibilityHandler = null;
      }
      if (onlineHandler) {
        window.removeEventListener("online", onlineHandler);
        onlineHandler = null;
      }
    }
    currentIntervalMs = BASE_INTERVAL_MS;
    consecutiveFailures = 0;
    active.value = false;
    clearDecryptCache();
  }

  async function triggerSyncNow(identity) {
    if (!identity) throw new Error("[maintenance] sync requires the identity store.");
    await requestEngineSync({ timeoutMs: 30000, reconcile: true });
    await runMaintenance(identity);
  }

  return {
    active,
    lastTickAt,
    published,
    errors,
    history,
    durability,
    startWorker,
    stopWorker,
    triggerSyncNow,
  };
});
