const DNS_TXT_DOMAIN = "btc.besoeasy.com";
const LIGHTNING_TXT_DOMAIN = "lightning.besoeasy.com";
const DNS_CACHE_KEY = "gupt_btc_address";
const LIGHTNING_CACHE_KEY = "gupt_lightning_address";
const DNS_CACHE_TTL_MS = 60 * 60 * 1000;

export const GOAL_SAT = 500_000;
export const MAX_WAIT_SEC = 20;

const STATS_CACHE_KEY = "gupt_funding_stats";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

async function fetchTxtFromDns(domain, cacheKey) {
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const { ts, address } = JSON.parse(cached);
      if (Date.now() - ts < DNS_CACHE_TTL_MS) return address || null;
    }
  } catch {}

  try {
    const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${domain}&type=TXT`, {
      headers: { Accept: "application/dns-json" },
    });
    if (!res.ok) throw new Error("DNS query failed");
    const data = await res.json();

    const raw = data?.Answer?.find((r) => r.type === 16)?.data ?? "";
    const address = raw.replace(/^"|"$/g, "").trim() || null;
    localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), address }));
    return address;
  } catch {
    return null;
  }
}

export async function getFundingAddress() {
  return fetchTxtFromDns(DNS_TXT_DOMAIN, DNS_CACHE_KEY);
}

/** Lightning address (e.g. `name@wallet.example`) from the TXT record. */
export async function getLightningAddress() {
  const raw = await fetchTxtFromDns(LIGHTNING_TXT_DOMAIN, LIGHTNING_CACHE_KEY);
  if (!raw) return null;
  const address = raw.trim();
  // Accept either a bare Lightning address or a lightning: URI.
  const bare = address.replace(/^lightning:/i, "").trim();
  return /^[^\s@]+@[^\s@]+$/.test(bare) ? bare : null;
}

async function fetchWithTimeout(url, { timeoutMs = 8000, ...init } = {}) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

const PROVIDERS = [
  {
    name: "mempool.space",
    async fetch(address) {
      return fetchWithTimeout(`https://mempool.space/api/address/${address}/txs`);
    },
  },
  {
    name: "blockstream",
    async fetch(address) {
      return fetchWithTimeout(`https://blockstream.info/api/address/${address}/txs`);
    },
  },
  {
    name: "blockchain.info",
    async fetch(address) {
      const data = await fetchWithTimeout(`https://blockchain.info/rawaddr/${address}?limit=50`);
      const txs = data?.txs ?? [];
      return txs.map((tx) => ({
        status: { block_time: tx?.time ?? 0 },
        vout: (tx?.out ?? []).map((o) => ({
          scriptpubkey_address: o?.addr ?? "",
          value: o?.value ?? 0,
        })),
      }));
    },
  },
  {
    name: "blockchair",
    async fetch(address) {
      const data = await fetchWithTimeout(
        `https://api.blockchair.com/bitcoin/dashboards/address/${address}?limit=20`,
      );
      const tx = data?.data?.[address];
      if (!tx) return [];
      return (tx.transactions ?? []).map((ref) => ({
        status: { block_time: ref?.time ?? 0 },
        vout:
          ref?.outputs?.map?.((o) => ({
            scriptpubkey_address: o?.recipient ?? "",
            value: o?.value ?? 0,
          })) ?? [],
      }));
    },
  },
];

async function fetchTxs(address) {
  for (const provider of PROVIDERS) {
    try {
      const txs = await provider.fetch(address);
      if (Array.isArray(txs) && txs.length > 0) return txs;
    } catch {
      // try next provider
    }
  }
  return null;
}

export async function getMonthlyStats({ force = false } = {}) {
  if (force) localStorage.removeItem(STATS_CACHE_KEY);

  try {
    const cached = localStorage.getItem(STATS_CACHE_KEY);
    if (cached) {
      const { ts, receivedSat } = JSON.parse(cached);
      if (Date.now() - ts < CACHE_TTL_MS) {
        return { receivedSat, goalSat: GOAL_SAT, verified: true };
      }
    }
  } catch {}

  const address = await getFundingAddress();
  if (!address) return { receivedSat: 0, goalSat: GOAL_SAT, verified: false };

  const txs = await fetchTxs(address);
  if (!txs) return { receivedSat: 0, goalSat: GOAL_SAT, verified: false };

  const now = new Date();
  const monthStart = Math.floor(new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000);

  const receivedSat = txs
    .filter((tx) => (tx.status?.block_time ?? 0) >= monthStart)
    .reduce((sum, tx) => {
      const out = tx.vout
        .filter((o) => o.scriptpubkey_address === address)
        .reduce((s, o) => s + o.value, 0);
      return sum + out;
    }, 0);

  localStorage.setItem(STATS_CACHE_KEY, JSON.stringify({ ts: Date.now(), receivedSat }));
  return { receivedSat, goalSat: GOAL_SAT, verified: true };
}

export function getCachedMonthlyStatsSync() {
  try {
    const cached = localStorage.getItem(STATS_CACHE_KEY);
    if (cached) {
      const { ts, receivedSat } = JSON.parse(cached);
      if (Date.now() - ts < CACHE_TTL_MS) {
        return { receivedSat, goalSat: GOAL_SAT, verified: true };
      }
    }
  } catch {}
  return null;
}
