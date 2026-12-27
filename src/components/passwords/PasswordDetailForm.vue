<script setup>
import { ref } from "vue";
import {
  Check,
  Clock,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LoaderCircle,
  Mail,
  RefreshCw,
  Sparkles,
  Tag,
  Trash2,
  User,
  X,
} from "@/icons";
import TagSuggestions from "@/components/TagSuggestions.vue";

const form = defineModel("form", { type: Object, default: () => ({}) });
const tagDraft = defineModel("tagDraft", { type: String, default: "" });

defineProps({
  showPassword: { type: Boolean, default: false },
  isNew: { type: Boolean, default: false },
  isSaving: { type: Boolean, default: false },
  suggestedTags: { type: Array, default: () => [] },
});

const emit = defineEmits([
  "submit",
  "cancel",
  "request-delete",
  "add-tag",
  "add-suggested-tag",
  "remove-tag",
  "remove-uri",
  "update:showPassword",
]);

// Generator and secret-visibility state are local to the form.
const showTotpSecret = ref(false);
const showGenerator = ref(false);
const genLength = ref(16);
const genIncludeUpper = ref(true);
const genIncludeLower = ref(true);
const genIncludeNumbers = ref(true);
const genIncludeSymbols = ref(true);

function generatePassword() {
  const uppers = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lowers = "abcdefghijkmnopqrstuvwxyz";
  const numbers = "23456789";
  const symbols = "!@#$%^&*()-_=+[]{}|;:,.<>?";

  let chars = "";
  if (genIncludeUpper.value) chars += uppers;
  if (genIncludeLower.value) chars += lowers;
  if (genIncludeNumbers.value) chars += numbers;
  if (genIncludeSymbols.value) chars += symbols;
  if (!chars) chars = lowers + numbers;

  const array = new Uint32Array(genLength.value);
  crypto.getRandomValues(array);
  let res = "";
  for (let i = 0; i < genLength.value; i++) {
    res += chars[array[i] % chars.length];
  }
  form.value.password = res;
  emit("update:showPassword", true);
}
</script>

<template>
  <form class="vault-form" @submit.prevent="emit('submit')">
    <div class="vault-field">
      <label class="vault-label" for="vault-title">Title</label>
      <input
        id="vault-title"
        v-model="form.title"
        type="text"
        placeholder="e.g. GitHub, Google, Work VPN"
        class="vault-input"
      />
    </div>

    <div class="vault-grid">
      <div class="vault-field">
        <label class="vault-label" for="vault-username">Username</label>
        <div class="vault-input-group">
          <User class="vault-input-group__icon" :stroke-width="1.8" aria-hidden="true" />
          <input
            id="vault-username"
            v-model="form.username"
            type="text"
            placeholder="username"
            class="vault-input vault-input--bare"
          />
        </div>
      </div>

      <div class="vault-field">
        <label class="vault-label" for="vault-email">Email</label>
        <div class="vault-input-group">
          <Mail class="vault-input-group__icon" :stroke-width="1.8" aria-hidden="true" />
          <input
            id="vault-email"
            v-model="form.email"
            type="email"
            placeholder="user@example.com"
            class="vault-input vault-input--bare"
          />
        </div>
      </div>
    </div>

    <div class="vault-field">
      <div class="vault-field__head">
        <label class="vault-label" for="vault-secret">
          Password <span class="vault-label__required">*</span>
        </label>
        <button type="button" class="vault-linkbtn" @click="showGenerator = !showGenerator">
          <Sparkles class="vault-linkbtn__icon" :stroke-width="1.9" aria-hidden="true" />
          <span>{{ showGenerator ? "Hide generator" : "Generate strong password" }}</span>
        </button>
      </div>

      <div class="vault-input-group">
        <KeyRound class="vault-input-group__icon" :stroke-width="1.8" aria-hidden="true" />
        <input
          id="vault-secret"
          v-model="form.password"
          :type="showPassword ? 'text' : 'password'"
          required
          placeholder="Master password or phrase"
          class="vault-input vault-input--bare vault-input--mono"
        />
        <button
          type="button"
          class="vault-icon-btn"
          :title="showPassword ? 'Hide password' : 'Show password'"
          :aria-label="showPassword ? 'Hide password' : 'Show password'"
          @click="emit('update:showPassword', !showPassword)"
        >
          <EyeOff v-if="showPassword" class="vault-icon-btn__icon" :stroke-width="1.9" aria-hidden="true" />
          <Eye v-else class="vault-icon-btn__icon" :stroke-width="1.9" aria-hidden="true" />
        </button>
      </div>

      <div v-if="showGenerator" class="vault-generator">
        <div class="vault-generator__head">
          <span class="vault-generator__length">Password length: {{ genLength }}</span>
          <button type="button" class="vault-linkbtn" @click="generatePassword">
            <RefreshCw class="vault-linkbtn__icon" :stroke-width="1.9" aria-hidden="true" />
            <span>Regenerate</span>
          </button>
        </div>

        <input
          v-model.number="genLength"
          type="range"
          min="8"
          max="64"
          class="vault-range"
          aria-label="Password length"
          @input="generatePassword"
        />

        <div class="vault-generator__options">
          <label class="vault-check">
            <input v-model="genIncludeUpper" type="checkbox" class="vault-check__box" @change="generatePassword" />
            <span>A-Z</span>
          </label>
          <label class="vault-check">
            <input v-model="genIncludeLower" type="checkbox" class="vault-check__box" @change="generatePassword" />
            <span>a-z</span>
          </label>
          <label class="vault-check">
            <input v-model="genIncludeNumbers" type="checkbox" class="vault-check__box" @change="generatePassword" />
            <span>0-9</span>
          </label>
          <label class="vault-check">
            <input v-model="genIncludeSymbols" type="checkbox" class="vault-check__box" @change="generatePassword" />
            <span>Symbols (!@#$)</span>
          </label>
        </div>
      </div>
    </div>

    <div class="vault-field">
      <label class="vault-label" for="vault-totp">
        Two-step verification key <span class="vault-label__optional">(the code from your authenticator app)</span>
      </label>
      <div class="vault-input-group">
        <Clock class="vault-input-group__icon" :stroke-width="1.8" aria-hidden="true" />
        <input
          id="vault-totp"
          v-model="form.totp"
          :type="showTotpSecret ? 'text' : 'password'"
          placeholder="JBSWY3DPEHPK3PXP"
          class="vault-input vault-input--bare vault-input--mono"
        />
        <button
          type="button"
          class="vault-icon-btn"
          :title="showTotpSecret ? 'Hide key' : 'Show key'"
          :aria-label="showTotpSecret ? 'Hide TOTP key' : 'Show TOTP key'"
          @click="showTotpSecret = !showTotpSecret"
        >
          <EyeOff v-if="showTotpSecret" class="vault-icon-btn__icon" :stroke-width="1.9" aria-hidden="true" />
          <Eye v-else class="vault-icon-btn__icon" :stroke-width="1.9" aria-hidden="true" />
        </button>
      </div>
    </div>

    <div class="vault-field">
      <span class="vault-label">Website URLs</span>
      <div class="vault-uris">
        <div v-for="(uri, idx) in form.uris" :key="idx" class="vault-uri">
          <div class="vault-input-group">
            <Globe class="vault-input-group__icon" :stroke-width="1.8" aria-hidden="true" />
            <input
              v-model="form.uris[idx]"
              type="url"
              placeholder="https://example.com/login"
              class="vault-input vault-input--bare"
              :aria-label="`Website URL ${idx + 1}`"
            />
          </div>
          <button
            v-if="form.uris.length > 1"
            type="button"
            class="vault-icon-btn"
            title="Remove URL"
            aria-label="Remove URL"
            @click="emit('remove-uri', idx)"
          >
            <X class="vault-icon-btn__icon" :stroke-width="2" aria-hidden="true" />
          </button>
        </div>
        <button type="button" class="vault-add" @click="form.uris.push('')">
          + Add another URL
        </button>
      </div>
    </div>

    <div class="vault-field">
      <label class="vault-label" for="vault-notes">Notes</label>
      <textarea
        id="vault-notes"
        v-model="form.notes"
        rows="4"
        placeholder="Recovery codes, pin codes, security questions…"
        class="vault-input vault-textarea"
      />
    </div>

    <div class="vault-field">
      <label class="vault-label" for="vault-tag">Tags</label>
      <div class="vault-tag-row">
        <div class="vault-input-group">
          <Tag class="vault-input-group__icon" :stroke-width="1.8" aria-hidden="true" />
          <input
            id="vault-tag"
            v-model="tagDraft"
            type="text"
            placeholder="Add tag (e.g. personal, banking, work) and press Enter…"
            class="vault-input vault-input--bare"
            @keydown.enter.prevent="emit('add-tag')"
            @keydown.comma.prevent="emit('add-tag')"
          />
        </div>
        <button type="button" :disabled="!tagDraft.trim()" class="vault-btn" @click="emit('add-tag')">
          Add
        </button>
      </div>

      <div v-if="form.tags.length" class="vault-tags">
        <span v-for="tag in form.tags" :key="tag" class="vault-tag">
          <span>#{{ tag }}</span>
          <button
            type="button"
            class="vault-tag__remove"
            :aria-label="`Remove ${tag}`"
            @click="emit('remove-tag', tag)"
          >
            <X class="vault-tag__x" :stroke-width="2" aria-hidden="true" />
          </button>
        </span>
      </div>

      <TagSuggestions :tags="suggestedTags" :query="tagDraft" @add="emit('add-suggested-tag', $event)" />
    </div>

    <div class="vault-actions">
      <button
        v-if="!isNew"
        type="button"
        class="vault-btn vault-btn--danger"
        @click="emit('request-delete')"
      >
        <Trash2 class="vault-btn__icon" :stroke-width="1.9" aria-hidden="true" />
        <span>Delete</span>
      </button>

      <div class="vault-actions__end">
        <button
          type="button"
          class="vault-btn"
          @click="emit('cancel')"
        >
          Cancel
        </button>
        <button type="submit" :disabled="isSaving" class="vault-btn vault-btn--ink">
          <LoaderCircle v-if="isSaving" class="vault-btn__icon vault-btn__icon--spin" aria-hidden="true" />
          <Check v-else class="vault-btn__icon" :stroke-width="2.2" aria-hidden="true" />
          <span>{{ isNew ? "Save password" : "Save changes" }}</span>
        </button>
      </div>
    </div>
  </form>
</template>

<style scoped>
.vault-totp {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: 12px;
  border: 1px solid color-mix(in oklab, var(--app-primary) 26%, var(--app-border));
  border-radius: var(--app-radius-sm);
  background: color-mix(in oklab, var(--app-primary) 6%, var(--app-surface));
}
.vault-totp__body {
  min-width: 0;
}
.vault-totp__label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.vault-totp__line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 3px;
}
.vault-totp__code {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 22px;
  font-weight: 500;
  letter-spacing: 0.14em;
  line-height: 1.1;
  color: var(--app-text);
  font-variant-numeric: tabular-nums;
}
.vault-totp__remain {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-warning);
  font-variant-numeric: tabular-nums;
}
.vault-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}
.vault-icon-btn__icon {
  width: 12px;
  height: 12px;
}
.vault-notes {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.7;
  white-space: pre-wrap;
  color: var(--app-text-soft);
  overflow-wrap: anywhere;
}
.vault-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.vault-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border: 1px solid var(--app-border);
  border-radius: 3px;
  background: var(--app-surface-soft);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  color: var(--app-muted);
}
.vault-form {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
  padding: var(--app-space-5) 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}
.vault-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.vault-field__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.vault-label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
.vault-label__required {
  color: var(--app-danger);
}
.vault-label__optional {
  font-weight: 400;
  letter-spacing: 0.02em;
  text-transform: none;
  color: var(--app-muted-2);
}
.vault-input-group {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 42px;
  padding-inline: 11px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}
.vault-input-group:focus-within {
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.vault-input-group__icon {
  flex-shrink: 0;
  width: 13px;
  height: 13px;
  color: var(--app-muted-2);
}
.vault-input {
  width: 100%;
  min-height: 42px;
  padding: 10px 12px;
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
.vault-input::placeholder {
  color: var(--app-muted-2);
}
.vault-input:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.vault-input--bare {
  min-height: 40px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}
.vault-input--bare:focus-visible {
  box-shadow: none;
}
.vault-input--mono {
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.02em;
}
.vault-textarea {
  min-height: 104px;
  resize: vertical;
  line-height: 1.6;
}
.vault-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--app-space-4);
}
.vault-linkbtn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  cursor: pointer;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}
.vault-linkbtn__icon {
  width: 10px;
  height: 10px;
}
.vault-generator {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  animation: ledger-fade 240ms var(--app-ease-standard) both;
}
.vault-generator__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.vault-generator__length {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  color: var(--app-muted);
  font-variant-numeric: tabular-nums;
}
.vault-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 32px;
  margin: 0;
  background: transparent;
  cursor: pointer;
}
.vault-range::-webkit-slider-runnable-track {
  height: 3px;
  border-radius: 2px;
  background: var(--app-border-strong);
}
.vault-range::-moz-range-track {
  height: 3px;
  border-radius: 2px;
  background: var(--app-border-strong);
}
.vault-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  margin-top: -5.5px;
  border: 2px solid var(--app-surface);
  border-radius: 50%;
  background: var(--app-text);
}
.vault-range::-moz-range-thumb {
  width: 10px;
  height: 10px;
  border: 2px solid var(--app-surface);
  border-radius: 50%;
  background: var(--app-text);
}
.vault-range:focus-visible {
  outline: 2px solid transparent;
  box-shadow: var(--app-focus-ring);
}
.vault-generator__options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
}
.vault-check {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  color: var(--app-muted);
  cursor: pointer;
}
.vault-check__box {
  width: 13px;
  height: 13px;
  margin: 0;
  accent-color: var(--app-text);
}
.vault-uris {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.vault-uri {
  display: flex;
  align-items: center;
  gap: 6px;
}
.vault-uri .vault-input-group {
  flex: 1;
}
.vault-add {
  align-self: flex-start;
  min-height: 26px;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}
.vault-tag-row {
  display: flex;
  gap: 6px;
}
.vault-tag-row .vault-input-group {
  flex: 1;
}
.vault-tag__remove {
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
.vault-tag__x {
  width: 9px;
  height: 9px;
}
.vault-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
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
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}
.vault-btn__icon {
  width: 12px;
  height: 12px;
}
.vault-btn__icon--success {
  color: var(--app-success);
}
.vault-btn__icon--spin {
  animation: spin 1s linear infinite;
}
.vault-btn:active {
  transform: translateY(1px);
}
.vault-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.vault-btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
.vault-btn--danger {
  border-color: color-mix(in oklab, var(--app-danger) 28%, var(--app-border));
  color: var(--app-danger);
}
.vault-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding-top: var(--app-space-4);
  border-top: 1px solid var(--app-border);
}
.vault-actions__end {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-left: auto;
}
@media (min-width: 40rem) {
  .vault-form {
    padding: var(--app-space-6) 0;
  }
  .vault-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 26rem) {
  .vault-tag-row {
    flex-wrap: wrap;
  }
  .vault-tag-row .vault-btn {
    width: 100%;
  }
  .vault-totp {
    flex-direction: column;
    align-items: stretch;
  }
}
@media (hover: hover) {
  .vault-btn:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .vault-btn--ink:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
  .vault-btn--danger:hover {
    border-color: var(--app-danger);
    background: var(--app-danger-soft);
    color: var(--app-danger);
  }
  .vault-linkbtn:hover {
    color: var(--app-text);
  }
  .vault-add:hover {
    color: var(--app-text);
  }
  .vault-icon-btn:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .vault-tag__remove:hover {
    color: var(--app-danger);
  }
}
@media (pointer: coarse) {
  .vault-btn {
    min-height: var(--app-touch-h);
  }
  .vault-icon-btn {
    min-height: var(--app-touch-h);
  }
  .vault-linkbtn {
    min-height: var(--app-touch-h);
  }
  .vault-add {
    min-height: var(--app-touch-h);
  }
  .vault-tag__remove {
    min-height: var(--app-touch-h);
  }
  .vault-icon-btn {
    min-width: var(--app-touch-h);
  }
  .vault-tag__remove {
    min-width: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .vault-form {
    animation: none;
  }
  .vault-generator {
    animation: none;
  }
  .vault-btn {
    transition: none;
  }
  .vault-input {
    transition: none;
  }
  .vault-input-group {
    transition: none;
  }
  .vault-icon-btn {
    transition: none;
  }
  .vault-linkbtn {
    transition: none;
  }
  .vault-add {
    transition: none;
  }
}
</style>
