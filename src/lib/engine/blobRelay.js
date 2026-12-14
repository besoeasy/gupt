import { RELAY_ATTEMPT_BASE_MS } from "../relay/timeouts.js";
import { sha256 as nobleSha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { dedupeRelays } from "../relay/selection.js";
import { BLOB_DOWNLOAD_FALLBACK_MAX_BYTES } from "../rabta/blobBytes.js";
import {
  ENGINE_BLOB_HEDGE_MS,
  ENGINE_PARTIAL_RETRY_BASE_MS,
  ENGINE_PARTIAL_RETRY_FACTOR,
  ENGINE_PARTIAL_RETRY_MS,
} from "./constants.js";
import { nextRetryMs, relayRequest, sleep } from "./transport.js";

const HEX_RE = /^[0-9a-f]{64}$/i;

function toBytes(value) {
  if (!value) return new Uint8Array(0);
  if (value instanceof Uint8Array) return value;
  return new Uint8Array(value);
}
const BLOB_LEDGER_MAX = 2048;
const PARTIAL_RETRY_MEMORY = 256;

// In-memory cache of known (relay, blob) and retry attempts
const blobRelayDone = new Set();
const blobRelayInflight = new Map();
const partialRetryAttempts = new Map();

function blobRelayKey(relay, hash) {
  return `${String(relay || "").replace(/\/+$/, "")}|${String(hash || "").toLowerCase()}`;
}

export function relayHasKnownBlob(relay, hash) {
  return blobRelayDone.has(blobRelayKey(relay, hash));
}

function rememberBlobRelay(relay, hash) {
  if (blobRelayDone.size >= BLOB_LEDGER_MAX) {
    const oldest = blobRelayDone.values().next().value;
    if (oldest !== undefined) blobRelayDone.delete(oldest);
  }
  blobRelayDone.add(blobRelayKey(relay, hash));
}

export function nextPartialRetryDelayMs(eventId) {
  const key = String(eventId);
  const attempts = partialRetryAttempts.get(key) || 0;
  partialRetryAttempts.set(key, attempts + 1);
  if (partialRetryAttempts.size > PARTIAL_RETRY_MEMORY) {
    const oldest = partialRetryAttempts.keys().next().value;
    if (oldest !== undefined) partialRetryAttempts.delete(oldest);
  }
  return Math.min(
    ENGINE_PARTIAL_RETRY_MS,
    ENGINE_PARTIAL_RETRY_BASE_MS * ENGINE_PARTIAL_RETRY_FACTOR ** Math.min(attempts, 4),
  );
}

export function clearPartialRetry(eventId) {
  partialRetryAttempts.delete(String(eventId));
}

export function putBlobTimeoutMs(bytes) {
  const size = Number(bytes?.byteLength) || 0;
  return Math.min(120000, Math.max(10000, 5000 + Math.ceil(size / (128 * 1024)) * 2000));
}

export function maxBlobBytesOf(bytesByHash) {
  let max = 0;
  for (const bytes of bytesByHash.values()) {
    max = Math.max(max, Number(bytes?.byteLength) || 0);
  }
  return max;
}

export async function sha256HexOfBytes(bytes) {
  // Pure JS: blob verification runs in workers and over plain HTTP, where
  // `crypto.subtle` is not available. Output is byte-identical to WebCrypto.
  return bytesToHex(nobleSha256(toBytes(bytes)));
}

export function blobHashesOf(event) {
  const list = Array.isArray(event?.blobs) ? event.blobs : [];
  return [...new Set(list.map((h) => String(h || "").toLowerCase()).filter((h) => HEX_RE.test(h)))];
}

export async function relayHasBlob(relay, hash) {
  const { res, notFound } = await relayRequest(`${relay}/api/v1/blobs/${hash}`, {
    method: "HEAD",
    timeoutMs: RELAY_ATTEMPT_BASE_MS,
    retries: 1,
  });
  return !notFound && res.ok;
}

export async function getBlobVerified(
  relay,
  hash,
  { signal = null, timeoutMs = 60000, retries, maxBytes = null, onProgress = null } = {},
) {
  const base = String(relay || "").replace(/\/+$/, "");
  const key = String(hash || "").toLowerCase();
  const url = `${base}/api/v1/blobs/${key}`;
  // Mid-stream byte cap (shared fallback unless the caller knows the exact
  // blob size): an endless or lying relay stream must never be buffered
  // whole here — it would be copied again below and OOM the worker.
  const cap =
    Number.isFinite(maxBytes) && maxBytes > 0
      ? Math.floor(maxBytes)
      : BLOB_DOWNLOAD_FALLBACK_MAX_BYTES;
  const maxRetries = Math.max(1, Math.min(5, Math.floor(Number(retries)) || 3));
  let receivedChunks = [];
  let receivedBytes = 0;
  let lastErr = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const headers = {};
    if (receivedBytes > 0) {
      headers["Range"] = `bytes=${receivedBytes}-`;
    }
    try {
      const { res, notFound } = await relayRequest(url, {
        headers,
        timeoutMs,
        signal,
        retries: 1,
      });
      if (notFound) return null;

      // If server returned 200 OK instead of 206 Partial Content, reset accumulator
      if (res.status === 200 && receivedBytes > 0) {
        receivedChunks = [];
        receivedBytes = 0;
      }
      if (res.status === 416) {
        receivedChunks = [];
        receivedBytes = 0;
        throw new Error(`Range Not Satisfiable for ${url}`);
      }

      if (res.body && typeof res.body.getReader === "function") {
        const reader = res.body.getReader();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.byteLength > 0) {
              receivedChunks.push(value);
              receivedBytes += value.byteLength;
              onProgress?.({ receivedBytes });
              if (receivedBytes > cap) {
                await reader.cancel().catch(() => {});
                return null;
              }
            }
          }
        } finally {
          reader.releaseLock?.();
        }
      } else {
        const buf = await res.arrayBuffer();
        const arr = new Uint8Array(buf);
        const nextBytes = res.status === 206 ? receivedBytes + arr.byteLength : arr.byteLength;
        if (nextBytes > cap) return null;
        if (res.status === 206) {
          receivedChunks.push(arr);
          receivedBytes = nextBytes;
        } else {
          receivedChunks = [arr];
          receivedBytes = arr.byteLength;
        }
        onProgress?.({ receivedBytes });
      }

      const totalBuf = new Uint8Array(receivedBytes);
      let offset = 0;
      for (const chunk of receivedChunks) {
        totalBuf.set(chunk, offset);
        offset += chunk.byteLength;
      }

      const actual = await sha256HexOfBytes(totalBuf);
      if (actual !== key) {
        const err = new Error(`blob ${key.slice(0, 12)}… corrupted at ${relay}`);
        err.name = "CorruptBlobError";
        throw err;
      }
      rememberBlobRelay(relay, key);
      return totalBuf;
    } catch (err) {
      if (signal?.aborted) throw err;
      lastErr = err;
      if (attempt < maxRetries - 1) {
        await sleep(nextRetryMs(attempt), signal);
      }
    }
  }
  throw lastErr || new Error(`failed to get blob ${key} from ${relay}`);
}

export function getBlobFromRelays(
  relays,
  hash,
  {
    hedgeMs = ENGINE_BLOB_HEDGE_MS,
    signal = null,
    timeoutMs,
    retries,
    maxBytes = null,
    onProgress = null,
  } = {},
) {
  const list = dedupeRelays((Array.isArray(relays) ? relays : []).filter(Boolean));
  const key = String(hash || "").toLowerCase();
  if (!list.length || !HEX_RE.test(key) || signal?.aborted) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const controller = new AbortController();
    const started = new Set();
    const timers = new Set();
    let inflight = 0;
    let settled = false;

    const cleanup = () => {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      signal?.removeEventListener("abort", forwardAbort);
    };
    const finish = (bytes) => {
      if (settled) return;
      settled = true;
      cleanup();
      controller.abort();
      resolve(bytes);
    };
    const forwardAbort = () => finish(null);
    signal?.addEventListener("abort", forwardAbort, { once: true });

    const run = (index) => {
      if (settled || index >= list.length || started.has(index)) return;
      started.add(index);
      inflight += 1;
      let done = false;

      const next = () => {
        if (done || settled) return;
        done = true;
        inflight -= 1;
        if (settled) return;
        if (index + 1 < list.length) run(index + 1);
        else if (inflight === 0) finish(null);
      };

      getBlobVerified(list[index], key, {
        signal: controller.signal,
        timeoutMs,
        retries,
        maxBytes,
        onProgress,
      })
        .then((bytes) => {
          if (done || settled) return;
          if (!bytes) {
            next();
            return;
          }
          done = true;
          finish(bytes);
        })
        .catch(next);

      const timer = setTimeout(() => {
        timers.delete(timer);
        if (!settled) run(index + 1);
      }, hedgeMs);
      timers.add(timer);
    };

    run(0);
  });
}

export async function putBlobToRelay(
  relay,
  hash,
  bytes,
  { timeoutMs = putBlobTimeoutMs(bytes), retries = 2 } = {},
) {
  const base = String(relay || "").replace(/\/+$/, "");
  const key = String(hash || "").toLowerCase();
  if (!base || !key) return false;
  if (relayHasKnownBlob(base, key)) return true;

  const flightKey = blobRelayKey(base, key);
  const inflight = blobRelayInflight.get(flightKey);
  if (inflight) return inflight;

  const task = (async () => {
    const actual = await sha256HexOfBytes(bytes);
    if (actual !== key) {
      const err = new Error(`refusing to PUT corrupted blob to ${base}`);
      err.name = "CorruptBlobError";
      throw err;
    }
    try {
      const { res } = await relayRequest(`${base}/api/v1/blobs`, {
        method: "PUT",
        headers: { "Content-Type": "application/octet-stream", "Content-Length": bytes.byteLength },
        body: bytes,
        timeoutMs,
        retries,
      });
      if (res.ok) rememberBlobRelay(base, key);
      return res.ok;
    } catch (err) {
      if (err?.status === 409) {
        rememberBlobRelay(base, key);
        return true;
      }
      throw err;
    }
  })();
  blobRelayInflight.set(flightKey, task);
  try {
    return await task;
  } finally {
    blobRelayInflight.delete(flightKey);
  }
}

/**
 * Build URL query params for the GET /api/v1/events listing and count
 * endpoints: collection/glob, labels (comma-joined AND), owner, and the
 * half-open created_at (since/until) and expires_at (expires_since/until)
 * windows. The relay rejects unknown or empty params, so only set what's
 * actually present.
 */
