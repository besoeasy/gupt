import { ref, computed, watch, onBeforeUnmount } from "vue";
import { addPeerContact } from "@/lib/contacts";
import { useContactsStore } from "@/stores/contacts";
import { triggerHaptic, HAPTIC } from "@/lib/haptics";

// "Add to contacts" for the DM peer: one tap saves the peer to the encrypted
// address book. Each side saves independently; no request handshake.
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
  const contactSaving = ref(false);
  const contactSaved = ref(false);
  let contactSavedTimer = null;

  const peerContact = computed(() => {
    if (isGroup.value || !peerPubkey.value) return null;
    return contactsStore.contactFor(peerPubkey.value);
  });

  watch(
    [peerPubkey, () => identity.pubkeyHex, isGroup],
    () => {
      contactSaved.value = false;
      if (isGroup.value || !peerPubkey.value) return;
      void contactsStore.ensureLoaded(identity).catch(() => {});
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
