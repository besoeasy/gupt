import { outboxRetryDelayMs } from "../../config/outbox.js";
import { asyncPool } from "../asyncPool.js";
import { rankRelays } from "../relay/score.js";
import { relayAttemptTimeoutMs } from "../relay/timeouts.js";
import { dedupeRelays } from "../relay/selection.js";
import { ENGINE_OUT_LIMIT, ENGINE_PUSH_CONCURRENCY } from "./constants.js";
import { postEventToRelay } from "./transport.js";
import {
  blobHashesOf,
  clearPartialRetry,
  maxBlobBytesOf,
  nextPartialRetryDelayMs,
  putBlobToRelay,
} from "./blobRelay.js";

export async function pushOutboxBatch({
  store,
  blobs,
  relays,
  relayModes = null,
  relayScores = null,
  log = () => {},
  onAck = null,
  onSend = null,
}) {
  const summary = {
    pushedEvents: 0,
    pushedBlobs: 0,
    acknowledgedIds: [],
    failedIds: [],
    errors: [],
    outboxRemaining: 0,
    outbox: null,
    relayOk: new Map(),
    relayOutcomes: [],
    skipped: [],
    capabilityStale: false,
  };

  const relayList = dedupeRelays((Array.isArray(relays) ? relays : []).filter(Boolean));
  if (!relayList.length) return summary;

  // Read-only nodes refuse every write (429 battery_empty). Keep them for
  // pulls, but do not count them as push targets. rankRelays() applies the
  // same rule after it has the per-relay scores.
  const pushRelays = relayList.filter(
    (relay) => String(relayModes?.[relay] || "").toLowerCase() !== "read_only",
  );
  const targets = pushRelays.length ? pushRelays : relayList;

  let batteryRetryMs = 0;
  const noteRetryAfter = (err) => {
    if (err?.status === 429) {
      batteryRetryMs = Math.max(batteryRetryMs, Number(err.retryAfterMs) || 0);
    }
  };

  let pending = [];
  try {
    pending = await store.listUnsyncedEvents(ENGINE_OUT_LIMIT);
  } catch (err) {
    summary.errors.push(`outbox read: ${err?.message || err}`);
    return summary;
  }

  const blobSource = blobs && typeof blobs.getBlobBytes === "function" ? blobs : store;

  // Every ranked relay is tried in parallel for one event, best score first
  // only in the sense that the ranking decides who is asked at all. The first
  // accept releases the sender; per-relay truth is persisted on the outbox row,
  // so a restart never asks a relay that already stored the event and Message
  // Info can show exactly which relay has it.
  const pushOne = async (row) => {
    const event = row?.event;
    if (!event?.id) return;

    const attempts = Math.max(0, Number(row?.syncAttempts) || 0);
    const previousStates =
      row?.relayStates && typeof row.relayStates === "object" ? row.relayStates : {};
    const states = { ...previousStates };
    const alreadyOk = new Set(
      Object.entries(previousStates)
        .filter(([, state]) => state?.state === "ok")
        .map(([relay]) => relay),
    );

    let firstAck = Boolean(row?.firstAckAt);
    const ackOnce = async () => {
      if (firstAck) return;
      firstAck = true;
      try {
        await onAck?.(event.id);
      } catch {}
    };

    const hashes = blobHashesOf(event);
    const bytesByHash = new Map();
    for (const hash of hashes) {
      try {
        const bytes = await blobSource.getBlobBytes(hash);
        if (bytes) bytesByHash.set(hash, bytes);
      } catch (err) {
        summary.errors.push(`blob read ${hash.slice(0, 12)}: ${err?.message || err}`);
      }
    }

    const maxBlobBytes = maxBlobBytesOf(bytesByHash);
    const operation = hashes.length ? "blob" : "publish";
    const candidates = rankRelays(targets, relayScores, {
      operation,
      relayModes,
      blobSizeBytes: maxBlobBytes,
    });
    const candidateSet = new Set(candidates);
    for (const relay of targets) {
      if (candidateSet.has(relay) || alreadyOk.has(relay)) continue;
      const reason = hashes.length
        ? "Attachment exceeds this relay's storage limit"
        : "Relay is read-only";
      summary.skipped.push({ eventId: event.id, relay, reason });
      states[relay] = {
        ...(states[relay] || {}),
        relay,
        state: "skipped",
        error: reason,
        at: Date.now(),
      };
      await store.recordOutboxRelayState?.(event.id, relay, {
        state: "skipped",
        error: reason,
      });
      onSend?.({ eventId: event.id, relay, state: "skipped", reason });
    }

    let lastError = null;
    if (!candidates.length) {
      lastError = hashes.length
        ? "No writable relay can hold this attachment"
        : "No writable relay available";
    }

    const todo = candidates.filter((relay) => !alreadyOk.has(relay));
    // Fan out to every ranked relay at once. One dead or slow node must never
    // sit in front of a healthy one: the first accept releases the sender, the
    // rest mirror in parallel, and each attempt writes its own per-relay state
    // before the UI is told the message is sent.
    const attemptRelay = async (relay) => {
      const outcome = {
        relay,
        hasEvent: false,
        blobsOk: true,
        ok: true,
        blobLatencyMs: 0,
        eventLatencyMs: 0,
        latencyMs: 0,
        error: null,
      };
      const score = relayScores?.[relay] || null;
      const timeoutMs = relayAttemptTimeoutMs(score?.latencyMs, 0);
      const startedAt = Date.now();
      states[relay] = {
        ...(states[relay] || {}),
        relay,
        state: "trying",
        attempts: Math.max(0, Number(states[relay]?.attempts) || 0) + 1,
        at: startedAt,
      };
      await store.recordOutboxRelayState?.(event.id, relay, {
        state: "trying",
        attempts: states[relay].attempts,
        at: startedAt,
      });
      onSend?.({
        eventId: event.id,
        relay,
        state: "trying",
        attempt: attempts,
        timeoutMs,
        at: startedAt,
      });

      try {
        if (hashes.length) {
          const blobStartedAt = Date.now();
          for (const hash of hashes) {
            const bytes = bytesByHash.get(hash);
            if (!bytes) {
              outcome.blobsOk = false;
              outcome.error = `Local attachment ${hash.slice(0, 12)}… is missing`;
              break;
            }
            try {
              const uploaded = await putBlobToRelay(relay, hash, bytes, { retries: 1 });
              if (uploaded) {
                summary.pushedBlobs++;
              } else {
                outcome.blobsOk = false;
                outcome.error = "Relay refused the attachment";
                break;
              }
            } catch (err) {
              outcome.ok = false;
              outcome.blobsOk = false;
              outcome.error = err?.message || String(err);
              if ([413, 507, 429].includes(Number(err?.status))) summary.capabilityStale = true;
              noteRetryAfter(err);
              log(`push blob ${hash.slice(0, 12)} -> ${relay} failed: ${err?.message || err}`);
              break;
            }
          }
          outcome.blobLatencyMs = Date.now() - blobStartedAt;
        }

        // Blobs must exist before the event that references them: a recipient
        // may pull the event the moment it lands, and publishing first would
        // leave them with media that 404s until a later pass.
        if (outcome.blobsOk) {
          const eventStartedAt = Date.now();
          if (await postEventToRelay(relay, event)) {
            outcome.hasEvent = true;
            summary.pushedEvents++;
          } else {
            outcome.ok = false;
            outcome.error = outcome.error || "Relay rejected the event";
          }
          outcome.eventLatencyMs = Date.now() - eventStartedAt;
        }
      } catch (err) {
        outcome.ok = false;
        outcome.error = err?.message || String(err);
        noteRetryAfter(err);
        log(`push event ${event.id.slice(0, 12)} -> ${relay} failed: ${err?.message || err}`);
      } finally {
        outcome.latencyMs = Date.now() - startedAt;
      }

      if (!outcome.hasEvent && outcome.error && !lastError) lastError = outcome.error;

      const relayState = outcome.hasEvent && outcome.blobsOk ? "ok" : "error";
      states[relay] = {
        ...(states[relay] || {}),
        relay,
        state: relayState,
        latencyMs: outcome.latencyMs,
        blobsOk: outcome.blobsOk,
        error: relayState === "ok" ? null : outcome.error || "Relay did not accept the event",
        at: Date.now(),
      };
      await store.recordOutboxRelayState?.(event.id, relay, {
        state: relayState,
        latencyMs: outcome.latencyMs,
        blobsOk: outcome.blobsOk,
        error: states[relay].error,
        at: states[relay].at,
      });
      // Persist the per-relay truth before telling the UI it is sent, so a
      // crash between the two can never lose the relay that already has it.
      if (outcome.hasEvent) await ackOnce();

      onSend?.({
        eventId: event.id,
        relay,
        state: relayState,
        latencyMs: outcome.latencyMs,
        error: states[relay].error,
        attempt: attempts,
      });

      summary.relayOk.set(
        outcome.relay,
        (summary.relayOk.get(outcome.relay) ?? true) && outcome.ok,
      );
      if (hashes.length) {
        summary.relayOutcomes.push({
          eventId: event.id,
          relay: outcome.relay,
          op: "blob",
          ok: outcome.blobsOk,
          latencyMs: outcome.blobLatencyMs,
          error: outcome.blobsOk ? null : outcome.error,
        });
      }
      // A relay that never received the event because its attachment did not
      // fit should not lose publish score for a request it was never sent.
      if (outcome.blobsOk) {
        summary.relayOutcomes.push({
          eventId: event.id,
          relay: outcome.relay,
          op: "publish",
          ok: outcome.hasEvent,
          latencyMs: outcome.eventLatencyMs,
          error: outcome.hasEvent ? null : outcome.error,
        });
      }
    };

    await Promise.all(todo.map((relay) => attemptRelay(relay)));

    const allDone =
      (candidates.length > 0 && candidates.every((relay) => states[relay]?.state === "ok")) ||
      (candidates.length === 0 && alreadyOk.size > 0);

    try {
      if (allDone) {
        clearPartialRetry(event.id);
        await store.completeOutboxEvent?.(event.id);
        onSend?.({ eventId: event.id, state: "complete" });
      } else {
        // Keep trying until the event's own expiry. A first ack retries sooner
        // to mirror the rest; a send with no ack backs off toward 10 minutes.
        const retryMs = firstAck ? nextPartialRetryDelayMs(event.id) : outboxRetryDelayMs(attempts);
        const nextRetryAt = Date.now() + Math.max(retryMs, batteryRetryMs);
        const retry = await store.scheduleOutboxRetry?.(event.id, {
          nextDue: nextRetryAt,
          error: lastError || "No relay accepted the event",
          partial: firstAck,
        });
        if (retry?.expired) summary.failedIds.push(event.id);
        onSend?.({
          eventId: event.id,
          state: firstAck ? "partial" : "queued",
          nextRetryAt: retry?.nextDue || nextRetryAt,
          error: lastError || "No relay accepted the event",
        });
      }
    } catch (err) {
      summary.errors.push(`outbox schedule ${event.id.slice(0, 12)}: ${err?.message || err}`);
    }

    if (firstAck) {
      summary.acknowledgedIds.push(event.id);
    }
  };

  await asyncPool(ENGINE_PUSH_CONCURRENCY, pending, pushOne);

  try {
    summary.outboxRemaining = (await store.listUnsyncedEvents(1)).length;
    summary.outbox = await store.getOutboxStatus();
  } catch {}

  return summary;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Synchronous Cycle Orchestrator
// ─────────────────────────────────────────────────────────────────────────────
