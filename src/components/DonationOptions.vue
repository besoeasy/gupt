<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ArrowUpRight, X } from "@/icons";
import AppDialog from "@/components/AppDialog.vue";
import QrCode from "@/components/QrCode.vue";
import { copyToClipboard } from "@/lib/clipboard";
import {
  GOAL_SAT,
  getCachedMonthlyStatsSync,
  getFundingAddress,
  getLightningAddress,
  getMonthlyStats,
} from "@/lib/funding";

// Compact donation rows for Home's right rail: GitHub Sponsors,
// Bitcoin and Lightning as quiet text rows with copy/wallet actions,
// plus the monthly goal bar. Addresses load live from DNS TXT (see
// lib/funding) and the goal reads the same cached monthly stats;
// there is deliberately no QR here — a rail row is a glance-and-act
// surface, not a scan surface.
const GITHUB_SPONSORS_URL = "https://github.com/sponsors/besoeasy";

const fundingAddress = ref("");
const lightningAddress = ref("");
const copiedBtc = ref(false);
const copiedLightning = ref(false);
const copyStatus = ref("");
const qrKind = ref(null);
const receivedSat = ref(0);
const goalSat = ref(GOAL_SAT);
const root = ref(null);

let copyTimer = 0;
let fundingObserver = null;
let fundingLoaded = false;

const goalPct = computed(() => {
  if (!goalSat.value) return 0;
  return Math.min(100, Math.max(0, (receivedSat.value / goalSat.value) * 100));
});

// QR popup state: which address' code is showing, if any. The QR text
// carries the wallet scheme prefix, exactly as the old donate page's
// codes did, so a scanner hands straight off to a wallet app.
const qrAddress = computed(() =>
  qrKind.value === "btc"
    ? fundingAddress.value
    : qrKind.value === "lightning"
      ? lightningAddress.value
      : "",
);
const qrText = computed(() =>
  qrKind.value === "btc"
    ? `bitcoin:${qrAddress.value}`
    : qrKind.value === "lightning"
      ? `lightning:${qrAddress.value}`
      : "",
);
const qrTitle = computed(() =>
  qrKind.value === "btc" ? "Bitcoin" : "Lightning",
);
const qrCopied = computed(() =>
  qrKind.value === "btc" ? copiedBtc.value : copiedLightning.value,
);

function openQr(kind) {
  if (kind === "btc" && !fundingAddress.value) return;
  if (kind === "lightning" && !lightningAddress.value) return;
  qrKind.value = kind;
}

function closeQr() {
  qrKind.value = null;
}

async function copyAddress(kind) {
  const value =
    kind === "btc" ? fundingAddress.value : lightningAddress.value;
  if (!value) return;
  try {
    await copyToClipboard(value);
    if (kind === "btc") copiedBtc.value = true;
    else copiedLightning.value = true;
    copyStatus.value =
      kind === "btc" ? "Bitcoin address copied" : "Lightning address copied";
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copiedBtc.value = false;
      copiedLightning.value = false;
      copyStatus.value = "";
    }, 2000);
  } catch {
    copyStatus.value =
      kind === "btc"
        ? "Could not copy Bitcoin address"
        : "Could not copy Lightning address";
  }
}

// Network fetches wait until the rail nears the viewport: on mobile
// the rail sits below the fold, so Home's first paint makes no
// third-party requests for visitors who never scroll down. The
// cached goal seed above is local-only and still paints instantly;
// Copy/Wallet stay disabled until the addresses arrive.
function loadFunding() {
  if (fundingLoaded) return;
  fundingLoaded = true;
  fundingObserver?.disconnect();
  fundingObserver = null;

  getFundingAddress().then((addr) => {
    if (addr) fundingAddress.value = addr;
  });
  getLightningAddress().then((addr) => {
    if (addr) lightningAddress.value = addr;
  });
  getMonthlyStats()
    .then((stats) => {
      receivedSat.value = stats.receivedSat;
      goalSat.value = stats.goalSat || GOAL_SAT;
    })
    .catch(() => {});
}

onMounted(() => {
  const cached = getCachedMonthlyStatsSync();
  if (cached) {
    receivedSat.value = cached.receivedSat;
    goalSat.value = cached.goalSat || GOAL_SAT;
  }

  if (typeof IntersectionObserver === "undefined" || !root.value) {
    loadFunding();
    return;
  }
  fundingObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadFunding();
    },
    { rootMargin: "240px" },
  );
  fundingObserver.observe(root.value);
});

onBeforeUnmount(() => {
  clearTimeout(copyTimer);
  fundingObserver?.disconnect();
  fundingObserver = null;
});
</script>

<template>
  <div ref="root" class="donation-options">
    <a
      class="donation-rail__row"
      :href="GITHUB_SPONSORS_URL"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Sponsor on GitHub (opens in a new tab)"
    >
      <span>Sponsor on GitHub</span>
      <ArrowUpRight class="donation-rail__ext" aria-hidden="true" />
    </a>

    <div class="donation-rail__row">
      <span>Bitcoin</span>
      <span class="donation-rail__actions">
        <button
          type="button"
          class="donation-rail__action"
          :disabled="!fundingAddress"
          @click="copyAddress('btc')"
        >
          {{ copiedBtc ? "Copied" : "Copy" }}
        </button>
        <span class="donation-rail__sep" aria-hidden="true">·</span>
        <button
          type="button"
          class="donation-rail__action"
          :disabled="!fundingAddress"
          aria-label="Show Bitcoin QR code"
          @click="openQr('btc')"
        >
          QR
        </button>
        <span class="donation-rail__sep" aria-hidden="true">·</span>
        <a
          v-if="fundingAddress"
          class="donation-rail__action"
          :href="`bitcoin:${fundingAddress}`"
          >Wallet</a
        >
        <span v-else class="donation-rail__action is-disabled" aria-hidden="true"
          >Wallet</span
        >
      </span>
    </div>

    <div class="donation-rail__row">
      <span>Lightning</span>
      <span class="donation-rail__actions">
        <button
          type="button"
          class="donation-rail__action"
          :disabled="!lightningAddress"
          @click="copyAddress('lightning')"
        >
          {{ copiedLightning ? "Copied" : "Copy" }}
        </button>
        <span class="donation-rail__sep" aria-hidden="true">·</span>
        <button
          type="button"
          class="donation-rail__action"
          :disabled="!lightningAddress"
          aria-label="Show Lightning QR code"
          @click="openQr('lightning')"
        >
          QR
        </button>
        <span class="donation-rail__sep" aria-hidden="true">·</span>
        <a
          v-if="lightningAddress"
          class="donation-rail__action"
          :href="`lightning:${lightningAddress}`"
          >Wallet</a
        >
        <span v-else class="donation-rail__action is-disabled" aria-hidden="true"
          >Wallet</span
        >
      </span>
    </div>

    <div class="donation-goal">
      <p class="donation-goal__line">
        <span>On-chain goal</span>
        <span
          >{{ receivedSat.toLocaleString() }} /
          {{ goalSat.toLocaleString() }} sats</span
        >
      </p>
      <div
        class="donation-goal__track"
        role="progressbar"
        aria-label="Monthly on-chain funding progress"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="Math.round(goalPct)"
      >
        <span class="donation-goal__fill" :style="{ width: `${goalPct}%` }" />
      </div>
      <p class="donation-goal__hint">BTC on-chain · Sponsors &amp; LN also help</p>
    </div>

    <p class="visually-hidden" role="status" aria-live="polite">
      {{ copyStatus }}
    </p>

    <AppDialog
      :open="qrKind !== null"
      :aria-label="`${qrTitle} QR code`"
      @close="closeQr"
    >
      <div class="donation-qr" @click.self="closeQr">
        <div class="app-modal-panel donation-qr__panel">
          <header class="donation-qr__head">
            <div>
              <h2 class="donation-qr__title">{{ qrTitle }}</h2>
              <p class="donation-qr__sub">
                {{ qrKind === "btc" ? "On-chain address" : "Lightning address" }}
              </p>
            </div>
            <button
              type="button"
              class="donation-qr__close"
              title="Close"
              aria-label="Close QR code"
              autofocus
              @click="closeQr"
            >
              <X
                class="donation-qr__close-icon"
                :stroke-width="2"
                aria-hidden="true"
              />
            </button>
          </header>

          <div class="donation-qr__code">
            <QrCode
              v-if="qrText"
              :text="qrText"
              :size="208"
              :margin="1"
              :label="`${qrTitle} donation address QR code`"
            />
          </div>

          <p class="donation-qr__address">{{ qrAddress }}</p>

          <footer class="donation-qr__actions">
            <button
              type="button"
              class="donation-qr__btn"
              @click="copyAddress(qrKind)"
            >
              {{ qrCopied ? "Copied" : "Copy address" }}
            </button>
            <a
              v-if="qrText"
              class="donation-qr__btn donation-qr__btn--primary"
              :href="qrText"
              >Open wallet</a
            >
          </footer>
        </div>
      </div>
    </AppDialog>
  </div>
</template>

<style scoped>
.donation-rail__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: 6px 2px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--app-text);
  text-decoration: none;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.donation-rail__row:hover {
  background: var(--app-surface-raised);
}

.donation-rail__row:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.donation-rail__ext {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  color: var(--app-muted-2);
}

.donation-rail__actions {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.donation-rail__action {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: var(--app-muted);
  text-decoration: none;
  cursor: pointer;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.donation-rail__action:hover:not(:disabled) {
  color: var(--app-text);
}

.donation-rail__action:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.donation-rail__action:disabled,
.donation-rail__action.is-disabled {
  opacity: 0.45;
  cursor: default;
}

.donation-rail__sep {
  color: var(--app-muted-2);
}

/* Slim monthly-goal bar under the rows, sats only (no USD fetch). */
.donation-goal {
  margin-top: var(--app-space-3);
}

.donation-goal__line {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 12px;
  margin: 0 0 8px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.donation-goal__track {
  height: 3px;
  border-radius: 99px;
  background: var(--app-border);
}

.donation-goal__fill {
  display: block;
  height: 100%;
  border-radius: 99px;
  background: var(--app-text);
  transition: width 900ms var(--app-ease-standard);
}

.donation-goal__hint {
  margin: 6px 0 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
}

.visually-hidden {
  position: absolute !important;
  width: 1px !important;
  height: 1px !important;
  padding: 0 !important;
  margin: -1px !important;
  overflow: hidden !important;
  clip-path: inset(50%) !important;
  white-space: nowrap !important;
  border: 0 !important;
}

/* QR popup: bottom sheet on phones, centered panel above — same
   shell as AppConfirmDialog. The QR itself stays black-on-white in
   both themes so scanners always read it. */
.donation-qr {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 0;
  background: color-mix(in oklab, #000 58%, transparent);
  backdrop-filter: blur(2px);
}

.donation-qr__panel {
  position: relative;
  z-index: 10;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 23rem;
  border: 1px solid var(--app-border);
  border-bottom: 0;
  border-radius: var(--app-radius-lg) var(--app-radius-lg) 0 0;
  background: var(--app-surface);
  box-shadow: 0 -24px 60px -30px rgba(0, 0, 0, 0.6);
  overflow: hidden;
}

.donation-qr__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: var(--app-space-5) var(--app-space-5) 0;
}

.donation-qr__title {
  margin: 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
  letter-spacing: var(--app-tracking-heading);
  color: var(--app-text);
}

.donation-qr__sub {
  margin: 4px 0 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.donation-qr__close {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.donation-qr__close-icon {
  width: 13px;
  height: 13px;
}

.donation-qr__code {
  display: flex;
  justify-content: center;
  padding: var(--app-space-4) var(--app-space-5) 0;
}

.donation-qr__address {
  margin: 0;
  padding: var(--app-space-3) var(--app-space-5) 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  line-height: 1.6;
  text-align: center;
  overflow-wrap: anywhere;
  color: var(--app-muted);
}

.donation-qr__actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  padding: var(--app-space-4) var(--app-space-5)
    calc(var(--app-space-4) + env(safe-area-inset-bottom, 0px));
}

.donation-qr__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 34px;
  padding-inline: 12px;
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

.donation-qr__btn:active {
  transform: translateY(1px);
}

.donation-qr__btn:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.donation-qr__btn--primary {
  border-color: color-mix(in oklab, var(--app-primary) 34%, var(--app-border));
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

@media (min-width: 40rem) {
  .donation-qr {
    align-items: center;
    padding: var(--app-gutter);
  }

  .donation-qr__panel {
    border: 1px solid var(--app-border-strong);
    border-bottom: 1px solid var(--app-border-strong);
    border-radius: var(--app-radius-lg);
    box-shadow: 0 24px 64px -30px rgba(0, 0, 0, 0.7);
  }
}

@media (hover: hover) {
  .donation-qr__close:hover {
    background: var(--app-surface-soft);
    color: var(--app-text);
  }

  .donation-qr__btn:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .donation-qr__btn--primary:hover {
    border-color: var(--app-primary);
    background: color-mix(in oklab, var(--app-primary) 16%, var(--app-surface));
    color: var(--app-primary);
  }
}

@media (pointer: coarse) {
  .donation-qr__close,
  .donation-qr__btn {
    min-height: var(--app-touch-h);
  }

  .donation-qr__close {
    min-width: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .donation-rail__row,
  .donation-rail__action,
  .donation-goal__fill,
  .donation-qr__panel,
  .donation-qr__close,
  .donation-qr__btn {
    transition: none;
    animation: none;
  }
}
</style>
