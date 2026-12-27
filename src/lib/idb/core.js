import { readConfiguredRetentionMs } from "../../config/retention.js";
import { normalizeRelayUrl } from "../../config/servers.js";

// The cache is disposable: relays are the source of truth. The database name is
// derived from STORE_SPECS (see below), so a layout change opens a brand-new
// database and old ones are swept on boot. Never add an upgrade path or a
// migration.
const CACHE_DB_PREFIX = "gupt_cache_";
export const CACHE_DB_REGISTRY_KEY = "gupt_cache_db_names";
const CACHE_OPEN_TIMEOUT_MS = 3000;

// One LRU budget across the media and engine blob tables.
export const CACHE_BUDGET_BYTES = 300 * 1024 * 1024; // 300 MB

export const STAGED_UPLOAD_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const PROFILE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
export const RELAY_STATS_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

export function getMaxCacheAgeMs() {
  return readConfiguredRetentionMs();
}

export function normalizeRelay(relay) {
  return normalizeRelayUrl(relay);
}

const getIdbFactory = () => {
  if (typeof indexedDB !== "undefined") return indexedDB;
  if (typeof window !== "undefined" && window.indexedDB) return window.indexedDB;
  if (typeof self !== "undefined" && self.indexedDB) return self.indexedDB;
  return null;
};

export const STORE_SPECS = {
  mediaCache: {
    keyPath: "key",
    indexes: [
      { name: "type", keyPath: "type" },
      { name: "createdAt", keyPath: "createdAt" },
      { name: "expiresAt", keyPath: "expiresAt" },
      { name: "lastAccessedAt", keyPath: "lastAccessedAt" },
    ],
  },
  roomMeta: {
    keyPath: "roomId",
    indexes: [
      { name: "peerPubkey", keyPath: "peerPubkey" },
      { name: "updatedAt", keyPath: "updatedAt" },
      { name: "lastMessageTs", keyPath: "lastMessageTs" },
      { name: "expiresAt", keyPath: "expiresAt" },
      { name: "unreadCount", keyPath: "unreadCount" },
    ],
  },
  groups: {
    keyPath: "groupId",
    indexes: [
      { name: "updatedAt", keyPath: "updatedAt" },
      { name: "lastMessageTs", keyPath: "lastMessageTs" },
      { name: "createdAt", keyPath: "createdAt" },
      { name: "expiresAt", keyPath: "expiresAt" },
      { name: "unreadCount", keyPath: "unreadCount" },
    ],
  },
  profiles: {
    keyPath: "pubkey",
    indexes: [
      { name: "fetchedAt", keyPath: "fetchedAt" },
      { name: "expiresAt", keyPath: "expiresAt" },
    ],
  },
  syncCursors: {
    keyPath: "peerPubkey",
    indexes: [
      { name: "lastSyncMs", keyPath: "lastSyncMs" },
      { name: "updatedAt", keyPath: "updatedAt" },
    ],
  },
  messageSearch: {
    keyPath: "id",
    indexes: [
      { name: "roomId", keyPath: "roomId" },
      { name: "groupId", keyPath: "groupId" },
      { name: "ts", keyPath: "ts" },
      { name: "expiresAt", keyPath: "expiresAt" },
      { name: "tokens", keyPath: "tokens", options: { multiEntry: true } },
    ],
  },
  relayStats: {
    keyPath: "relay",
    indexes: [
      { name: "updatedAt", keyPath: "updatedAt" },
      { name: "expiresAt", keyPath: "expiresAt" },
    ],
  },
  rawEvents: {
    keyPath: "id",
    indexes: [
      { name: "pubkey", keyPath: "pubkey" },
      { name: "kind", keyPath: "kind" },
      { name: "origin", keyPath: "origin" },
      { name: "peerPubkey", keyPath: "peerPubkey" },
      { name: "roomId", keyPath: "roomId" },
      { name: "groupId", keyPath: "groupId" },
      { name: "type", keyPath: "type" },
      { name: "createdAt", keyPath: "createdAt" },
      { name: "expiresAt", keyPath: "expiresAt" },
      { name: "lastReplicatedAt", keyPath: "lastReplicatedAt" },
      { name: "[kind+createdAt]", keyPath: ["kind", "createdAt"] },
      { name: "[kind+origin+createdAt]", keyPath: ["kind", "origin", "createdAt"] },
      { name: "[roomId+createdAt]", keyPath: ["roomId", "createdAt"] },
      { name: "[groupId+createdAt]", keyPath: ["groupId", "createdAt"] },
      // Reconciliation counts: outbound windows count an owner's rows in a
      // time range without reading them; inbound windows match recipient
      // labels the same way.
      { name: "[pubkey+createdAt]", keyPath: ["pubkey", "createdAt"] },
      { name: "eventLabels", keyPath: "event.labels", options: { multiEntry: true } },
    ],
  },
  engineBlobs: {
    keyPath: "hash",
    indexes: [
      { name: "size", keyPath: "size" },
      { name: "createdAt", keyPath: "createdAt" },
      { name: "expiresAt", keyPath: "expiresAt" },
      { name: "lastAccessedAt", keyPath: "lastAccessedAt" },
    ],
  },
  // Durable send queue: the only rows relays cannot rebuild. Unlike every
  // other store this one is never a cache — entries are blind-appended on the
  // send path (one put, no read-modify-write) and the worker alone drains it
  // through the `nextDue` index, so neither sends nor status reads ever scan
  // the mailbox. `attempts` lives here, not on the rawEvents row, so retries
  // never rewrite history rows.
  outbox: {
    keyPath: "id",
    indexes: [
      { name: "nextDue", keyPath: "nextDue" },
      { name: "createdAt", keyPath: "createdAt" },
      { name: "origin", keyPath: "origin" },
    ],
  },
  meta: {
    keyPath: "key",
    indexes: [],
  },
};

/**
 * IndexedDB only creates stores and indexes inside `onupgradeneeded`, which
 * requires opening with a higher version and therefore a stacked upgrade path
 * per release. The cache is disposable, so the layout is hashed into the
 * database name instead: change `STORE_SPECS` and the next load opens a fresh
 * database, then the sweep deletes the old one.
 *
 * Derived at module load, not at build time: this module is imported by the
 * replication and Rabta workers and by `node --test`, where a bundler define
 * does not exist. Hashing a dozen keys costs microseconds.
 *
 * The projection is order-insensitive, so reordering declarations does not
 * discard anyone's cache — only a real change in stores, key paths or index
 * options does.
 */
function keyPathKey(keyPath) {
  // Brackets keep a compound key (`["a","b"]`) distinct from the literal
  // string "a+b", which would otherwise hash to the same layout.
  return Array.isArray(keyPath) ? `[${keyPath.join("+")}]` : String(keyPath ?? "");
}

function indexFingerprintPart(idx) {
  if (typeof idx === "string") return `${idx}|${keyPathKey(idx)}|0|0`;
  const multiEntry = idx?.options?.multiEntry ? 1 : 0;
  const unique = idx?.options?.unique ? 1 : 0;
  return `${idx.name}|${keyPathKey(idx.keyPath)}|${multiEntry}|${unique}`;
}

function canonicalStoreSpecs(specs) {
  return Object.keys(specs)
    .sort()
    .map((storeName) => {
      const spec = specs[storeName] || {};
      const indexes = (spec.indexes || []).map(indexFingerprintPart).sort();
      return `${storeName}|${keyPathKey(spec.keyPath)}|[${indexes.join(",")}]`;
    })
    .join(";");
}

/** FNV-1a: synchronous on purpose, the name is needed during module init. */
function hashLayout(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** Fingerprint of a store layout. Exported for `test/schema-name.test.js`. */
export function schemaFingerprintOf(specs) {
  return hashLayout(canonicalStoreSpecs(specs));
}

export const SCHEMA_FINGERPRINT = schemaFingerprintOf(STORE_SPECS);
export const APP_CACHE_DB_NAME = `${CACHE_DB_PREFIX}${SCHEMA_FINGERPRINT}`;

class NativeTableQuery {
  constructor(table, indexName, rangeBuilder) {
    this.table = table;
    this.indexName = indexName;
    this.rangeBuilder = rangeBuilder;
    this._filters = [];
    this._until = null;
    this._reverse = false;
    this._limit = null;
    this._sortByField = null;
  }

  filter(predicate) {
    this._filters.push(predicate);
    return this;
  }

  until(predicate) {
    this._until = predicate;
    return this;
  }

  reverse() {
    this._reverse = true;
    return this;
  }

  limit(n) {
    this._limit = n;
    return this;
  }

  sortBy(field) {
    this._sortByField = field;
    return this.toArray().then((rows) =>
      rows.sort((a, b) => {
        const va = a[field] ?? 0;
        const vb = b[field] ?? 0;
        return va < vb ? -1 : va > vb ? 1 : 0;
      }),
    );
  }

  async toArray() {
    const results = [];
    await this.each((item) => {
      results.push(item);
    });
    if (this._sortByField) {
      results.sort((a, b) => {
        const va = a[this._sortByField] ?? 0;
        const vb = b[this._sortByField] ?? 0;
        return va < vb ? -1 : va > vb ? 1 : 0;
      });
    }
    return results;
  }

  async first() {
    const arr = await this.toArray();
    return arr.length ? arr[0] : undefined;
  }

  async count() {
    const arr = await this.toArray();
    return arr.length;
  }

  /**
   * Index-level count: resolves from the IndexedDB count request without
   * reading any values. Only valid when no JS-side filters are set — filters
   * need the row, which is exactly what this avoids.
   */
  async fastCount() {
    if (this._filters.length || this._until || this._limit !== null) {
      throw new Error("fastCount does not support filters, until or limit");
    }
    const db = await this.table.db.getDb();
    if (!db) return 0;
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.table.name, "readonly");
        const store = tx.objectStore(this.table.name);
        const source =
          this.indexName && store.indexNames.contains(this.indexName)
            ? store.index(this.indexName)
            : store;
        const range = typeof this.rangeBuilder === "function" ? this.rangeBuilder() : undefined;
        const req = range === null ? source.count() : source.count(range);
        req.onsuccess = () => resolve(Number(req.result) || 0);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  async delete() {
    const items = await this.toArray();
    const keyPath = STORE_SPECS[this.table.name]?.keyPath || "id";
    const keys = items.map((item) => item[keyPath]).filter((k) => k !== undefined);
    if (!keys.length) return 0;
    await this.table.bulkDelete(keys);
    return keys.length;
  }

  async each(callback) {
    const db = await this.table.db.getDb();
    if (!db) return;

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.table.name, "readonly");
        const store = tx.objectStore(this.table.name);
        const source =
          this.indexName && store.indexNames.contains(this.indexName)
            ? store.index(this.indexName)
            : store;

        const range = typeof this.rangeBuilder === "function" ? this.rangeBuilder() : null;
        const direction = this._reverse ? "prev" : "next";
        const req = source.openCursor(range, direction);

        let count = 0;
        req.onsuccess = (e) => {
          const cursor = e.target.result;
          if (!cursor) {
            resolve();
            return;
          }

          const value = cursor.value;

          if (this._until && this._until(value)) {
            resolve();
            return;
          }

          let pass = true;
          for (const f of this._filters) {
            if (!f(value)) {
              pass = false;
              break;
            }
          }

          if (pass) {
            callback(value);
            count++;
            if (this._limit !== null && count >= this._limit) {
              resolve();
              return;
            }
          }

          cursor.continue();
        };

        req.onerror = () => reject(req.error);
        tx.onerror = () => reject(tx.error);
      } catch (err) {
        reject(err);
      }
    });
  }
}

class NativeWhereBuilder {
  constructor(table, indexName) {
    this.table = table;
    this.indexName = indexName;
  }

  equals(val) {
    return new NativeTableQuery(this.table, this.indexName, () => IDBKeyRange.only(val));
  }

  above(val) {
    return new NativeTableQuery(this.table, this.indexName, () =>
      IDBKeyRange.lowerBound(val, true),
    );
  }

  belowOrEqual(val) {
    return new NativeTableQuery(this.table, this.indexName, () =>
      IDBKeyRange.upperBound(val, false),
    );
  }

  between(lower, upper, includeLower = true, includeUpper = true) {
    return new NativeTableQuery(this.table, this.indexName, () =>
      IDBKeyRange.bound(lower, upper, !includeLower, !includeUpper),
    );
  }

  anyOf(keys) {
    const list = Array.isArray(keys) ? keys : [];
    const query = new NativeTableQuery(this.table, this.indexName, null);
    query.filter((item) => {
      const val = item[this.indexName];
      return list.includes(val);
    });
    return query;
  }

  sortBy(field) {
    const query = new NativeTableQuery(this.table, this.indexName, null);
    return query.sortBy(field);
  }
}

class NativeTable {
  constructor(db, name) {
    this.db = db;
    this.name = name;
  }

  where(indexName) {
    return new NativeWhereBuilder(this, indexName);
  }

  async get(key) {
    const db = await this.db.getDb();
    if (!db) return null;
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.name, "readonly");
        const store = tx.objectStore(this.name);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => reject(req.error);
      } catch (err) {
        resolve(null);
      }
    });
  }

  async put(value) {
    const db = await this.db.getDb();
    if (!db) return null;
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.name, "readwrite");
        const store = tx.objectStore(this.name);
        const req = store.put(value);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  async delete(key) {
    const db = await this.db.getDb();
    if (!db) return null;
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.name, "readwrite");
        const store = tx.objectStore(this.name);
        const req = store.delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      } catch (err) {
        resolve();
      }
    });
  }

  async clear() {
    const db = await this.db.getDb();
    if (!db) return;
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.name, "readwrite");
        const store = tx.objectStore(this.name);
        const req = store.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      } catch (err) {
        resolve();
      }
    });
  }

  async count() {
    const db = await this.db.getDb();
    if (!db) return 0;
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.name, "readonly");
        const store = tx.objectStore(this.name);
        const req = store.count();
        req.onsuccess = () => resolve(req.result || 0);
        req.onerror = () => reject(req.error);
      } catch (err) {
        resolve(0);
      }
    });
  }

  async toArray() {
    const db = await this.db.getDb();
    if (!db) return [];
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.name, "readonly");
        const store = tx.objectStore(this.name);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      } catch (err) {
        resolve([]);
      }
    });
  }

  async each(callback) {
    const query = new NativeTableQuery(this, null, null);
    return query.each(callback);
  }

  async bulkGet(keys) {
    if (!Array.isArray(keys) || !keys.length) return [];
    const db = await this.db.getDb();
    if (!db) return [];
    return Promise.all(keys.map((k) => this.get(k)));
  }

  async bulkPut(items) {
    if (!Array.isArray(items) || !items.length) return;
    const db = await this.db.getDb();
    if (!db) return;
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.name, "readwrite");
        const store = tx.objectStore(this.name);
        for (const item of items) {
          store.put(item);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  async bulkDelete(keys) {
    if (!Array.isArray(keys) || !keys.length) return;
    const db = await this.db.getDb();
    if (!db) return;
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.name, "readwrite");
        const store = tx.objectStore(this.name);
        for (const k of keys) {
          store.delete(k);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      } catch (err) {
        resolve();
      }
    });
  }

  async update(key, changes) {
    const db = await this.db.getDb();
    if (!db) return null;
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.name, "readwrite");
        const store = tx.objectStore(this.name);
        const req = store.get(key);
        req.onsuccess = () => {
          if (!req.result) {
            resolve(0);
            return;
          }
          const updated = Object.assign({}, req.result, changes);
          const putReq = store.put(updated);
          putReq.onsuccess = () => resolve(1);
          putReq.onerror = () => reject(putReq.error);
        };
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Atomic read-modify-write in one readwrite transaction. Concurrent callers
   * on the same store serialize on IndexedDB's transaction lock, so each
   * updater sees the previous caller's write. The updater runs synchronously
   * and returns `{ put, result }` to replace the row, or `{ result }` to leave
   * it untouched; the promise resolves with `result` once the transaction
   * commits.
   */
  async mutate(key, updater) {
    const db = await this.db.getDb();
    if (!db) return undefined;
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.name, "readwrite");
        const store = tx.objectStore(this.name);
        let outcome;
        let failure = null;
        const req = store.get(key);
        req.onsuccess = () => {
          try {
            const decision = updater(req.result ?? null);
            if (!decision) return;
            outcome = decision.result;
            if (decision.put !== undefined) store.put(decision.put);
          } catch (err) {
            failure = err;
            try {
              tx.abort();
            } catch {
              reject(err);
            }
          }
        };
        tx.oncomplete = () => resolve(outcome);
        tx.onerror = () => reject(failure || tx.error || req.error);
        tx.onabort = () => reject(failure || tx.error || new Error("transaction aborted"));
      } catch (err) {
        reject(err);
      }
    });
  }

  async bulkUpdate(updates) {
    if (!Array.isArray(updates) || !updates.length) return;
    // One transaction for the whole batch. The old per-key loop opened a
    // readwrite transaction per row, so a 25-event outbox batch held 25+
    // transactions open while the main thread tried to write — the main
    // source of send stalls colliding with a sync cycle.
    const db = await this.db.getDb();
    if (!db) return;
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.name, "readwrite");
        const store = tx.objectStore(this.name);
        for (const u of updates) {
          if (!u?.key) continue;
          const getReq = store.get(u.key);
          getReq.onsuccess = () => {
            if (!getReq.result) return;
            try {
              store.put(Object.assign({}, getReq.result, u.changes));
            } catch {}
          };
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error("transaction aborted"));
      } catch (err) {
        reject(err);
      }
    });
  }
}

class NativeGuptDb {
  constructor() {
    this._db = null;
    this._initPromise = null;
    this.tables = {};

    for (const name of Object.keys(STORE_SPECS)) {
      this.tables[name] = new NativeTable(this, name);
      this[name] = this.tables[name];
    }
  }

  table(name) {
    return this.tables[name];
  }

  async getDb() {
    const idb = getIdbFactory();
    if (!idb) return null;
    if (this._db) return this._db;
    if (this._initPromise) return this._initPromise;

    const init = new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      };

      // A blocked, corrupt or quota-exceeded database must never hang the UI:
      // fall back to memory-only after a few seconds and retry next call.
      const timer = setTimeout(() => {
        this._initPromise = null;
        finish(null);
      }, CACHE_OPEN_TIMEOUT_MS);

      try {
        // No version argument: a schema change ships as a new database name, so
        // this always opens at version 1 and can never block or downgrade.
        const req = idb.open(APP_CACHE_DB_NAME);

        req.onupgradeneeded = () => {
          const database = req.result;
          for (const [storeName, spec] of Object.entries(STORE_SPECS)) {
            const store = database.createObjectStore(storeName, { keyPath: spec.keyPath });
            for (const idx of spec.indexes) {
              const idxName = typeof idx === "string" ? idx : idx.name;
              const keyPath = typeof idx === "string" ? idx : idx.keyPath;
              const options = typeof idx === "string" ? {} : idx.options || {};
              store.createIndex(idxName, keyPath, options);
            }
          }
        };

        req.onsuccess = () => {
          const database = req.result;
          database.onversionchange = () => {
            // A newer build wants this name; let go instead of blocking it.
            try {
              database.close();
            } catch {
              // Already closed.
            }
            if (this._db === database) this._db = null;
            this._initPromise = null;
          };
          this._db = database;
          rememberCacheDbName(APP_CACHE_DB_NAME);
          void sweepOldCacheDbs(APP_CACHE_DB_NAME).catch(() => {});
          finish(database);
        };

        req.onerror = () => {
          this._initPromise = null;
          finish(null);
        };

        req.onblocked = () => {
          this._initPromise = null;
          finish(null);
        };
      } catch {
        this._initPromise = null;
        finish(null);
      }
    });

    this._initPromise = init;
    return init;
  }

  async open() {
    return this.getDb();
  }

  close() {
    if (this._db) {
      try {
        this._db.close();
      } catch {
        // Already closed.
      }
    }
    this._db = null;
    this._initPromise = null;
  }

  async transaction(mode, tableNames, callback) {
    return callback();
  }
}

export const db = new NativeGuptDb();
export let dbOwnerPubkey = null;

export function setDbOwnerPubkey(value) {
  dbOwnerPubkey = value;
}

function getLocalStorage() {
  try {
    if (typeof localStorage !== "undefined" && localStorage) return localStorage;
  } catch {
    // Access throws in private mode or when storage is disabled.
  }
  return null;
}

function readCacheDbRegistry() {
  const ls = getLocalStorage();
  if (!ls) return [];
  try {
    const parsed = JSON.parse(ls.getItem(CACHE_DB_REGISTRY_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((name) => typeof name === "string") : [];
  } catch {
    return [];
  }
}

function writeCacheDbRegistry(names, currentName = APP_CACHE_DB_NAME, { trim = true } = {}) {
  const ls = getLocalStorage();
  if (!ls) return;
  try {
    // Untrimmed writes preserve names whose database deletion is still
    // pending (blocked by another tab): trimming them away here would
    // forget an orphaned full-size database forever on Firefox, where
    // the registry is the only listing available.
    const value = trim
      ? trimCacheDbRegistry(names, currentName)
      : [...new Set((Array.isArray(names) ? names : []).filter((n) => typeof n === "string" && n))];
    if (currentName && !value.includes(currentName)) value.push(currentName);
    // Even untrimmed (deletion-pending) writes stay bounded: keep the
    // current name plus the newest pending ones.
    const capped =
      value.length > CACHE_DB_REGISTRY_HARD_MAX
        ? [
            ...value.filter((n) => n !== currentName).slice(-(CACHE_DB_REGISTRY_HARD_MAX - 1)),
            ...(currentName ? [currentName] : []),
          ]
        : value;
    ls.setItem(CACHE_DB_REGISTRY_KEY, JSON.stringify(capped));
  } catch {
    // Registry is a Firefox fallback only; ignore quota errors.
  }
}

/**
 * The registry is only a fallback for browsers where `indexedDB.databases()`
 * throws (Firefox), so it needs the current name and a little history — never
 * a growing list. Keeps the newest epochs and always the current one, unless
 * the caller is clearing it deliberately (`deleteCacheDatabase`).
 */
const CACHE_DB_REGISTRY_MAX = 4;
// Absolute ceiling for untrimmed writes (names whose deletion is still
// pending): bounded growth while never dropping a pending name silently
// under normal churn.
const CACHE_DB_REGISTRY_HARD_MAX = 32;

export function trimCacheDbRegistry(names, currentName = APP_CACHE_DB_NAME) {
  const unique = [
    ...new Set((Array.isArray(names) ? names : []).filter((n) => typeof n === "string" && n)),
  ];
  if (!unique.length) return [];
  // Names are layout hashes, so they carry no age; the registry is appended in
  // creation order (`rememberCacheDbName`), which is what makes "last four"
  // mean "newest four".
  const keep = unique.slice(-CACHE_DB_REGISTRY_MAX);
  if (!keep.includes(currentName)) {
    if (keep.length >= CACHE_DB_REGISTRY_MAX) keep.shift();
    keep.push(currentName);
  }
  return keep;
}

function rememberCacheDbName(name) {
  if (!name) return;
  const names = readCacheDbRegistry();
  if (names.includes(name)) return;
  // No trim here: getDb sweeps right after remembering, and trimming first
  // could drop a stale name before anyone attempted to delete it.
  writeCacheDbRegistry([...names, name], name, { trim: false });
}

/** Pure: every cache database name except the one this build uses. */
export function selectStaleCacheDbNames(names, currentName = APP_CACHE_DB_NAME) {
  return (Array.isArray(names) ? names : []).filter(
    (name) => typeof name === "string" && name.startsWith(CACHE_DB_PREFIX) && name !== currentName,
  );
}

async function listCacheDbNames() {
  const idb = getIdbFactory();
  if (idb?.databases) {
    try {
      const databases = await idb.databases();
      const names = (databases || []).map((entry) => entry?.name).filter(Boolean);
      if (names.length) return names;
    } catch {
      // Firefox throws here; the registry covers what this app created.
    }
  }
  return readCacheDbRegistry();
}

/**
 * Best-effort delete: resolves with whether the database is actually gone.
 * A blocked delete (another tab still holds the database open) must stay
 * visible as not-deleted — callers keep its registry entry so the next
 * boot retries, instead of forgetting a full-size orphan database.
 */
function deleteIdbByName(idb, name) {
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(value);
    };
    try {
      const req = idb.deleteDatabase(name);
      req.onsuccess = () => finish(true);
      req.onerror = () => finish(false);
      // Blocked only means another connection is still open (often this
      // tab's own, which closes on versionchange). The delete completes
      // when they let go, so wait briefly instead of reporting failure.
      req.onblocked = () => {
        timer = setTimeout(() => finish(false), 3000);
      };
    } catch {
      finish(false);
    }
  });
}

/**
 * Delete every `gupt_cache_*` database except the current one. Fire and forget:
 * a database another tab still holds open cannot be deleted yet, so its name
 * stays in the registry and the next boot retries — it costs disk until then,
 * never data. Only names confirmed deleted leave the registry.
 */
export async function sweepOldCacheDbs(currentName = APP_CACHE_DB_NAME) {
  const idb = getIdbFactory();
  if (!idb) return [];
  const stale = selectStaleCacheDbNames(await listCacheDbNames(), currentName);
  if (!stale.length) return [];
  const outcomes = await Promise.all(
    stale.map(async (name) => [name, await deleteIdbByName(idb, name)]),
  );
  const deleted = outcomes.filter(([, ok]) => ok).map(([name]) => name);
  // Prune only databases that are actually gone. Blocked or failed deletes
  // keep their registry entry (untrimmed) so the next boot retries them;
  // Chromium also re-discovers them via indexedDB.databases().
  const deletedSet = new Set(deleted);
  writeCacheDbRegistry(
    readCacheDbRegistry().filter((name) => !deletedSet.has(name)),
    currentName,
    { trim: false },
  );
  return deleted;
}

/** Delete every cache database this app created, including the current one. */
export async function deleteCacheDatabase() {
  const idb = getIdbFactory();
  if (!idb) return [];
  // The outbox is durable, not cache: carry unsent rows across the delete.
  const pending = await db.outbox.toArray().catch(() => []);
  db.close();
  const names = await listCacheDbNames();
  const targets = new Set(
    names.filter((name) => typeof name === "string" && name.startsWith(CACHE_DB_PREFIX)),
  );
  targets.add(APP_CACHE_DB_NAME);
  const deleted = [];
  for (const name of targets) {
    // Only databases that are actually gone leave the registry; blocked
    // ones stay listed so the next boot's sweep retries them.
    if (await deleteIdbByName(idb, name)) deleted.push(name);
  }
  const deletedSet = new Set(deleted);
  writeCacheDbRegistry(
    readCacheDbRegistry().filter((name) => !deletedSet.has(name)),
    APP_CACHE_DB_NAME,
    { trim: false },
  );
  if (pending.length) {
    await db.outbox.bulkPut(pending).catch(() => {});
  }
  return deleted;
}

/**
 * Delete every database this app owns, cache and vault alike, with no
 * carry-over. The PWA update path calls this before reloading into the new
 * build: schema changes ship as a new database name, so the old one only
 * ever needs deleting, never migrating. `extraNames` covers databases owned
 * by other modules (the vault) without this layer naming them.
 */
export async function deleteAllAppDatabases(extraNames = []) {
  const idb = getIdbFactory();
  if (!idb) return [];
  db.close();
  const extras = (Array.isArray(extraNames) ? extraNames : []).filter(
    (name) => typeof name === "string" && name,
  );
  const targets = new Set([APP_CACHE_DB_NAME, ...readCacheDbRegistry(), ...extras]);
  try {
    const databases = (await idb.databases?.()) || [];
    for (const entry of databases) {
      const name = entry?.name;
      if (typeof name === "string" && (name.startsWith(CACHE_DB_PREFIX) || extras.includes(name))) {
        targets.add(name);
      }
    }
  } catch {
    // Firefox throws here; the registry plus extras still cover known names.
  }
  const candidates = [...targets].filter(
    (name) =>
      name === APP_CACHE_DB_NAME || name.startsWith(CACHE_DB_PREFIX) || extras.includes(name),
  );
  const deleted = [];
  for (const name of candidates) {
    if (await deleteIdbByName(idb, name)) deleted.push(name);
  }
  return deleted;
}

export function now() {
  return Date.now();
}

export function toNumber(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

export function createExpiry(createdAt, ttl = getMaxCacheAgeMs()) {
  const normalizedCreatedAt = Math.max(0, toNumber(createdAt, now()));
  return {
    createdAt: normalizedCreatedAt,
    expiresAt: normalizedCreatedAt + ttl,
  };
}

export function isFresh(entry) {
  return Boolean(entry) && toNumber(entry.expiresAt, 0) > now();
}

export function estimateValueBytes(value) {
  if (value == null) return 0;
  if (value instanceof ArrayBuffer) return value.byteLength;
  if (ArrayBuffer.isView(value)) return value.byteLength;
  if (typeof value === "string") return new TextEncoder().encode(value).length;
  if (typeof value === "number") return 8;
  if (typeof value === "boolean") return 4;
  if (Array.isArray(value))
    return value.reduce((total, entry) => total + estimateValueBytes(entry), 0);
  if (typeof value === "object") {
    return Object.entries(value).reduce(
      (total, [key, entry]) => total + estimateValueBytes(key) + estimateValueBytes(entry),
      0,
    );
  }
  return 0;
}

export function uniqueIds(ids) {
  return [...new Set((Array.isArray(ids) ? ids : []).filter(Boolean))];
}

export function normalizeOwner(pubkey) {
  return String(pubkey || "")
    .trim()
    .toLowerCase()
    .replace(/^ed25519:/, "");
}

export function resolveDbOwner() {
  return dbOwnerPubkey;
}
