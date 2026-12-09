import { RETENTION_DAYS } from "../../config/retention.js";
import { RELAY_ATTEMPT_BASE_MS, capRelayTimeoutMs } from "../relay/timeouts.js";
import { dedupeRelays } from "../relay/selection.js";
import { ENGINE_MEGA_COLLECTION_GLOB, ENGINE_PULL_PAGE } from "./constants.js";
import { relayRequest } from "./transport.js";

function buildRabtaQuery(body, { limit = null, cursor = null } = {}) {
  const q = new URLSearchParams();
  if (body?.collection) q.set("collection", String(body.collection));
  else if (body?.collection_glob) q.set("collection_glob", String(body.collection_glob));

  if (Array.isArray(body?.labels) && body.labels.length) {
    const labels = [...new Set(body.labels.map((l) => String(l || "").trim()))].filter(Boolean);
    if (labels.length) q.set("labels", labels.join(","));
  }
  if (body?.owner) {
    const s = String(body.owner).trim().toLowerCase();
    q.set("owner", s.startsWith("ed25519:") ? s : `ed25519:${s}`);
  }
  for (const [src, lo, hi] of [
    ["created_at", "since", "until"],
    ["expires_at", "expires_since", "expires_until"],
  ]) {
    const range = body?.[src];
    if (range && typeof range === "object") {
      if (typeof range.gte === "number") q.set(lo, String(Math.floor(range.gte)));
      if (typeof range.lt === "number") q.set(hi, String(Math.floor(range.lt)));
    }
  }
  if (limit != null) q.set("limit", String(Math.max(1, Math.min(100, Math.floor(Number(limit))))));
  if (cursor) q.set("cursor", String(cursor));
  return q;
}

// ETag cache for list pages: url -> { etag, events, nextCursor }. A 304
// answer means nothing changed since the last identical query; the cached
// page is reused instead of re-transferring it.
const pageEtagCache = new Map();
const PAGE_ETAG_CACHE_MAX = 32;

export function clearEngineCache() {
  pageEtagCache.clear();
}

function rememberPageEtag(url, etag, events, nextCursor) {
  if (pageEtagCache.size >= PAGE_ETAG_CACHE_MAX) {
    pageEtagCache.delete(pageEtagCache.keys().next().value);
  }
  pageEtagCache.set(url, { etag, events, nextCursor });
}

export async function queryCountOnce(
  relay,
  queryBody,
  { timeoutMs = RELAY_ATTEMPT_BASE_MS, signal = null, retries = 1 } = {},
) {
  const params = buildRabtaQuery(queryBody);
  const { res } = await relayRequest(`${relay}/api/v1/events/count?${params}`, {
    timeoutMs: capRelayTimeoutMs(timeoutMs),
    signal,
    retries: 1,
  });
  const json = await res.json().catch(() => null);
  return typeof json?.count === "number" ? json.count : 0;
}

async function queryPage(relay, queryBody, cursor = null, limit = ENGINE_PULL_PAGE) {
  const params = buildRabtaQuery(queryBody, { limit, cursor });
  const url = `${relay}/api/v1/events?${params}`;
  const cached = pageEtagCache.get(url);
  const { res } = await relayRequest(url, {
    headers: cached?.etag ? { "If-None-Match": cached.etag } : undefined,
    timeoutMs: RELAY_ATTEMPT_BASE_MS,
    retries: 1,
  });
  if (res.status === 304 && cached) {
    return { events: cached.events, nextCursor: cached.nextCursor, notModified: true };
  }
  const json = await res.json().catch(() => null);
  if (!json || !Array.isArray(json.events)) return { events: [], nextCursor: null };
  const etag = res.headers.get("ETag");
  if (etag) rememberPageEtag(url, etag, json.events, json.next_cursor || null);
  return { events: json.events, nextCursor: json.next_cursor || null };
}

// ─────────────────────────────────────────────────────────────────────────────
// The 2 Umbrella Ingress Channels
// ─────────────────────────────────────────────────────────────────────────────

export function getUmbrellaSpecs(pubkeyHex) {
  const self = String(pubkeyHex || "")
    .toLowerCase()
    .replace(/^ed25519:/, "");
  return [
    {
      name: "inbound",
      body: {
        labels: [self],
        collection_glob: ENGINE_MEGA_COLLECTION_GLOB,
      },
      isOwner: false,
    },
    {
      name: "outbound",
      body: {
        owner: `ed25519:${self}`,
        collection_glob: ENGINE_MEGA_COLLECTION_GLOB,
      },
      isOwner: true,
    },
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// Hot Ingress: Monotonic Watermark Stream
// ─────────────────────────────────────────────────────────────────────────────

const SKEW_GRACE_S = 180; // Overlap window absorbing network latency & clock skew (3 min)

export async function pullMonotonicStream({
  store,
  pubkeyHex,
  relays,
  log = () => {},
  maxPagesPerChannel = 3,
}) {
  const summary = {
    pulledEvents: 0,
    pulledIds: [],
    storedEvents: [],
    errors: [],
    relayOk: [],
    relayOutcomes: [],
  };
  const self = String(pubkeyHex || "")
    .toLowerCase()
    .replace(/^ed25519:/, "");
  const relayList = dedupeRelays((Array.isArray(relays) ? relays : []).filter(Boolean));
  if (!self || !relayList.length) return summary;

  const seenIds = new Set();
  const specs = getUmbrellaSpecs(self);

  // Pull every live relay concurrently: a single slow relay used to hold the
  // whole cycle behind it. Per-relay watermarks keep the streams independent; the
  // synchronous seenIds check-and-add makes the first relay to observe an
  // event its sole importer, so concurrent relays never double-store.
  const relayTasks = relayList.map(async (relay) => {
    const task = {
      relay,
      pulledEvents: 0,
      pulledIds: [],
      storedEvents: [],
      errors: [],
      relayReachable: true,
      relayStartedAt: Date.now(),
      queryLatencyTotalMs: 0,
      queryLatencySamples: 0,
    };

    for (const spec of specs) {
      const wmKey = `engine:wm:${self}:${relay}:${spec.name}`;
      try {
        const currentWatermark = (await store.getWatermark?.(wmKey)) || 0;
        const timeFilter =
          currentWatermark > 0
            ? { created_at: { gte: Math.max(0, currentWatermark - SKEW_GRACE_S) } }
            : {};

        let cursor = null;
        let pages = 0;
        let highestTs = currentWatermark;

        while (pages < maxPagesPerChannel) {
          pages++;
          const queryBody = { ...spec.body, ...timeFilter };
          const queryStartedAt = Date.now();
          const page = await queryPage(relay, queryBody, cursor, ENGINE_PULL_PAGE);
          task.queryLatencyTotalMs += Date.now() - queryStartedAt;
          task.queryLatencySamples++;

          if (!page.events.length) break;

          for (const ev of page.events) {
            if (!ev?.id) continue;
            const ts = Number(ev.created_at) || 0;
            if (ts > highestTs) highestTs = ts;

            if (seenIds.has(ev.id)) continue;
            seenIds.add(ev.id);

            // Fast IndexedDB existence check
            const have = await store.hasEventIds([ev.id]);
            if (have.has(ev.id)) continue;

            const stored = await store.putInboundEvent(ev, self);
            if (stored) {
              task.pulledEvents++;
              task.pulledIds.push(ev.id);
              task.storedEvents.push(ev);
            }
          }

          if (!page.nextCursor) break;
          cursor = page.nextCursor;
        }

        // Monotonically advance watermark
        if (highestTs > currentWatermark) {
          await store.setWatermark?.(wmKey, highestTs);
        }
      } catch (err) {
        task.relayReachable = false;
        const msg = `pull ${spec.name} from ${relay} failed: ${err?.message || err}`;
        task.errors.push(msg);
        log(msg);
        // Same node, same transport failure: the second channel would fail the
        // same way, so stop asking it this cycle. The next cycle tries again.
        break;
      }
    }

    return task;
  });

  const settled = await Promise.allSettled(relayTasks);
  for (const [index, result] of settled.entries()) {
    if (result.status !== "fulfilled") {
      const relay = relayList[index];
      const msg = `pull from ${relay} failed: ${result.reason?.message || result.reason}`;
      summary.errors.push(msg);
      log(msg);
      summary.relayOk.push([relay, false]);
      summary.relayOutcomes.push({ relay, ok: false, latencyMs: 0 });
      continue;
    }
    const task = result.value;
    summary.pulledEvents += task.pulledEvents;
    summary.pulledIds.push(...task.pulledIds);
    summary.storedEvents.push(...task.storedEvents);
    summary.errors.push(...task.errors);
    summary.relayOk.push([task.relay, task.relayReachable]);
    summary.relayOutcomes.push({
      relay: task.relay,
      ok: task.relayReachable,
      latencyMs: task.queryLatencySamples
        ? Math.round(task.queryLatencyTotalMs / task.queryLatencySamples)
        : Date.now() - task.relayStartedAt,
    });
  }

  return summary;
}

// ─────────────────────────────────────────────────────────────────────────────
// Cold Reconciler: Top-Down Binary Range Bisection
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Top-down divide-and-conquer range reconciliation against a single relay.
 * If total count in [startSec, endSec) matches local count, 1 request proves
 * the whole range is in sync! If counts disagree, bisects recursively down
 * to leaf windows (<= 50 events or <= 1 hour span) and pulls the missing page.
 */
export async function reconcileRangeBisection({
  store,
  pubkeyHex,
  relay,
  spec,
  startSec = null,
  endSec = Math.floor(Date.now() / 1000) + 60,
  log = () => {},
  maxProbes = 16,
}) {
  const self = String(pubkeyHex || "")
    .toLowerCase()
    .replace(/^ed25519:/, "");
  let probesUsed = 0;
  const pulledIds = [];
  const storedEvents = [];

  // Default to the retention window instead of 1970 to avoid probe exhaustion
  const effectiveStart =
    startSec !== null && startSec !== undefined
      ? startSec
      : Math.max(0, Math.floor(Date.now() / 1000) - RETENTION_DAYS * 86400);

  async function bisect(s, e) {
    if (probesUsed >= maxProbes || s >= e) return;

    probesUsed++;
    let relayCount;
    try {
      relayCount = await queryCountOnce(relay, {
        ...spec.body,
        created_at: { gte: s, lt: e },
      });
    } catch {
      return; // Relay unreachable or timed out
    }

    const localCount = await store.countLocalEvents({
      startSec: s,
      endSec: e,
      owner: spec.isOwner ? self : null,
      label: !spec.isOwner ? self : null,
    });

    // Range is completely in sync!
    if (relayCount === localCount) return;

    // Leaf condition: window is <= 24 hours or has <= 100 events. Fetch directly!
    const span = e - s;
    if (span <= 86400 || relayCount <= ENGINE_PULL_PAGE * 2) {
      try {
        const page = await queryPage(
          relay,
          { ...spec.body, created_at: { gte: s, lt: e } },
          null,
          ENGINE_PULL_PAGE,
        );
        for (const ev of page.events) {
          if (!ev?.id) continue;
          const have = await store.hasEventIds([ev.id]);
          if (have.has(ev.id)) continue;
          const stored = await store.putInboundEvent(ev, self);
          if (stored) {
            pulledIds.push(ev.id);
            storedEvents.push(ev);
          }
        }
      } catch (err) {
        log(`reconcile fetch leaf [${s}, ${e}] from ${relay} failed: ${err?.message || err}`);
      }
      return;
    }

    // Otherwise, bisect in half
    const mid = Math.floor((s + e) / 2);
    await bisect(s, mid);
    await bisect(mid, e);
  }

  await bisect(effectiveStart, endSec);

  // Fallback: If probes exhausted without fetching anything and relay might have un-synced events, pull latest page
  if (probesUsed >= maxProbes && !pulledIds.length) {
    try {
      const page = await queryPage(
        relay,
        { ...spec.body, created_at: { gte: effectiveStart, lt: endSec } },
        null,
        ENGINE_PULL_PAGE,
      );
      for (const ev of page.events) {
        if (!ev?.id) continue;
        const have = await store.hasEventIds([ev.id]);
        if (have.has(ev.id)) continue;
        const stored = await store.putInboundEvent(ev, self);
        if (stored) {
          pulledIds.push(ev.id);
          storedEvents.push(ev);
        }
      }
    } catch {}
  }

  return { pulledIds, storedEvents, probesUsed };
}

// ─────────────────────────────────────────────────────────────────────────────
// Egress: Atomic Outbox Push & Blob Mirroring
// ─────────────────────────────────────────────────────────────────────────────
