<script setup>
import { computed, onMounted, ref } from "vue";
import AppAlertBanner from "@/components/AppAlertBanner.vue";
import AppConfirmDialog from "@/components/AppConfirmDialog.vue";
import AppSkeleton from "@/components/AppSkeleton.vue";
import MeDangerZone from "@/components/me/MeDangerZone.vue";
import MeHeader from "@/components/me/MeHeader.vue";
import MeProfileForm from "@/components/me/MeProfileForm.vue";
import MePublicKeyCard from "@/components/me/MePublicKeyCard.vue";
import { copyToClipboard } from "@/lib/clipboard";
import { pubkeyName } from "@/lib/crypto";
import { publicAppBaseUrl } from "@/lib/runtime";
import { useIdentityStore } from "@/stores/identity";

const identity = useIdentityStore();

const message = ref("");
const error = ref("");
const pageLoading = ref(true);

const editingName = ref("");
const editingAbout = ref("");
const editingWebsite = ref("");
const editingStatus = ref("");
const profileBusy = ref(false);
const canSaveProfile = computed(() => editingName.value.trim().length > 0 && !profileBusy.value);

const displayLabel = computed(
  () => editingName.value.trim() || identity.profileName || pubkeyName(identity.pubkeyHex),
);

const pubkeyCopied = ref(false);
const profileLinkCopied = ref(false);
const showForgetConfirm = ref(false);
const forgetBusy = ref(false);

const profileLink = computed(() =>
  identity.pubkeyHex ? `${publicAppBaseUrl()}/#/profile/${identity.pubkeyHex}` : "",
);

function flashCopied(state) {
  state.value = true;
  setTimeout(() => (state.value = false), 2000);
}

async function handleForgetDevice() {
  showForgetConfirm.value = false;
  forgetBusy.value = true;
  error.value = "";
  message.value = "";
  try {
    await identity.forgetDevice();
    message.value = "This device no longer remembers your account. You stay signed in here.";
  } catch (e) {
    error.value = e.message || "Could not forget this device.";
  } finally {
    forgetBusy.value = false;
  }
}

async function copyPubkey() {
  if (!identity.pubkeyHex) return;
  await copyToClipboard(identity.pubkeyHex);
  flashCopied(pubkeyCopied);
}

async function copyProfileLink() {
  if (!profileLink.value) return;
  await copyToClipboard(profileLink.value);
  flashCopied(profileLinkCopied);
}

function seedEditingFields() {
  editingName.value = identity.profileName;
  editingAbout.value = identity.profileAbout;
  editingWebsite.value = identity.profileWebsite;
  editingStatus.value = identity.profileStatus;
}

async function saveProfile() {
  error.value = "";
  message.value = "";
  profileBusy.value = true;
  try {
    await identity.saveProfile({
      name: editingName.value,
      about: editingAbout.value,
      website: editingWebsite.value,
    });
    if (editingStatus.value !== identity.profileStatus) {
      await identity.saveStatus(editingStatus.value);
    }
    message.value = "Profile saved locally; relays sync in the background.";
  } catch (e) {
    error.value = e.message || "Failed to save profile.";
  } finally {
    profileBusy.value = false;
  }
}

onMounted(() => {
  identity
    .init()
    .then(() => {
      seedEditingFields();
      pageLoading.value = false;
      identity.loadProfile().then(seedEditingFields);
    })
    .catch(() => {
      pageLoading.value = false;
    });
});
</script>

<template>
  <div class="me-view">
    <div class="me-view__inner">
      <!-- Loading State -->
      <div v-if="pageLoading" class="me-view__loading" role="status">
        <span class="me-view__loading-label">Loading your profile…</span>

        <!-- Header -->
        <div
          class="me-view__skeleton-header"
          aria-hidden="true"
        >
          <div class="me-view__skeleton-identity">
            <AppSkeleton class="me-view__skeleton-avatar" />
            <div class="me-view__skeleton-lines">
              <AppSkeleton class="me-view__skeleton-name" />
              <AppSkeleton class="me-view__skeleton-sub" />
            </div>
          </div>
          <div class="me-view__skeleton-actions">
            <AppSkeleton class="me-view__skeleton-button" />
            <AppSkeleton class="me-view__skeleton-button--short" />
          </div>
        </div>

        <!-- Public key -->
        <div
          class="me-view__skeleton-key-card"
          aria-hidden="true"
        >
          <AppSkeleton class="me-view__skeleton-icon" />
          <div class="me-view__skeleton-key-lines">
            <AppSkeleton class="me-view__skeleton-key-label" />
            <AppSkeleton class="me-view__skeleton-key-line" />
          </div>
          <AppSkeleton class="me-view__skeleton-key-value" />
        </div>

        <!-- Profile form -->
        <div
          class="me-view__skeleton-profile-card"
          aria-hidden="true"
        >
          <div class="me-view__skeleton-profile-head">
            <AppSkeleton class="me-view__skeleton-heading" />
            <AppSkeleton class="me-view__skeleton-heading--short" />
          </div>
          <div v-for="n in 2" :key="n" class="me-view__skeleton-field">
            <AppSkeleton class="me-view__skeleton-label" />
            <AppSkeleton class="me-view__skeleton-input" />
          </div>
          <div class="me-view__skeleton-field-row">
            <AppSkeleton class="me-view__skeleton-label--wide" />
            <AppSkeleton class="me-view__skeleton-textarea" />
          </div>
          <AppSkeleton class="me-view__skeleton-submit" />
        </div>

        <!-- Danger zone -->
        <div
          class="me-view__skeleton-danger"
          aria-hidden="true"
        >
          <div class="me-view__skeleton-danger-row">
            <div class="me-view__skeleton-danger-text">
              <AppSkeleton class="me-view__skeleton-icon--danger" />
              <div class="me-view__skeleton-danger-lines">
                <AppSkeleton class="me-view__skeleton-danger-title" />
                <AppSkeleton class="me-view__skeleton-danger-line" />
              </div>
            </div>
            <AppSkeleton class="me-view__skeleton-danger-button" />
          </div>
        </div>
      </div>

      <!-- Header Section -->
      <MeHeader
        v-if="!pageLoading"
        :pubkey-hex="identity.pubkeyHex"
        :display-label="displayLabel"
        :editing-status="editingStatus"
        :pubkey-copied="pubkeyCopied"
        :profile-link="profileLink"
        :profile-link-copied="profileLinkCopied"
        @copy-pubkey="copyPubkey"
        @copy-profile-link="copyProfileLink"
      />

      <!-- Public Key Card -->
      <MePublicKeyCard
        v-if="!pageLoading && identity.pubkeyHex"
        :pubkey-hex="identity.pubkeyHex"
        :is-ready="identity.isReady"
      />

      <!-- Public Profile Card -->
      <MeProfileForm
        v-if="!pageLoading && identity.pubkeyHex"
        v-model:editing-name="editingName"
        v-model:editing-about="editingAbout"
        v-model:editing-status="editingStatus"
        :can-save-profile="canSaveProfile"
        :profile-busy="profileBusy"
        @save="saveProfile"
      />

      <AppAlertBanner v-if="message" :message="message" variant="success" />
      <AppAlertBanner v-if="error" :message="error" />

      <!-- Danger Zone -->
      <MeDangerZone
        v-if="!pageLoading && identity.remembersDevice"
        :forget-busy="forgetBusy"
        @request-forget="showForgetConfirm = true"
      />
    </div>

    <AppConfirmDialog
      :open="showForgetConfirm"
      title="Forget this device?"
      message="This deletes the remembered key from this browser. Your account and messages stay on the relays, and you can restore it with your secret or secret file and PIN. You will stay signed in until this page is closed."
      confirm-label="Forget device"
      @confirm="handleForgetDevice"
      @cancel="showForgetConfirm = false"
    />
  </div>
</template>

<style scoped>
@media (min-width: 40rem) {
  .me-view__skeleton-icon {
    height: 2.75rem;
    width: 2.75rem;
  }
  .me-view__skeleton-header {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  .me-view__skeleton-key-card {
    padding: 0.875rem;
  }
  .me-view__skeleton-profile-card {
    padding: 1.25rem;
  }
  .me-view__skeleton-danger {
    padding-inline: 1.25rem;
  }
  .me-view__inner {
    padding-inline: 1.5rem;
  }
}
@media (min-width: 64rem) {
  .me-view__inner {
    padding-inline: 2rem;
  }
}
.me-view__loading-label {
  clip-path: inset(50%);
  white-space: nowrap;
  border-width: 0;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  position: absolute;
  overflow: hidden;
}
.me-view__inner {
  margin-inline: auto;
  width: 100%;
  padding-inline: 1rem;
  max-width: 760px;
  padding-block: var(--app-space-7) var(--app-space-8);
}
.me-view__skeleton-header {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  border-bottom-style: solid;
  border-bottom-width: 1px;
  border-color: var(--app-border-quiet);
  padding-bottom: 1.25rem;
}
.me-view__skeleton-identity {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.75rem;
}
.me-view__skeleton-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.me-view__skeleton-key-card {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-inset);
  padding: 0.75rem;
}
.me-view__skeleton-danger-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.me-view__skeleton-danger-text {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.75rem;
}
.me-view__skeleton-key-value {
  height: 0.5rem;
  width: 0.5rem;
  flex-shrink: 0;
  border-radius: 9999px;
}
.me-view__skeleton-sub {
  height: 0.75rem;
  width: 14rem;
  max-width: 100%;
}
.me-view__skeleton-key-label {
  height: 0.75rem;
  width: 6rem;
}
.me-view__skeleton-key-line {
  height: 0.75rem;
  width: 75%;
  max-width: 100%;
}
.me-view__skeleton-heading--short {
  height: 0.75rem;
  width: 18rem;
  max-width: 100%;
}
.me-view__skeleton-label {
  height: 0.75rem;
  width: 6rem;
}
.me-view__skeleton-label--wide {
  height: 0.75rem;
  width: 6rem;
}
.me-view__skeleton-danger-title {
  height: 0.75rem;
  width: 4rem;
}
.me-view__skeleton-danger-line {
  height: 0.75rem;
  width: 16rem;
  max-width: 100%;
}
.me-view__skeleton-heading {
  height: 1rem;
  width: 8rem;
}
.me-view__skeleton-name {
  height: 1.25rem;
  width: 10rem;
  max-width: 100%;
}
.me-view__skeleton-button {
  height: 2rem;
  width: 6rem;
  border-radius: var(--app-radius-lg);
}
.me-view__skeleton-button--short {
  height: 2rem;
  width: 6rem;
  border-radius: var(--app-radius-lg);
}
.me-view__skeleton-submit {
  height: 2rem;
  width: 100%;
  border-radius: var(--app-radius-lg);
}
.me-view__skeleton-danger-button {
  height: 2rem;
  width: 5rem;
  flex-shrink: 0;
  border-radius: var(--app-radius-lg);
}
.me-view__skeleton-icon--danger {
  height: 2.25rem;
  width: 2.25rem;
  flex-shrink: 0;
  border-radius: 18px;
}
.me-view__skeleton-icon {
  height: 2.5rem;
  width: 2.5rem;
  flex-shrink: 0;
  border-radius: 18px;
}
.me-view__skeleton-input {
  height: 2.5rem;
  width: 100%;
  border-radius: 18px;
}
.me-view__skeleton-avatar {
  height: 2.75rem;
  width: 2.75rem;
  flex-shrink: 0;
  border-radius: 18px;
}
.me-view__skeleton-textarea {
  height: 5rem;
  width: 100%;
  border-radius: 18px;
}
.me-view {
  height: 100%;
  width: 100%;
  min-width: 0;
  overflow-y: auto;
  background-color: var(--app-bg);
  padding-bottom: 4rem;
  background: var(--app-bg);
  color: var(--app-text);
}
.me-view__skeleton-lines {
  min-width: 0;
}
.me-view__skeleton-key-lines {
  min-width: 0;
  flex: 1;
}
.me-view__skeleton-danger-lines {
  min-width: 0;
}
:where(.me-view__skeleton-lines>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.5rem;
}
:where(.me-view__skeleton-key-lines>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.5rem;
}
:where(.me-view__skeleton-profile-head>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.5rem;
}
:where(.me-view__skeleton-field>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.5rem;
}
:where(.me-view__skeleton-field-row>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.5rem;
}
:where(.me-view__skeleton-danger-lines>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.5rem;
}
:where(.me-view__skeleton-profile-card>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 1rem;
}
:where(.me-view__inner>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 1.25rem;
}
:where(.me-view__loading>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 1.25rem;
}
.me-view__skeleton-profile-card {
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-inset-strong);
  padding: 1rem;
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
}
.me-view__skeleton-danger {
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-inset-strong);
  padding-inline: 1rem;
  padding-block: 0.875rem;
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
}
</style>
