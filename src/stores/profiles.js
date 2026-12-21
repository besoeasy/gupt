import { reactive } from "vue";
import { defineStore } from "pinia";
import { pubkeyName } from "@/lib/crypto";
import { api } from "@/lib/api";
import { getStoredProfile, peekStoredProfile, putStoredProfile } from "@/lib/idb";
import { useContactsStore } from "@/stores/contacts";

const EMPTY_PROFILE = Object.freeze({ name: "", about: "", website: "", picture: "", status: "" });

function hasProfileData(profile) {
  return Boolean(profile && (profile.name || profile.about || profile.status || profile.website));
}

export const useProfileStore = defineStore("profiles", () => {
  const profiles = reactive({});
  const inFlight = new Map();
  // A name you saved for a contact is the one you recognise; it outranks both
  // the peer's self-published profile and the generated fallback everywhere a
  // display name is needed (chat list, header, sender labels, call banners).
  const contacts = useContactsStore();

  async function resolveProfile(pubkey, { forceRefresh = false } = {}) {
    const pk = String(pubkey || "").trim();
    if (!pk) return { ...EMPTY_PROFILE };

    if (!forceRefresh && hasProfileData(profiles[pk])) {
      return profiles[pk];
    }

    if (!forceRefresh) {
      const engineProfile = await api.getEngineProfile(pk).catch(() => null);
      if (hasProfileData(engineProfile)) {
        profiles[pk] = engineProfile;
        return engineProfile;
      }

      const cached = await getStoredProfile(pk).catch(() => null);
      if (hasProfileData(cached)) {
        profiles[pk] = cached;
        return cached;
      }
    }

    const stale = await peekStoredProfile(pk).catch(() => null);
    if (hasProfileData(stale) && !hasProfileData(profiles[pk])) {
      profiles[pk] = stale;
    }

    if (inFlight.has(pk)) {
      return inFlight.get(pk);
    }

    const fetchPromise = (async () => {
      try {
        const remote = await api.fetchPeerProfile(pk).catch(() => null);
        if (hasProfileData(remote)) {
          await putStoredProfile(pk, remote).catch(() => {});
          profiles[pk] = remote;
          return remote;
        }
      } catch (err) {
        // Relay fetch failed; keep stale/fallback
      } finally {
        inFlight.delete(pk);
      }
      return profiles[pk] ?? { ...EMPTY_PROFILE };
    })();

    inFlight.set(pk, fetchPromise);
    return fetchPromise;
  }

  async function fetchProfileDetails(pubkey, options) {
    return resolveProfile(pubkey, options);
  }

  function displayName(pubkey) {
    if (!pubkey) return "";
    const saved = contacts.nameFor(pubkey);
    if (saved) return saved;
    return profiles[pubkey]?.name || pubkeyName(pubkey);
  }

  function profilePicture(_pubkey) {
    return "";
  }

  async function prefetch(pubkeys) {
    const candidates = [...new Set((pubkeys || []).filter(Boolean))];
    const toCheck = candidates.filter((pk) => !inFlight.has(pk) && !hasProfileData(profiles[pk]));
    if (!toCheck.length) return;

    await Promise.allSettled(toCheck.map((pk) => resolveProfile(pk)));
  }

  function clear() {
    for (const key of Object.keys(profiles)) delete profiles[key];
    inFlight.clear();
  }

  return { profiles, displayName, profilePicture, prefetch, fetchProfileDetails, clear };
});
