<script setup>
import { Check, Copy, ExternalLink, Wallet } from "@/icons";
import QrCode from "@/components/QrCode.vue";

const GITHUB_SPONSORS_URL = "https://github.com/sponsors/besoeasy";

defineProps({
  fundingAddress: { type: String, default: "" },
  lightningAddress: { type: String, default: "" },
  copiedAddress: { type: Boolean, default: false },
  copiedLightning: { type: Boolean, default: false },
  copyStatus: { type: String, default: "" },
});

const emit = defineEmits(["copy-address", "copy-lightning"]);
</script>

<template>
  <section class="support-actions" aria-label="Ways to support">
    <p class="support-actions__intro">
      If you want to donate anonymously, use Bitcoin — Lightning is fastest and cheapest for
      small amounts. If you’d like to support us monthly, sponsor us on GitHub Sponsors.
      We’ll appreciate anything — every bit helps.
    </p>

    <article class="support-card support-card--primary">
      <div class="support-card__top">
        <span class="support-card__mark support-card__mark--ink" aria-hidden="true">
          <svg class="support-card__glyph" viewBox="0 0 24 24" fill="currentColor">
            <path
              fill-rule="evenodd"
              clip-rule="evenodd"
              d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
            />
          </svg>
        </span>
        <div class="support-card__intro">
          <p class="support-card__eyebrow">Recommended</p>
          <h2 class="support-card__title">Sponsor on GitHub</h2>
          <p class="support-card__desc">Monthly support helps us keep building full time and maintain everything we ship.</p>
        </div>
      </div>
      <a
        :href="GITHUB_SPONSORS_URL"
        target="_blank"
        rel="noopener noreferrer"
        class="support-btn support-btn--ink"
      >
        <span>Sponsor on GitHub</span>
        <ExternalLink class="support-btn__icon" :stroke-width="1.9" aria-hidden="true" />
      </a>
    </article>

    <article class="support-card">
      <div class="support-card__top">
        <span class="support-card__mark support-card__mark--amber" aria-hidden="true">₿</span>
        <div class="support-card__intro">
          <p class="support-card__eyebrow">On-chain</p>
          <h2 class="support-card__title">Bitcoin donation</h2>
          <p class="support-card__desc">Donate anonymously with Bitcoin. Send sats directly — no middleman, no account required.</p>
        </div>
      </div>

      <div v-if="fundingAddress" class="support-btc">
        <div class="support-btc__qr">
          <QrCode
            :text="`bitcoin:${fundingAddress}`"
            :size="168"
            :margin="1"
            label="Bitcoin donation address QR code"
          />
        </div>

        <div class="support-btc__body">
          <label class="support-btc__label" for="support-btc-address">Bitcoin address</label>
          <p id="support-btc-address" class="support-btc__address">{{ fundingAddress }}</p>

          <div class="support-btc__actions">
            <button type="button" class="support-btn" @click="emit('copy-address')">
              <Check v-if="copiedAddress" class="support-btn__icon support-btn__icon--success" :stroke-width="2" aria-hidden="true" />
              <Copy v-else class="support-btn__icon" :stroke-width="1.9" aria-hidden="true" />
              <span>{{ copiedAddress ? "Copied" : "Copy address" }}</span>
            </button>

            <a :href="`bitcoin:${fundingAddress}`" class="support-btn support-btn--amber">
              <Wallet class="support-btn__icon" :stroke-width="1.9" aria-hidden="true" />
              <span>Open wallet</span>
            </a>
          </div>
          <p class="visually-hidden" role="status" aria-live="polite">{{ copyStatus }}</p>
        </div>
      </div>

      <div v-else class="support-btc support-btc--loading" aria-live="polite">
        Loading Bitcoin address…
      </div>
    </article>

    <article v-if="lightningAddress" class="support-card">
      <div class="support-card__top">
        <span class="support-card__mark support-card__mark--amber" aria-hidden="true">⚡</span>
        <div class="support-card__intro">
          <p class="support-card__eyebrow">Lightning</p>
          <h2 class="support-card__title">Lightning donation</h2>
          <p class="support-card__desc">Fast and cheap for small amounts. Paste this address in any Lightning wallet.</p>
        </div>
      </div>

      <div class="support-btc">
        <div class="support-btc__qr">
          <QrCode
            :text="`lightning:${lightningAddress}`"
            :size="168"
            :margin="1"
            label="Lightning address QR code"
          />
        </div>

        <div class="support-btc__body">
          <label class="support-btc__label" for="support-lightning-address">Lightning address</label>
          <p id="support-lightning-address" class="support-btc__address">{{ lightningAddress }}</p>

          <div class="support-btc__actions">
            <button type="button" class="support-btn" @click="emit('copy-lightning')">
              <Check v-if="copiedLightning" class="support-btn__icon support-btn__icon--success" :stroke-width="2" aria-hidden="true" />
              <Copy v-else class="support-btn__icon" :stroke-width="1.9" aria-hidden="true" />
              <span>{{ copiedLightning ? "Copied" : "Copy address" }}</span>
            </button>

            <a :href="`lightning:${lightningAddress}`" class="support-btn support-btn--amber">
              <Wallet class="support-btn__icon" :stroke-width="1.9" aria-hidden="true" />
              <span>Open wallet</span>
            </a>
          </div>
        </div>
      </div>
    </article>
  </section>
</template>

<style scoped>
.support {
  min-height: 100dvh;
  padding-bottom: calc(var(--app-space-8) + env(safe-area-inset-bottom, 0px));
  background: var(--app-bg);
  color: var(--app-text);
}
.support-card {
  animation: support-rise 560ms var(--app-ease-emphasized) both;
}
.support-card__eyebrow {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.support-btc__label {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.support-card {
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}
.support-card__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
}
.support-card__title {
  margin: 0.25rem 0 0;
  font-size: 1.25rem;
  line-height: 1.2;
  letter-spacing: -0.02em;
  font-weight: 600;
}
.support-card__desc {
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.65;
  color: var(--app-muted);
}
.support-actions {
  display: grid;
  gap: var(--app-space-4);
}
.support-actions__intro {
  margin: 0;
  padding: var(--app-space-4) var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: color-mix(in oklab, var(--app-surface-soft) 68%, transparent);
  font-size: 0.95rem;
  line-height: 1.7;
  color: var(--app-muted);
}
.support-card {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  animation-delay: 400ms;
}
.support-card + .support-card {
  animation-delay: 440ms;
}
.support-card--primary {
  background:
    linear-gradient(180deg, color-mix(in oklab, var(--app-surface-soft) 75%, transparent), var(--app-surface));
}
.support-card__top {
  justify-content: flex-start;
}
.support-card__mark {
  flex-shrink: 0;
  width: 2.75rem;
  height: 2.75rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 0.85rem;
  font-family: var(--font-mono);
  font-size: 1.2rem;
  font-weight: 600;
}
.support-card__mark--ink {
  background: var(--app-text);
  color: var(--app-bg);
}
.support-card__mark--amber {
  background: color-mix(in oklab, var(--app-warning) 14%, var(--app-surface));
  color: var(--app-warning);
  border: 1px solid color-mix(in oklab, var(--app-warning) 22%, var(--app-border));
}
.support-card__glyph {
  width: 1.2rem;
  height: 1.2rem;
}
.support-card__intro {
  min-width: 0;
}
.support-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 2.875rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text);
  font-family: var(--font-mono);
  font-size: 0.78rem;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-decoration: none;
  cursor: pointer;
  transition:
    transform var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}
.support-btn:active {
  transform: translateY(1px);
}
.support-btn:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}
.support-btn__icon {
  width: 0.95rem;
  height: 0.95rem;
  flex-shrink: 0;
}
.support-btn__icon--success {
  color: var(--app-success);
}
.support-btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
.support-btn--amber {
  border-color: color-mix(in oklab, var(--app-warning) 36%, var(--app-border));
  color: var(--app-warning);
}
.support-btc {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  padding-top: var(--app-space-4);
  border-top: 1px solid var(--app-border);
}
.support-btc--loading {
  font-size: 0.95rem;
  color: var(--app-muted);
}
.support-btc__qr {
  display: flex;
  justify-content: center;
  padding: var(--app-space-4);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
}
.support-btc__body {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  min-width: 0;
}
.support-btc__address {
  margin: 0;
  padding: 0.85rem 1rem;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  font-family: var(--font-mono);
  font-size: 0.82rem;
  line-height: 1.7;
  overflow-wrap: anywhere;
  color: var(--app-text-soft);
}
.support-btc__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--app-space-2);
  margin-top: var(--app-space-1);
}
.visually-hidden:where(:not(:focus-within, :active)) {
  position: absolute !important;
  clip-path: inset(50%) !important;
  overflow: hidden !important;
  width: 1px !important;
  height: 1px !important;
  margin: -1px !important;
  padding: 0 !important;
  border: 0 !important;
  white-space: nowrap !important;
}
@media (min-width: 40rem) {
  .support-btc__actions .support-btn {
    flex: 1 1 10rem;
  }
}
@media (hover: hover) {
  .support-card {
    transition:
      border-color var(--app-dur-fast) var(--app-ease-standard),
      transform var(--app-dur-fast) var(--app-ease-standard),
      background-color var(--app-dur-fast) var(--app-ease-standard);
  }
  .support-card:hover {
    border-color: var(--app-border-strong);
    transform: translateY(-1px);
  }
  .support-btn:hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-soft);
  }
  .support-btn--ink:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
  .support-btn--amber:hover {
    border-color: var(--app-warning);
    background: var(--app-warning-soft);
  }
}
@media (pointer: coarse) {
  .support-btn {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .support-card {
    animation: none;
  }
  .support-card {
    transition: none;
  }
  .support-btn {
    transition: none;
  }
}
</style>
