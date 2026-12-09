<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import PageHeader from "@/components/PageHeader.vue";
import AppAlertBanner from "@/components/AppAlertBanner.vue";
import AppConfirmDialog from "@/components/AppConfirmDialog.vue";
import AppSkeleton from "@/components/AppSkeleton.vue";
import PasswordDetailForm from "@/components/passwords/PasswordDetailForm.vue";
import PasswordDetailMeta from "@/components/passwords/PasswordDetailMeta.vue";
import PasswordDetailRead from "@/components/passwords/PasswordDetailRead.vue";
import { useIdentityStore } from "@/stores/identity";
import { useDirtyGuard } from "@/composables/useDirtyGuard";
import { copyToClipboard } from "@/lib/clipboard";
import {
  getPasswordsCached,
  fetchPasswords,
  savePassword,
  deletePassword,
  passwordHostname,
  normalizePasswordTags,
  parsePasswordTagsInput,
  generateTotpCode,
  totpSecondsRemaining,
} from "@/lib/passwords";

const route = useRoute();
const router = useRouter();
const identity = useIdentityStore();

const passwordId = computed(() => route.params.id || "");
const isNew = computed(() => !passwordId.value || route.path === "/passwords/new");

const isLoading = ref(!isNew.value);
const isSaving = ref(false);
const isDeleting = ref(false);
const error = ref("");
const showDeleteConfirm = ref(false);

const passwordItem = ref(null);
const isEditing = ref(isNew.value);

const showPassword = ref(false);
const form = ref({
  title: "",
  username: "",
  email: "",
  password: "",
  uris: [""],
  totp: "",
  notes: "",
  tags: [],
});
const tagDraft = ref("");
const uriDraft = ref("");

const dirtySnapshot = computed(() => ({
  form: form.value,
  tagDraft: tagDraft.value,
  uriDraft: uriDraft.value,
}));
const { markClean } = useDirtyGuard(dirtySnapshot, { enabled: () => isEditing.value });

const copiedField = ref(null);
let copyTimer = null;

const totpCode = ref("");
const totpRemain = ref(30);
let totpInterval = null;
let totpSecretTimer = null;

const primaryHostname = computed(() => {
  const uri = form.value.uris.find((u) => u && u.trim());
  return uri ? passwordHostname(uri) : "";
});

function startTotpTimer(secret) {
  stopTotpTimer();
  if (!secret?.trim()) return;
  const tick = async () => {
    try {
      totpCode.value = await generateTotpCode(secret);
      totpRemain.value = totpSecondsRemaining();
    } catch {
      totpCode.value = "";
    }
  };
  void tick();
  totpInterval = setInterval(tick, 1000);
}

function stopTotpTimer() {
  if (totpInterval) {
    clearInterval(totpInterval);
    totpInterval = null;
  }
  totpCode.value = "";
  totpRemain.value = 30;
}

watch(
  () => form.value.totp,
  (secret) => {
    clearTimeout(totpSecretTimer);
    totpSecretTimer = null;
    if (!secret?.trim()) {
      stopTotpTimer();
      return;
    }
    // Wait for a pause in typing before generating codes and starting a timer.
    totpSecretTimer = setTimeout(() => {
      totpSecretTimer = null;
      startTotpTimer(secret);
    }, 300);
  },
);

onUnmounted(() => {
  clearTimeout(totpSecretTimer);
  stopTotpTimer();
  if (copyTimer) clearTimeout(copyTimer);
});

function addTagFromDraft() {
  const parsed = parsePasswordTagsInput(tagDraft.value);
  if (!parsed.length) return;
  form.value.tags = normalizePasswordTags([...form.value.tags, ...parsed]);
  tagDraft.value = "";
}

function removeTag(tag) {
  form.value.tags = form.value.tags.filter((t) => t !== tag);
}

function addUriFromDraft() {
  const u = uriDraft.value.trim();
  if (!u) return;
  form.value.uris.push(u);
  uriDraft.value = "";
}

function removeUri(idx) {
  form.value.uris.splice(idx, 1);
}

async function copyValue(val, fieldName) {
  if (!val) return;
  await copyToClipboard(val);
  copiedField.value = fieldName;
  if (copyTimer) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copiedField.value = null;
  }, 1800);
}

async function loadPassword() {
  if (isNew.value) {
    isEditing.value = true;
    return;
  }
  isLoading.value = true;
  error.value = "";
  try {
    const cached = await getPasswordsCached(identity.privkeyHex, identity.pubkeyHex);
    let item = (cached?.items || []).find((p) => p.id === passwordId.value);

    if (!item) {
      const live = await fetchPasswords(identity.privkeyHex, identity.pubkeyHex);
      item = live.find((p) => p.id === passwordId.value);
    }

    if (!item) {
      error.value = "Password not found or has been deleted.";
      return;
    }

    passwordItem.value = item;
    form.value = {
      title: item.title || "",
      username: item.username || "",
      email: item.email || "",
      password: item.password || "",
      uris: item.uris?.length ? [...item.uris] : [""],
      totp: item.totp || "",
      notes: item.notes || "",
      tags: [...(item.tags || [])],
    };
    if (item.totp) {
      startTotpTimer(item.totp);
    }
    markClean();
  } catch (err) {
    error.value = err?.message || "Failed to load password.";
  } finally {
    isLoading.value = false;
  }
}

async function handleSave() {
  if (isSaving.value) return;
  if (tagDraft.value.trim()) addTagFromDraft();
  if (uriDraft.value.trim()) addUriFromDraft();
  if (!form.value.password.trim()) {
    error.value = "Password is required.";
    return;
  }

  isSaving.value = true;
  error.value = "";
  try {
    await savePassword(
      identity.privkeyHex,
      identity.pubkeyHex,
      {
        title: form.value.title,
        username: form.value.username,
        email: form.value.email,
        password: form.value.password,
        uris: form.value.uris.filter((u) => u && u.trim()),
        totp: form.value.totp,
        notes: form.value.notes,
        tags: form.value.tags,
      },
      { id: isNew.value ? null : passwordId.value },
    );
    markClean();
    router.push("/passwords");
  } catch (err) {
    error.value = err?.message || "Failed to save password entry.";
  } finally {
    isSaving.value = false;
  }
}

async function confirmDelete() {
  if (!passwordItem.value) return;
  isDeleting.value = true;
  error.value = "";
  try {
    await deletePassword(identity.privkeyHex, identity.pubkeyHex, passwordItem.value);
    showDeleteConfirm.value = false;
    markClean();
    router.push("/passwords");
  } catch (err) {
    error.value = err?.message || "Failed to delete password entry.";
  } finally {
    isDeleting.value = false;
  }
}

function cancelEdit() {
  if (isNew.value) router.push("/passwords");
  else isEditing.value = false;
}

onMounted(() => {
  loadPassword();
});
</script>

<template>
  <main class="vault-page">
    <div class="vault-page__inner">
      <PageHeader
        :eyebrow="isNew ? 'New credential' : 'Encrypted password'"
        :title="isNew ? 'Add password' : form.title || primaryHostname || 'Password entry'"
      >
        <p class="vault-page__lede">
          {{
            isNew
              ? "Store logins, TOTP 2FA keys, and secure credentials encrypted with Argon2id."
              : "All secrets, passwords, and TOTP keys remain strictly inside encrypted ciphertext."
          }}
        </p>
      </PageHeader>

      <AppAlertBanner v-if="error" :message="error" />

      <!-- Loading State -->
      <div v-if="isLoading" class="vault-loading" role="status">
        <span class="vault-sr">Fetching encrypted password…</span>
        <AppSkeleton class="vault-loading__line" />
        <AppSkeleton class="vault-loading__line vault-loading__line--short" />
        <AppSkeleton class="vault-loading__block" />
      </div>

      <template v-else>
        <!-- View / Read Mode -->
        <PasswordDetailRead
          v-if="!isEditing && passwordItem"
          :form="form"
          :show-password="showPassword"
          :copied-field="copiedField"
          :totp-code="totpCode"
          :totp-remain="totpRemain"
          @update:show-password="showPassword = $event"
          @edit="isEditing = true"
          @request-delete="showDeleteConfirm = true"
          @copy="copyValue"
        />

        <!-- Edit / Create Form -->
        <PasswordDetailForm
          v-else
          v-model:form="form"
          v-model:tag-draft="tagDraft"
          :show-password="showPassword"
          :is-new="isNew"
          :is-saving="isSaving"
          @update:show-password="showPassword = $event"
          @submit="handleSave"
          @cancel="cancelEdit"
          @request-delete="showDeleteConfirm = true"
          @add-tag="addTagFromDraft"
          @remove-tag="removeTag"
          @remove-uri="removeUri"
        />

        <!-- Metadata -->
        <PasswordDetailMeta
          v-if="!isNew && passwordItem"
          :password-item="passwordItem"
          :copied-field="copiedField"
          @copy="copyValue"
        />
      </template>
    </div>

    <!-- Confirm Delete Modal -->
    <AppConfirmDialog
      :open="showDeleteConfirm"
      title="Delete Password Entry?"
      message="This will publish an encrypted deletion tombstone to your relays. This action cannot be undone."
      confirm-label="Delete"
      @confirm="confirmDelete"
      @cancel="showDeleteConfirm = false"
    />
  </main>
</template>

<style scoped>
/* Ledger pass: the vault entry is one identity sheet and one ruled form. */
.vault-page {
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}
.vault-page__inner {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
  width: 100%;
  max-width: 700px;
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
}
.vault-page__lede {
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.6;
  color: var(--app-muted);
}
.vault-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.vault-loading {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}
.vault-loading__line {
  display: block;
  height: 10px;
  border-radius: 3px;
}
.vault-loading__line--short {
  width: 54%;
}
.vault-loading__block {
  display: block;
  height: 52px;
  border-radius: var(--app-radius-sm);
}
@media (min-width: 40rem) {
  .vault-page__inner {
    padding-inline: var(--app-space-6);
  }
}
@media (prefers-reduced-motion: reduce) {
  .vault-page {
    animation: none;
  }
}
</style>
