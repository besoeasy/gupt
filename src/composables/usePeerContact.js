import { ref, computed, watch, onBeforeUnmount } from "vue";
import { addPeerContact } from "@/lib/contacts";
import { useContactsStore } from "@/stores/contacts";
import { triggerHaptic, HAPTIC } from "@/lib/haptics";
import {
  CONTACT_REQUEST_TYPE,
  contactLinkState,
  findPendingIncomingRequest,
  isContactRequestHandled,
  markContactRequestsHandled,
  normalizeContactLink,
} from "@/lib/contactLink";
import { acceptContactRequest, sendContactRequest } from "@/lib/contactRequests";

// Contact link state for a DM peer: local address book record, handshake
// timestamps, pending incoming request card, and the request/accept actions.
export function usePeerContact({
  identity,
  peerPubkey,
  isGroup,
  messages,
  displayName,
  initPromise,
  drawerOpen,
  router,
  onError,
}) {
  const contactsStore = useContactsStore();
  const contactSaving = ref(false);
  const contactSaved = ref(false);
  const requestSending = ref(false);
  const handlingRequest = ref(false);
  const handledTick = ref(0);
  let contactSavedTimer = null;

  const peerContact = computed(() => {
    if (isGroup.value || !peerPubkey.value) return null;
    return contactsStore.contactFor(peerPubkey.value);
  });

  watch(
    [peerPubkey, () => identity.pubkeyHex, isGroup],
    () => {
      contactSaved.value = false;
      requestSending.value = false;
      handlingRequest.value = false;
      if (isGroup.value || !peerPubkey.value) return;
      void contactsStore.ensureLoaded(identity).catch(() => {});
    },
    { immediate: true },
  );

  const isPeerContact = computed(() => Boolean(peerContact.value) || contactSaved.value);
  const link = computed(() => normalizeContactLink(peerContact.value?.link));

  const pendingIncomingRequest = computed(() => {
    if (isGroup.value) return null;
    handledTick.value;
    return findPendingIncomingRequest(messages?.value || [], {
      isHandled: isContactRequestHandled,
    });
  });

  const contactState = computed(() =>
    contactLinkState({
      isContact: isPeerContact.value,
      link: link.value,
      hasIncomingRequest: Boolean(pendingIncomingRequest.value),
    }),
  );

  function incomingRequestIds() {
    return (messages?.value || [])
      .filter((row) => row && !row.mine && row.type === CONTACT_REQUEST_TYPE && row.id)
      .map((row) => row.id);
  }

  function isIncomingRequestHandled(rowId) {
    handledTick.value;
    return isContactRequestHandled(rowId);
  }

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

  async function handleSendContactRequest() {
    if (requestSending.value) return false;
    await initPromise;
    const peer = peerPubkey.value;
    if (!peer) return false;
    requestSending.value = true;
    onError("");
    try {
      const saved = await sendContactRequest(identity, peer, {
        name: displayName(peer),
      });
      if (saved) contactsStore.upsert(saved);
      triggerHaptic(HAPTIC.success);
      return true;
    } catch (err) {
      onError(err?.message || "Could not send contact request.");
      return false;
    } finally {
      requestSending.value = false;
    }
  }

  async function handleAcceptContactRequest(message = null) {
    if (handlingRequest.value) return false;
    await initPromise;
    const peer = peerPubkey.value;
    if (!peer) return false;
    const request = message || pendingIncomingRequest.value;
    const requestTs = Number(request?.ts || request?.created_at || 0);
    handlingRequest.value = true;
    onError("");
    try {
      const saved = await acceptContactRequest(identity, peer, {
        name: displayName(peer),
        requestTs,
        requestIds: incomingRequestIds(),
      });
      if (saved) contactsStore.upsert(saved);
      handledTick.value++;
      triggerHaptic(HAPTIC.success);
      return true;
    } catch (err) {
      onError(err?.message || "Could not accept the contact request.");
      return false;
    } finally {
      handlingRequest.value = false;
    }
  }

  function handleIgnoreContactRequest(message = null) {
    const ids = incomingRequestIds();
    if (!ids.length && message?.id) ids.push(message.id);
    markContactRequestsHandled(ids, "ignored");
    handledTick.value++;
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
    link,
    contactState,
    pendingIncomingRequest,
    contactSaving,
    contactSaved,
    requestSending,
    handlingRequest,
    isPeerContact,
    isIncomingRequestHandled,
    handleAddContact,
    handleSendContactRequest,
    handleAcceptContactRequest,
    handleIgnoreContactRequest,
    openPeerProfile,
  };
}
