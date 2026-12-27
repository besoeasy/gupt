<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  ScanLine,
  Tag,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from "@/icons";
import AppAlertBanner from "@/components/AppAlertBanner.vue";
import AppConfirmDialog from "@/components/AppConfirmDialog.vue";
import ContactAvatar from "@/components/ContactAvatar.vue";
import ChatCallGateSheet from "@/components/chatv2/ChatCallGateSheet.vue";
import QrScanSheet from "@/components/QrScanSheet.vue";
import RelayEventLink from "@/components/RelayEventLink.vue";
import { useCallNavigation } from "@/composables/useCallNavigation";
import { useDirtyGuard } from "@/composables/useDirtyGuard";
import { useOpenConversation } from "@/composables/useOpenConversation";
import { copyToClipboard } from "@/lib/clipboard";
import { normalizePubkey, shortId } from "@/lib/crypto";
import { contactLinkState, normalizeContactLink } from "@/lib/contactLink";
import { sendContactRequest } from "@/lib/contactRequests";
import { formatCoords, osmMapUrl } from "@/lib/location";
import { parseQrPayload } from "@/lib/qr/payload";
import { relativeTime } from "@/lib/relativeTime";
import { useContactsStore } from "@/stores/contacts";
import { useIdentityStore } from "@/stores/identity";
import { useProfileStore } from "@/stores/profiles";
import {
  contactToVCard,
  deleteContact,
  fetchContacts,
  getContactsCached,
  normalizeContactTags,
  parseContactTagsInput,
  saveContact,
} from "@/lib/contacts";

const route = useRoute();
const router = useRouter();
const identity = useIdentityStore();
const contactsStore = useContactsStore();
const profiles = useProfileStore();
const { openDmWith } = useOpenConversation();
const { openCallSurface } = useCallNavigation();

const contactId = computed(() => route.params.id || "");
const isNew = computed(() => !contactId.value || route.path === "/contacts/new");

const isLoading = ref(!isNew.value);
const isSaving = ref(false);
const error = ref("");
const showDeleteConfirm = ref(false);
const showScanner = ref(false);
const contactItem = ref(null);
const existingItems = ref([]);
const isEditing = ref(false);
const openingChat = ref(false);
const startingCall = ref(false);
const requestSaving = ref(false);
const callGateOpen = ref(false);
const copiedField = ref("");
const profile = ref({ name: "", about: "", status: "", picture: "" });
let copyTimer = null;

const form = ref({
  name: "",
  pubkey: "",
  emails: [""],
  phones: [""],
  locationLabel: "",
  locationLat: "",
  locationLon: "",
  fields: [],
  notes: "",
  tags: [],
});
const tagDraft = ref("");
const fieldKeyDraft = ref("");
const fieldValueDraft = ref("");

const dirtySnapshot = computed(() => ({
  form: form.value,
  tagDraft: tagDraft.value,
  fieldKeyDraft: fieldKeyDraft.value,
  fieldValueDraft: fieldValueDraft.value,
}));
const { markClean } = useDirtyGuard(dirtySnapshot, { enabled: () => isEditing.value });

const linkedKey = computed(() => normalizePubkey(form.value.pubkey));
const pubkeyInvalid = computed(
  () => Boolean(String(form.value.pubkey || "").trim()) && !linkedKey.value,
);
const duplicateContact = computed(() => {
  const key = linkedKey.value;
  if (!key) return null;
  return (
    existingItems.value.find(
      (item) => item.id !== contactId.value && normalizePubkey(item.pubkey) === key,
    ) || null
  );
});
const canSave = computed(() => !pubkeyInvalid.value && !duplicateContact.value);

const readKey = computed(() => normalizePubkey(contactItem.value?.pubkey));
const contactLink = computed(() => normalizeContactLink(contactItem.value?.link));
const contactState = computed(() =>
  contactLinkState({ isContact: Boolean(contactItem.value), link: contactLink.value }),
);
const readShortKey = computed(() => (readKey.value ? shortId(readKey.value, 10, 8) : ""));
const profileLink = computed(() => (readKey.value ? `/profile/${readKey.value}` : ""));
const readSubtitle = computed(() => {
  const item = contactItem.value;
  if (!item) return "";
  return item.emails?.[0] || item.phones?.[0] || item.location?.label || "";
});
const readLocationText = computed(() => {
  const location = contactItem.value?.location;
  if (!location) return "";
  return location.label || formatCoords(location.lat, location.lon);
});
const readCoords = computed(() => {
  const location = contactItem.value?.location;
  if (!location) return "";
  const text = formatCoords(location.lat, location.lon);
  return text && text !== readLocationText.value ? text : "";
});
const readMapUrl = computed(() => {
  const location = contactItem.value?.location;
  return location ? osmMapUrl(location.lat, location.lon) : "";
});
const readCreated = computed(() =>
  relativeTime(contactItem.value?.createdAt || contactItem.value?.updatedAt),
);
const readUpdated = computed(() => relativeTime(contactItem.value?.updatedAt));

function fillForm(item) {
  form.value = {
    name: item?.name || "",
    pubkey: item?.pubkey || "",
    emails: item?.emails?.length ? [...item.emails] : [""],
    phones: item?.phones?.length ? [...item.phones] : [""],
    locationLabel: item?.location?.label || "",
    locationLat: item?.location?.lat ?? "",
    locationLon: item?.location?.lon ?? "",
    fields: (item?.fields || []).map((f) => ({ key: f.key || "", value: f.value || "" })),
    notes: item?.notes || "",
    tags: [...(item?.tags || [])],
  };
  tagDraft.value = "";
  fieldKeyDraft.value = "";
  fieldValueDraft.value = "";
}

function upsertLocal(items, item) {
  const index = items.findIndex((entry) => entry.id === item.id);
  if (index === -1) return [item, ...items];
  const next = [...items];
  next[index] = item;
  return next;
}

async function loadProfile(key) {
  if (!key) {
    profile.value = { name: "", about: "", status: "", picture: "" };
    return;
  }
  try {
    const result = await profiles.fetchProfileDetails(key);
    if (key !== linkedKey.value) return;
    profile.value = result || { name: "", about: "", status: "", picture: "" };
  } catch {
    // A profile is decoration; the saved contact sheet stays usable offline.
  }
}

watch(linkedKey, (key) => {
  void loadProfile(key);
});

onMounted(async () => {
  if (isNew.value) {
    isEditing.value = true;
    isLoading.value = false;
    const cached = await getContactsCached(identity.privkeyHex, identity.pubkeyHex);
    existingItems.value = cached?.items || [];
    if (!cached) {
      fetchContacts(identity.privkeyHex, identity.pubkeyHex)
        .then((items) => (existingItems.value = items))
        .catch(() => {});
    }
    return;
  }

  isLoading.value = true;
  try {
    const cached = await getContactsCached(identity.privkeyHex, identity.pubkeyHex);
    existingItems.value = cached?.items || [];
    let item = (cached?.items || []).find((c) => c.id === contactId.value);
    if (!item) {
      const live = await fetchContacts(identity.privkeyHex, identity.pubkeyHex);
      existingItems.value = live;
      item = live.find((c) => c.id === contactId.value);
    }
    if (!item) {
      error.value = "Contact not found or has been deleted.";
      return;
    }
    contactItem.value = item;
    fillForm(item);
    markClean();
  } catch (err) {
    error.value = err?.message || "Failed to load contact.";
  } finally {
    isLoading.value = false;
  }
});

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer);
});

function addTagFromDraft() {
  const parsed = parseContactTagsInput(tagDraft.value);
  if (!parsed.length) return;
  form.value.tags = normalizeContactTags([...form.value.tags, ...parsed]);
  tagDraft.value = "";
}

function addFieldFromDraft() {
  const key = fieldKeyDraft.value.trim().slice(0, 40);
  const value = fieldValueDraft.value.trim().slice(0, 500);
  if (!value) return;
  form.value.fields.push({ key: key || `field-${form.value.fields.length + 1}`, value });
  fieldKeyDraft.value = "";
  fieldValueDraft.value = "";
}

function buildLocation() {
  const label = form.value.locationLabel.trim();
  const latRaw = String(form.value.locationLat).trim();
  const lonRaw = String(form.value.locationLon).trim();
  if (!label && !latRaw && !lonRaw) return null;
  const out = {};
  if (label) out.label = label;
  if (latRaw) out.lat = Number(latRaw);
  if (lonRaw) out.lon = Number(lonRaw);
  return out;
}

async function copyValue(val, name) {
  if (!val) return;
  await copyToClipboard(String(val));
  copiedField.value = name;
  if (copyTimer) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => (copiedField.value = ""), 1600);
}

async function openChat() {
  const key = readKey.value;
  if (!key || openingChat.value) return;
  openingChat.value = true;
  error.value = "";
  try {
    await identity.init();
    if (!identity.isReady) return;
    await openDmWith(identity, key, { label: contactItem.value?.name || "" });
  } catch (err) {
    error.value = err?.message || "Could not open the chat.";
  } finally {
    openingChat.value = false;
  }
}

async function runStartCall() {
  const key = readKey.value;
  if (!key || startingCall.value) return;
  startingCall.value = true;
  error.value = "";
  try {
    await identity.init();
    if (!identity.isReady) return;
    await openCallSurface(key, { mode: "audio" });
  } catch (err) {
    error.value = err?.message || "Could not start the call.";
  } finally {
    startingCall.value = false;
  }
}

function startCall() {
  if (!readKey.value || startingCall.value) return;
  if (contactState.value !== "connected") {
    callGateOpen.value = true;
    return;
  }
  void runStartCall();
}

async function sendRequest() {
  if (requestSaving.value || !contactItem.value?.pubkey) return;
  requestSaving.value = true;
  error.value = "";
  try {
    const saved = await sendContactRequest(identity, contactItem.value.pubkey, {
      name: contactItem.value.name,
    });
    if (saved) {
      contactItem.value = saved;
      existingItems.value = upsertLocal(existingItems.value, saved);
      contactsStore.upsert(saved);
    }
  } catch (err) {
    error.value = err?.message || "Could not send contact request.";
  } finally {
    requestSaving.value = false;
  }
}

function callAnyway() {
  callGateOpen.value = false;
  void runStartCall();
}

async function copyVCard() {
  const card = contactToVCard(contactItem.value);
  if (!card) return;
  await copyValue(card, "vcard");
}

function onScanned(raw) {
  showScanner.value = false;
  const payload = parseQrPayload(raw, window.location.origin);
  if (!payload) {
    error.value = "That code is not a Gupt contact key. Ask for a profile QR instead.";
    return;
  }
  if (payload.kind === "key") {
    form.value.pubkey = payload.key;
    error.value = "";
    return;
  }
  error.value = "That code is an invite, not a contact key. Paste the 64-character key instead.";
}

async function handleSave() {
  if (isSaving.value || !canSave.value) return;
  if (tagDraft.value.trim()) addTagFromDraft();
  if (fieldValueDraft.value.trim()) addFieldFromDraft();
  isSaving.value = true;
  error.value = "";
  try {
    const saved = await saveContact(
      identity.privkeyHex,
      identity.pubkeyHex,
      {
        name: form.value.name,
        pubkey: form.value.pubkey,
        emails: form.value.emails.filter((e) => e && e.trim()),
        phones: form.value.phones.filter((p) => p && p.trim()),
        location: buildLocation(),
        fields: form.value.fields,
        notes: form.value.notes,
        tags: form.value.tags,
      },
      { id: isNew.value ? null : contactId.value },
    );

    existingItems.value = upsertLocal(existingItems.value, saved);
    contactsStore.upsert(saved);
    contactItem.value = saved;
    fillForm(saved);
    isEditing.value = false;
    markClean();

    if (isNew.value) await router.replace(`/contacts/${saved.id}`);
  } catch (err) {
    error.value = err?.message || "Failed to save contact.";
  } finally {
    isSaving.value = false;
  }
}

function cancelEdit() {
  if (isNew.value) {
    markClean();
    router.push("/contacts");
    return;
  }
  fillForm(contactItem.value);
  error.value = "";
  isEditing.value = false;
  markClean();
}

async function confirmDelete() {
  if (!contactItem.value) return;
  try {
    await deleteContact(identity.privkeyHex, identity.pubkeyHex, contactItem.value);
    contactsStore.removeById(contactItem.value.id);
    markClean();
    router.push("/contacts");
  } catch (err) {
    error.value = err?.message || "Failed to delete contact.";
  }
}
</script>

<template>
  <main class="contact-detail">
    <div class="contact-detail__wrap">
      <RouterLink to="/contacts" class="contact-detail__back">
        <ArrowLeft /> All contacts
      </RouterLink>

      <AppAlertBanner v-if="error" :message="error" />

      <div v-if="isLoading" class="contact-detail__loading" role="status">
        <p>Loading contact…</p>
      </div>

      <template v-else-if="!isEditing && contactItem">
        <article class="contact-sheet">
          <header class="contact-sheet__hero">
            <ContactAvatar :name="contactItem.name" :pubkey="contactItem.pubkey" size="xxl" />
            <div class="contact-sheet__identity">
              <h1 class="contact-sheet__title">{{ contactItem.name }}</h1>
              <p v-if="readSubtitle" class="contact-sheet__sub">{{ readSubtitle }}</p>
              <p v-if="profile.status" class="contact-sheet__status">“{{ profile.status }}”</p>
              <div v-if="contactItem.tags?.length" class="contact-sheet__tags">
                <span v-for="t in contactItem.tags" :key="t">#{{ t }}</span>
              </div>
            </div>
          </header>

          <div class="contact-sheet__actions">
            <button v-if="readKey" type="button" class="sheet-btn sheet-btn--primary" :disabled="openingChat" @click="openChat">
              <LoaderCircle v-if="openingChat" class="spin" /><MessageCircle v-else /> Message
            </button>
            <button v-if="readKey" type="button" class="sheet-btn" :disabled="startingCall" @click="startCall">
              <LoaderCircle v-if="startingCall" class="spin" /><PhoneCall v-else /> Call
            </button>
            <button
              v-if="readKey && contactState === 'unconfirmed'"
              type="button"
              class="sheet-btn"
              :disabled="requestSaving"
              @click="sendRequest"
            >
              <LoaderCircle v-if="requestSaving" class="spin" /><UserPlus v-else /> Send request
            </button>
            <button v-if="readKey" type="button" class="sheet-btn" @click="copyValue(readKey, 'key')">
              <Check v-if="copiedField === 'key'" /><KeyRound v-else />
              {{ copiedField === "key" ? "Copied" : "Copy key" }}
            </button>
            <button type="button" class="sheet-btn" @click="isEditing = true"><Pencil /> Edit</button>
            <button type="button" class="sheet-btn sheet-btn--danger" @click="showDeleteConfirm = true"><Trash2 /> Delete</button>
          </div>

          <p
            v-if="readKey"
            class="contact-sheet__call-state"
            :class="{ 'contact-sheet__call-state--ok': contactState === 'connected' }"
          >
            <UserCheck v-if="contactState === 'connected'" :stroke-width="1.9" aria-hidden="true" />
            <UserPlus v-else :stroke-width="1.9" aria-hidden="true" />
            <span v-if="contactState === 'connected'">
              You're now contacts — calls can ring both ways.
            </span>
            <span v-else-if="contactState === 'pending'">
              Contact request sent — waiting for them to add you.
            </span>
            <span v-else>
              They may not have added you yet. Send a contact request before calling.
            </span>
          </p>

          <RouterLink v-if="readKey" :to="profileLink" class="contact-sheet__key">
            <KeyRound />
            <span class="contact-sheet__key-id">{{ readShortKey }}</span>
            <span class="contact-sheet__key-link">Public profile <ArrowUpRight /></span>
          </RouterLink>

          <section class="contact-sheet__section">
            <h2 class="contact-sheet__section-title">Details</h2>

            <div v-for="e in contactItem.emails || []" :key="`email:${e}`" class="sheet-row">
              <span class="sheet-row__icon"><Mail /></span>
              <span class="sheet-row__value">{{ e }}</span>
              <button type="button" class="sheet-row__action" @click="copyValue(e, `email:${e}`)">
                {{ copiedField === `email:${e}` ? "Copied" : "Copy" }}
              </button>
            </div>

            <div v-for="p in contactItem.phones || []" :key="`phone:${p}`" class="sheet-row">
              <span class="sheet-row__icon"><Phone /></span>
              <span class="sheet-row__value">{{ p }}</span>
              <button type="button" class="sheet-row__action" @click="copyValue(p, `phone:${p}`)">
                {{ copiedField === `phone:${p}` ? "Copied" : "Copy" }}
              </button>
            </div>

            <div v-if="contactItem.location" class="sheet-row">
              <span class="sheet-row__icon"><MapPin /></span>
              <span class="sheet-row__value">
                {{ readLocationText }}
                <span v-if="readCoords" class="sheet-row__coords">{{ readCoords }}</span>
              </span>
              <a v-if="readMapUrl" :href="readMapUrl" target="_blank" rel="noopener noreferrer" class="sheet-row__action">
                Map <ExternalLink />
              </a>
              <button type="button" class="sheet-row__action" @click="copyValue(readLocationText, 'location')">
                {{ copiedField === "location" ? "Copied" : "Copy" }}
              </button>
            </div>

            <div v-for="f in contactItem.fields || []" :key="`${f.key}:${f.value}`" class="sheet-row">
              <span class="sheet-row__icon"><Tag /></span>
              <span class="sheet-row__value"><strong>{{ f.key }}</strong> {{ f.value }}</span>
              <button type="button" class="sheet-row__action" @click="copyValue(f.value, `field:${f.key}:${f.value}`)">
                {{ copiedField === `field:${f.key}:${f.value}` ? "Copied" : "Copy" }}
              </button>
            </div>

            <p
              v-if="!(contactItem.emails || []).length && !(contactItem.phones || []).length && !contactItem.location && !(contactItem.fields || []).length"
              class="contact-sheet__empty"
            >
              No details yet — add an email, phone, location or any custom field.
            </p>
          </section>

          <section v-if="contactItem.notes" class="contact-sheet__section">
            <h2 class="contact-sheet__section-title">Notes</h2>
            <p class="contact-sheet__notes">{{ contactItem.notes }}</p>
          </section>

          <footer class="contact-sheet__meta">
            <span v-if="readCreated"><Calendar /> Added {{ readCreated }}</span>
            <span v-if="readUpdated"><Clock /> Updated {{ readUpdated }}</span>
            <button type="button" class="sheet-row__action" @click="copyVCard">
              <Check v-if="copiedField === 'vcard'" /><Copy v-else />
              {{ copiedField === "vcard" ? "vCard copied" : "Copy vCard" }}
            </button>
            <button v-if="contactItem.eventId" type="button" class="sheet-row__action" @click="copyValue(contactItem.eventId, 'eventId')">
              <Check v-if="copiedField === 'eventId'" /><Copy v-else />
              {{ copiedField === "eventId" ? "Copied" : "Copy ID" }}
            </button>
            <RelayEventLink v-if="contactItem.eventId" :event-id="contactItem.eventId" />
          </footer>
        </article>
      </template>

      <template v-else-if="isEditing">
        <form class="contact-sheet contact-sheet--form" @submit.prevent="handleSave">
          <header class="contact-sheet__hero contact-sheet__hero--form">
            <ContactAvatar :name="form.name || '?'" :pubkey="linkedKey || ''" size="xl" />
            <div class="contact-sheet__identity">
              <input
                v-model="form.name"
                type="text"
                placeholder="Name"
                aria-label="Name"
                class="contact-sheet__name-input"
              />
              <p class="contact-sheet__sub">A name is enough. Email, phone and every custom field are optional.</p>
            </div>
          </header>

          <section class="contact-sheet__section">
            <h2 class="contact-sheet__section-title">GUPT key <span class="contact-sheet__optional">optional</span></h2>
            <div class="field-inline">
              <input
                v-model="form.pubkey"
                type="text"
                placeholder="Paste a 64-character public key"
                class="field-input field-input--mono"
                :aria-invalid="pubkeyInvalid || Boolean(duplicateContact)"
              />
              <button type="button" class="sheet-btn sheet-btn--small" @click="showScanner = true">
                <ScanLine /> Scan
              </button>
            </div>
            <p v-if="linkedKey" class="field-hint field-hint--ok">
              <Check /> Linked to {{ shortId(linkedKey, 10, 8) }}. Message and call unlock from this sheet.
            </p>
            <p v-else-if="pubkeyInvalid" class="field-hint field-hint--bad">
              <X /> That is not a 64-character public key.
            </p>
            <p v-if="duplicateContact" class="field-hint field-hint--bad">
              <X /> Already saved as
              <RouterLink :to="`/contacts/${duplicateContact.id}`">{{ duplicateContact.name }}</RouterLink>.
            </p>
          </section>

          <section class="contact-sheet__section">
            <h2 class="contact-sheet__section-title">Email</h2>
            <div v-for="(e, i) in form.emails" :key="`email-${i}`" class="field-inline">
              <input v-model="form.emails[i]" type="email" placeholder="ada@example.com" class="field-input" />
              <button v-if="form.emails.length > 1" type="button" class="sheet-row__action" aria-label="Remove email" @click="form.emails.splice(i, 1)">
                <X />
              </button>
            </div>
            <button type="button" class="text-btn" @click="form.emails.push('')"><Plus /> Add email</button>
          </section>

          <section class="contact-sheet__section">
            <h2 class="contact-sheet__section-title">Phone</h2>
            <div v-for="(p, i) in form.phones" :key="`phone-${i}`" class="field-inline">
              <input v-model="form.phones[i]" type="tel" placeholder="+1 555 0100" class="field-input" />
              <button v-if="form.phones.length > 1" type="button" class="sheet-row__action" aria-label="Remove phone" @click="form.phones.splice(i, 1)">
                <X />
              </button>
            </div>
            <button type="button" class="text-btn" @click="form.phones.push('')"><Plus /> Add phone</button>
          </section>

          <section class="contact-sheet__section">
            <h2 class="contact-sheet__section-title">Location</h2>
            <input v-model="form.locationLabel" type="text" placeholder="Berlin, home office…" class="field-input" />
            <div class="field-grid">
              <input v-model="form.locationLat" type="number" step="any" min="-90" max="90" placeholder="Lat" class="field-input field-input--mono" />
              <input v-model="form.locationLon" type="number" step="any" min="-180" max="180" placeholder="Lon" class="field-input field-input--mono" />
            </div>
          </section>

          <section class="contact-sheet__section">
            <h2 class="contact-sheet__section-title">Custom fields <span class="contact-sheet__optional">endless</span></h2>
            <div v-for="(f, i) in form.fields" :key="`field-${i}`" class="field-inline field-inline--custom">
              <input v-model="form.fields[i].key" type="text" placeholder="Key (e.g. birthday)" class="field-input" />
              <input v-model="form.fields[i].value" type="text" placeholder="Value" class="field-input" />
              <button type="button" class="sheet-row__action" aria-label="Remove field" @click="form.fields.splice(i, 1)">
                <X />
              </button>
            </div>
            <div class="field-inline field-inline--custom">
              <input v-model="fieldKeyDraft" type="text" placeholder="New key (e.g. signal)" class="field-input" />
              <input v-model="fieldValueDraft" type="text" placeholder="New value" class="field-input" @keydown.enter.prevent="addFieldFromDraft" />
              <button type="button" class="sheet-row__action" :disabled="!fieldValueDraft.trim()" @click="addFieldFromDraft">Add</button>
            </div>
          </section>

          <section class="contact-sheet__section">
            <h2 class="contact-sheet__section-title">Notes</h2>
            <textarea v-model="form.notes" rows="4" placeholder="How you met, shared groups…" class="field-input field-input--area" />
          </section>

          <section class="contact-sheet__section">
            <h2 class="contact-sheet__section-title">Tags</h2>
            <input
              v-model="tagDraft"
              type="text"
              placeholder="family, berlin…"
              class="field-input"
              @keydown.enter.prevent="addTagFromDraft"
              @keydown.comma.prevent="addTagFromDraft"
            />
            <div v-if="form.tags.length" class="contact-sheet__tags contact-sheet__tags--editable">
              <span v-for="t in form.tags" :key="t">
                #{{ t }}
                <button type="button" :aria-label="`Remove ${t}`" @click="form.tags = form.tags.filter((x) => x !== t)"><X /></button>
              </span>
            </div>
          </section>

          <div class="contact-sheet__actions contact-sheet__actions--form">
            <button v-if="!isNew" type="button" class="sheet-btn sheet-btn--danger" @click="showDeleteConfirm = true"><Trash2 /> Delete</button>
            <span class="contact-sheet__spacer" />
            <button type="button" class="sheet-btn" @click="cancelEdit">Cancel</button>
            <button type="submit" class="sheet-btn sheet-btn--primary" :disabled="isSaving || !canSave">
              <LoaderCircle v-if="isSaving" class="spin" /><Check v-else />
              {{ isNew ? "Save contact" : "Save changes" }}
            </button>
          </div>
        </form>
      </template>

      <div v-else class="contact-sheet__empty contact-sheet__empty--page">
        <h2>Contact not found</h2>
        <p>It may have been deleted on another device.</p>
        <RouterLink to="/contacts" class="sheet-btn">Back to contacts</RouterLink>
      </div>
    </div>

    <QrScanSheet :open="showScanner" @close="showScanner = false" @detected="onScanned" />
    <ChatCallGateSheet
      :open="callGateOpen"
      kind="audio"
      :state="contactState"
      :peer-name="contactItem?.name || 'this contact'"
      :busy="requestSaving"
      @close="callGateOpen = false"
      @send-request="sendRequest"
      @call-anyway="callAnyway"
    />
    <AppConfirmDialog
      :open="showDeleteConfirm"
      title="Delete Contact?"
      message="This contact will be deleted from all your devices. This cannot be undone."
      confirm-label="Delete"
      @confirm="confirmDelete"
      @cancel="showDeleteConfirm = false"
    />
  </main>
</template>

<style scoped>
/* Ledger pass: a contact is a sheet — a face, a key line, ruled details. */

.contact-detail {
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.contact-detail__wrap {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-gutter);
}

.contact-detail__back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  text-decoration: none;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.contact-detail__back svg {
  width: 13px;
  height: 13px;
}

.contact-detail__loading {
  padding: var(--app-space-7) 0;
  font-size: var(--app-text-meta);
  color: var(--app-muted);
}

.contact-sheet {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}

.contact-sheet__hero {
  display: flex;
  align-items: center;
  gap: var(--app-space-4);
  min-width: 0;
}

.contact-sheet__identity {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.contact-sheet__title {
  overflow-wrap: anywhere;
  margin: 0;
  font-size: var(--app-text-display);
  font-weight: 600;
  line-height: 1.05;
  letter-spacing: var(--app-tracking-display);
  color: var(--app-text);
}

.contact-sheet__sub {
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.5;
  color: var(--app-muted);
}

.contact-sheet__status {
  max-width: 52ch;
  margin: 0;
  font-size: var(--app-text-body);
  line-height: 1.5;
  color: var(--app-text-soft);
  overflow-wrap: anywhere;
}

.contact-sheet__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 2px;
}

.contact-sheet__tags > span {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  border: 1px solid var(--app-border);
  border-radius: 3px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  color: var(--app-muted);
}

.contact-sheet__tags--editable button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
}

.contact-sheet__tags--editable button svg {
  width: 9px;
  height: 9px;
}

.contact-sheet__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.contact-sheet__call-state {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 8px 0 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--app-muted-2);
}

.contact-sheet__call-state svg {
  flex-shrink: 0;
  width: 13px;
  height: 13px;
}

.contact-sheet__call-state--ok {
  color: var(--app-success);
}

.contact-sheet__actions--form {
  align-items: center;
  padding-top: var(--app-space-4);
  border-top: 1px solid var(--app-border);
}

.contact-sheet__spacer {
  flex: 1;
}

.sheet-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 32px;
  padding-inline: 11px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  text-decoration: none;
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.sheet-btn svg {
  width: 12px;
  height: 12px;
}

.sheet-btn--small {
  min-height: 40px;
}

.sheet-btn:active {
  transform: translateY(1px);
}

.sheet-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.sheet-btn--primary {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}

.sheet-btn--danger {
  border-color: color-mix(in oklab, var(--app-danger) 28%, var(--app-border));
  color: var(--app-danger);
}

.contact-sheet__key {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 9px 0;
  border-top: 1px solid var(--app-border);
  border-bottom: 1px solid var(--app-border);
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted);
  text-decoration: none;
}

.contact-sheet__key > svg {
  width: 12px;
  height: 12px;
  color: var(--app-muted-2);
}

.contact-sheet__key-id {
  color: var(--app-text-soft);
}

.contact-sheet__key-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.contact-sheet__key-link svg {
  width: 10px;
  height: 10px;
}

.contact-sheet__section {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.contact-sheet__section-title {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 0 0 4px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.contact-sheet__optional {
  font-size: var(--app-text-label);
  color: var(--app-border-strong);
  text-transform: none;
  letter-spacing: 0.02em;
}

.sheet-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 0;
  border-top: 1px solid var(--app-border);
  font-size: 12.5px;
  color: var(--app-text-soft);
}

.sheet-row:first-of-type {
  border-top: 0;
}

.sheet-row__icon {
  display: inline-flex;
  flex-shrink: 0;
  color: var(--app-muted-2);
}

.sheet-row__icon svg {
  width: 13px;
  height: 13px;
}

.sheet-row__value {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.sheet-row__value strong {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-muted);
}

.sheet-row__coords {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
}

.sheet-row__action {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 26px;
  margin-left: auto;
  padding-inline: 7px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  text-decoration: none;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.sheet-row__action + .sheet-row__action {
  margin-left: 0;
}

.sheet-row__action svg {
  width: 10px;
  height: 10px;
}

.sheet-row__action:disabled {
  opacity: 0.4;
  cursor: default;
}

.contact-sheet__notes {
  margin: 0;
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--app-border);
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  color: var(--app-text-soft);
  overflow-wrap: anywhere;
}

.contact-sheet__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--app-space-2) var(--app-space-3);
  padding-top: var(--app-space-4);
  border-top: 1px solid var(--app-border);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.01em;
  color: var(--app-muted-2);
}

.contact-sheet__meta > span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.contact-sheet__meta svg {
  width: 10px;
  height: 10px;
}

.contact-sheet__meta .sheet-row__action {
  margin-left: 0;
}

.contact-sheet__empty {
  margin: 0;
  padding: var(--app-space-4) 0;
  border-top: 1px solid var(--app-border);
  font-size: var(--app-text-meta);
  line-height: 1.6;
  color: var(--app-muted-2);
}

.contact-sheet__empty--page {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--app-space-3);
  border-top: 0;
  padding-top: var(--app-space-6);
}

.contact-sheet__empty--page h2 {
  margin: 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
  color: var(--app-text);
}

.contact-sheet__empty--page p {
  margin: 0;
  color: var(--app-muted);
}

/* Form */

.contact-sheet__hero--form {
  align-items: flex-start;
}

.contact-sheet__name-input {
  width: 100%;
  min-width: 0;
  padding: 0 0 4px;
  border: 0;
  border-bottom: 1px solid var(--app-border);
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-display);
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: var(--app-tracking-display);
  color: var(--app-text);
  transition: border-color var(--app-dur-fast) var(--app-ease-standard);
}

.contact-sheet__name-input::placeholder {
  color: var(--app-muted-2);
}

.contact-sheet__name-input:focus-visible {
  outline: 2px solid transparent;
  border-bottom-color: var(--app-border-strong);
}

.field-input {
  width: 100%;
  min-height: 40px;
  padding: 9px 11px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  font-family: var(--font-sans);
  font-size: var(--app-text-body);
  color: var(--app-text);
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}

.field-input::placeholder {
  color: var(--app-muted-2);
}

.field-input:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}

.field-input[aria-invalid="true"] {
  border-color: color-mix(in oklab, var(--app-danger) 55%, var(--app-border));
}

.field-input--mono {
  font-family: var(--font-mono);
  font-size: 11.5px;
}

.field-input--area {
  min-height: 96px;
  resize: vertical;
  line-height: 1.6;
}

.field-inline {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.field-inline + .field-inline {
  margin-top: 6px;
}

.field-inline .field-input {
  flex: 1;
  min-width: 0;
}

.field-inline--custom .field-input:first-child {
  flex: 0 1 38%;
}

.field-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-top: 6px;
}

.field-hint {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin: 6px 0 0;
  font-size: var(--app-text-label);
  line-height: 1.5;
  color: var(--app-muted-2);
}

.field-hint svg {
  flex-shrink: 0;
  width: 11px;
  height: 11px;
}

.field-hint--ok {
  color: var(--app-success);
}

.field-hint--bad {
  color: var(--app-danger);
}

.field-hint a {
  color: inherit;
  text-decoration: underline;
}

.text-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  align-self: flex-start;
  min-height: 28px;
  margin-top: 6px;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.text-btn svg {
  width: 10px;
  height: 10px;
}

.spin {
  animation: spin 1s linear infinite;
}

@media (max-width: 26rem) {
  .contact-sheet__hero {
    align-items: flex-start;
  }

  .contact-sheet__title,
  .contact-sheet__name-input {
    font-size: 26px;
  }

  .field-inline--custom {
    flex-wrap: wrap;
  }

  .field-inline--custom .field-input:first-child {
    flex: 1 1 100%;
  }

  .contact-sheet__key-link {
    margin-left: 0;
  }
}

@media (hover: hover) {
  .contact-detail__back:hover {
    color: var(--app-text);
  }

  .sheet-btn:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .sheet-btn--primary:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }

  .sheet-btn--danger:hover {
    border-color: var(--app-danger);
    background: var(--app-danger-soft);
    color: var(--app-danger);
  }

  .sheet-row__action:hover {
    border-color: var(--app-border);
    color: var(--app-text);
  }

  .contact-sheet__key:hover .contact-sheet__key-link,
  .text-btn:hover {
    color: var(--app-text);
  }

  .contact-sheet__tags--editable button:hover {
    color: var(--app-danger);
  }
}

@media (pointer: coarse) {
  .sheet-btn,
  .sheet-row__action,
  .text-btn {
    min-height: var(--app-touch-h);
  }

  .sheet-row__action {
    min-width: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .contact-detail,
  .contact-sheet {
    animation: none;
  }

  .sheet-btn,
  .sheet-row__action,
  .field-input,
  .text-btn,
  .contact-sheet__name-input {
    transition: none;
  }
}
</style>
