import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import "fake-indexeddb/auto";

globalThis.localStorage = (() => {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(String(key), String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
    key: (index) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  };
})();

const { deriveBuildId, renderServiceWorker, BUILD_ID_TOKEN } = await import("../pwa-build.js");
const { deleteAllAppDatabases, CACHE_DB_REGISTRY_KEY } = await import("../src/lib/idb/core.js");

const root = new URL("../", import.meta.url);

test("the web app manifest carries what installability needs", async () => {
  const manifest = JSON.parse(
    await readFile(new URL("public/manifest.webmanifest", root), "utf-8"),
  );
  assert.equal(manifest.name, "GUPT");
  assert.equal(manifest.short_name, "GUPT");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");
  const sizes = manifest.icons.map((icon) => icon.sizes);
  assert.ok(sizes.includes("192x192"), "install requires a 192px icon");
  assert.ok(sizes.includes("512x512"), "install requires a 512px icon");
  for (const icon of manifest.icons) {
    assert.ok(existsSync(new URL(`public${icon.src}`, root)), `missing icon ${icon.src}`);
  }
});

test("index.html links the manifest", async () => {
  const html = await readFile(new URL("index.html", root), "utf-8");
  assert.ok(html.includes('<link rel="manifest" href="/manifest.webmanifest" />'));
});

test("the service worker is hand-rolled and stamped by the build", async () => {
  const sw = await readFile(new URL("src/sw.js", root), "utf-8");
  assert.ok(sw.includes(BUILD_ID_TOKEN), "build stamp token must be present");
  assert.ok(!sw.includes("workbox"), "no workbox imports in the hand-rolled worker");
  const rendered = renderServiceWorker(sw, "abc123");
  assert.ok(!rendered.includes(BUILD_ID_TOKEN));
  assert.ok(rendered.includes('"abc123"'), "build id stamped into the worker");
  assert.ok(rendered.includes("gupt-app-${BUILD_ID}"), "app cache is named by build id");
  assert.throws(() => renderServiceWorker("no token here", "abc123"), /missing the/);
});

test("build ids change with the build and stay stable for identical inputs", () => {
  const base = { swSource: "worker code", version: "1.0.0", buildTime: "2026-01-01T00:00:00.000Z" };
  assert.equal(deriveBuildId(base), deriveBuildId({ ...base }));
  assert.notEqual(
    deriveBuildId(base),
    deriveBuildId({ ...base, buildTime: "2026-01-02T00:00:00.000Z" }),
  );
  assert.notEqual(deriveBuildId(base), deriveBuildId({ ...base, swSource: "other code" }));
});

function openDb(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("s");
    req.onsuccess = () => {
      req.result.close();
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
}

async function dbNames() {
  const dbs = await indexedDB.databases();
  return dbs.map((entry) => entry.name);
}

test("deleteAllAppDatabases removes cache and vault databases, nothing else", async () => {
  localStorage.setItem(CACHE_DB_REGISTRY_KEY, JSON.stringify(["gupt_cache_legacyfp"]));
  await openDb("gupt_cache_legacyfp");
  await openDb("gupt_cache_currentfp");
  await openDb("gupt_vault_v1");
  await openDb("someone_elses_db");

  const deleted = await deleteAllAppDatabases(["gupt_vault_v1"]);

  assert.ok(deleted.includes("gupt_cache_legacyfp"));
  assert.ok(deleted.includes("gupt_vault_v1"));
  const names = await dbNames();
  assert.ok(!names.includes("gupt_cache_legacyfp"), "legacy cache db deleted");
  assert.ok(!names.includes("gupt_cache_currentfp"), "current cache db deleted");
  assert.ok(!names.includes("gupt_vault_v1"), "vault db deleted");
  assert.ok(names.includes("someone_elses_db"), "unrelated databases survive");
});
