<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ArrowUpRight, Copy, QrCode as QrIcon, X, Zap } from "@/icons";
import AppDialog from "@/components/AppDialog.vue";
import QrCode from "@/components/QrCode.vue";
import { copyToClipboard } from "@/lib/clipboard";
import { getFundingAddress, getLightningAddress } from "@/lib/funding";

const GITHUB_SPONSORS_URL = "https://github.com/sponsors/besoeasy";

const btcAddress = ref("");
const lightningAddress = ref("");
const copied = ref("");
const qrKind = ref(null);
let copyTimer = 0;

const qrAddress = computed(() =>
  qrKind.value === "btc"
    ? btcAddress.value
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
const qrTitle = computed(() => (qrKind.value === "btc" ? "Bitcoin" : "Lightning"));

async function copy(kind) {
  const value = kind === "btc" ? btcAddress.value : lightningAddress.value;
  if (!value) return;
  try {
    await copyToClipboard(value);
    copied.value = kind;
    clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      copied.value = "";
    }, 2000);
  } catch {
    copied.value = "";
  }
}

function openQr(kind) {
  if (kind === "btc" && !btcAddress.value) return;
  if (kind === "lightning" && !lightningAddress.value) return;
  qrKind.value = kind;
}

function closeQr() {
  qrKind.value = null;
}

onMounted(() => {
  getFundingAddress().then((addr) => {
    if (addr) btcAddress.value = addr;
  });
  getLightningAddress().then((addr) => {
    if (addr) lightningAddress.value = addr;
  });
});

onBeforeUnmount(() => {
  clearTimeout(copyTimer);
});
</script>

<template>
  <section class="fund-card" aria-label="Support Gupt">
    <div class="fund-card__body">
      <div class="fund-card__content">
        <div class="fund-card__head">
          <div class="fund-card__titles">
            <p class="fund-card__eyebrow">Independent &amp; open source</p>
            <h2 class="fund-card__title">Help keep Gupt’s relays online</h2>
            <p class="fund-card__sub">
              No ads, no accounts, no tracking. Support ongoing relay costs with Bitcoin,
              Lightning, or GitHub Sponsors.
            </p>
          </div>
        </div>
      </div>

      <div class="fund-actions">
        <a
          class="fund-btn fund-btn--primary"
          :href="GITHUB_SPONSORS_URL"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Sponsor on GitHub (opens in a new tab)"
        >
          <svg class="fund-btn__mark" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 2.2a9.8 9.8 0 0 0-3.1 19.1c.5.1.7-.2.7-.5v-1.8c-2.7.6-3.3-1.2-3.3-1.2-.4-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.2-.2-4.5-1.1-4.5-4.9 0-1.1.4-2 1-2.6-.1-.2-.4-1.2.1-2.5 0 0 .8-.3 2.7 1a9.4 9.4 0 0 1 4.9 0c1.9-1.3 2.7-1 2.7-1 .5 1.3.2 2.3.1 2.5.6.7 1 1.5 1 2.6 0 3.8-2.3 4.6-4.5 4.9.4.3.7.9.7 1.8v2.7c0 .3.2.6.7.5A9.8 9.8 0 0 0 12 2.2Z"
            />
          </svg>
          <span>Sponsor on GitHub</span>
          <ArrowUpRight class="fund-btn__icon" :stroke-width="2" aria-hidden="true" />
        </a>

        <div class="fund-split">
          <button
            type="button"
            class="fund-split__main"
            :disabled="!btcAddress"
            @click="copy('btc')"
          >
            <Copy class="fund-btn__icon" :stroke-width="2" aria-hidden="true" />
            <span>{{ copied === "btc" ? "BTC copied" : "Bitcoin" }}</span>
          </button>
          <button
            type="button"
            class="fund-split__qr"
            :disabled="!btcAddress"
            aria-label="Show Bitcoin QR code"
            title="Bitcoin QR"
            @click="openQr('btc')"
          >
            <QrIcon class="fund-btn__icon" :stroke-width="2" aria-hidden="true" />
          </button>
        </div>

        <div class="fund-split">
          <button
            type="button"
            class="fund-split__main"
            :disabled="!lightningAddress"
            @click="copy('lightning')"
          >
            <Zap class="fund-btn__icon" :stroke-width="2" aria-hidden="true" />
            <span>{{ copied === "lightning" ? "LN copied" : "Lightning" }}</span>
          </button>
          <button
            type="button"
            class="fund-split__qr"
            :disabled="!lightningAddress"
            aria-label="Show Lightning QR code"
            title="Lightning QR"
            @click="openQr('lightning')"
          >
            <QrIcon class="fund-btn__icon" :stroke-width="2" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>

    <AppDialog
      :open="qrKind !== null"
      :aria-label="`${qrTitle} QR code`"
      @close="closeQr"
    >
      <div class="fund-qr" @click.self="closeQr">
        <div class="app-modal-panel fund-qr__panel">
          <header class="fund-qr__head">
            <div>
              <h2 class="fund-qr__title">{{ qrTitle }}</h2>
              <p class="fund-qr__sub">
                {{ qrKind === "btc" ? "On-chain address" : "Lightning address" }}
              </p>
            </div>
            <button
              type="button"
              class="fund-qr__close"
              aria-label="Close QR code"
              autofocus
              @click="closeQr"
            >
              <X class="fund-qr__close-icon" :stroke-width="2" aria-hidden="true" />
            </button>
          </header>

          <div class="fund-qr__code">
            <QrCode
              v-if="qrText"
              :text="qrText"
              :size="208"
              :margin="1"
              :label="`${qrTitle} donation address QR code`"
            />
          </div>

          <p class="fund-qr__address">{{ qrAddress }}</p>

          <footer class="fund-qr__actions">
            <button
              type="button"
              class="fund-btn"
              @click="copy(qrKind)"
            >
              {{ copied === qrKind ? "Copied" : "Copy address" }}
            </button>
            <a
              v-if="qrText"
              class="fund-btn fund-btn--primary"
              :href="qrText"
            >
              Open wallet
            </a>
          </footer>
        </div>
      </div>
    </AppDialog>
  </section>
</template>

<style scoped>
.fund-card {
  position: relative;
  margin-top: var(--app-space-6);
  overflow: hidden;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  color: var(--app-text);
  animation: ledger-rise 420ms var(--app-ease-emphasized) 100ms both;
}

/* Permanent support panel */
.fund-card__body {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-5);
  padding: clamp(20px, 3vw, 32px);
}

@media (min-width: 52rem) {
  .fund-card__body {
    align-items: center;
    grid-template-columns: minmax(0, 1.25fr) minmax(300px, 0.85fr);
    gap: clamp(24px, 4vw, 48px);
  }
}

.fund-card__content {
  min-width: 0;
}

.fund-card__head {
  display: flex;
  align-items: flex-start;
}

.fund-card__titles {
  min-width: 0;
}

.fund-card__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-primary);
}

.fund-card__title {
  max-width: 34ch;
  margin: 8px 0 0;
  font-size: clamp(1.3rem, 2.2vw, 1.75rem);
  font-weight: 620;
  letter-spacing: -0.035em;
  line-height: 1.1;
  color: var(--app-text);
}

.fund-card__sub {
  max-width: 60ch;
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--app-muted);
}

/* Action buttons */
.fund-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  min-width: 0;
}

@media (min-width: 52rem) {
  .fund-actions {
    padding-left: clamp(20px, 3vw, 36px);
    border-left: 1px solid var(--app-border);
  }
}

.fund-actions > :first-child {
  grid-column: 1 / -1;
}

.fund-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  box-sizing: border-box;
  height: 42px;
  padding: 0 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg-soft);
  color: var(--app-text);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-spring);
}

.fund-actions .fund-btn {
  width: 100%;
}

.fund-btn--primary {
  border-color: color-mix(in srgb, var(--app-primary) 30%, transparent);
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

.fund-btn:focus-visible,
.fund-split__main:focus-visible,
.fund-split__qr:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.fund-btn__icon {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
}

.fund-btn__mark {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  fill: currentColor;
}

.fund-split {
  display: flex;
  align-items: stretch;
  box-sizing: border-box;
  width: 100%;
  height: 42px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg-soft);
  overflow: hidden;
  transition: border-color var(--app-dur-fast) var(--app-ease-standard);
}

.fund-split__main,
.fund-split__qr {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 12px;
  border: none;
  background: transparent;
  color: var(--app-text);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.fund-split__main {
  flex: 1;
  min-width: 0;
}

.fund-split__qr {
  flex-shrink: 0;
  width: 42px;
  padding: 0;
  border-left: 1px solid var(--app-border);
  color: var(--app-muted);
}

.fund-split__main:disabled,
.fund-split__qr:disabled,
.fund-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* QR modal */
.fund-qr {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  padding: var(--app-gutter);
}

.fund-qr__panel {
  width: 100%;
  max-width: 340px;
  padding: var(--app-space-4);
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  color: var(--app-text);
  box-shadow: var(--app-shadow);
}

.fund-qr__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.fund-qr__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.fund-qr__sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--app-muted);
}

.fund-qr__close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: var(--app-radius-sm);
  color: var(--app-muted);
  cursor: pointer;
}

.fund-qr__close-icon {
  width: 15px;
  height: 15px;
}

.fund-qr__code {
  display: grid;
  place-items: center;
  margin: var(--app-space-4) 0 var(--app-space-3);
}

.fund-qr__address {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  line-height: 1.45;
  color: var(--app-muted);
  word-break: break-all;
  text-align: center;
}

.fund-qr__actions {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: var(--app-space-4);
}

@media (hover: hover) {
  .fund-qr__close:hover {
    background: var(--app-surface-raised);
    color: var(--app-text);
  }

  .fund-btn:not(:disabled):hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-raised);
    color: var(--app-text);
  }

  .fund-btn--primary:hover {
    border-color: var(--app-primary);
    background: var(--app-primary-soft);
    color: var(--app-primary);
  }

  .fund-split:has(button:not(:disabled):hover) {
    border-color: var(--app-border-strong);
  }

  .fund-split__main:not(:disabled):hover,
  .fund-split__qr:not(:disabled):hover {
    background: var(--app-surface-raised);
    color: var(--app-text);
  }
}

@media (max-width: 24rem) {
  .fund-actions {
    grid-template-columns: minmax(0, 1fr);
  }

  .fund-actions > :first-child {
    grid-column: auto;
  }
}

@media (prefers-reduced-motion: reduce) {
  .fund-card {
    animation: none;
    transform: none;
  }

  .fund-btn,
  .fund-split,
  .fund-split__main,
  .fund-split__qr {
    transition: none;
  }
}
</style>
