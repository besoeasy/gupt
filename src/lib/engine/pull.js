import { RETENTION_DAYS } from "../../config/retention.js";
import { RELAY_ATTEMPT_BASE_MS } from "../relay/timeouts.js";
import { dedupeRelays } from "../relay/selection.js";
import { stampWriter } from "../writerVersion.js";
import {
  ENGINE_MEGA_COLLECTION_GLOB,
  ENGINE_PULL_PAGE,
  ENGINE_SWEEP_INTERVAL_MS,
  ENGINE_SWEEP_PAGE,
} from "./constants.js";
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

// Wall-clock overlap for the head lane: enough to absorb network latency and
// the relay's 60s clock-skew tolerance without re-reading a fixed old window
// forever.
const HEAD_OVERLAP_S = 120;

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
    hasBacklog: false,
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
      hasBacklog: false,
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
            ? { created_at: { gte: Math.max(0, currentWatermark - HEAD_OVERLAP_S) } }
            : {};

        let cursor = null;
        let pages = 0;
        let fetchedCount = 0;
        let storedCount = 0;
        let truncated = false;

        while (pages < maxPagesPerChannel) {
          pages++;
          const queryBody = { ...spec.body, ...timeFilter };
          const queryStartedAt = Date.now();
          const page = await queryPage(relay, queryBody, cursor, ENGINE_PULL_PAGE);
          task.queryLatencyTotalMs += Date.now() - queryStartedAt;
          task.queryLatencySamples++;

          if (!page.events.length) break;
          fetchedCount += page.events.length;

          for (const ev of page.events) {
            if (!ev?.id) continue;
            if (seenIds.has(ev.id)) continue;
            seenIds.add(ev.id);

            const have = await store.hasEventIds([ev.id]);
            if (have.has(ev.id)) continue;

            const stored = await store.putInboundEvent(ev, self);
            if (stored) {
              storedCount++;
              task.pulledEvents++;
              task.pulledIds.push(ev.id);
              task.storedEvents.push(ev);
            }
          }

          if (!page.nextCursor) break;
          cursor = page.nextCursor;
          if (pages >= maxPagesPerChannel) truncated = true;
        }

        // A full head window made entirely of new events means there may be
        // more history behind the page cap; let the resumable sweep drain it.
        if (truncated && storedCount > 0 && storedCount === fetchedCount) {
          task.hasBacklog = true;
        }

        const nowSec = Math.floor(Date.now() / 1000);
        const nextWatermark = Math.max(currentWatermark, nowSec);
        if (nextWatermark > currentWatermark) {
          await store.setWatermark?.(wmKey, nextWatermark);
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
    summary.hasBacklog = summary.hasBacklog || task.hasBacklog;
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
// Resumable Backfill Sweep
// ─────────────────────────────────────────────────────────────────────────────

// One fixed [since, until) window per sweep keeps the result set stable while
// the cursor advances across cycles. The head lane above keeps picking up new
// events above `until`; a fresh sweep later catches delayed older events.
function sweepStateKey(self, relay, specName) {
  return `engine:pull:v2:${self}:${relay}:${specName}`;
}

function sweepStateActive(state) {
  return Boolean(state && typeof state.since === "number" && typeof state.until === "number");
}

function startSweep(state, nowSec, nowMs) {
  return stampWriter({
    v: 1,
    since: Math.max(0, nowSec - RETENTION_DAYS * 86400),
    until: nowSec + 60,
    cursor: null,
    startedAt: nowMs,
    lastSweepAt: Number(state?.lastSweepAt) || 0,
    completedAt: 0,
  });
}

function finishSweep(state, nowMs) {
  return {
    ...state,
    since: null,
    until: null,
    cursor: null,
    lastSweepAt: nowMs,
    completedAt: nowMs,
  };
}

function sweepDue(state, nowMs, force) {
  if (sweepStateActive(state)) return true;
  if (force) return true;
  const last = Number(state?.lastSweepAt) || 0;
  return !last || nowMs - last >= ENGINE_SWEEP_INTERVAL_MS;
}

/**
 * Drain every relay/channel's event history in bounded, resumable steps.
 * State is persisted after each page, so a restart resumes at the exact next
 * cursor instead of re-fetching the newest page forever.
 */
export async function runPullSweep({
  store,
  pubkeyHex,
  relays,
  log = () => {},
  force = false,
  pagesBudget,
  timeBudgetMs,
}) {
  const summary = {
    pages: 0,
    pulledEvents: 0,
    pulledIds: [],
    storedEvents: [],
    errors: [],
    pending: false,
  };
  const self = String(pubkeyHex || "")
    .toLowerCase()
    .replace(/^ed25519:/, "");
  const relayList = dedupeRelays((Array.isArray(relays) ? relays : []).filter(Boolean));
  if (!self || !relayList.length) return summary;

  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const lanes = [];

  for (const relay of relayList) {
    for (const spec of getUmbrellaSpecs(self)) {
      const key = sweepStateKey(self, relay, spec.name);
      let stored = null;
      try {
        stored = await store.getPullCursor(key);
      } catch {}
      let state = stored && stored.v === 1 ? stored : null;
      if (!sweepStateActive(state) && !sweepDue(state, nowMs, force)) continue;
      if (!sweepStateActive(state)) {
        state = startSweep(state, nowSec, nowMs);
        try {
          await store.putPullCursor(key, state);
        } catch {}
      }
      lanes.push({ relay, spec, key, state, failed: false });
    }
  }

  if (!lanes.length) return summary;

  const queue = [...lanes];
  const deadline = Date.now() + Math.max(1, Number(timeBudgetMs) || 0);
  let pagesLeft = Math.max(1, Math.floor(Number(pagesBudget) || 1));

  while (pagesLeft > 0 && queue.length && Date.now() < deadline) {
    const lane = queue.shift();
    pagesLeft--;
    summary.pages++;

    const queryBody = {
      ...lane.spec.body,
      created_at: { gte: lane.state.since, lt: lane.state.until },
    };

    let page;
    try {
      page = await queryPage(lane.relay, queryBody, lane.state.cursor, ENGINE_SWEEP_PAGE);
    } catch (err) {
      lane.failed = true;
      const msg = `sweep ${lane.spec.name} from ${lane.relay} failed: ${err?.message || err}`;
      summary.errors.push(msg);
      log(msg);
      continue;
    }

    const events = Array.isArray(page.events) ? page.events : [];
    try {
      const ids = events.map((ev) => String(ev?.id || "")).filter(Boolean);
      const have = ids.length ? await store.hasEventIds(ids) : new Set();
      for (const ev of events) {
        if (!ev?.id || have.has(ev.id)) continue;
        have.add(ev.id);
        const stored = await store.putInboundEvent(ev, self);
        if (stored) {
          summary.pulledEvents++;
          summary.pulledIds.push(ev.id);
          summary.storedEvents.push(ev);
        }
      }
    } catch (err) {
      lane.failed = true;
      const msg = `sweep ingest ${lane.spec.name} from ${lane.relay} failed: ${err?.message || err}`;
      summary.errors.push(msg);
      log(msg);
      continue;
    }

    let nextState;
    if (page.nextCursor) {
      if (page.nextCursor === lane.state.cursor) {
        lane.failed = true;
        const msg = `sweep ${lane.spec.name} from ${lane.relay} repeated cursor`;
        summary.errors.push(msg);
        log(msg);
        continue;
      }
      nextState = { ...lane.state, cursor: page.nextCursor };
    } else {
      nextState = finishSweep(lane.state, Date.now());
    }

    lane.state = nextState;
    try {
      await store.putPullCursor(lane.key, nextState);
    } catch (err) {
      lane.failed = true;
      const msg = `sweep persist ${lane.spec.name} from ${lane.relay} failed: ${err?.message || err}`;
      summary.errors.push(msg);
      log(msg);
      continue;
    }

    if (sweepStateActive(nextState)) queue.push(lane);
  }

  summary.pending =
    queue.length > 0 || lanes.some((lane) => lane.failed && sweepStateActive(lane.state));
  return summary;
}

// ─────────────────────────────────────────────────────────────────────────────
// Egress: Atomic Outbox Push & Blob Mirroring
// ─────────────────────────────────────────────────────────────────────────────
