// Content-addressed blob verification for Rabta repair.
//
// Rabta names a blob by the SHA-256 of its bytes. A repaired copy must be
// checked against that hash before upload, otherwise a truncated or corrupted
// download is stored by the relay under a different hash and the repair is
// reported as successful while the real copy stays missing.

const HEX64_RE = /^[0-9a-f]{64}$/;

function toHex(bytes) {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

/** SHA-256 of a byte array as 64 lowercase hex characters. */
export async function sha256Hex(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", view);
  return toHex(new Uint8Array(digest));
}

/** True only when the bytes hash to the given Rabta blob address. */
export async function bytesMatchHash(bytes, hash) {
  const expected = String(hash || "")
    .trim()
    .toLowerCase();
  if (!HEX64_RE.test(expected)) return false;
  return (await sha256Hex(bytes)) === expected;
}

function concatChunks(chunks, totalLength) {
  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

// Absolute ceiling when a caller knows neither the expected size nor a relay
// limit. Relay responses are untrusted input to a long-lived worker: without
// a cap enforced *while streaming*, an endless or lying stream is buffered
// whole (then copied again by concatChunks) until the tab dies.
export const BLOB_DOWNLOAD_FALLBACK_MAX_BYTES = 64 * 1024 * 1024;

/**
 * Download blob bytes with automatic resume using HTTP Range requests.
 * If connection drops mid-stream, subsequent attempts send `Range: bytes=<receivedBytes>-`.
 * `maxBytes` aborts the stream as soon as more than that many bytes arrive;
 * pass the HEAD-advertised size (or the relay single-blob limit) whenever known.
 */
export async function fetchBlobResumable(
  url,
  { maxRetries = 3, timeoutMs = 12000, maxBytes = null } = {},
) {
  const cap =
    Number.isFinite(maxBytes) && maxBytes > 0
      ? Math.floor(maxBytes)
      : BLOB_DOWNLOAD_FALLBACK_MAX_BYTES;
  let receivedChunks = [];
  let receivedBytes = 0;
  let wasResumed = false;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const headers = {};
      if (receivedBytes > 0) {
        headers["Range"] = `bytes=${receivedBytes}-`;
      }

      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res.status === 404) {
        return { ok: false, error: "HTTP 404", resumed: false };
      }

      if (res.status === 416) {
        // Range not satisfiable: reset accumulator
        receivedChunks = [];
        receivedBytes = 0;
        continue;
      }

      if (res.status === 200 && receivedBytes > 0) {
        // Server ignored Range, reset accumulator
        receivedChunks = [];
        receivedBytes = 0;
      }

      if (!res.ok && res.status !== 206) {
        throw new Error(`HTTP ${res.status}`);
      }

      if (res.status === 206 && receivedBytes > 0) {
        wasResumed = true;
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
              if (receivedBytes > cap) {
                await reader.cancel().catch(() => {});
                return {
                  ok: false,
                  error: `Blob exceeds ${cap}-byte download cap`,
                  resumed: wasResumed,
                  tooLarge: true,
                };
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
        if (nextBytes > cap) {
          return {
            ok: false,
            error: `Blob exceeds ${cap}-byte download cap`,
            resumed: wasResumed,
            tooLarge: true,
          };
        }
        if (res.status === 206) {
          receivedChunks.push(arr);
          receivedBytes = nextBytes;
        } else {
          receivedChunks = [arr];
          receivedBytes = arr.byteLength;
        }
      }

      const finalBytes = concatChunks(receivedChunks, receivedBytes);
      return { ok: true, bytes: finalBytes, resumed: wasResumed, sizeBytes: receivedBytes };
    } catch (err) {
      if (attempt === maxRetries) {
        return { ok: false, error: err?.message || String(err), resumed: wasResumed };
      }
      await new Promise((r) => setTimeout(r, 100 * (attempt + 1)));
    }
  }

  return { ok: false, error: "Retries exhausted", resumed: wasResumed };
}
