import { RETENTION_DAYS } from "../../config/retention.js";

const PAGE_LIMIT = 100;
const REQUEST_TIMEOUT_MS = 5000;
const MAX_AUDIT_PAGES_PER_CYCLE = 2;
const MAX_REPAIRS_PER_CYCLE = 25;
const AUDIT_DAY_SEC = 86400;
const HOT_WINDOW_SEC = 2 * AUDIT_DAY_SEC;
const API_MAX_EVENT_TTL_SEC = 400 * AUDIT_DAY_SEC;
const APP_REPAIR_HORIZON_SEC = RETENTION_DAYS * AUDIT_DAY_SEC;
const MAX_RETRY_DELAY_MS = 60 * 60 * 1000;
const PAGE_ETAG_CACHE_LIMIT = 32;
const PAGE_ETAG_CACHE_BYTES_LIMIT = 4 * 1024 * 1024;
const DEFERRED_AUDIT_LIMIT = 64;
// Hard bounds for the long-lived worker's in-memory state. The worker runs
// for the tab's lifetime; without caps these Maps grow with every distinct
// event/blob ever seen and are never fully reclaimed.
const INVENTORY_INDEX_MAX = 100_000;
const REPAIR_QUEUE_MAX = 10_000;
const REPAIR_MAX_ATTEMPTS = 50;
const TERMINAL_FAILURE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
const HEX64_RE = /^[0-9a-f]{64}$/i;
const EVENT_BASE_WEIGHT = 1;
const EVENT_BLOB_WEIGHT = 10;
const PERMANENT_CODES = new Set([
  "bad_json",
  "bad_sig",
  "bad_collection",
  "bad_label",
  "bad_blobs",
  "bad_owner",
  "ttl_range",
  "too_large",
]);

function normalizeKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^ed25519:/, "");
}

function normalizeRelay(value) {
  return String(value || "")
    .trim()
    .replace(/\/+$/, "");
}

function uniqueRelays(relays) {
  return [...new Set((Array.isArray(relays) ? relays : []).map(normalizeRelay).filter(Boolean))];
}

function makeScopes(pubkeyHex) {
  const pubkey = normalizeKey(pubkeyHex);
  return [
    { name: "authored", filter: { owner: `ed25519:${pubkey}` } },
    { name: "addressed", filter: { labels: [pubkey] } },
  ];
}

function isRelevantEvent(event, pubkeyHex, nowSec) {
  if (!event?.id || !HEX64_RE.test(String(event.id))) return false;
  if (event.expires_at != null && Number(event.expires_at) <= nowSec) return false;
  if (
    event.collection === "gupt/calls/signal" &&
    Number(event.created_at) > 0 &&
    nowSec - Number(event.created_at) > 300
  ) {
    return false;
  }

  const self = normalizeKey(pubkeyHex);
  if (!self) return false;

  // Rabta only persists the canonical envelope (src/canon.rs): owner, labels,
  // data, blobs and the timestamps. Unknown fields never survive a round trip,
  // so identity can only live in `owner` (authored) or `labels` (addressed).
  if (normalizeKey(event.owner) === self) return true;
  if (Array.isArray(event.labels) && event.labels.some((label) => normalizeKey(label) === self)) {
    return true;
  }

  return false;
}

function blobHashesOf(event) {
  const hashes = new Set();
  const addHash = (value) => {
    const hash = String(value || "")
      .trim()
      .toLowerCase();
    if (HEX64_RE.test(hash)) hashes.add(hash);
  };
  for (const hash of Array.isArray(event?.blobs) ? event.blobs : []) addHash(hash);
  for (const hash of Array.isArray(event?.data?.blobs) ? event.data.blobs : []) addHash(hash);
  const media = event?.data?.media;
  for (const item of Array.isArray(media) ? media : media ? [media] : []) {
    for (const hash of Array.isArray(item?.parts) ? item.parts : []) addHash(hash);
    addHash(item?.hash || item?.sha256 || item?.cid);
  }
  for (const file of Array.isArray(event?.data?.files) ? event.data.files : []) {
    addHash(file?.hash || file?.sha256 || file);
  }
  return [...hashes];
}

function parseRetryAfterMs(value, nowMs = Date.now()) {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS);
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? Math.min(Math.max(0, timestamp - nowMs), MAX_RETRY_DELAY_MS)
    : 0;
}

function retryDelayMs(attempts, retryAfterMs = 0) {
  const exponential = Math.min(MAX_RETRY_DELAY_MS, 2000 * 2 ** Math.min(attempts, 10));
  const jitter = Math.floor(Math.random() * Math.min(1000, exponential / 4));
  return Math.max(retryAfterMs, exponential + jitter);
}

function repairKey(eventId, relay) {
  return `${String(eventId).toLowerCase()}\u0000${normalizeRelay(relay)}`;
}

function errorText(error) {
  return error?.message || String(error);
}

function emptyCycleStats() {
  return {
    inventoryPages: 0,
    rangesCompleted: 0,
    rangesWithGaps: 0,
    incompleteRelays: 0,
    missingEvents: 0,
    repairsQueued: 0,
    repairsAttempted: 0,
    budgetUsed: 0,
    eventsSynced: 0,
    duplicatesConfirmed: 0,
    repairsDeferred: 0,
    permanentFailures: 0,
    pendingRepairs: 0,
    dueRepairs: 0,
    nextRetryAt: null,
    consistencyPct: 100,
    hasCompletedAudit: false,
    auditInProgress: false,
    singleRelay: false,
    // Telemetry derived from the audited event-ID inventory. It is the only
    // distinct count: per-relay count queries overlap and max-over-relays is
    // just a lower bound.
    distinctEvents: 0,
    outboundEvents: 0,
    inboundEvents: 0,
    inventoryPct: 0,
    relayCounts: {},
    blobsSkippedQuota: 0,
    blobsResumed: 0,
    batteryBackoffs: 0,
  };
}

function eventRepairWeight(metadata) {
  return metadata?.blobHashes?.length ? EVENT_BLOB_WEIGHT : EVENT_BASE_WEIGHT;
}

/**
 * Client-side, sequential anti-entropy repair for the app's own Rabta events.
 * The worker uses public event-list and event-publish routes only.
 */
export class RabtaClientRepair {
  constructor({
    fetchImpl = (...args) => globalThis.fetch(...args),
    pagesPerScanPerCycle = MAX_AUDIT_PAGES_PER_CYCLE,
    repairsPerCycle = MAX_REPAIRS_PER_CYCLE,
    timeoutMs = REQUEST_TIMEOUT_MS,
    onLog = () => {},
    onEventPresent = () => {},
  } = {}) {
    this.fetchImpl = fetchImpl;
    this.pagesPerScanPerCycle = Math.max(1, Number(pagesPerScanPerCycle) || 1);
    this.repairsPerCycle = Math.max(1, Number(repairsPerCycle) || 1);
    this.timeoutMs = Math.max(1000, Number(timeoutMs) || REQUEST_TIMEOUT_MS);
    this.onLog = onLog;
    this.onEventPresent = onEventPresent;

    this.relays = [];
    this.pubkeyHex = null;
    this.onlineSignature = "";
    this.pageCache = new Map();
    this.pageCacheBytes = 0;
    this.repairQueue = new Map();
    this.terminalFailures = new Map();
    this.deferredAudits = new Map();
    // Every ID the audit has seen, with where it lives. The union across
    // audited ranges is the only honest "distinct events" figure: per-relay
    // counts overlap (an event labelled with its own author matches both the
    // owner and labels scopes) and max-over-relays is just a lower bound.
    this.inventoryIndex = new Map();
    this.hotAudit = null;
    this.historyAudit = null;
    this.historyBucket = 0;
    this.historyBucketsDone = 0;
    this.lastConsistencyPct = 100;
    this.hasCompletedAudit = false;
    this.eventHorizonSec = API_MAX_EVENT_TTL_SEC;
    this.generation = 0;
  }

  configure(relays, pubkeyHex) {
    const nextRelays = uniqueRelays(relays);
    const nextPubkey = normalizeKey(pubkeyHex);
    const relaysChanged =
      nextRelays.length !== this.relays.length ||
      nextRelays.some((relay, index) => relay !== this.relays[index]);
    const identityChanged = nextPubkey !== this.pubkeyHex;

    if (identityChanged) {
      this.generation++;
      this.repairQueue.clear();
      this.terminalFailures.clear();
      this.deferredAudits.clear();
      this.pageCache.clear();
      this.pageCacheBytes = 0;
      this.inventoryIndex.clear();
      this.historyBucket = 0;
      this.historyBucketsDone = 0;
      this.hasCompletedAudit = false;
    } else if (relaysChanged) {
      this.generation++;
      const keep = new Set(nextRelays);
      for (const [key, task] of this.repairQueue) {
        if (!keep.has(task.relay)) this.repairQueue.delete(key);
      }
      for (const key of this.terminalFailures.keys()) {
        const relay = key.slice(key.indexOf("\u0000") + 1);
        if (!keep.has(relay)) this.terminalFailures.delete(key);
      }
      // A removed relay is no longer part of the audited universe; keep the
      // IDs it used to hold, but stop counting it as a copy.
      for (const entry of this.inventoryIndex.values()) {
        for (const relay of entry.relays) {
          if (!keep.has(relay)) entry.relays.delete(relay);
        }
      }
      this.pageCache.clear();
      this.pageCacheBytes = 0;
      this.historyBucket = 0;
      this.historyBucketsDone = 0;
      this.hasCompletedAudit = false;
    }

    this.relays = nextRelays;
    this.pubkeyHex = nextPubkey;
    if (relaysChanged || identityChanged) {
      this.hotAudit = null;
      this.historyAudit = null;
      this.onlineSignature = "";
      this.hasCompletedAudit = false;
      this.lastConsistencyPct = 100;
    }
  }

  createAudit(kind, nowSec, onlineRelays, rangeOverride = null) {
    const horizonStart = Math.max(0, nowSec - this.eventHorizonSec);
    const hotStart = Math.max(horizonStart, nowSec - HOT_WINDOW_SEC);
    let startSec;
    let endSec;

    if (rangeOverride) {
      startSec = rangeOverride.startSec;
      endSec = rangeOverride.endSec;
    } else if (kind === "recent") {
      startSec = hotStart;
      endSec = nowSec + 60;
    } else {
      const bucketCount = Math.max(
        1,
        Math.ceil((this.eventHorizonSec - HOT_WINDOW_SEC) / AUDIT_DAY_SEC),
      );
      this.historyBucket %= bucketCount;
      endSec = hotStart - this.historyBucket * AUDIT_DAY_SEC;
      startSec = Math.max(horizonStart, endSec - AUDIT_DAY_SEC);
    }

    return {
      kind,
      deferredKey: rangeOverride?.key || null,
      generation: this.generation,
      pubkeyHex: this.pubkeyHex,
      startSec,
      endSec,
      relays: [...onlineRelays],
      scopes: makeScopes(this.pubkeyHex),
      relayIndex: 0,
      scopeIndex: 0,
      cursor: null,
      seenCursors: new Set(),
      currentEvents: new Map(),
      inventories: new Map(),
      failedRelays: new Set(),
    };
  }

  auditUrl(relay, audit, scope, cursor) {
    const url = new URL(`${normalizeRelay(relay)}/api/v1/events`);
    url.searchParams.set("since", String(Math.floor(audit.startSec)));
    url.searchParams.set("until", String(Math.floor(audit.endSec)));
    url.searchParams.set("limit", String(PAGE_LIMIT));
    if (scope.filter.owner) url.searchParams.set("owner", scope.filter.owner);
    if (scope.filter.labels?.length) {
      url.searchParams.set("labels", [...new Set(scope.filter.labels)].join(","));
    }
    if (cursor) url.searchParams.set("cursor", cursor);
    return url.toString();
  }

  rememberPage(url, etag, events, nextCursor) {
    if (!etag) return;
    const bytes = JSON.stringify(events).length;
    if (bytes > PAGE_ETAG_CACHE_BYTES_LIMIT) return;
    const existing = this.pageCache.get(url);
    if (existing) {
      this.pageCacheBytes -= existing.bytes;
      this.pageCache.delete(url);
    }
    while (
      this.pageCache.size >= PAGE_ETAG_CACHE_LIMIT ||
      this.pageCacheBytes + bytes > PAGE_ETAG_CACHE_BYTES_LIMIT
    ) {
      const oldest = this.pageCache.keys().next().value;
      if (oldest === undefined) break;
      this.pageCacheBytes -= this.pageCache.get(oldest)?.bytes || 0;
      this.pageCache.delete(oldest);
    }
    this.pageCache.set(url, { etag, events, nextCursor, bytes });
    this.pageCacheBytes += bytes;
  }

  async fetchAuditPage(relay, audit, scope) {
    const url = this.auditUrl(relay, audit, scope, audit.cursor);
    const cached = this.pageCache.get(url);
    const headers = cached?.etag ? { "If-None-Match": cached.etag } : undefined;
    let response = await this.fetchImpl(url, {
      headers,
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (response.status === 304 && cached) {
      return { events: cached.events, nextCursor: cached.nextCursor, notModified: true };
    }
    if (response.status === 304) {
      response = await this.fetchImpl(url, { signal: AbortSignal.timeout(this.timeoutMs) });
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const error = new Error(
        body?.error || `HTTP ${response.status} while listing events from ${relay}`,
      );
      error.status = response.status;
      error.code = body?.code || null;
      throw error;
    }

    const body = await response.json();
    if (!Array.isArray(body?.events)) {
      throw new Error(`Invalid event-list response from ${relay}`);
    }
    const nextCursor = body.next_cursor || null;
    if (nextCursor !== null && typeof nextCursor !== "string") {
      throw new Error(`Invalid pagination cursor from ${relay}`);
    }
    this.rememberPage(url, response.headers.get("ETag"), body.events, nextCursor);
    return { events: body.events, nextCursor, notModified: false };
  }

  resetCurrentRelay(audit) {
    audit.scopeIndex = 0;
    audit.cursor = null;
    audit.seenCursors.clear();
    audit.currentEvents = new Map();
  }

  async advanceAudit(audit, stats, nowSec, nowMs) {
    let pagesLeft = this.pagesPerScanPerCycle;

    while (pagesLeft > 0 && audit.relayIndex < audit.relays.length) {
      const relay = audit.relays[audit.relayIndex];
      const scope = audit.scopes[audit.scopeIndex];
      const cursorKey = audit.cursor || "";
      if (audit.seenCursors.has(cursorKey)) {
        this.failRelayAudit(audit, relay, new Error("Repeated cursor; stopping this relay audit"));
        continue;
      }
      audit.seenCursors.add(cursorKey);

      try {
        const page = await this.fetchAuditPage(relay, audit, scope);
        if (audit.generation !== this.generation) return true;
        stats.inventoryPages++;
        pagesLeft--;
        for (const event of page.events) {
          if (!isRelevantEvent(event, audit.pubkeyHex, nowSec)) continue;
          const id = String(event.id).toLowerCase();
          audit.currentEvents.set(id, {
            id,
            expiresAt: Number(event.expires_at) || 0,
            blobHashes: blobHashesOf(event),
            outbound: normalizeKey(event.owner) === audit.pubkeyHex,
          });
        }

        if (page.nextCursor) {
          if (page.nextCursor === audit.cursor || audit.seenCursors.has(page.nextCursor)) {
            this.failRelayAudit(audit, relay, new Error("Pagination cursor did not advance"));
            continue;
          }
          audit.cursor = page.nextCursor;
          continue;
        }

        audit.scopeIndex++;
        audit.cursor = null;
        audit.seenCursors.clear();
        if (audit.scopeIndex < audit.scopes.length) continue;

        audit.inventories.set(relay, audit.currentEvents);
        audit.relayIndex++;
        this.resetCurrentRelay(audit);
      } catch (error) {
        this.failRelayAudit(audit, relay, error);
      }
    }

    if (audit.relayIndex < audit.relays.length) return false;
    this.completeAudit(audit, stats, nowSec, nowMs);
    return true;
  }

  failRelayAudit(audit, relay, error) {
    audit.failedRelays.add(relay);
    audit.inventories.delete(relay);
    this.onLog(
      `Incomplete ${audit.kind} inventory for ${relay}: ${errorText(error)}; continuing with other relays`,
      "warn",
    );
    audit.relayIndex++;
    this.resetCurrentRelay(audit);
  }

  completeAudit(audit, stats, nowSec, nowMs) {
    if (audit.generation !== this.generation) return;
    const successfulRelays = audit.relays.filter((relay) => audit.inventories.has(relay));
    const records = new Map();

    for (const relay of successfulRelays) {
      const inventory = audit.inventories.get(relay);
      for (const [id, event] of inventory) {
        let record = records.get(id);
        if (!record) {
          record = { metadata: event, sources: new Map() };
          records.set(id, record);
        }
        record.sources.set(relay, event);
      }
    }

    let commonEvents = 0;
    let auditMissing = 0;
    for (const [id, record] of records) {
      const sources = [...record.sources.keys()];
      for (const target of successfulRelays) {
        const key = repairKey(id, target);
        if (record.sources.has(target)) {
          this.repairQueue.delete(key);
          this.terminalFailures.delete(key);
          this.onEventPresent(record.metadata, target, sources);
          continue;
        }

        stats.missingEvents++;
        auditMissing++;
        const terminal = this.terminalFailures.get(key);
        if (terminal && terminal.retryAt > nowMs) continue;
        this.terminalFailures.delete(key);
        if (!record.sources.size || record.metadata.expiresAt <= nowSec) continue;

        const existing = this.repairQueue.get(key);
        if (existing) {
          existing.metadata = record.metadata;
          existing.sources = sources;
        } else {
          if (this.repairQueue.size >= REPAIR_QUEUE_MAX) {
            // Evict the task furthest from due so the queue stays bounded;
            // the evicted copy is re-queued by a later audit if still missing.
            let victimKey = null;
            let victimNextAt = -Infinity;
            for (const [candidateKey, candidate] of this.repairQueue) {
              const nextAt = Number(candidate.nextAt) || 0;
              if (nextAt > victimNextAt) {
                victimNextAt = nextAt;
                victimKey = candidateKey;
              }
            }
            if (victimKey) this.repairQueue.delete(victimKey);
          }
          this.repairQueue.set(key, {
            id,
            metadata: record.metadata,
            relay: target,
            sources,
            generation: audit.generation,
            attempts: 0,
            nextAt: 0,
          });
          stats.repairsQueued++;
        }
      }
      if (successfulRelays.length && sources.length === successfulRelays.length) {
        commonEvents++;
      }
    }

    if (audit.failedRelays.size === 0 && successfulRelays.length >= 2) {
      stats.rangesCompleted++;
    }
    if (auditMissing) stats.rangesWithGaps++;
    const total = records.size;
    this.rememberInventory(records, successfulRelays, nowSec);
    if (audit.failedRelays.size === 0) {
      this.hasCompletedAudit = true;
      // A single relay cannot confirm a copy, so there is no match percentage
      // to report; keep the last figure from a real comparison instead.
      if (successfulRelays.length >= 2) {
        this.lastConsistencyPct = total === 0 ? 100 : Math.round((commonEvents / total) * 100);
      }
    }
    stats.consistencyPct = this.lastConsistencyPct;
    stats.incompleteRelays += audit.failedRelays.size;
    this.onLog(
      `${audit.kind} ID audit [${audit.startSec}, ${audit.endSec}) complete: ${records.size} unique events, ${auditMissing} missing relay copies`,
      auditMissing ? "warn" : "info",
    );
  }

  /**
   * Fold one completed range into the cross-range ID index. An event belongs to
   * exactly one range, so a relay that was audited for this range and lacks the
   * event genuinely lacks it and is dropped from the copy set.
   */
  rememberInventory(records, successfulRelays, nowSec = 0) {
    if (!successfulRelays.length) return;
    for (const [id, record] of records) {
      let entry = this.inventoryIndex.get(id);
      if (!entry) {
        entry = {
          expiresAt: 0,
          outbound: Boolean(record.metadata.outbound),
          relays: new Set(),
          firstSeenSec: Number(nowSec) || 0,
        };
        this.inventoryIndex.set(id, entry);
      }
      entry.expiresAt = Math.max(entry.expiresAt, Number(record.metadata.expiresAt) || 0);
      for (const relay of successfulRelays) {
        if (record.sources.has(relay)) entry.relays.add(relay);
        else entry.relays.delete(relay);
      }
    }
    // Telemetry only — never repair decisions — so dropping the oldest
    // entries past the cap costs count accuracy, not data.
    while (this.inventoryIndex.size > INVENTORY_INDEX_MAX) {
      const oldest = this.inventoryIndex.keys().next().value;
      if (oldest === undefined) break;
      this.inventoryIndex.delete(oldest);
    }
  }

  /** Distinct-event telemetry, counted once per ID and once per relay copy. */
  inventoryTelemetry(nowSec) {
    const relayCounts = {};
    let distinctEvents = 0;
    let outboundEvents = 0;
    let inboundEvents = 0;
    const horizonStartSec = Math.max(0, nowSec - this.eventHorizonSec);
    for (const [id, entry] of this.inventoryIndex) {
      if (entry.expiresAt && entry.expiresAt <= nowSec) {
        this.inventoryIndex.delete(id);
        continue;
      }
      // Entries with no envelope expiry never time-expire above; prune them
      // once they fall outside the audit horizon entirely.
      if (!entry.expiresAt && entry.firstSeenSec > 0 && entry.firstSeenSec <= horizonStartSec) {
        this.inventoryIndex.delete(id);
        continue;
      }
      if (!entry.relays.size) {
        this.inventoryIndex.delete(id);
        continue;
      }
      distinctEvents++;
      if (entry.outbound) outboundEvents++;
      else inboundEvents++;
      for (const relay of entry.relays) {
        const counts = relayCounts[relay] || { total: 0, outbound: 0, inbound: 0 };
        counts.total++;
        if (entry.outbound) counts.outbound++;
        else counts.inbound++;
        relayCounts[relay] = counts;
      }
    }
    const bucketCount = Math.max(
      1,
      Math.ceil((this.eventHorizonSec - HOT_WINDOW_SEC) / AUDIT_DAY_SEC),
    );
    return {
      distinctEvents,
      outboundEvents,
      inboundEvents,
      inventoryPct: Math.min(100, Math.round((this.historyBucketsDone / bucketCount) * 100)),
      relayCounts,
    };
  }

  attachTelemetry(stats, nowSec) {
    Object.assign(stats, this.inventoryTelemetry(nowSec));
    return stats;
  }

  async postRepair(task, nowMs, stats) {
    if (Number(task.metadata.expiresAt) <= Math.floor(nowMs / 1000)) {
      this.repairQueue.delete(repairKey(task.id, task.relay));
      return;
    }

    stats.repairsAttempted++;
    let event = null;
    for (const source of task.sources) {
      try {
        const response = await this.fetchImpl(
          `${normalizeRelay(source)}/api/v1/events/${encodeURIComponent(task.id)}`,
          { signal: AbortSignal.timeout(this.timeoutMs) },
        );
        if (response.status === 404) continue;
        if (!response.ok) continue;
        const candidate = await response.json();
        if (
          String(candidate?.id || "").toLowerCase() === task.id &&
          isRelevantEvent(candidate, this.pubkeyHex, Math.floor(nowMs / 1000))
        ) {
          event = candidate;
          break;
        }
      } catch {
        // Try the next current source; one unavailable source must not block repair.
      }
    }
    if (!event) {
      this.deferRepair(task, nowMs, "No scanned relay can currently serve the event", 0, stats);
      return;
    }

    let response;
    try {
      response = await this.fetchImpl(`${task.relay}/api/v1/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      this.deferRepair(task, nowMs, errorText(error), 0, stats);
      return;
    }

    const body = await response.json().catch(() => ({}));
    const returnedId = String(body?.id || "").toLowerCase();
    if (
      (response.status === 201 && body?.status === "stored") ||
      (response.status === 200 && body?.status === "duplicate")
    ) {
      if (returnedId && returnedId !== task.id) {
        this.deferRepair(task, nowMs, "Relay acknowledged a different event ID", 0, stats);
        return;
      }
      this.repairQueue.delete(repairKey(task.id, task.relay));
      if (response.status === 201) {
        stats.eventsSynced++;
        this.onLog(`Repaired event ${task.id.slice(0, 10)} -> ${task.relay}`);
      } else {
        stats.duplicatesConfirmed++;
        this.onLog(`Event ${task.id.slice(0, 10)} already present on ${task.relay}`);
      }
      this.onEventPresent(task.metadata, task.relay, task.sources);
      return;
    }

    const code = String(body?.code || "");
    const message = body?.error || `HTTP ${response.status}`;
    if (
      PERMANENT_CODES.has(code) ||
      response.status === 400 ||
      response.status === 401 ||
      response.status === 403 ||
      response.status === 404 ||
      response.status === 413
    ) {
      const key = repairKey(task.id, task.relay);
      this.repairQueue.delete(key);
      this.terminalFailures.set(key, {
        error: message,
        code,
        retryAt: nowMs + 24 * 60 * 60 * 1000,
      });
      stats.permanentFailures++;
      this.onLog(
        `Cannot repair event ${task.id.slice(0, 10)} -> ${task.relay}: ${code || message}; quarantined for 24h`,
        "error",
      );
      return;
    }

    this.deferRepair(
      task,
      nowMs,
      `${code ? `${code}: ` : ""}${message}`,
      parseRetryAfterMs(response.headers.get("Retry-After"), nowMs),
      stats,
    );
  }

  deferRepair(task, nowMs, message, retryAfterMs, stats) {
    task.attempts++;
    if (task.attempts > REPAIR_MAX_ATTEMPTS) {
      // Retire to the same 24h quarantine as permanent failures instead of
      // retrying (and retaining) forever. The next completed audit of the
      // range re-queues the copy if it is still missing.
      const key = repairKey(task.id, task.relay);
      this.repairQueue.delete(key);
      this.terminalFailures.set(key, {
        error: message,
        code: "max_attempts",
        retryAt: nowMs + 24 * 60 * 60 * 1000,
      });
      stats.permanentFailures++;
      this.onLog(
        `Cannot repair event ${task.id.slice(0, 10)} -> ${task.relay} after ${task.attempts} attempts: ${message}; quarantined for 24h`,
        "error",
      );
      return;
    }
    task.nextAt = nowMs + retryDelayMs(task.attempts, retryAfterMs);
    stats.repairsDeferred++;
    this.onLog(
      `Deferred event ${task.id.slice(0, 10)} -> ${task.relay} until ${new Date(task.nextAt).toISOString()}: ${message}`,
      "warn",
    );
  }

  async processRepairs(onlineRelays, nowMs, stats) {
    const online = new Set(onlineRelays);
    const nowSec = Math.floor(nowMs / 1000);
    for (const [key, task] of this.repairQueue) {
      if (Number(task.metadata.expiresAt) <= nowSec) this.repairQueue.delete(key);
    }

    let budgetUsed = 0;
    for (const task of this.repairQueue.values()) {
      if (!online.has(task.relay) || task.nextAt > nowMs) continue;
      if (task.generation !== this.generation) {
        this.repairQueue.delete(repairKey(task.id, task.relay));
        continue;
      }
      const weight = eventRepairWeight(task.metadata);
      if (budgetUsed + weight > this.repairsPerCycle) continue;
      budgetUsed += weight;
      await this.postRepair(task, nowMs, stats);
    }
    stats.budgetUsed = budgetUsed;
    stats.pendingRepairs = this.repairQueue.size;
    let nextRetryAt = Infinity;
    for (const task of this.repairQueue.values()) {
      if (!online.has(task.relay)) continue;
      nextRetryAt = Math.min(nextRetryAt, task.nextAt);
      if (task.nextAt <= nowMs) stats.dueRepairs++;
    }
    // A deferred audit is only consumed by the >=2-relay history branch in
    // runCycle. Folding a due entry in while fewer than 2 relays are online
    // pins nextRetryAt in the past forever, collapsing the worker cadence
    // to its floor with rounds that can never make progress.
    if (online.size >= 2) {
      for (const audit of this.deferredAudits.values()) {
        nextRetryAt = Math.min(nextRetryAt, audit.nextAt);
      }
    }
    for (const [key, failure] of this.terminalFailures) {
      // Entries quarantined long past their retry time are dropped: the
      // next completed audit re-queues the copy if it is still missing.
      // Without this sweep the map only grows for the worker's lifetime.
      if (failure.retryAt <= nowMs - TERMINAL_FAILURE_GRACE_MS) {
        this.terminalFailures.delete(key);
        continue;
      }
      const relay = key.slice(key.indexOf("\u0000") + 1);
      if (online.has(relay)) nextRetryAt = Math.min(nextRetryAt, failure.retryAt);
    }
    stats.nextRetryAt = Number.isFinite(nextRetryAt) ? nextRetryAt : null;
  }

  async runCycle({
    relays,
    pubkeyHex,
    onlineRelays,
    nowSec = Math.floor(Date.now() / 1000),
    maxEventTtlSec = API_MAX_EVENT_TTL_SEC,
  }) {
    this.configure(relays, pubkeyHex);
    const nowMs = nowSec * 1000;
    const nextHorizon = Math.max(
      APP_REPAIR_HORIZON_SEC,
      Math.min(API_MAX_EVENT_TTL_SEC, Number(maxEventTtlSec) || API_MAX_EVENT_TTL_SEC),
    );
    if (nextHorizon !== this.eventHorizonSec) {
      this.eventHorizonSec = nextHorizon;
      this.historyBucket = 0;
      this.historyAudit = null;
    }
    const online = uniqueRelays(onlineRelays).filter((relay) => this.relays.includes(relay));
    const onlineSignature = online.join("\n");
    if (onlineSignature !== this.onlineSignature) {
      // A relay joining or dropping changes the audit universe for the ranges
      // still in flight, but not how far the historical rotation has walked.
      // Rewinding the bucket here starved the sweep in any mesh where a relay
      // occasionally misses a probe.
      this.hotAudit = null;
      this.historyAudit = null;
      this.onlineSignature = onlineSignature;
    }

    const stats = emptyCycleStats();
    stats.singleRelay = online.length === 1;
    if (!this.pubkeyHex || online.length === 0) {
      await this.processRepairs(online, nowMs, stats);
      stats.hasCompletedAudit = this.hasCompletedAudit;
      stats.auditInProgress = Boolean(this.hotAudit || this.historyAudit);
      return this.attachTelemetry(stats, nowSec);
    }

    if (!this.hotAudit) this.hotAudit = this.createAudit("recent", nowSec, online);

    const activeHotAudit = this.hotAudit;
    if (activeHotAudit && (await this.advanceAudit(activeHotAudit, stats, nowSec, nowMs))) {
      this.hotAudit = null;
      if (activeHotAudit.failedRelays.size) this.deferAudit(activeHotAudit, nowMs);
    }

    // The historical rotation only makes sense with something to compare: a
    // range visited while a relay is down would be recorded as covered without
    // that relay's events, so it would never be revisited. A lone relay still
    // gets its hot-window inventory for telemetry.
    if (online.length >= 2) {
      if (!this.historyAudit) {
        let dueAudit = null;
        for (const [key, audit] of this.deferredAudits) {
          if (audit.nextAt <= nowMs) {
            dueAudit = { key, ...audit };
            break;
          }
        }
        this.historyAudit = dueAudit
          ? this.createAudit(dueAudit.kind, nowSec, online, {
              key: dueAudit.key,
              startSec: dueAudit.startSec,
              endSec: dueAudit.endSec,
            })
          : this.createAudit("historical", nowSec, online);
      }

      const activeHistoryAudit = this.historyAudit;
      if (
        activeHistoryAudit &&
        (await this.advanceAudit(activeHistoryAudit, stats, nowSec, nowMs))
      ) {
        this.historyAudit = null;
        if (activeHistoryAudit.deferredKey) {
          if (activeHistoryAudit.failedRelays.size) {
            this.deferAudit(activeHistoryAudit, nowMs);
          } else {
            this.deferredAudits.delete(activeHistoryAudit.deferredKey);
          }
        } else {
          if (activeHistoryAudit.failedRelays.size) {
            this.deferAudit(activeHistoryAudit, nowMs);
          } else {
            this.historyBucketsDone++;
          }
          this.historyBucket++;
        }
      }
    }

    await this.processRepairs(online, nowMs, stats);
    stats.pendingRepairs = this.repairQueue.size;
    stats.consistencyPct = this.lastConsistencyPct;
    stats.hasCompletedAudit = this.hasCompletedAudit;
    stats.auditInProgress = Boolean(this.hotAudit || this.historyAudit);
    return this.attachTelemetry(stats, nowSec);
  }

  deferAudit(audit, nowMs) {
    const key = `${audit.kind}:${audit.startSec}:${audit.endSec}`;
    const previous = this.deferredAudits.get(key);
    if (!previous && this.deferredAudits.size >= DEFERRED_AUDIT_LIMIT) {
      this.deferredAudits.delete(this.deferredAudits.keys().next().value);
    }
    const attempts = (previous?.attempts || 0) + 1;
    const delayMs = Math.min(60 * 60 * 1000, 30_000 * 2 ** Math.min(attempts, 7));
    this.deferredAudits.set(key, {
      kind: audit.kind,
      startSec: audit.startSec,
      endSec: audit.endSec,
      attempts,
      nextAt: nowMs + delayMs,
    });
  }

  reset() {
    this.pageCache.clear();
    this.pageCacheBytes = 0;
    this.repairQueue.clear();
    this.terminalFailures.clear();
    this.deferredAudits.clear();
    this.inventoryIndex.clear();
    this.hotAudit = null;
    this.historyAudit = null;
    this.historyBucket = 0;
    this.historyBucketsDone = 0;
    this.onlineSignature = "";
    this.lastConsistencyPct = 100;
    this.hasCompletedAudit = false;
    this.eventHorizonSec = API_MAX_EVENT_TTL_SEC;
    this.generation++;
  }
}

export const RABTA_CLIENT_REPAIR_LIMITS = Object.freeze({
  pageLimit: PAGE_LIMIT,
  pagesPerScanPerCycle: MAX_AUDIT_PAGES_PER_CYCLE,
  repairsPerCycle: MAX_REPAIRS_PER_CYCLE,
  inventoryIndexMax: INVENTORY_INDEX_MAX,
  repairQueueMax: REPAIR_QUEUE_MAX,
  repairMaxAttempts: REPAIR_MAX_ATTEMPTS,
  terminalFailureGraceMs: TERMINAL_FAILURE_GRACE_MS,
  eventBaseWeight: EVENT_BASE_WEIGHT,
  eventBlobWeight: EVENT_BLOB_WEIGHT,
  hotWindowSec: HOT_WINDOW_SEC,
  maxEventTtlSec: API_MAX_EVENT_TTL_SEC,
});
