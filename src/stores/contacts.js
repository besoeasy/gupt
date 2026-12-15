import { reactive, ref } from "vue";
import { defineStore } from "pinia";
import { normalizePubkey } from "@/lib/crypto";
import { fetchContacts, getContactsCached } from "@/lib/contacts";

/**
 * The saved address book, kept in memory for the whole app.
 *
 * Chat rows, headers, sender names and call banners all resolve names through
 * `useProfileStore().displayName`, which asks this store first: a name you
 * chose for a contact always beats the peer's own profile name or the
 * generated `adjective-noun-123` fallback. The relays are still the truth; this
 * store is a disposable cache and reloads on the next account start.
 */
export const useContactsStore = defineStore("contacts", () => {
  const items = ref([]);
  const byPubkey = reactive(new Map());
  const loadedFor = ref("");
  const loading = ref(false);
  let inflight = null;

  function apply(list) {
    const next = Array.isArray(list) ? list : [];
    items.value = next;
    byPubkey.clear();
    for (const item of next) {
      const key = normalizePubkey(item?.pubkey);
      if (key) byPubkey.set(key, item);
    }
  }

  /** The saved name for a peer key, or "" when this key is not a contact. */
  function nameFor(pubkey) {
    const key = normalizePubkey(pubkey);
    if (!key) return "";
    return String(byPubkey.get(key)?.name || "").trim();
  }

  function contactFor(pubkey) {
    const key = normalizePubkey(pubkey);
    return key ? byPubkey.get(key) || null : null;
  }

  async function ensureLoaded(identity, { force = false } = {}) {
    const account = identity?.pubkeyHex || "";
    if (!account || !identity?.privkeyHex) return;
    if (!force && loadedFor.value === account) return;
    if (inflight) return inflight;

    loading.value = true;
    inflight = (async () => {
      try {
        const cached = await getContactsCached(identity.privkeyHex, identity.pubkeyHex);
        if (cached) apply(cached.items || []);
        const live = await fetchContacts(identity.privkeyHex, identity.pubkeyHex);
        apply(live);
        loadedFor.value = account;
      } catch {
        // A relay hiccup must not break chat names: the cached copy stays.
      } finally {
        loading.value = false;
        inflight = null;
      }
    })();
    return inflight;
  }

  /** Keep the in-memory copy in step with a save on the contacts route. */
  function upsert(item) {
    if (!item?.id) return;
    const next = [...items.value];
    const index = next.findIndex((entry) => entry.id === item.id);
    if (index === -1) next.unshift(item);
    else next[index] = item;
    apply(next);
  }

  function removeById(id) {
    if (!id) return;
    apply(items.value.filter((item) => item.id !== id));
  }

  function clear() {
    items.value = [];
    byPubkey.clear();
    loadedFor.value = "";
    loading.value = false;
    inflight = null;
  }

  return {
    items,
    byPubkey,
    loading,
    loadedFor,
    apply,
    nameFor,
    contactFor,
    ensureLoaded,
    upsert,
    removeById,
    clear,
  };
});
