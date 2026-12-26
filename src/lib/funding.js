const DNS_TXT_DOMAIN = "btc.besoeasy.com";
const LIGHTNING_TXT_DOMAIN = "lightning.besoeasy.com";
const DNS_CACHE_KEY = "gupt_btc_address";
const LIGHTNING_CACHE_KEY = "gupt_lightning_address";
const DNS_CACHE_TTL_MS = 60 * 60 * 1000;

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
