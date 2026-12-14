import { publishEvent } from "../rabta/index.js";
import { getKnownRelays, dedupeRelays } from "./selection.js";
import { recordOutcomes } from "./outcomes.js";

export async function ensureConnectedRelays(relays) {
  const normalized = dedupeRelays(relays);
  if (normalized.length) return normalized;
  const defaults = getKnownRelays();
  if (defaults.length) return defaults;
  throw new Error("No relays configured. Add at least one relay.");
}

export async function publish(event, _peerPubkey = null, options = {}) {
  const relays = options.relays?.length ? options.relays : getKnownRelays();
  const results = await publishToRelays(relays, event);
  const anyOk = Object.values(results).some((r) => r.ok);
  if (!anyOk) {
    throw new Error(
      "We could not send this to any server. Please check your connection and try again.",
    );
  }
  return event;
}

export async function publishToRelays(relays, event) {
  const targetRelays = dedupeRelays(relays?.length ? relays : getKnownRelays());
  const publishResults = await publishEvent(event, targetRelays);

  const response = {};
  const outcomes = [];

  for (const [relay, res] of Object.entries(publishResults)) {
    response[relay] = {
      from: relay,
      ok: res.ok,
      message: res.ok ? "ok" : res.error || "failed",
      latencyMs: res.latencyMs || 0,
    };
    outcomes.push({
      relay,
      ok: res.ok,
      latencyMs: res.latencyMs || 0,
      error: res.error,
    });
  }

  recordOutcomes("publish", outcomes);

  const anyOk = Object.values(response).some((r) => r.ok);
  if (!anyOk) {
    throw new Error(
      "We could not send this to any server. Please check your connection and try again.",
    );
  }

  return response;
}
