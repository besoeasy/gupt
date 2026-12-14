// Hand-rolled service worker. The build stamps __BUILD_ID__ (see
// pwa-build.js) so every deploy ships different bytes and the browser
// installs it as an update; main.js then purges all local state and reloads.
//
// Nothing is precached by manifest: navigations are network-first (the HTML
// references hashed assets, so fresh HTML means fresh app), static assets
// are cache-first under hashed filenames, and the last HTML is the offline
// fallback for any route.

const BUILD_ID = "__BUILD_ID__";
const APP_CACHE = `gupt-app-${BUILD_ID}`;

// Relay blobs are content-addressed (hash = SHA-256 of the body) and served
// with strong immutable ETags, so a repeat GET can never return different
// bytes for the same URL. Ciphertext only; decryption stays client-side.
const RELAY_BLOB_CACHE = "gupt-relay-blobs-v1";
const RELAY_BLOB_MAX_ENTRIES = 300;
const RELAY_BLOB_MAX_BYTES = 256 * 1024 * 1024;

const MEDIA_CACHE = "gupt-media-runtime-v1";
const MEDIA_MAX_ENTRIES = 200;
const MEDIA_MAX_BYTES = 256 * 1024 * 1024;

// A single response larger than this is served but never stored: entry
// counts alone do not bound bytes.
const MAX_ENTRY_BYTES = 64 * 1024 * 1024;

const KEEP_CACHES = [APP_CACHE, RELAY_BLOB_CACHE, MEDIA_CACHE];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await self.skipWaiting();
      try {
        const cache = await caches.open(APP_CACHE);
        await cache.add("/");
      } catch {
        // The shell fills in on the first navigation instead.
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => !KEEP_CACHES.includes(key)).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

async function trimCache(cache, maxEntries, maxBytes = Number.POSITIVE_INFINITY) {
  const keys = await cache.keys();
  let excess = keys.length - maxEntries;
  // Byte accounting from declared content-lengths (headers only, bodies are
  // not read); opaque/undeclared entries count as 0 and are still bounded
  // by the entry cap.
  let totalBytes = 0;
  const sizes = [];
  for (const key of keys) {
    let size = 0;
    try {
      const res = await cache.match(key);
      const len = Number(res?.headers?.get?.("content-length"));
      if (Number.isFinite(len) && len > 0) size = len;
    } catch {}
    sizes.push(size);
    totalBytes += size;
  }
  for (let i = 0; i < keys.length && (excess > 0 || totalBytes > maxBytes); i++) {
    await cache.delete(keys[i]);
    excess--;
    totalBytes -= sizes[i];
  }
}

async function cacheFirst(
  request,
  cacheName,
  maxEntries,
  { allowOpaque = false, maxBytes = Number.POSITIVE_INFINITY } = {},
) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.status === 200 || (allowOpaque && response.status === 0)) {
    try {
      const declared = Number(response.headers?.get?.("content-length"));
      if (!(Number.isFinite(declared) && declared > MAX_ENTRY_BYTES)) {
        await cache.put(request, response.clone());
        await trimCache(cache, maxEntries, maxBytes);
      }
    } catch {
      // Quota or private mode: serve the response uncached.
    }
  }
  return response;
}

async function navigationResponse(request) {
  const cache = await caches.open(APP_CACHE);
  try {
    const response = await fetch(request);
    if (response.status === 200 && request.mode === "navigate") {
      try {
        await cache.put("/", response.clone());
      } catch {}
    }
    return response;
  } catch (error) {
    const shell = (await cache.match("/")) || (await cache.match(request));
    if (shell) return shell;
    throw error;
  }
}

function isRelayBlobRequest(url) {
  return /\/api\/v1\/blobs\/[0-9a-f]{64}$/i.test(url.pathname);
}

function isMediaRequest(url) {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const path = url.pathname.toLowerCase();
  return (
    path.includes("/down/") ||
    path.includes("/api/file/") ||
    path.includes("/files/") ||
    path.includes("/blob/") ||
    /\.(jpe?g|png|gif|webp|mp4|webm|mp3|ogg|wav|m4a)(\?|$)/.test(path)
  );
}

const STATIC_ASSET_RE = /\.(?:js|css|svg|png|ico|woff2)$/i;

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (request.mode === "navigate") {
    event.respondWith(navigationResponse(request));
    return;
  }

  // Range responses are slices of a larger body; caching one under the full
  // URL would poison later full reads.
  if (request.headers.has("range")) return;

  if (isRelayBlobRequest(url)) {
    event.respondWith(
      cacheFirst(request, RELAY_BLOB_CACHE, RELAY_BLOB_MAX_ENTRIES, {
        maxBytes: RELAY_BLOB_MAX_BYTES,
      }),
    );
    return;
  }

  if (isMediaRequest(url)) {
    event.respondWith(
      cacheFirst(request, MEDIA_CACHE, MEDIA_MAX_ENTRIES, {
        allowOpaque: true,
        maxBytes: MEDIA_MAX_BYTES,
      }),
    );
    return;
  }

  if (url.origin === self.location.origin && STATIC_ASSET_RE.test(url.pathname)) {
    event.respondWith(cacheFirst(request, APP_CACHE, Number.POSITIVE_INFINITY));
  }
});
