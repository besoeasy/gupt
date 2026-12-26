<script setup>
import { Check, Copy, ShieldCheck } from "@/icons";
import RoboAvatar from "@/components/RoboAvatar.vue";

defineProps({
  pubkeyHex: { type: String, default: "" },
  displayLabel: { type: String, default: "" },
  editingStatus: { type: String, default: "" },
  pubkeyCopied: { type: Boolean, default: false },
  profileLink: { type: String, default: "" },
  profileLinkCopied: { type: Boolean, default: false },
});

const emit = defineEmits(["copy-pubkey", "copy-profile-link"]);
</script>

<template>
  <div
    class="me-view__header"
  >
    <div class="me-view__identity">
      <div
        class="me-view__avatar"
      >
        <RoboAvatar :pubkey="pubkeyHex" size="md" rounded="xl" alt="Your avatar" />
      </div>
      <div class="me-view__identity-text">
        <p class="me-view__eyebrow">Identity</p>
        <div class="me-view__name-row">
          <h1 class="me-view__title">
            {{ displayLabel }}
          </h1>
          <ShieldCheck
            class="me-view__shield-check-cryptographically-secured"
            title="Cryptographically Secured"
          />
        </div>
        <p class="me-view__identity-sub">
          <span v-if="editingStatus">{{ editingStatus }}</span>
          <span v-else>Decentralized identity · private keys never leave this browser</span>
        </p>
      </div>
    </div>

    <div class="me-view__header-actions">
      <button
        type="button"
        class="me-view__copy-button"
        :title="pubkeyCopied ? 'Copied to clipboard!' : 'Copy public key'"
        @click="emit('copy-pubkey')"
      >
        <Check v-if="pubkeyCopied" class="me-view__check" :stroke-width="2.5" />
        <Copy v-else class="me-view__copy" :stroke-width="2" />
        <span>{{ pubkeyCopied ? "Copied" : "Copy public key" }}</span>
      </button>
      <button
        v-if="profileLink"
        type="button"
        class="me-view__link-button"
        :title="profileLinkCopied ? 'Copied to clipboard!' : 'Copy profile link'"
        @click="emit('copy-profile-link')"
      >
        <Check
          v-if="profileLinkCopied"
          class="me-view__check-2"
          :stroke-width="2.5"
        />
        <Copy v-else class="me-view__copy-2" :stroke-width="2" />
        <span>{{ profileLinkCopied ? "Copied" : "Copy Link" }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .me-view__copy-button:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .me-view__link-button:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
}
@media (min-width: 40rem) {
  .me-view__header {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}
.me-view__identity-sub {
  text-overflow: ellipsis;
  overflow: hidden;
  margin-top: 3px;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  line-height: 1.5;
  color: var(--app-muted-2);
  white-space: normal;
}
.me-view__header {
  display: flex;
  flex-direction: column;
  border-bottom-style: solid;
  border-bottom-width: 1px;
  border-color: var(--app-border-quiet);
  gap: var(--app-space-4);
  padding-bottom: var(--app-space-6);
  border-bottom: 1px solid var(--app-border);
  animation: ledger-rise 480ms var(--app-ease-emphasized) both;
}
.me-view__identity {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  min-width: 0;
}
.me-view__avatar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface);
  width: 44px;
  height: 44px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  overflow: hidden;
}
.me-view__name-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
}
.me-view__header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.me-view__copy-button {
  display: inline-flex;
  height: 2rem;
  cursor: pointer;
  align-items: center;
  gap: 0.375rem;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-tint);
  padding-inline: 0.75rem;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-text-soft);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
  transition-property: all;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.me-view__link-button {
  display: inline-flex;
  height: 2rem;
  cursor: pointer;
  align-items: center;
  gap: 0.375rem;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-tint);
  padding-inline: 0.75rem;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-text-soft);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
  transition-property: all;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.me-view__check {
  height: 0.875rem;
  width: 0.875rem;
  color: var(--app-success);
}
.me-view__copy {
  height: 0.875rem;
  width: 0.875rem;
}
.me-view__check-2 {
  height: 0.875rem;
  width: 0.875rem;
  color: var(--app-success);
}
.me-view__copy-2 {
  height: 0.875rem;
  width: 0.875rem;
}
.me-view__shield-check-cryptographically-secured {
  flex-shrink: 0;
  width: 15px;
  height: 15px;
  color: var(--app-success);
}
.me-view__identity-text {
  min-width: 0;
}
.me-view__title {
  text-overflow: ellipsis;
  overflow: hidden;
  font-size: var(--app-text-display);
  font-weight: 600;
  line-height: 1.05;
  letter-spacing: var(--app-tracking-display);
  color: var(--app-text);
  white-space: normal;
  overflow-wrap: anywhere;
}
[data-theme="light"] .me-view__identity-sub {
  color: var(--app-muted);
}
.me-view__eyebrow {
  margin: 0 0 4px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.me-view__copy-button {
  height: 30px;
  padding-inline: 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  box-shadow: none;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
.me-view__link-button {
  height: 30px;
  padding-inline: 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  box-shadow: none;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
@media (min-width: 40rem) {
  .me-view__header {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: var(--app-space-5);
  }
  .me-view__header-actions {
    flex-shrink: 0;
  }
}
@media (max-width: 30rem) {
  .me-view__title {
    font-size: 26px;
  }
}
@media (hover: hover) {
  .me-view__copy-button:hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-soft);
    color: var(--app-text);
  }
  .me-view__link-button:hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-soft);
    color: var(--app-text);
  }
}
@media (pointer: coarse) {
  .me-view__copy-button {
    min-height: var(--app-touch-h);
  }
  .me-view__link-button {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .me-view__header {
    animation: none;
  }
}
</style>
