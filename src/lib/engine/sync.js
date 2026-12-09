import { dedupeRelays } from "../relay/selection.js";
import { ENGINE_PULL_BLOB_LIMIT } from "./constants.js";
import { blobHashesOf, putBlobToRelay } from "./blobRelay.js";
import { getUmbrellaSpecs, pullMonotonicStream, reconcileRangeBisection } from "./pull.js";
import { pushOutboxBatch } from "./push.js";

export async function syncCycle({
  store,
  blobs,
  pubkeyHex,
  relays,
  relayModes = null,
  relayScores = null,
  log = () => {},
  onAck = null,
  onSend = null,
  fullReconcile = false,
  pushOutbox = true,
}) {
  const relayList = dedupeRelays((Array.isArray(relays) ? relays : []).filter(Boolean));
  const self = String(pubkeyHex || "")
    .toLowerCase()
    .replace(/^ed25519:/, "");

  const summary = {
    pushedEvents: 0,
    pulledEvents: 0,
    pushedBlobs: 0,
    pulledBlobs: 0,
    errors: [],
    acknowledgedIds: [],
    pulledIds: [],
    failedIds: [],
    outboxRemaining: 0,
    outbox: null,
    backfillMore: false,
    relayOk: [],
    relayOutcomes: [],
    skipped: [],
  };

  if (!self || !relayList.length) return summary;

  // 1. OUT: Drain Outbox. The worker suppresses this while the priority lane
  // is sending the same rows, so an event is never pushed twice at once.
  const outboxRes = pushOutbox
    ? await pushOutboxBatch({
        store,
        blobs,
        relays: relayList,
        relayModes,
        relayScores,
        log,
        onAck,
        onSend,
      })
    : {
        pushedEvents: 0,
        pushedBlobs: 0,
        acknowledgedIds: [],
        failedIds: [],
        errors: [],
        outboxRemaining: 0,
        outbox: await Promise.resolve(store.getOutboxStatus?.()).catch(() => null),
        relayOk: new Map(),
        relayOutcomes: [],
        skipped: [],
      };
  summary.pushedEvents = outboxRes.pushedEvents;
  summary.pushedBlobs = outboxRes.pushedBlobs;
  summary.acknowledgedIds = outboxRes.acknowledgedIds;
  summary.failedIds = outboxRes.failedIds;
  summary.outboxRemaining = outboxRes.outboxRemaining;
  summary.outbox = outboxRes.outbox;
  summary.capabilityStale = Boolean(outboxRes.capabilityStale);
  summary.errors.push(...outboxRes.errors);

  // 2. IN: Fast Monotonic Stream
  const streamRes = await pullMonotonicStream({
    store,
    pubkeyHex: self,
    relays: relayList,
    log,
  });
  summary.pulledEvents = streamRes.pulledEvents;
  summary.pulledIds.push(...streamRes.pulledIds);
  summary.errors.push(...streamRes.errors);

  const newlyStoredEvents = [...(streamRes.storedEvents || [])];

  // Merge relay health
  const relayHealthMap = new Map(outboxRes.relayOk);
  for (const [r, ok] of streamRes.relayOk) {
    relayHealthMap.set(r, (relayHealthMap.get(r) ?? true) && ok);
  }
  summary.relayOutcomes = [
    ...(outboxRes.relayOutcomes || []),
    ...(streamRes.relayOutcomes || []).map((entry) => ({ ...entry, op: "query" })),
  ];
  summary.skipped = outboxRes.skipped || [];

  // 3. COLD RECONCILE: Top-Down Binary Range Bisection (when requested or on boot)
  if (fullReconcile) {
    const specs = getUmbrellaSpecs(self);
    // One bisection chain per relay, run side by side: a dead or slow node
    // must not hold the cold reconcile (and the cycle) behind it.
    await Promise.all(
      relayList.map(async (relay) => {
        for (const spec of specs) {
          try {
            const recRes = await reconcileRangeBisection({
              store,
              pubkeyHex: self,
              relay,
              spec,
              log,
            });
            if (recRes.pulledIds.length) {
              summary.pulledEvents += recRes.pulledIds.length;
              summary.pulledIds.push(...recRes.pulledIds);
            }
            if (recRes.storedEvents?.length) {
              newlyStoredEvents.push(...recRes.storedEvents);
            }
          } catch (err) {
            summary.errors.push(`reconcile ${spec.name} on ${relay}: ${err?.message || err}`);
          }
        }
      }),
    );
  }

  // 4. BLOBS: Fetch missing inbound blobs into local cache and mirror across all relays
  const inboundBlobHashes = new Set();
  for (const ev of newlyStoredEvents) {
    for (const hash of blobHashesOf(ev)) {
      inboundBlobHashes.add(hash);
    }
  }

  let fetchedBlobs = 0;
  for (const hash of inboundBlobHashes) {
    if (fetchedBlobs >= ENGINE_PULL_BLOB_LIMIT) {
      summary.backfillMore = true;
      break;
    }
    try {
      const hasLocal = await store.hasLocalBlob?.(hash);
      const bytes = await store.getBlobBytes(hash);
      if (!bytes) {
        summary.errors.push(`inbound blob ${hash.slice(0, 12)}: unavailable`);
        continue;
      }
      if (!hasLocal) {
        summary.pulledBlobs++;
        fetchedBlobs++;
      }

      // Converge every relay in parallel (PUTs are idempotent by content hash)
      const results = await Promise.allSettled(
        relayList.map((relay) => putBlobToRelay(relay, hash, bytes)),
      );
      for (const res of results) {
        if (res.status === "fulfilled" && res.value) {
          summary.pushedBlobs++;
        }
      }
    } catch (err) {
      summary.errors.push(`sync blob ${hash.slice(0, 12)}: ${err?.message || err}`);
    }
  }

  summary.relayOk = [...relayHealthMap.entries()];
  return summary;
}
