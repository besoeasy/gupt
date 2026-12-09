import { RELAY_ATTEMPT_BASE_MS, RELAY_ATTEMPT_MAX_MS } from "../relay/timeouts.js";
import { ENGINE_REQUEST_RETRIES, ENGINE_RETRY_BASE_MS } from "./constants.js";

async function fetchWithTimeout(
  url,
  { method = "GET", headers = null, body = null, timeoutMs = 20000, signal = null } = {},
) {
  const deadline = AbortSignal.timeout(timeoutMs);
  return fetch(url, {
    method,
    headers: headers || undefined,
    body: body || undefined,
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
  });
}

export function sleep(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function nextRetryMs(attempt) {
  return ENGINE_RETRY_BASE_MS * 2 ** Math.max(0, attempt) + Math.random() * 400;
}

/** Parse Retry-After (seconds or HTTP date) into a bounded millisecond wait. */
export function parseRetryAfterMs(value) {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 60 * 60 * 1000);
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.min(Math.max(0, at - Date.now()), 60 * 60 * 1000) : 0;
}

export async function relayRequest(url, opts = {}, log = () => {}) {
  const retries = Math.max(
    1,
    Math.min(ENGINE_REQUEST_RETRIES, Math.floor(Number(opts.retries)) || ENGINE_REQUEST_RETRIES),
  );
  const signal = opts.signal || null;
  let lastErr = null;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetchWithTimeout(url, opts);
      if (res.ok) {
        return { res };
      }
      if (res.status === 304) {
        return { res, notModified: true };
      }
      if (res.status === 404) {
        return { res, notFound: true };
      }
      if (res.status === 429) {
        // Battery empty / busy: retrying burns the budget further. Surface the
        // node's Retry-After so the outbox can pace itself.
        const err = new Error(`HTTP 429 for ${url}`);
        err.status = 429;
        err.retryAfterMs = parseRetryAfterMs(res.headers.get("Retry-After"));
        throw err;
      }
      if (res.status >= 400 && res.status < 500 && res.status !== 408) {
        const err = new Error(`HTTP ${res.status} for ${url}`);
        err.status = res.status;
        throw err;
      }
      lastErr = new Error(`HTTP ${res.status} for ${url}`);
      lastErr.status = res.status;
    } catch (err) {
      if (signal?.aborted) throw err;
      if (err?.status >= 400 && err.status < 500 && err.status !== 408) {
        throw err;
      }
      lastErr = err;
    }
    if (attempt < retries - 1) {
      const delay = nextRetryMs(attempt);
      await sleep(delay, signal);
      if (signal?.aborted) throw lastErr || new Error(`request aborted: ${url}`);
    }
  }
  throw lastErr || new Error(`request failed: ${url}`);
}

export async function postEventToRelay(relay, event) {
  const { res } = await relayRequest(`${relay}/api/v1/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(event),
    timeoutMs: RELAY_ATTEMPT_BASE_MS,
    retries: 1,
  });
  return res.ok; // 201 stored, 200 duplicate
}

export async function postEventOnce(relay, event, { timeoutMs = RELAY_ATTEMPT_BASE_MS } = {}) {
  const target = String(relay || "").replace(/\/+$/, "");
  const res = await fetchWithTimeout(`${target}/api/v1/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(event),
    timeoutMs: Math.min(Number(timeoutMs) || RELAY_ATTEMPT_BASE_MS, RELAY_ATTEMPT_MAX_MS),
  });
  if (res.ok) return true; // 201 stored, 200 duplicate
  throw new Error(`HTTP ${res.status} for ${target}/api/v1/events`);
}
