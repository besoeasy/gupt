<script setup>
import { Check, Copy, Dices, Gamepad2, LoaderCircle, Sparkles } from "@/icons";
import AppAlertBanner from "@/components/AppAlertBanner.vue";
import QrCode from "@/components/QrCode.vue";

defineProps({
  tempInvite: { type: Object, default: null },
  tempStatus: { type: String, default: "" },
  tempExpiry: { type: String, default: "" },
  tempDuration: { type: String, default: "24h" },
  durations: { type: Array, default: () => [] },
  gamertag: { type: String, default: "" },
  creating: { type: Boolean, default: false },
  createError: { type: String, default: "" },
  gameInviteMessage: { type: String, default: "" },
  copied: { type: String, default: "" },
});

const emit = defineEmits([
  "select-duration",
  "update:gamertag",
  "regenerate-gamertag",
  "create",
  "copy",
]);
</script>

<template>
  <div class="invite-view__temp-panel">
    <!-- Configuration Card -->
    <section class="invite-view__section">
      <div class="invite-view__temp-head">
        <div class="invite-view__temp-status">
          <span class="invite-view__text-ephemeral-peer">
            Ephemeral Peer Discovery
          </span>
          <h2 class="invite-view__subtitle-disposable-match">
            Disposable Match Lobby
          </h2>
        </div>
        <span
          v-if="tempInvite"
          class="invite-view__temp-expiry"
          :class="tempExpiry === 'expired' ? 'invite-view__temp-expiry--danger' : 'invite-view__temp-expiry--muted'"
        >
          <span
            class="invite-view__temp-status-dot"
            :class="
              tempExpiry === 'expired'
                ? 'invite-view__temp-status-dot--danger'
                : tempStatus === 'live'
                  ? 'invite-view__temp-status-dot--success'
                  : 'invite-view__temp-status-dot--warning'
            "
          />
          {{ tempExpiry === "expired" ? "Expired" : `${tempExpiry} left` }}
          <span v-if="tempStatus === 'live'" class="invite-view__temp-state-live">&middot; live</span>
          <span v-else-if="tempStatus === 'publishing'" class="invite-view__temp-state-publishing">&middot; publishing…</span>
          <span v-else-if="tempStatus === 'queued'" class="invite-view__temp-state-queued">&middot; queued</span>
        </span>
      </div>

      <!-- Duration selection -->
      <div class="invite-view__temp-duration">
        <div class="invite-view__temp-duration-text">
          <p class="invite-view__text-lobby-duration">Lobby duration</p>
          <p class="invite-view__temp-duration-hint">Auto-dropped by relays upon expiration.</p>
        </div>
        <div class="invite-view__group-lobby-expiry" role="group" aria-label="Lobby expiry duration">
          <button
            v-for="duration in durations"
            :key="duration.id"
            type="button"
            class="invite-view__expiry-option"
            :class="
              tempDuration === duration.id
                ? 'invite-view__expiry-option--selected'
                : 'invite-view__expiry-option--muted'
            "
            :disabled="creating"
            @click="emit('select-duration', duration.id)"
          >
            {{ duration.label }}
          </button>
        </div>
      </div>

      <!-- Gamertag randomizer -->
      <div class="invite-view__temp-decoy">
        <div class="invite-view__temp-decoy-text">
          <p class="invite-view__text-decoy-gamertag">Decoy gamertag</p>
          <p class="invite-view__temp-decoy-hint">Plausible cover pseudonym advertised in ticket.</p>
        </div>
        <div class="invite-view__temp-decoy-input">
          <input
            :model-value="gamertag"
            @update:model-value="emit('update:gamertag', $event)"
            type="text"
            maxlength="32"
            placeholder="e.g. NeonKnight_42"
            class="invite-view__field-text"
          />
          <button
            type="button"
            class="invite-view__expiry-option-roll-random"
            title="Roll random gamertag"
            @click="emit('regenerate-gamertag')"
          >
            <Dices class="invite-view__dices" :stroke-width="2" />
          </button>
        </div>
      </div>

      <!-- Publish button -->
      <div class="invite-view__temp-create">
        <p class="invite-view__temp-create-hint">Publishes under an ephemeral key.</p>
        <button
          type="button"
          class="invite-view__temp-create-button"
          :disabled="creating"
          @click="emit('create')"
        >
          <LoaderCircle v-if="creating" class="invite-view__loader-circle" :stroke-width="2.2" />
          <Sparkles v-else class="invite-view__sparkles" :stroke-width="2.2" />
          <span>{{ creating ? "Opening…" : tempInvite ? "Open new lobby" : "Open match lobby" }}</span>
        </button>
      </div>

      <AppAlertBanner v-if="createError" :message="createError" />
    </section>

    <!-- Generated Lobby Card -->
    <section v-if="tempInvite" class="invite-view__section-2">
      <div class="invite-view__temp-result-head">
        <div class="invite-view__temp-result-title">
          <span class="invite-view__text-ready-to">
            Ready to Share
          </span>
          <p class="invite-view__temp-result-hint">Paste into New Chat to connect immediately.</p>
        </div>
        <div class="invite-view__temp-result-actions">
          <button
            type="button"
            class="invite-view__copy-game"
            :title="copied === 'game' ? 'Game invite copied!' : 'Copy full game invite message'"
            @click="emit('copy', gameInviteMessage, 'game')"
          >
            <Check v-if="copied === 'game'" class="invite-view__check" :stroke-width="2.5" />
            <Gamepad2 v-else class="invite-view__copy-game-icon" :stroke-width="2" />
            <span>{{ copied === "game" ? "Copied invite!" : "Copy game invite" }}</span>
          </button>

          <button
            type="button"
            class="invite-view__copy-code"
            :title="copied === 'code' ? 'Lobby code copied!' : 'Copy raw code'"
            @click="emit('copy', tempInvite.code, 'code')"
          >
            <Check v-if="copied === 'code'" class="invite-view__check-2" :stroke-width="2.5" />
            <Copy v-else class="invite-view__copy" :stroke-width="2" />
            <span>{{ copied === "code" ? "Copied code" : "Copy code" }}</span>
          </button>
        </div>
      </div>

      <div
        class="invite-view__temp-qr-card"
      >
        {{ tempInvite.code }}
      </div>

      <div class="invite-view__qr">
        <QrCode
          :text="tempInvite.code"
          :size="210"
          label="QR code for this match lobby"
        />
        <div class="invite-view__qr-copy">
          <p class="invite-view__qr-title">Scan to join this lobby</p>
          <p class="invite-view__qr-text">
            On the other phone, open New Chat and tap the QR button. The lobby code
            is filled in and opened — no typing.
          </p>
        </div>
      </div>
    </section>

    <!-- Explainer Card -->
    <div class="invite-view__temp-footnote">
      <div class="invite-view__temp-footnote-icon">
        <Gamepad2 class="invite-view__footnote-icon" :stroke-width="2" />
        <span>Why does Gupt look like a game lobby here?</span>
      </div>
      <p class="invite-view__temp-footnote-text">
        To protect your privacy against network surveillance, eavesdropping, and shoulder
        surfing, peer invites are camouflaged as casual multiplayer match lobbies
        (<span class="invite-view__text-match-lobby">match:lobby:...</span>) with decoy
        gamertags. Anyone seeing or intercepting this code will dismiss it as harmless
        gaming noise rather than a private messenger connection.
      </p>
    </div>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .invite-view__copy-game:hover {
    border-color: color-mix(in oklab,var(--app-success) 50%,transparent);
    background-color: color-mix(in oklab, var(--app-success) 20%, transparent);
  }
  .invite-view__expiry-option--muted:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .invite-view__expiry-option-roll-random:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .invite-view__copy-code:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-raised);
    color: var(--app-text);
  }
  .invite-view__temp-create-button:hover {
    background-color: var(--app-text);
  }
}
@media (min-width: 40rem) {
  .invite-view__copy-game {
    height: 1.75rem;
    min-height: 0;
  }
  .invite-view__copy-code {
    height: 1.75rem;
    min-height: 0;
  }
  .invite-view__expiry-option-roll-random {
    height: 2rem;
    min-height: 0;
    width: 2rem;
    min-width: 0;
  }
  .invite-view__expiry-option {
    min-height: 0;
  }
  .invite-view__temp-duration {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  .invite-view__temp-decoy {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  .invite-view__temp-result-head {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  .invite-view__section {
    padding: 1.25rem;
  }
  .invite-view__section-2 {
    padding: 1.25rem;
  }
}
.invite-view__subtitle-disposable-match {
  margin-top: 0.125rem;
  font-size: 0.8125rem;
  line-height: 1.5;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--app-text);
}
.invite-view__temp-result-hint {
  line-height: 1.5;
  margin-top: 3px;
  font-size: var(--app-text-meta);
  color: var(--app-muted);
}
.invite-view__temp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-bottom-style: solid;
  border-bottom-width: 1px;
  border-color: var(--app-border-faint);
  padding-bottom: 0.75rem;
}
.invite-view__temp-duration {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}
.invite-view__group-lobby-expiry {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.invite-view__temp-decoy {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  border-top-style: solid;
  border-top-width: 1px;
  border-color: var(--app-border-faint);
  padding-top: var(--app-space-4);
  border-top: 1px solid var(--app-border);
}
.invite-view__temp-decoy-input {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.375rem;
}
.invite-view__temp-create {
  justify-content: space-between;
  border-top-style: solid;
  border-top-width: 1px;
  border-color: var(--app-border-faint);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--app-space-3);
  padding-top: var(--app-space-4);
  border-top: 1px solid var(--app-border);
}
.invite-view__temp-result-head {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}
.invite-view__temp-result-actions {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem;
}
.invite-view__temp-footnote-icon {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-weight: 500;
  color: var(--app-text);
}
.invite-view__temp-expiry {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-family: var(--font-mono);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}
.invite-view__expiry-option-roll-random {
  display: inline-flex;
  min-height: 44px;
  flex-shrink: 0;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-tint);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
  width: 40px;
  height: 40px;
  min-width: 40px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted);
}
.invite-view__temp-create-button {
  display: inline-flex;
  flex-shrink: 0;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  line-height: 1.5;
  transition-property: all;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
  width: 100%;
  height: 40px;
  padding-inline: 16px;
  border: 1px solid var(--app-text);
  border-radius: var(--app-radius-sm);
  background: var(--app-text);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-bg);
}
.invite-view__copy-game {
  display: inline-flex;
  min-height: 44px;
  flex-shrink: 0;
  cursor: pointer;
  align-items: center;
  gap: 0.375rem;
  border-radius: var(--app-radius-md);
  border-style: solid;
  border-width: 1px;
  padding-inline: 0.75rem;
  font-size: 11px;
  font-weight: 500;
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
  background-color: color-mix(in oklab, var(--app-success) 8%, transparent);
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
.invite-view__copy-code {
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
  padding-inline: 0.625rem;
  font-size: 11px;
  font-weight: 500;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.invite-view__temp-status-dot {
  height: 0.375rem;
  width: 0.375rem;
  border-radius: 9999px;
}
.invite-view__check {
  height: 0.75rem;
  width: 0.75rem;
  color: var(--app-success);
}
.invite-view__copy-game-icon {
  height: 0.75rem;
  width: 0.75rem;
  color: var(--app-success);
}
.invite-view__check-2 {
  height: 0.75rem;
  width: 0.75rem;
  color: var(--app-success);
}
.invite-view__copy {
  height: 0.75rem;
  width: 0.75rem;
}
.invite-view__dices {
  height: 0.875rem;
  width: 0.875rem;
}
.invite-view__loader-circle {
  height: 0.875rem;
  width: 0.875rem;
  animation: spin 1s linear infinite;
}
.invite-view__sparkles {
  height: 0.875rem;
  width: 0.875rem;
}
.invite-view__footnote-icon {
  height: 1rem;
  width: 1rem;
  color: var(--app-success);
}
.invite-view__field-text {
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-tint);
  line-height: 1.5;
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
  width: 100%;
  height: 40px;
  padding-inline: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--app-text);
}
.invite-view__expiry-option {
  min-height: 40px;
  cursor: pointer;
  border-style: solid;
  border-width: 1px;
  padding-inline: 0.625rem;
  padding-block: 0.25rem;
  line-height: 1.5;
  transition-property: all;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
  padding: 5px 9px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: var(--app-muted);
}
.invite-view__temp-status {
  min-width: 0;
}
.invite-view__temp-duration-text {
  min-width: 0;
}
.invite-view__temp-decoy-text {
  min-width: 0;
}
.invite-view__temp-result-title {
  min-width: 0;
}
:where(.invite-view__temp-footnote>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.5rem;
}
:where(.invite-view__section-2>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.75rem;
}
:where(.invite-view__section>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 1rem;
}
:where(.invite-view__temp-panel>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 1.5rem;
}
.invite-view__section {
  border-radius: 22px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-inset);
  padding: 1rem;
}
.invite-view__section-2 {
  border-radius: 22px;
  border-style: solid;
  border-width: 1px;
  padding: 1rem;
  border-color: color-mix(in oklab,var(--app-success) 20%,transparent);
  background-color: color-mix(in oklab, var(--app-success) 6%, transparent);
  border-left: 2px solid var(--app-success);
}
.invite-view__temp-qr-card {
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  padding: 0.75rem;
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.625;
  word-break: break-all;
  color: var(--app-success);
  -webkit-user-select: all;
  user-select: all;
  background-color: color-mix(in oklab,var(--app-bg) 60%,transparent);
}
.invite-view__temp-footnote {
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
.invite-view__expiry-option--selected {
  background-color: var(--app-surface-raised);
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
.invite-view__expiry-option--muted {
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-tint-soft);
  color: var(--app-text-soft);
}
.invite-view__temp-status-dot--warning {
  background-color: var(--app-warning);
}
.invite-view__temp-status-dot--success {
  background-color: var(--app-success);
}
.invite-view__temp-status-dot--danger {
  background-color: var(--app-danger);
}
.invite-view__text-ephemeral-peer {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: .16em;
  color: var(--app-success);
  text-transform: uppercase;
}
.invite-view__text-ready-to {
  font-weight: 500;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-success);
}
.invite-view__text-match-lobby {
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--app-primary);
}
.invite-view__text-lobby-duration {
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-text);
}
.invite-view__text-decoy-gamertag {
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-text);
}
.invite-view__temp-create-hint {
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--app-muted);
}
.invite-view__temp-duration-hint {
  font-size: 11px;
  color: var(--app-muted);
}
.invite-view__temp-decoy-hint {
  font-size: 11px;
  color: var(--app-muted);
}
.invite-view__temp-footnote-text {
  line-height: 1.625;
  color: var(--app-text-soft);
}
.invite-view__temp-state-publishing {
  color: var(--app-warning);
}
.invite-view__temp-state-queued {
  color: var(--app-warning);
}
.invite-view__temp-state-live {
  color: var(--app-success);
}
.invite-view__temp-expiry--danger {
  color: var(--app-danger);
}
.invite-view__temp-expiry--muted {
  color: var(--app-text-soft);
}
.invite-view__field-text::placeholder {
  color: var(--app-muted-2);
}
.invite-view__field-text:focus-visible {
  background-color: var(--app-surface);
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  background: var(--app-surface);
  box-shadow: var(--app-focus-ring);
}
.invite-view__expiry-option:active {
  scale: 95% 95%;
}
.invite-view__expiry-option-roll-random:active {
  scale: 95% 95%;
}
.invite-view__temp-create-button:active {
  scale: 95% 95%;
}
.invite-view__copy-game:active {
  scale: 95% 95%;
}
.invite-view__copy-code:active {
  scale: 95% 95%;
}
.invite-view__temp-create-button:disabled {
  cursor: not-allowed;
  opacity: .5;
}
.invite-view__expiry-option:disabled {
  opacity: .5;
}
[data-theme="light"] .invite-view__copy-game {
  color: var(--app-success);
}
[data-theme="light"] .invite-view__text-match-lobby {
  color: var(--app-text-soft);
}
[data-theme="light"] .invite-view__temp-expiry--muted {
  color: var(--app-muted);
}
[data-theme="light"] .invite-view__expiry-option--muted {
  color: var(--app-muted);
}
[data-theme="light"] .invite-view__temp-footnote {
  color: var(--app-muted);
}
[data-theme="light"] .invite-view__temp-footnote-text {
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
.invite-view__section {
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}
.invite-view__section-2 {
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}
.invite-view__temp-head {
  padding-bottom: var(--app-space-4);
  border-bottom: 1px solid var(--app-border);
}
.invite-view__text-ephemeral-peer {
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  color: var(--app-muted-2);
}
.invite-view__subtitle-disposable-match {
  margin-top: 4px;
  font-size: var(--app-text-heading);
  font-weight: 600;
  letter-spacing: var(--app-tracking-heading);
  color: var(--app-text);
}
.invite-view__text-lobby-duration {
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
.invite-view__text-decoy-gamertag {
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
.invite-view__temp-duration-hint {
  margin-top: 3px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--app-muted-2);
}
.invite-view__temp-decoy-hint {
  margin-top: 3px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--app-muted-2);
}
.invite-view__temp-create-hint {
  margin-top: 3px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--app-muted-2);
}
.invite-view__copy-game {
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
.invite-view__copy-code {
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
.invite-view__temp-qr-card {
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
.invite-view__temp-footnote {
  padding: var(--app-space-4);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: transparent;
}
.invite-view__temp-footnote-icon {
  gap: 8px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-text);
}
.invite-view__footnote-icon {
  width: 13px;
  height: 13px;
  color: var(--app-warning);
}
.invite-view__temp-footnote-text {
  margin-top: 8px;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}
@media (min-width: 40rem) {
  .invite-view__section {
    padding: var(--app-space-6);
  }
  .invite-view__section-2 {
    padding: var(--app-space-6);
  }
  .invite-view__temp-create-button {
    width: auto;
  }
}
@media (hover: hover) {
  .invite-view__expiry-option:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .invite-view__expiry-option--selected:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
  .invite-view__temp-create-button:hover {
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
  .invite-view__copy-game:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .invite-view__copy-code:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .invite-view__copy-game:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
  .invite-view__expiry-option-roll-random:hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-soft);
    color: var(--app-text);
  }
}
@media (pointer: coarse) {
  .invite-view__expiry-option {
    min-height: var(--app-touch-h);
  }
  .invite-view__temp-create-button {
    min-height: var(--app-touch-h);
  }
  .invite-view__copy-game {
    min-height: var(--app-touch-h);
  }
  .invite-view__copy-code {
    min-height: var(--app-touch-h);
  }
  .invite-view__expiry-option-roll-random {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .invite-view__section {
    animation: none;
  }
  .invite-view__section-2 {
    animation: none;
  }
  .invite-view__expiry-option {
    transition: none;
  }
  .invite-view__temp-create-button {
    transition: none;
  }
  .invite-view__copy-game {
    transition: none;
  }
  .invite-view__copy-code {
    transition: none;
  }
  .invite-view__expiry-option-roll-random {
    transition: none;
  }
}
</style>
