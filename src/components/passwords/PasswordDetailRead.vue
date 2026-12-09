<script setup>
import { Check, Copy, ExternalLink, Eye, EyeOff, Pencil, Trash2 } from "@/icons";

defineProps({
  form: { type: Object, default: () => ({}) },
  showPassword: { type: Boolean, default: false },
  copiedField: { type: String, default: null },
  totpCode: { type: String, default: "" },
  totpRemain: { type: Number, default: 30 },
});

const emit = defineEmits(["edit", "request-delete", "copy", "update:showPassword"]);
</script>

<template>
  <article class="vault-sheet">
    <div class="vault-sheet__top">
      <button type="button" class="vault-btn" @click="emit('edit')">
        <Pencil class="vault-btn__icon" :stroke-width="1.9" aria-hidden="true" />
        <span>Edit entry</span>
      </button>
      <button type="button" class="vault-btn vault-btn--danger" @click="emit('request-delete')">
        <Trash2 class="vault-btn__icon" :stroke-width="1.9" aria-hidden="true" />
        <span>Delete</span>
      </button>
    </div>

    <!-- TOTP 2FA Banner -->
    <div v-if="totpCode" class="vault-totp">
      <div class="vault-totp__body">
        <span class="vault-totp__label">2FA verification code</span>
        <div class="vault-totp__line">
          <p class="vault-totp__code">{{ totpCode.slice(0, 3) }} {{ totpCode.slice(3) }}</p>
          <span class="vault-totp__remain">{{ totpRemain }}s</span>
        </div>
      </div>

      <button type="button" class="vault-btn" @click="emit('copy', totpCode, 'totpCode')">
        <Check v-if="copiedField === 'totpCode'" class="vault-btn__icon vault-btn__icon--success" :stroke-width="2" aria-hidden="true" />
        <Copy v-else class="vault-btn__icon" :stroke-width="1.9" aria-hidden="true" />
        <span>{{ copiedField === "totpCode" ? "Copied" : "Copy code" }}</span>
      </button>
    </div>

    <!-- Credential rows -->
    <dl class="vault-fields">
      <div v-if="form.username" class="vault-field-row">
        <dt class="vault-field-row__label">Username</dt>
        <dd class="vault-field-row__value">
          <span class="vault-field-row__text">{{ form.username }}</span>
          <button type="button" class="vault-copy" @click="emit('copy', form.username, 'username')">
            <Check v-if="copiedField === 'username'" class="vault-copy__icon vault-copy__icon--success" :stroke-width="2" aria-hidden="true" />
            <Copy v-else class="vault-copy__icon" :stroke-width="1.9" aria-hidden="true" />
            <span>{{ copiedField === "username" ? "Copied" : "Copy" }}</span>
          </button>
        </dd>
      </div>

      <div v-if="form.email" class="vault-field-row">
        <dt class="vault-field-row__label">Email</dt>
        <dd class="vault-field-row__value">
          <span class="vault-field-row__text">{{ form.email }}</span>
          <button type="button" class="vault-copy" @click="emit('copy', form.email, 'email')">
            <Check v-if="copiedField === 'email'" class="vault-copy__icon vault-copy__icon--success" :stroke-width="2" aria-hidden="true" />
            <Copy v-else class="vault-copy__icon" :stroke-width="1.9" aria-hidden="true" />
            <span>{{ copiedField === "email" ? "Copied" : "Copy" }}</span>
          </button>
        </dd>
      </div>

      <div class="vault-field-row">
        <dt class="vault-field-row__label">Password</dt>
        <dd class="vault-field-row__value">
          <span class="vault-field-row__text vault-field-row__text--secret">
            {{ showPassword ? form.password : "••••••••••••••••" }}
          </span>
          <div class="vault-field-row__tools">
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
            <button type="button" class="vault-copy" @click="emit('copy', form.password, 'password')">
              <Check v-if="copiedField === 'password'" class="vault-copy__icon vault-copy__icon--success" :stroke-width="2" aria-hidden="true" />
              <Copy v-else class="vault-copy__icon" :stroke-width="1.9" aria-hidden="true" />
              <span>{{ copiedField === "password" ? "Copied" : "Copy" }}</span>
            </button>
          </div>
        </dd>
      </div>

      <div v-if="form.uris.filter((u) => u && u.trim()).length" class="vault-field-row">
        <dt class="vault-field-row__label">Websites</dt>
        <dd class="vault-field-row__value vault-field-row__value--stack">
          <div
            v-for="(uri, idx) in form.uris.filter((u) => u && u.trim())"
            :key="idx"
            class="vault-site"
          >
            <span class="vault-site__url">{{ uri }}</span>
            <a :href="uri" target="_blank" rel="noopener noreferrer" class="vault-site__open">
              <ExternalLink class="vault-site__icon" :stroke-width="1.9" aria-hidden="true" />
              <span>Open</span>
            </a>
          </div>
        </dd>
      </div>

      <div v-if="form.notes" class="vault-field-row">
        <dt class="vault-field-row__label">Secure notes</dt>
        <dd class="vault-field-row__value">
          <p class="vault-notes">{{ form.notes }}</p>
        </dd>
      </div>

      <div v-if="form.tags.length" class="vault-field-row">
        <dt class="vault-field-row__label">Tags</dt>
        <dd class="vault-field-row__value">
          <div class="vault-tags">
            <span v-for="tag in form.tags" :key="tag" class="vault-tag">#{{ tag }}</span>
          </div>
        </dd>
      </div>
    </dl>
  </article>
</template>

<style scoped>
/* ---- Read sheet ---- */
.vault-sheet {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}
.vault-sheet__top {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  padding-bottom: var(--app-space-4);
  border-bottom: 1px solid var(--app-border);
}
/* ---- TOTP ---- */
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
  font-family: var(--font-mono);
  font-size: 8.5px;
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
  font-size: 9px;
  color: var(--app-warning);
  font-variant-numeric: tabular-nums;
}
/* ---- Field rows ---- */
.vault-fields {
  display: flex;
  flex-direction: column;
  margin: 0;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  overflow: hidden;
}
.vault-field-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
}
.vault-field-row + .vault-field-row {
  border-top: 1px solid var(--app-border);
}
.vault-field-row__label {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.vault-field-row__value {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  margin: 0;
  min-width: 0;
}
.vault-field-row__value--stack {
  flex-direction: column;
  align-items: stretch;
}
.vault-field-row__text {
  min-width: 0;
  font-size: 12.5px;
  color: var(--app-text-soft);
  overflow-wrap: anywhere;
}
.vault-field-row__text--secret {
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.04em;
}
.vault-field-row__tools {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.vault-copy {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  cursor: pointer;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}
.vault-copy__icon {
  width: 10px;
  height: 10px;
}
.vault-copy__icon--success {
  color: var(--app-success);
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
.vault-site {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  padding: 5px 0;
}
.vault-site + .vault-site {
  border-top: 1px solid var(--app-border);
}
.vault-site__url {
  min-width: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--app-primary);
  overflow-wrap: anywhere;
}
.vault-site__open {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  text-decoration: none;
}
.vault-site__icon {
  width: 10px;
  height: 10px;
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
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.02em;
  color: var(--app-muted);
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
/* ---- Buttons ---- */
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
  font-family: var(--font-mono);
  font-size: 9.5px;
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
.vault-btn--danger {
  border-color: color-mix(in oklab, var(--app-danger) 28%, var(--app-border));
  color: var(--app-danger);
}
@media (min-width: 40rem) {
  .vault-sheet {
    padding: var(--app-space-6);
  }
}
@media (max-width: 26rem) {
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
  .vault-btn--danger:hover {
    border-color: var(--app-danger);
    background: var(--app-danger-soft);
    color: var(--app-danger);
  }
  .vault-copy:hover {
    color: var(--app-text);
  }
  .vault-site__open:hover {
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
  .vault-copy {
    min-height: var(--app-touch-h);
  }
  .vault-icon-btn {
    min-height: var(--app-touch-h);
  }
  .vault-tag__remove {
    min-height: var(--app-touch-h);
  }
  .vault-site__open {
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
  .vault-sheet {
    animation: none;
  }
  .vault-btn {
    transition: none;
  }
  .vault-copy {
    transition: none;
  }
  .vault-icon-btn {
    transition: none;
  }
}
</style>
