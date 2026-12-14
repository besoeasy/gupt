// Rabta Server Mesh Sync Worker
// Client-side sequential anti-entropy for the user's events across configured relays.

import { RETENTION_DAYS } from "../config/retention.js";
import { bytesMatchHash, fetchBlobResumable } from "../lib/rabta/blobBytes.js";
import { RabtaClientRepair, RABTA_CLIENT_REPAIR_LIMITS } from "../lib/rabta/clientRepair.js";

const STORAGE_LIMITS_TTL_MS = 60000;
const MAX_SYNC_BUDGET_PER_RUN = 50;
const MIN_WAIT_SEC = 10;
const MAX_WAIT_SEC = 30;
const MAX_BLOBS_PER_RUN = 3; // serial blob cap: events never starve behind blobs
const CLEAN_WAIT_MIN_SEC = 60;
const CLEAN_WAIT_MAX_SEC = 120;
const MAX_BLOB_ATTEMPTS_PER_RUN = 3;
// Bounds for the long-lived pendingBlobRepairs map: entries were otherwise
// retained forever on every failure mode (quota, corrupt source, offline
// target), growing with every distinct blob the audit ever referenced.
const PENDING_BLOB_REPAIRS_MAX = 4096;
const MAX_BLOB_TASK_ATTEMPTS = 30;
// Floor for waits shortened by a due retry. It must never undercut the dirty
// cadence (10s): unattempted tasks sit at nextAt=0, so a 1s floor turned any
// backlog larger than one round's budget into back-to-back rounds forever,
// flooding the page with summaries/logs and never letting the worker idle.
const DUE_TASK_MIN_WAIT_MS = 10_000;

let relays = [];
let autoSync = true;
let isHidden = false;
let isSyncing = false;
let pendingImmediate = false;
let timer = null;
let round = 0;
let lastRoundDirty = false;
let lastConsistencyPct = 100;
let nextRepairAt = null;
let selfPubkey = null;
let totalEventsSynced = 0;
let totalBlobsSynced = 0;
let totalBlobsSkippedQuota = 0;
let totalBlobsResumed = 0;

function getRandomWaitMs(minSec = MIN_WAIT_SEC, maxSec = MAX_WAIT_SEC) {
  const waitSec = minSec + Math.random() * (maxSec - minSec);
  return Math.round(waitSec * 1000);
}

// Relay JSON is untrusted: a non-string node_id would otherwise reach the
// page and throw in render (`server.nodeId.slice(...)`).
function stringId(value) {
  return typeof value === "string" && value ? value : null;
}

// Inventory, retry, quota & battery metrics.
let repairMetrics = {
  inventoryPages: 0,
  rangesCompleted: 0,
  rangesWithGaps: 0,
  incompleteRelays: 0,
  missingEvents: 0,
  repairsQueued: 0,
  repairsAttempted: 0,
  eventsSynced: 0,
  duplicatesConfirmed: 0,
  repairsDeferred: 0,
  permanentFailures: 0,
  pendingRepairs: 0,
  blobsSkippedQuota: 0,
  blobsResumed: 0,
  batteryBackoffs: 0,
};

// Target storage limits cache (URL -> { limits, fetchedAt })
const storageLimitsCache = new Map();
const pendingBlobRepairs = new Map();
const repairEngine = new RabtaClientRepair({
  repairsPerCycle: MAX_SYNC_BUDGET_PER_RUN,
  onLog: (message, level) => log(message, level),
  onEventPresent: (metadata, targetUrl, sourceUrls) => {
    for (const hash of metadata.blobHashes || []) {
      enqueueBlobRepair(sourceUrls, targetUrl, hash, metadata.expiresAt);
    }
  },
});

function post(type, payload = {}) {
  self.postMessage({ type, ...payload });
}

function log(message, level = "info") {
  post("log", {
    message,
    level,
    timestamp: Date.now(),
  });
}

function enqueueBlobRepair(sourceUrls, targetUrl, hash, expiresAt) {
  const cleanHash = String(hash || "")
    .trim()
    .toLowerCase();
  const target = String(targetUrl || "").replace(/\/+$/, "");
  if (!target || !/^[0-9a-f]{64}$/i.test(cleanHash)) return;
  const key = `${cleanHash}\u0000${target}`;
  const sources = [
    ...new Set((sourceUrls || []).map((url) => String(url || "").replace(/\/+$/, ""))),
  ].filter((url) => url && url !== target);
  if (!sources.length) return;

  const existing = pendingBlobRepairs.get(key);
  if (existing) {
    existing.sources = [...new Set([...existing.sources, ...sources])];
  } else {
    if (pendingBlobRepairs.size >= PENDING_BLOB_REPAIRS_MAX) {
      // Evict the task furthest from due (then most-attempted); a later
      // audit re-queues it if the blob is still missing on the target.
      let victimKey = null;
      let victimNextAt = -Infinity;
      let victimAttempts = -1;
      for (const [candidateKey, candidate] of pendingBlobRepairs) {
        const nextAt = Number(candidate.nextAt) || 0;
        const attempts = Number(candidate.attempts) || 0;
        if (nextAt > victimNextAt || (nextAt === victimNextAt && attempts > victimAttempts)) {
          victimNextAt = nextAt;
          victimAttempts = attempts;
          victimKey = candidateKey;
        }
      }
      if (victimKey) pendingBlobRepairs.delete(victimKey);
    }
    pendingBlobRepairs.set(key, {
      hash: cleanHash,
      target,
      sources,
      expiresAt: Number(expiresAt) || null,
      attempts: 0,
      nextAt: 0,
    });
  }
}

/**
 * Enquire about a Rabta node's storage budget, limits, writable capacity,
 * and battery tier (GET /api/v1/node).
 */
async function enquireServerStorageLimits(url, timeoutMs = 6000) {
  const base = url.replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/v1/node`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return { ok: false, writable: false, reason: `HTTP ${res.status}` };
    }
    const data = await res.json();
    const batteryMode = String(data?.peers?.battery?.mode || "").toLowerCase();
    const blobsEnabled = data?.blobs?.enabled !== false;
    const writable = batteryMode !== "read_only" && batteryMode !== "sync_disabled" && blobsEnabled;

    const budgetBytes = Math.max(
      0,
      Number(data?.storage?.budget_bytes ?? data?.storage?.configured_bytes ?? Infinity),
    );
    const usedBytes = Math.max(0, Number(data?.storage?.used_bytes ?? 0));
    const freeBytes = Math.max(0, Number(data?.storage?.free_bytes ?? Infinity));
    const remainingBudget = Number.isFinite(budgetBytes)
      ? Math.max(0, budgetBytes - usedBytes)
      : Infinity;
    const remainingBytes = Math.min(remainingBudget, freeBytes);

    const maxSingleBytes = Math.max(
      0,
      Number(data?.upload?.max_single_bytes ?? data?.blobs?.max_single_bytes ?? Infinity),
    );

    const rawBattery = data?.peers?.battery || {};
    const rawLevel = rawBattery.level ?? rawBattery.percentage ?? rawBattery.pct;
    const batteryLevel = Number.isFinite(Number(rawLevel))
      ? Number(rawLevel) <= 1
        ? Math.round(Number(rawLevel) * 100)
        : Number(rawLevel)
      : 100;

    let batteryCadenceMultiplier = 1;
    let batteryLabel = "Normal";
    let batteryBackedOff = false;

    if (batteryMode === "sync_disabled" || batteryMode === "read_only" || batteryLevel <= 5) {
      batteryCadenceMultiplier = 4;
      batteryBackedOff = true;
      batteryLabel =
        batteryMode === "sync_disabled"
          ? "Sync Disabled"
          : batteryMode === "read_only"
            ? "Read-Only (Empty)"
            : "Critical Battery";
    } else if (
      batteryMode === "eco" ||
      batteryMode === "constrained" ||
      batteryMode === "battery_low" ||
      batteryLevel <= 25
    ) {
      batteryCadenceMultiplier = 2;
      batteryBackedOff = true;
      batteryLabel =
        batteryMode === "eco"
          ? "Eco Mode"
          : batteryMode === "constrained"
            ? "Constrained"
            : "Low Battery";
    }

    return {
      ok: true,
      writable,
      budgetBytes,
      usedBytes,
      remainingBytes,
      maxSingleBytes,
      nodeId: stringId(data?.node_id),
      battery: {
        mode: batteryMode || "readwrite",
        level: batteryLevel,
        label: batteryLabel,
        multiplier: batteryCadenceMultiplier,
        backedOff: batteryBackedOff,
      },
      raw: data,
    };
  } catch (err) {
    return { ok: false, writable: false, reason: err?.message || "Storage enquiry failed" };
  }
}

/**
 * Cached getter for a server's storage limits.
 */
async function getServerStorageLimits(url, forceRefresh = false) {
  const now = Date.now();
  const cached = storageLimitsCache.get(url);
  if (!forceRefresh && cached && now - cached.fetchedAt < STORAGE_LIMITS_TTL_MS) {
    return cached.limits;
  }
  const limits = await enquireServerStorageLimits(url);
  storageLimitsCache.set(url, { limits, fetchedAt: now });
  return limits;
}

/**
 * Verify whether a target Rabta relay can accept a blob of given size before trying.
 */
function canServerAcceptBlob(targetUrl, blobSizeBytes, limits) {
  if (!limits || !limits.ok) {
    return { canAccept: true, limits };
  }

  if (!limits.writable) {
    return {
      canAccept: false,
      reason: "Relay is in read-only mode or blobs are disabled",
      limits,
    };
  }

  if (Number.isFinite(limits.remainingBytes) && limits.remainingBytes <= 0) {
    return {
      canAccept: false,
      reason: "Relay storage budget is completely exhausted (0 bytes remaining)",
      limits,
    };
  }

  if (Number.isFinite(blobSizeBytes) && blobSizeBytes > 0) {
    if (Number.isFinite(limits.maxSingleBytes) && blobSizeBytes > limits.maxSingleBytes) {
      return {
        canAccept: false,
        reason: `Blob (${blobSizeBytes} B) exceeds relay single blob limit (${limits.maxSingleBytes} B)`,
        limits,
      };
    }

    if (Number.isFinite(limits.remainingBytes) && blobSizeBytes > limits.remainingBytes) {
      return {
        canAccept: false,
        reason: `Blob (${blobSizeBytes} B) exceeds remaining storage budget (${limits.remainingBytes} B remaining)`,
        limits,
      };
    }
  }

  return { canAccept: true, limits };
}

/**
 * Check health, storage limits, battery tier & telemetry of a single Rabta node.
 */
async function probeServer(url, timeoutMs = 5000) {
  const base = url.replace(/\/+$/, "");
  const startedAt = Date.now();
  try {
    // Sequential: health first, then cached storage limits (60s TTL respected).
    const healthRes = await fetch(`${base}/api/v1/health`, {
      signal: AbortSignal.timeout(timeoutMs),
    }).catch(() => null);
    // Respect the 60s TTL cache: a fresh /node every round is pure overhead.
    const storageLimits = await getServerStorageLimits(url, false);

    const latency = Date.now() - startedAt;
    const isOnline = Boolean(healthRes?.ok || storageLimits?.ok);
    if (!isOnline) {
      return {
        url,
        online: false,
        latencyMs: latency,
        nodeId: null,
        liveEvents: 0,
        liveBlobs: 0,
        maxTtlSec: null,
        storage: null,
        battery: {
          mode: "offline",
          level: 0,
          label: "Offline",
          multiplier: 1,
          backedOff: false,
        },
        error: healthRes ? `HTTP ${healthRes.status}` : "Unreachable",
      };
    }

    const data = healthRes?.ok ? await healthRes.json().catch(() => ({})) : {};
    const maxTtlSec = Math.max(
      RETENTION_DAYS * 86400,
      Number(storageLimits?.raw?.limits?.max_ttl_s) || RABTA_CLIENT_REPAIR_LIMITS.maxEventTtlSec,
    );

    return {
      url,
      online: true,
      latencyMs: latency,
      nodeId: stringId(data.node_id) || stringId(storageLimits?.nodeId),
      liveEvents: Number(data.live_events ?? data.events?.live ?? 0),
      liveBlobs: Number(data.live_blobs ?? data.blobs?.live ?? 0),
      maxTtlSec,
      storage: storageLimits?.ok
        ? {
            writable: storageLimits.writable,
            budgetBytes: storageLimits.budgetBytes,
            usedBytes: storageLimits.usedBytes,
            remainingBytes: storageLimits.remainingBytes,
            maxSingleBytes: storageLimits.maxSingleBytes,
          }
        : null,
      battery: storageLimits?.battery || {
        mode: "readwrite",
        level: 100,
        label: "Normal",
        multiplier: 1,
        backedOff: false,
      },
      error: null,
    };
  } catch (err) {
    return {
      url,
      online: false,
      latencyMs: Date.now() - startedAt,
      nodeId: null,
      liveEvents: 0,
      liveBlobs: 0,
      maxTtlSec: null,
      storage: null,
      battery: {
        mode: "offline",
        level: 0,
        label: "Offline",
        multiplier: 1,
        backedOff: false,
      },
      error: err?.message || "Unreachable",
    };
  }
}

/**
 * Check if a server has a blob by hash and retrieve its size via HEAD request.
 */
async function queryServerBlobHead(url, hash, timeoutMs = 4000) {
  const base = url.replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/v1/blobs/${hash}`, {
      method: "HEAD",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 200) {
      const lenStr = res.headers.get("content-length");
      const sizeBytes = lenStr ? parseInt(lenStr, 10) : 0;
      return { exists: true, sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : 0 };
    }
    return { exists: false, sizeBytes: 0, status: res.status };
  } catch {
    return { exists: false, sizeBytes: 0, error: true };
  }
}

/**
 * Replicate a blob from source to target server safely:
 * 1. Checks if target already has the blob via HEAD.
 * 2. Checks source HEAD for existence & size.
 * 3. Enquires target storage limits and verifies quota before downloading.
 * 4. Downloads using resumable HTTP Range requests (resumes interrupted streams).
 * 5. Uploads to target and deducts remaining budget.
 */
async function replicateBlobSafely(sourceUrls, targetUrl, hash, state) {
  try {
    if ((state.blobAttempts || 0) >= MAX_BLOB_ATTEMPTS_PER_RUN) return false;
    if ((state.blobsSynced || 0) >= MAX_BLOBS_PER_RUN) return false;
    state.blobAttempts = (state.blobAttempts || 0) + 1;

    const targetHead = await queryServerBlobHead(targetUrl, hash);
    if (targetHead.exists) return true;

    let sourceUrl = null;
    let sourceHead = null;
    for (const candidate of sourceUrls) {
      const head = await queryServerBlobHead(candidate, hash);
      if (head.exists) {
        sourceUrl = candidate;
        sourceHead = head;
        break;
      }
    }
    if (!sourceUrl || !sourceHead) {
      log(`No scanned relay currently has blob ${hash.slice(0, 10)} for ${targetUrl}`, "warn");
      return false;
    }

    const blobSize = sourceHead.sizeBytes;
    const limits = await getServerStorageLimits(targetUrl);
    const check = canServerAcceptBlob(targetUrl, blobSize, limits);
    if (!check.canAccept) {
      log(
        `[Storage Quota] Skipping blob ${hash.slice(0, 10)} -> ${targetUrl}: ${check.reason}`,
        "warn",
      );
      state.blobsSkippedQuota = (state.blobsSkippedQuota || 0) + 1;
      repairMetrics.blobsSkippedQuota++;
      return false;
    }

    const sourceBase = sourceUrl.replace(/\/+$/, "");
    // Cap the download at the advertised size (or the target's single-blob
    // limit when HEAD carried no size): a relay serving an endless or
    // lying-small stream must not be buffered whole into this worker.
    const downloadCap =
      blobSize > 0
        ? blobSize
        : Number.isFinite(limits.maxSingleBytes) && limits.maxSingleBytes > 0
          ? limits.maxSingleBytes
          : null;
    const dlResult = await fetchBlobResumable(`${sourceBase}/api/v1/blobs/${hash}`, {
      maxRetries: 3,
      timeoutMs: 12000,
      maxBytes: downloadCap,
    });
    if (!dlResult.ok) {
      log(
        `Failed to download blob ${hash.slice(0, 10)} from ${sourceUrl}: ${dlResult.error}`,
        "warn",
      );
      return false;
    }

    if (blobSize > 0 && dlResult.sizeBytes !== blobSize) {
      log(
        `Blob ${hash.slice(0, 10)} from ${sourceUrl} is ${dlResult.sizeBytes} B but the relay advertises ${blobSize} B; discarding the partial copy`,
        "warn",
      );
      return false;
    }
    if (!(await bytesMatchHash(dlResult.bytes, hash))) {
      log(
        `Blob ${hash.slice(0, 10)} from ${sourceUrl} does not hash to its address; discarding the corrupt copy`,
        "error",
      );
      return false;
    }

    if (dlResult.resumed) {
      state.blobsResumed = (state.blobsResumed || 0) + 1;
      repairMetrics.blobsResumed++;
      log(`Resumed blob ${hash.slice(0, 10)} download via HTTP Range from ${sourceUrl}`);
    }

    const targetBase = targetUrl.replace(/\/+$/, "");
    const putRes = await fetch(`${targetBase}/api/v1/blobs`, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: dlResult.bytes,
      signal: AbortSignal.timeout(15000),
    });
    const putBody = await putRes.json().catch(() => ({}));
    if (!putRes.ok) {
      log(
        `Failed uploading blob ${hash.slice(0, 10)} to ${targetUrl}: ${putBody?.code || putRes.status}`,
        "warn",
      );
      return false;
    }
    const storedHash = String(putBody?.hash || "")
      .trim()
      .toLowerCase();
    if (storedHash && storedHash !== hash) {
      log(
        `Relay ${targetUrl} stored blob ${hash.slice(0, 10)} as ${storedHash.slice(0, 10)}; keeping the repair queued`,
        "error",
      );
      return false;
    }

    state.blobsSynced = (state.blobsSynced || 0) + 1;
    if (Number.isFinite(limits.remainingBytes) && blobSize > 0) {
      limits.remainingBytes = Math.max(0, limits.remainingBytes - blobSize);
    }
    log(`Replicated blob ${hash.slice(0, 10)} (${blobSize} B) -> ${targetUrl}`);
    return true;
  } catch (err) {
    log(`Blob sync error for ${hash.slice(0, 10)} -> ${targetUrl}: ${err?.message || err}`, "warn");
    return false;
  }
}

async function processBlobRepairs(onlineRelays, state) {
  const online = new Set(onlineRelays);
  // Sweep expired first: entries queued behind the per-run attempt cap
  // must not hide from expiry until a later run happens to reach them.
  for (const [key, task] of pendingBlobRepairs) {
    if (task.expiresAt && task.expiresAt <= Math.floor(Date.now() / 1000)) {
      pendingBlobRepairs.delete(key);
    }
  }
  let attempts = 0;
  for (const [key, task] of pendingBlobRepairs) {
    if (attempts >= MAX_BLOB_ATTEMPTS_PER_RUN) break;
    if (!online.has(task.target) || task.nextAt > Date.now()) continue;
    attempts++;
    const ok = await replicateBlobSafely(task.sources, task.target, task.hash, state);
    if (ok) {
      pendingBlobRepairs.delete(key);
      continue;
    }
    task.attempts++;
    if (task.attempts >= MAX_BLOB_TASK_ATTEMPTS) {
      // Retire instead of retaining forever; the next audit re-queues the
      // blob if it is still missing on the target.
      pendingBlobRepairs.delete(key);
      log(
        `Dropping blob repair ${task.hash.slice(0, 10)} -> ${task.target} after ${task.attempts} attempts`,
        "warn",
      );
      continue;
    }
    const retryMs = Math.min(60 * 60 * 1000, 5000 * 2 ** Math.min(task.attempts, 8));
    task.nextAt = Date.now() + retryMs;
  }
}

/**
 * The earliest moment a queued blob retry on an online relay becomes due.
 */
function nextBlobRetryAt(onlineRelays) {
  const online = new Set(onlineRelays.map((url) => String(url).replace(/\/+$/, "")));
  let earliest = Infinity;
  for (const task of pendingBlobRepairs.values()) {
    if (!online.has(task.target)) continue;
    earliest = Math.min(earliest, task.nextAt);
  }
  return Number.isFinite(earliest) ? earliest : null;
}

/**
 * Sequential client-side audit and repair cycle. It uses only GET /events and
 * POST /events; no relay-node sync credentials or operator configuration.
 */
async function runSyncCycle(forceAll = false) {
  if (isSyncing) return;
  if (!relays.length) {
    post("status", { status: "idle", details: "No Rabta servers configured" });
    return;
  }
  if (!selfPubkey) {
    log("Waiting for user identity before auditing Rabta events", "info");
    post("status", { status: "idle", details: "Waiting for identity" });
    return;
  }

  isSyncing = true;
  round++;
  const startedAt = Date.now();
  post("status", { status: "syncing", round });
  log(`Starting sequential Rabta ID audit #${round} across ${relays.length} relays`);
  if (forceAll) {
    log("Manual sync requested; processing the recent inventory and due repair queue immediately");
  }

  try {
    const serverStatuses = [];
    for (const relay of relays) serverStatuses.push(await probeServer(relay));
    const onlineServers = serverStatuses.filter((server) => server.online);
    const onlineUrls = onlineServers.map((server) => server.url);

    for (const server of onlineServers) {
      if (server.battery) server.battery.activeThisRound = true;
    }

    const repairStats = await repairEngine.runCycle({
      relays,
      pubkeyHex: selfPubkey,
      onlineRelays: onlineUrls,
      nowSec: Math.floor(Date.now() / 1000),
      maxEventTtlSec:
        onlineServers.length > 0 && onlineServers.every((server) => server.maxTtlSec)
          ? Math.max(...onlineServers.map((server) => server.maxTtlSec))
          : RABTA_CLIENT_REPAIR_LIMITS.maxEventTtlSec,
    });

    // Dashboard counts come from the audited ID inventory: one count per event,
    // not an owner-count plus a label-count that overlap on self-addressed
    // events. Per-relay figures are the copies the audit actually observed.
    const ourTotalEvents = repairStats.distinctEvents || 0;
    const ourOutboundEvents = repairStats.outboundEvents || 0;
    const ourInboundEvents = repairStats.inboundEvents || 0;
    for (const server of serverStatuses) {
      const counts = repairStats.relayCounts?.[server.url.replace(/\/+$/, "")];
      server.userEvents = counts?.total || 0;
      server.userOurs = counts?.outbound || 0;
      server.userInbound = counts?.inbound || 0;
    }

    const blobState = {
      blobsSynced: 0,
      blobAttempts: 0,
      blobsSkippedQuota: 0,
      blobsResumed: 0,
    };
    await processBlobRepairs(onlineUrls, blobState);

    // The next wake-up must consider blob retries too, not just event repairs.
    nextRepairAt = repairStats.nextRetryAt || null;
    const blobRetryAt = nextBlobRetryAt(onlineUrls);
    if (blobRetryAt !== null) {
      nextRepairAt = nextRepairAt === null ? blobRetryAt : Math.min(nextRepairAt, blobRetryAt);
    }

    const roundEventsSynced = repairStats.eventsSynced || 0;
    const roundBlobsSynced = blobState.blobsSynced || 0;
    const roundBlobsSkippedQuota = blobState.blobsSkippedQuota || 0;
    const roundBlobsResumed = blobState.blobsResumed || 0;
    const roundBudgetUsed = repairStats.budgetUsed || 0;

    totalEventsSynced += roundEventsSynced;
    totalBlobsSynced += roundBlobsSynced;
    totalBlobsSkippedQuota += roundBlobsSkippedQuota;
    totalBlobsResumed += roundBlobsResumed;

    if (repairStats.rangesCompleted > 0) {
      lastConsistencyPct = repairStats.consistencyPct;
    }
    lastRoundDirty = Boolean(repairStats.dueRepairs || roundEventsSynced);
    repairMetrics = {
      ...repairStats,
      blobsSynced: roundBlobsSynced,
      blobsSkippedQuota: roundBlobsSkippedQuota,
      blobsResumed: roundBlobsResumed,
      batteryBackoffs: repairMetrics.batteryBackoffs,
    };

    const durationMs = Date.now() - startedAt;
    log(
      `Round #${round} complete in ${durationMs}ms: ${roundEventsSynced} newly stored events, ${repairStats.duplicatesConfirmed || 0} duplicates confirmed, ${repairStats.pendingRepairs || 0} retries pending`,
    );

    const noRelaysMessage =
      onlineServers.length === 0
        ? "All configured Rabta relays are currently unreachable."
        : onlineServers.length === 1
          ? "Only one relay is online; repairs to queued targets will continue when reachable."
          : null;
    post("summary", {
      round,
      durationMs,
      eventsSynced: roundEventsSynced,
      blobsSynced: roundBlobsSynced,
      blobsSkippedQuota: roundBlobsSkippedQuota,
      blobsResumed: roundBlobsResumed,
      budgetUsed: roundBudgetUsed,
      maxBudget: MAX_SYNC_BUDGET_PER_RUN,
      totalEventsSynced,
      totalBlobsSynced,
      totalBlobsSkippedQuota,
      totalBlobsResumed,
      ourTotalEvents,
      ourOutboundEvents,
      ourInboundEvents,
      totalDistinctEvents: ourTotalEvents,
      consistencyPct: lastConsistencyPct,
      servers: serverStatuses,
      repair: { ...repairMetrics },
      note: noRelaysMessage,
      completedAt: Date.now(),
    });
    post("status", { status: onlineServers.length ? "synced" : "offline", round });
  } catch (err) {
    log(`Rabta client repair cycle failed: ${err?.message || err}`, "error");
    // Do not keep a stale past-due wake-up from the last good round: the
    // finally below would re-arm the same failing cycle at the cadence
    // floor. Back off a full minute; the page treats this as a failed
    // round, not a crashed worker, so this side owns the retry.
    nextRepairAt = Date.now() + 60_000;
    post("status", { status: "error", error: err?.message || String(err) });
  } finally {
    isSyncing = false;
    if (pendingImmediate) {
      // A manual request arrived during the round; start it now instead of
      // dropping it behind the scheduled wait.
      pendingImmediate = false;
      log("Starting the manual sync requested during the previous round");
      void runSyncCycle(true);
    } else {
      scheduleNext();
    }
  }
}

function scheduleNext() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!autoSync || !relays.length) return;

  // Adaptive cadence, still sequential: dirty rounds retry fast so a big
  // backlog drains; clean rounds sleep long to save battery and requests.
  const clean = !lastRoundDirty;
  let nextWaitMs = clean
    ? getRandomWaitMs(CLEAN_WAIT_MIN_SEC, CLEAN_WAIT_MAX_SEC)
    : getRandomWaitMs();
  if (nextRepairAt) {
    // A due retry (event or blob) may be sooner than the cadence floor.
    nextWaitMs = Math.min(nextWaitMs, Math.max(DUE_TASK_MIN_WAIT_MS, nextRepairAt - Date.now()));
  }
  if (isHidden) {
    // A hidden tab sleeps on the clean cadence even with a backlog.
    nextWaitMs = Math.max(nextWaitMs, getRandomWaitMs(CLEAN_WAIT_MIN_SEC, CLEAN_WAIT_MAX_SEC));
  }
  const nextWaitSec = Math.round(nextWaitMs / 1000);
  log(
    isHidden
      ? `Next Rabta sync scheduled in ${nextWaitSec}s (tab hidden; long cadence)`
      : clean
        ? `Next Rabta sync scheduled in ${nextWaitSec}s (clean mesh: ${CLEAN_WAIT_MIN_SEC}s–${CLEAN_WAIT_MAX_SEC}s idle cadence)`
        : `Next Rabta sync scheduled in ${nextWaitSec}s (repair backlog active; 50 weighted event units/run)`,
  );
  post("scheduled", { nextWaitMs, nextWaitSec, scheduledAt: Date.now() });

  timer = setTimeout(() => {
    timer = null;
    void runSyncCycle(false);
  }, nextWaitMs);
}

self.onmessage = (event) => {
  const { type, config = {}, hidden: nextHidden, forceAll = false } = event.data || {};

  if (type === "config") {
    const previousPubkey = selfPubkey;
    const previousRelays = relays.join("\n");
    if (config.selfPubkey !== undefined) {
      selfPubkey = config.selfPubkey
        ? String(config.selfPubkey)
            .trim()
            .toLowerCase()
            .replace(/^ed25519:/, "")
        : null;
    }
    if (Array.isArray(config.relays)) {
      relays = config.relays.filter(Boolean);
    }
    if (previousPubkey !== selfPubkey) {
      pendingBlobRepairs.clear();
    } else if (previousRelays !== relays.join("\n")) {
      const configured = new Set(relays.map((url) => String(url).replace(/\/+$/, "")));
      for (const [key, task] of pendingBlobRepairs) {
        if (!configured.has(task.target)) pendingBlobRepairs.delete(key);
      }
    }
    if (typeof config.autoSync === "boolean") {
      autoSync = config.autoSync;
    }
    repairEngine.configure(relays, selfPubkey);
    log(
      `Worker reconfigured for client-side event repair across ${relays.length} relays (user: ${selfPubkey ? selfPubkey.slice(0, 8) + "…" : "none"})`,
    );
    post("ready", { relaysCount: relays.length });
    // A relay-list change audits the new mesh immediately. This replaces
    // the UI's old addServer + triggerSyncNow pair, which ran two rounds
    // back to back whenever no timer was armed. Identity-only configs keep
    // the start-only-when-idle behavior.
    const relaysChanged = Array.isArray(config.relays) && previousRelays !== relays.join("\n");
    if (autoSync && !isSyncing && (!timer || relaysChanged)) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      void runSyncCycle(false);
    }
  } else if (type === "sync-now") {
    if (timer) clearTimeout(timer);
    timer = null;
    if (event.data?.selfPubkey !== undefined) {
      const previousPubkey = selfPubkey;
      selfPubkey = event.data.selfPubkey
        ? String(event.data.selfPubkey)
            .trim()
            .toLowerCase()
            .replace(/^ed25519:/, "")
        : null;
      if (previousPubkey !== selfPubkey) pendingBlobRepairs.clear();
    }
    if (isSyncing) {
      pendingImmediate = true;
      post("status", { status: "syncing", round, queued: true });
      log("Manual sync queued; it starts when the current round finishes");
    } else {
      void runSyncCycle(forceAll);
    }
  } else if (type === "pause") {
    autoSync = false;
    pendingImmediate = false;
    if (timer) clearTimeout(timer);
    timer = null;
    post("status", { status: "paused" });
    log("Auto-sync paused by user");
  } else if (type === "resume") {
    autoSync = true;
    log("Auto-sync resumed");
    scheduleNext();
  } else if (type === "visibility") {
    isHidden = Boolean(nextHidden);
    if (!autoSync || isSyncing) return;
    if (isHidden) {
      // Re-arm on the long cadence instead of letting a 10–30s timer fire.
      scheduleNext();
    } else if (!timer) {
      scheduleNext();
    }
  } else if (type === "stop") {
    if (timer) clearTimeout(timer);
    timer = null;
    autoSync = false;
    pendingImmediate = false;
    post("status", { status: "idle" });
  } else if (type === "reset") {
    if (timer) clearTimeout(timer);
    timer = null;
    pendingImmediate = false;
    // Forget the identity too: an in-flight round captured the old pubkey
    // and must not keep repairing it after an account switch. (A single
    // already-posted repair may still land; the generation bump in
    // repairEngine.reset() stops everything after it.)
    selfPubkey = null;
    round = 0;
    lastRoundDirty = false;
    lastConsistencyPct = 100;
    nextRepairAt = null;
    totalEventsSynced = 0;
    totalBlobsSynced = 0;
    totalBlobsSkippedQuota = 0;
    totalBlobsResumed = 0;
    storageLimitsCache.clear();
    repairMetrics = {
      inventoryPages: 0,
      rangesCompleted: 0,
      rangesWithGaps: 0,
      incompleteRelays: 0,
      missingEvents: 0,
      repairsQueued: 0,
      repairsAttempted: 0,
      eventsSynced: 0,
      duplicatesConfirmed: 0,
      repairsDeferred: 0,
      permanentFailures: 0,
      pendingRepairs: 0,
      nextRetryAt: null,
      consistencyPct: 100,
      blobsSynced: 0,
      blobsSkippedQuota: 0,
      blobsResumed: 0,
      batteryBackoffs: 0,
    };
    repairEngine.reset();
    pendingBlobRepairs.clear();
    repairEngine.configure(relays, selfPubkey);
    post("status", { status: "idle" });
  }
};
