import { ref, computed, watch, onBeforeUnmount } from "vue";
import { addPeerContact, getContactForPeer } from "@/lib/contacts";
import { useContactsStore } from "@/stores/contacts";
import { triggerHaptic, HAPTIC } from "@/lib/haptics";

// "Add to contacts" for the DM peer: a DM is often the first place a key
// becomes a person. The header/drawer offer a one-tap save to the encrypted
// address book and disappear once a contact carrying the same public key
// exists.
export function usePeerContact({
  identity,
  peerPubkey,
  isGroup,
  displayName,
  initPromise,
  drawerOpen,
  router,
  onError,
}) {
  const contactsStore = useContactsStore();
  const peerContact = ref(null);
  const contactSaving = ref(false);
  const contactSaved = ref(false);
  let contactSavedTimer = null;

  async function loadPeerContact() {
    if (isGroup.value || !peerPubkey.value || !identity.pubkeyHex || !identity.privkeyHex) {
      peerContact.value = null;
      return;
    }
    try {
      peerContact.value = await getContactForPeer(
        identity.privkeyHex,
        identity.pubkeyHex,
        peerPubkey.value,
      );
    } catch {
      peerContact.value = null;
    }
  }

  watch(
    [peerPubkey, () => identity.pubkeyHex, isGroup],
    () => {
      contactSaved.value = false;
      void loadPeerContact();
    },
    { immediate: true },
  );

  const isPeerContact = computed(() => Boolean(peerContact.value) || contactSaved.value);

  async function handleAddContact() {
    if (isPeerContact.value || contactSaving.value) return;
    await initPromise;
    const peer = peerPubkey.value;
    if (!peer) return;
    contactSaving.value = true;
    onError("");
    try {
      const saved = await addPeerContact(identity.privkeyHex, identity.pubkeyHex, {
        pubkey: peer,
        name: displayName(peer),
      });
      peerContact.value = saved || null;
      if (saved) contactsStore.upsert(saved);
      contactSaved.value = true;
      triggerHaptic(HAPTIC.success);
      clearTimeout(contactSavedTimer);
      contactSavedTimer = setTimeout(() => {
        contactSaved.value = false;
      }, 2200);
    } catch (err) {
      onError(err?.message || "Could not add this contact.");
    } finally {
      contactSaving.value = false;
    }
  }

  function openPeerProfile() {
    if (!peerPubkey.value) return;
    drawerOpen.value = false;
    router.push(`/profile/${peerPubkey.value}`);
  }

  onBeforeUnmount(() => {
    clearTimeout(contactSavedTimer);
  });

  return {
    peerContact,
    contactSaving,
    contactSaved,
    isPeerContact,
    handleAddContact,
    openPeerProfile,
  };
}
