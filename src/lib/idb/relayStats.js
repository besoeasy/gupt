import {
  READ_SCORE_NEUTRAL,
  WRITE_SCORE_NEUTRAL,
  decayRelayScore,
  scoreForLatency,
  updateLatencyEwma,
  updateOkEwma,
  updateRelayScore,
} from "../relay/score.js";
import { classifyTraffic } from "../relay/constants.js";
import { RELAY_STATS_RETENTION_MS, db, normalizeRelay, now, toNumber } from "./core.js";
import { purgeExpiredCache } from "./mediaCache.js";

const CAPABILITIES_TTL_MS = 30 * 60 * 1000;

// ─── Relay Telemetry & Health Tracking ──────────────────────────────────────

export async function recordRelayOutcomes(operation, outcomes) {
  if (!Array.isArray(outcomes) || !outcomes.length) return;
  const currentTs = now();

  for (const outcome of outcomes) {
    const relay = normalizeRelay(outcome?.relay);
    if (!relay) continue;

    const existing = (await db.relayStats.get(relay)) || {
      relay,
      publishOk: 0,
      publishTotal: 0,
      queryOk: 0,
      queryTotal: 0,
      connectOk: 0,
      connectTotal: 0,
      ewmaOk: null,
      ewmaLatencyMs: null,
      writeScore: null,
      readScore: null,
      blobScore: null,
      connectScore: null,
      writeUpdatedAt: 0,
      readUpdatedAt: 0,
      blobUpdatedAt: 0,
      connectUpdatedAt: 0,
      maxSingleBytes: null,
      remainingBytes: null,
      writable: true,
      capabilitiesAt: 0,
      lastError: null,
      batteryMode: null,
    };

    const isOk = Boolean(outcome.ok);
    const latency = toNumber(outcome.latencyMs, 0);

    if (operation === "publish") {
      existing.publishTotal = (existing.publishTotal || 0) + 1;
      if (isOk) existing.publishOk = (existing.publishOk || 0) + 1;
      existing.writeScore = updateRelayScore(
        existing.writeScore,
        isOk ? scoreForLatency(latency) : 0,
      );
      existing.writeUpdatedAt = currentTs;
    } else if (operation === "query") {
      existing.queryTotal = (existing.queryTotal || 0) + 1;
      if (isOk) existing.queryOk = (existing.queryOk || 0) + 1;
      existing.readScore = updateRelayScore(existing.readScore, isOk ? 1 : 0, {
        max: 1,
        neutral: READ_SCORE_NEUTRAL,
      });
      existing.readUpdatedAt = currentTs;
    } else if (operation === "blob") {
      existing.blobScore = updateRelayScore(
        existing.blobScore,
        isOk ? scoreForLatency(latency) : 0,
      );
      existing.blobUpdatedAt = currentTs;
    } else if (operation === "connect") {
      existing.connectTotal = (existing.connectTotal || 0) + 1;
      if (isOk) existing.connectOk = (existing.connectOk || 0) + 1;
      existing.connectScore = updateRelayScore(existing.connectScore, isOk ? 1 : 0, {
        max: 1,
        neutral: READ_SCORE_NEUTRAL,
      });
      existing.connectUpdatedAt = currentTs;
    }

    if (outcome.error && !isOk) {
      existing.lastError = String(outcome.error);
    }

    // Detailed probes report the node's battery mode; the engine reads it back
    // through getRelayCapacityModes() to keep read-only nodes out of push work.
    const batteryMode = String(outcome.mode || "")
      .trim()
      .toLowerCase();
    if (batteryMode) existing.batteryMode = batteryMode;

    // Capacity telemetry (GET /api/v1/node) is cached beside the scores so a
    // media send can skip a relay whose single-blob or remaining budget cannot
    // hold the part. Absent fields leave the previous observation untouched.
    let capabilitiesChanged = false;
    for (const [field, value, normalize] of [
      ["maxSingleBytes", outcome.maxSingleBytes, (v) => Math.max(0, toNumber(v, 0))],
      ["remainingBytes", outcome.remainingBytes, (v) => Math.max(0, toNumber(v, 0))],
      ["writable", outcome.writable, (v) => Boolean(v)],
    ]) {
      if (value === undefined || value === null) continue;
      existing[field] = normalize(value);
      capabilitiesChanged = true;
    }
    if (capabilitiesChanged) existing.capabilitiesAt = currentTs;

    existing.ewmaOk = updateOkEwma(existing.ewmaOk, isOk);
    if (latency > 0) {
      existing.ewmaLatencyMs = updateLatencyEwma(existing.ewmaLatencyMs, latency);
    }
    existing.updatedAt = currentTs;
    existing.expiresAt = currentTs + RELAY_STATS_RETENTION_MS;

    await db.relayStats.put(existing);
  }
}

export async function getRelayHealthSummary() {
  const currentTime = now();
  const rows = await db.relayStats.where("expiresAt").above(currentTime).toArray();
  return rows.map((r) => {
    const pubRate = r.publishTotal ? Math.round((r.publishOk / r.publishTotal) * 100) : null;
    const qryRate = r.queryTotal ? Math.round((r.queryOk / r.queryTotal) * 100) : null;
    const conRate = r.connectTotal ? Math.round((r.connectOk / r.connectTotal) * 100) : null;
    const tier = classifyTraffic(
      pubRate,
      r.publishTotal,
      qryRate,
      r.queryTotal,
      conRate,
      r.connectTotal,
    );
    return {
      relay: r.relay,
      tier,
      publishSuccessRate: pubRate,
      querySuccessRate: qryRate,
      connectSuccessRate: conRate,
      publishOk: r.publishOk || 0,
      publishTotal: r.publishTotal || 0,
      queryOk: r.queryOk || 0,
      queryTotal: r.queryTotal || 0,
      connectOk: r.connectOk || 0,
      connectTotal: r.connectTotal || 0,
      avgPublishMs: r.ewmaLatencyMs ? Math.round(r.ewmaLatencyMs) : null,
      lastError: r.lastError || null,
      batteryMode: r.batteryMode || null,
    };
  });
}

export async function deleteRelayStats(relays) {
  if (!Array.isArray(relays) || !relays.length) return;
  const list = relays.map(normalizeRelay).filter(Boolean);
  await db.relayStats.bulkDelete(list);
}

/**
 * Best-first relay ranking input for the replication worker and the send path.
 * The score is a bounded EWMA (see relay/score.js), so it never needs the
 * periodic renormalisation a cumulative counter would. Missing history keeps
 * the neutral score; missing capabilities stay null and are treated as unknown.
 */
export async function getRelayScores() {
  const currentTime = now();
  const rows = await db.relayStats.where("expiresAt").above(currentTime).toArray();
  const scores = {};
  for (const row of rows) {
    const relay = normalizeRelay(row?.relay);
    if (!relay) continue;
    const maxSingle = Number(row?.maxSingleBytes);
    const remaining = Number(row?.remainingBytes);
    const updatedAt = Number(row?.updatedAt) || 0;
    const writeAt = Number(row?.writeUpdatedAt) || updatedAt;
    const readAt = Number(row?.readUpdatedAt) || updatedAt;
    const blobAt = Number(row?.blobUpdatedAt) || updatedAt;
    const connectAt = Number(row?.connectUpdatedAt) || updatedAt;
    const writeScore = Number.isFinite(Number(row?.writeScore))
      ? Number(row.writeScore)
      : WRITE_SCORE_NEUTRAL;
    const readScore = Number.isFinite(Number(row?.readScore))
      ? Number(row.readScore)
      : READ_SCORE_NEUTRAL;
    const blobScore = Number.isFinite(Number(row?.blobScore))
      ? Number(row.blobScore)
      : WRITE_SCORE_NEUTRAL;
    const connectScore = Number.isFinite(Number(row?.connectScore))
      ? Number(row.connectScore)
      : READ_SCORE_NEUTRAL;
    const capabilitiesAt = Number(row?.capabilitiesAt) || 0;
    const capsFresh = capabilitiesAt > 0 && currentTime - capabilitiesAt < CAPABILITIES_TTL_MS;
    scores[relay] = {
      relay,
      writeScore: decayRelayScore(writeScore, writeAt, currentTime, {
        neutral: WRITE_SCORE_NEUTRAL,
      }),
      readScore: decayRelayScore(readScore, readAt, currentTime, {
        neutral: READ_SCORE_NEUTRAL,
      }),
      blobScore: decayRelayScore(blobScore, blobAt, currentTime, {
        neutral: WRITE_SCORE_NEUTRAL,
      }),
      connectScore: decayRelayScore(connectScore, connectAt, currentTime, {
        neutral: READ_SCORE_NEUTRAL,
      }),
      latencyMs: Number(row?.ewmaLatencyMs) || 0,
      writeSamples: Number(row?.publishTotal) || 0,
      readSamples: Number(row?.queryTotal) || 0,
      batteryMode: row?.batteryMode || null,
      writable: row?.writable !== false,
      maxSingleBytes: capsFresh && Number.isFinite(maxSingle) && maxSingle > 0 ? maxSingle : null,
      remainingBytes: capsFresh && Number.isFinite(remaining) ? remaining : null,
      capabilitiesAt,
      updatedAt,
    };
  }
  return scores;
}

/**
 * Last observed battery mode per relay, keyed by normalized relay URL. The
 * replication engine uses it to pull from read-only nodes while leaving them
 * out of push targets. Relays that never reported telemetry stay absent, so
 * unknown modes still count as writable.
 */
export async function getRelayCapacityModes() {
  const currentTime = now();
  const rows = await db.relayStats.where("expiresAt").above(currentTime).toArray();
  const modes = {};
  for (const row of rows) {
    const relay = normalizeRelay(row?.relay);
    const mode = String(row?.batteryMode || "")
      .trim()
      .toLowerCase();
    if (relay && mode) modes[relay] = mode;
  }
  return modes;
}

// ─── Relay Hint Cache ───────────────────────────────────────────────────────

/**
 * Replace the suggestion cache with the given rows. Each row is keyed by its
 * normalized relay URL, so re-fetching is an upsert and a disappearing hint
 * expires on its own `expiresAt` (capped by the caller's TTL).
 */
export async function putRelayHints(rows) {
  const list = (Array.isArray(rows) ? rows : [])
    .map((row) => {
      const url = normalizeRelay(row?.url);
      if (!url) return null;
      const updatedAt = Math.max(0, toNumber(row?.updatedAt, now()));
      const expiresAt = Math.max(0, toNumber(row?.expiresAt, 0));
      return {
        ...row,
        url,
        updatedAt,
        expiresAt: expiresAt > updatedAt ? expiresAt : updatedAt,
      };
    })
    .filter(Boolean);
  if (!list.length) return [];
  await db.relayHints.bulkPut(list);
  return list;
}

/** Fresh hint rows. Expired rows are left for purgeExpiredCache(). */
export async function listRelayHints() {
  const currentTime = now();
  return db.relayHints.where("expiresAt").above(currentTime).toArray();
}

export async function deleteRelayHints(urls) {
  if (!Array.isArray(urls) || !urls.length) return;
  const list = urls.map(normalizeRelay).filter(Boolean);
  if (!list.length) return;
  await db.relayHints.bulkDelete(list);
}
