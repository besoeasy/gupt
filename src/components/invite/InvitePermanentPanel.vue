<script setup>
import { computed } from "vue";
import { Check, Copy, ShieldCheck } from "@/icons";
import QrCode from "@/components/QrCode.vue";
import RoboAvatar from "@/components/RoboAvatar.vue";
import { shortId } from "@/lib/crypto";
import { permanentInviteUrl } from "@/lib/qr/payload";
import { useIdentityStore } from "@/stores/identity";

defineProps({
  localProfile: { type: Object, default: null },
  copied: { type: String, default: "" },
});

const emit = defineEmits(["copy"]);
const identity = useIdentityStore();

// The same deep link the app already accepts from a URL. A system camera opens
// Gupt and fills the key in; no new protocol and no extra fields.
const permanentQr = computed(() => {
  if (!identity.pubkeyHex || typeof window === "undefined") return "";
  try {
    return permanentInviteUrl(window.location.origin, identity.pubkeyHex);
  } catch {
    return "";
  }
});
</script>

<template>
  <div class="invite-view__permanent-panel">
    <!-- Identity Card -->
    <section class="invite-view__section-3">
      <div class="invite-view__permanent-head">
        <div class="invite-view__permanent-head-text">
          <span class="invite-view__text-lifetime-identity">
            Lifetime Identity
          </span>
          <h2 class="invite-view__subtitle-permanent-public">
            Permanent Public Address
          </h2>
        </div>
        <span class="invite-view__text-never-expires">
          <span class="invite-view__permanent-dot" />
          Never expires
        </span>
      </div>

      <!-- Profile info -->
      <div class="invite-view__permanent-body">
        <RoboAvatar :pubkey="identity.pubkeyHex" size="xl" rounded="2xl" />
        <div class="invite-view__permanent-identity">
          <p class="invite-view__permanent-name">
            {{ localProfile?.name || identity.profileName || "Gupt User" }}
          </p>
          <p class="invite-view__permanent-handle">
            {{ shortId(identity.pubkeyHex, 10, 8) }}
          </p>
          <p class="invite-view__permanent-handle-hint">Direct end-to-end encrypted inbox</p>
        </div>
      </div>

      <!-- Public Key Container -->
      <div class="invite-view__permanent-id-row">
        <div class="invite-view__permanent-id-text">
          <p class="invite-view__permanent-id-label">Public profile ID (64-char hex)</p>
          <button
            type="button"
            class="invite-view__copy-id"
            :title="copied === 'id' ? 'Profile ID copied!' : 'Copy profile ID'"
            @click="emit('copy', identity.pubkeyHex, 'id')"
          >
            <Check v-if="copied === 'id'" class="invite-view__check-3" :stroke-width="2.5" />
            <Copy v-else class="invite-view__copy-2" :stroke-width="2" />
            <span>{{ copied === "id" ? "Copied ID" : "Copy ID" }}</span>
          </button>
        </div>
        <div
          class="invite-view__permanent-field"
        >
          {{ identity.pubkeyHex }}
        </div>
      </div>

      <div v-if="permanentQr" class="invite-view__qr">
        <QrCode
          :text="permanentQr"
          :size="220"
          label="QR code with your permanent Gupt invite"
        />
        <div class="invite-view__qr-copy">
          <p class="invite-view__qr-title">Scan to chat with me</p>
          <p class="invite-view__qr-text">
            A phone camera opens Gupt with this key ready. In Gupt, tap the QR button
            in New Chat instead.
          </p>
          <button
            type="button"
            class="invite-view__qr-link"
            @click="emit('copy', permanentQr, 'link')"
          >
            <Check v-if="copied === 'link'" :stroke-width="2.5" aria-hidden="true" />
            <Copy v-else :stroke-width="2" aria-hidden="true" />
            <span>{{ copied === "link" ? "Invite link copied" : "Copy invite link" }}</span>
          </button>
        </div>
      </div>
    </section>

    <!-- Permanent Explainer Card -->
    <div class="invite-view__permanent-footnote">
      <div class="invite-view__permanent-footnote-icon">
        <ShieldCheck class="invite-view__permanent-footnote-icon" :stroke-width="2" />
        <span>How permanent invites work</span>
      </div>
      <p class="invite-view__permanent-footnote-text">
        This public key is your permanent cryptographic address. You can share it in bios, on websites, or with trusted contacts. Unlike temporary match lobbies, it never expires and requires no relays to store extra records. Anyone entering this key will send messages encrypted directly to your inbox. Your private keys never leave this device.
      </p>
    </div>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .invite-view__copy-id:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
}
@media (min-width: 40rem) {
  .invite-view__copy-id {
    height: 1.75rem;
    min-height: 0;
  }
  .invite-view__section-3 {
    padding: 1.25rem;
  }
}
.invite-view__subtitle-permanent-public {
  margin-top: 0.125rem;
  font-size: 0.8125rem;
  line-height: 1.5;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--app-text);
}
.invite-view__permanent-handle {
  line-height: 1.5;
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--app-muted-2);
}
.invite-view__permanent-handle-hint {
  line-height: 1.5;
  margin-top: 2px;
  font-size: 10.5px;
  color: var(--app-muted);
}
.invite-view__permanent-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-bottom-style: solid;
  border-bottom-width: 1px;
  border-color: var(--app-border-faint);
  padding-bottom: 0.75rem;
}
.invite-view__permanent-body {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: var(--app-space-3);
  padding: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
}
.invite-view__permanent-id-text {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.invite-view__permanent-footnote-icon {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-weight: 500;
  color: var(--app-text);
}
.invite-view__text-never-expires {
  display: inline-flex;
  align-items: center;
  font-family: var(--font-mono);
  gap: 6px;
  padding: 3px 7px;
  border: 1px solid color-mix(in srgb, var(--app-success) 24%, var(--app-border));
  border-radius: 4px;
  background: var(--app-success-soft);
  font-size: 9px;
  letter-spacing: 0.04em;
  color: var(--app-success);
}
.invite-view__copy-id {
  display: inline-flex;
  min-height: 44px;
  flex-shrink: 0;
  cursor: pointer;
  align-items: center;
  gap: 0.25rem;
  border-radius: var(--app-radius-md);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-tint);
  padding-inline: 0.75rem;
  font-size: 11px;
  font-weight: 500;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.invite-view__permanent-dot {
  border-radius: 9999px;
  background-color: var(--app-success);
  width: 5px;
  height: 5px;
}
.invite-view__check-3 {
  height: 0.75rem;
  width: 0.75rem;
  color: var(--app-success);
}
.invite-view__copy-2 {
  height: 0.75rem;
  width: 0.75rem;
}
.invite-view__permanent-footnote-icon {
  height: 1rem;
  width: 1rem;
  color: var(--app-success);
}
.invite-view__permanent-head-text {
  min-width: 0;
}
.invite-view__permanent-identity {
  min-width: 0;
  flex: 1;
}
:where(.invite-view__permanent-id-row>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.5rem;
}
:where(.invite-view__permanent-footnote>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.5rem;
}
:where(.invite-view__section-3>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 1.25rem;
}
:where(.invite-view__permanent-panel>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 1.5rem;
}
.invite-view__permanent-name {
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  line-height: 1.55;
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--app-text);
}
.invite-view__section-3 {
  border-radius: 22px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-inset);
  padding: 1rem;
}
.invite-view__permanent-field {
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  padding: 0.75rem;
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.625;
  word-break: break-all;
  color: var(--app-text-soft);
  -webkit-user-select: all;
  user-select: all;
  background-color: color-mix(in oklab,var(--app-bg) 60%,transparent);
}
.invite-view__permanent-footnote {
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-inset-strong);
  padding: 1rem;
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--app-text-soft);
}
.invite-view__permanent-id-row {
  border-top-style: solid;
  border-top-width: 1px;
  border-color: var(--app-border-faint);
  padding-top: var(--app-space-4);
  border-top: 1px solid var(--app-border);
}
.invite-view__text-lifetime-identity {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: .16em;
  color: var(--app-text-soft);
  text-transform: uppercase;
}
.invite-view__permanent-id-label {
  line-height: 1.5;
  font-weight: 500;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.invite-view__permanent-footnote-text {
  line-height: 1.625;
  color: var(--app-text-soft);
}
.invite-view__copy-id:active {
  scale: 95% 95%;
}
[data-theme="light"] .invite-view__permanent-id-label {
  color: var(--app-text-soft);
}
[data-theme="light"] .invite-view__text-lifetime-identity {
  color: var(--app-muted);
}
[data-theme="light"] .invite-view__permanent-footnote {
  color: var(--app-muted);
}
[data-theme="light"] .invite-view__permanent-footnote-text {
  color: var(--app-muted);
}
[data-theme="light"] .invite-view__permanent-handle {
  color: var(--app-muted);
}
.invite-view__qr {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  padding: 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-soft);
}
.invite-view__qr .qr-code {
  flex: 0 1 210px;
  width: 100%;
  max-width: 210px;
  margin-inline: auto;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-qr-paper);
  padding: 8px;
}
.invite-view__qr-copy {
  flex: 1 1 200px;
  min-width: 0;
}
.invite-view__qr-title {
  font-weight: 700;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-text);
}
.invite-view__qr-text {
  margin: 0;
  margin-top: 4px;
  font-size: 11px;
  line-height: 1.55;
  color: var(--app-muted);
}
.invite-view__qr-link {
  font-weight: 600;
  border-radius: 999px;
  transition: color var(--app-dur-fast) var(--app-ease-standard), background-color var(--app-dur-fast) var(--app-ease-standard), border-color var(--app-dur-fast) var(--app-ease-standard), transform var(--app-dur-fast) var(--app-ease-standard);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  margin-top: 8px;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: var(--app-primary);
  cursor: pointer;
}
.invite-view__qr-link svg {
  width: 16px;
  height: 16px;
}
.invite-view__qr-link:active {
  transform: scale(0.97);
}
@media (hover: hover) {
  .invite-view__qr-link:hover {
    color: var(--app-text);
    background: var(--app-surface-hover);
    border-color: var(--app-border-strong);
  }
}
.invite-view__section-3 {
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}
.invite-view__permanent-head {
  padding-bottom: var(--app-space-4);
  border-bottom: 1px solid var(--app-border);
}
.invite-view__text-lifetime-identity {
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  color: var(--app-muted-2);
}
.invite-view__subtitle-permanent-public {
  margin-top: 4px;
  font-size: var(--app-text-heading);
  font-weight: 600;
  letter-spacing: var(--app-tracking-heading);
  color: var(--app-text);
}
.invite-view__copy-id {
  height: 30px;
  padding-inline: 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
.invite-view__permanent-field {
  padding: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.6;
  color: var(--app-text);
  word-break: break-all;
  user-select: all;
}
.invite-view__permanent-footnote {
  padding: var(--app-space-4);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: transparent;
}
.invite-view__permanent-footnote-icon {
  gap: 8px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-text);
}
.invite-view__permanent-footnote-icon {
  width: 13px;
  height: 13px;
  color: var(--app-warning);
}
.invite-view__permanent-footnote-text {
  margin-top: 8px;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}
@media (min-width: 40rem) {
  .invite-view__section-3 {
    padding: var(--app-space-6);
  }
}
@media (hover: hover) {
  .invite-view__copy-id:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .invite-view__qr-link:hover {
    color: var(--app-text);
  }
}
@media (pointer: coarse) {
  .invite-view__copy-id {
    min-height: var(--app-touch-h);
  }
  .invite-view__qr-link {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .invite-view__section-3 {
    animation: none;
  }
  .invite-view__copy-id {
    transition: none;
  }
}
</style>
