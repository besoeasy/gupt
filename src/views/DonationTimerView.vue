<script setup>
import { ref, computed, onMounted, watch, nextTick, onBeforeUnmount } from "vue";
import QrCode from "@/components/QrCode.vue";
import { Check, Copy, ExternalLink, Heart, Wallet } from "@/icons";
import {
  getFundingAddress,
  getMonthlyStats,
  getCachedMonthlyStatsSync,
  getBtcUsdPrice,
  GOAL_SAT,
} from "@/lib/funding";
import { copyToClipboard } from "@/lib/clipboard";

const GITHUB_SPONSORS_URL = "https://github.com/sponsors/besoeasy";

const receivedSat = ref(0);
const goalSat = ref(GOAL_SAT);
const fundingAddress = ref("");
const copiedAddress = ref(false);
const copyStatus = ref("");
const usdRate = ref(0);

const displayReceivedSat = ref(0);
const displayPct = ref(0);
const animatedPct = ref(0);

let rafId = 0;
let copyTimer = 0;

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const fundedPct = computed(() => {
  if (!goalSat.value) return 0;
  return Math.min(100, Math.max(0, (receivedSat.value / goalSat.value) * 100));
});

const hasUsd = computed(() => usdRate.value > 0);

function formatUsd(sat) {
  const usd = (sat / 1e8) * usdRate.value;
  return usd.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function animateGoal(targetSat, targetPct) {
  if (rafId) cancelAnimationFrame(rafId);

  if (prefersReducedMotion()) {
    displayReceivedSat.value = targetSat;
    displayPct.value = targetPct;
    animatedPct.value = targetPct;
    return;
  }

  const duration = 1200;
  const startTime = performance.now();
  const startSat = displayReceivedSat.value;
  const startPct = displayPct.value;

  function step(now) {
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / duration);
    const ease = 1 - (1 - progress) * (1 - progress);

    displayReceivedSat.value = Math.round(startSat + (targetSat - startSat) * ease);
    displayPct.value = startPct + (targetPct - startPct) * ease;

    if (progress < 1) {
      rafId = requestAnimationFrame(step);
    }
  }
  rafId = requestAnimationFrame(step);
}

watch(receivedSat, (newVal) => {
  const targetPct = fundedPct.value;
  animateGoal(newVal, targetPct);
  nextTick(() => {
    animatedPct.value = targetPct;
  });
});

async function copyBtcAddress() {
  if (!fundingAddress.value) return;
  try {
    await copyToClipboard(fundingAddress.value);
    copiedAddress.value = true;
    copyStatus.value = "Bitcoin address copied";
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copiedAddress.value = false;
      copyStatus.value = "";
    }, 2000);
  } catch {
    copyStatus.value = "Could not copy Bitcoin address";
  }
}

onMounted(async () => {
  const cached = getCachedMonthlyStatsSync();
  if (cached) {
    receivedSat.value = cached.receivedSat;
    goalSat.value = cached.goalSat || GOAL_SAT;
  }

  getFundingAddress().then((addr) => {
    if (addr) fundingAddress.value = addr;
  });

  getBtcUsdPrice().then((usd) => {
    if (usd > 0) usdRate.value = usd;
  });

  try {
    const stats = await getMonthlyStats();
    receivedSat.value = stats.receivedSat;
    goalSat.value = stats.goalSat || GOAL_SAT;
  } catch {}
});

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId);
  clearTimeout(copyTimer);
});
</script>

<template>
  <main class="support">
    <div class="support__inner">
      <header class="support__hero">
        <p class="support__eyebrow">
          <span class="support__eyebrow-mark" aria-hidden="true">
            <Heart class="support__eyebrow-icon" :stroke-width="2" fill="currentColor" />
          </span>
          Community supported
        </p>

        <h1 class="support__title">
          Keep Gupt open,
          <span class="support__title-accent">for everyone.</span>
        </h1>

        <p class="support__lede">
          Gupt handles sensitive, private data, so we can’t depend on external packages for the
          things that matter. Almost everything is <strong class="support__lede-strong">hand-coded and custom built</strong>
          — from encryption to sync, UI, and relay tooling.
        </p>
        <p class="support__lede">
          That makes development much harder. We rarely use AI because hallucinations can make
          privacy software unreliable. We build full time in the open, and your support helps us keep
          going.
        </p>

        <div class="support__signal" aria-hidden="true">
          <svg class="support__signal-svg" viewBox="0 0 720 180" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="support-signal-line" x1="40" y1="90" x2="680" y2="90" gradientUnits="userSpaceOnUse">
                <stop offset="0" stop-color="var(--app-border-strong)" stop-opacity="0.2" />
                <stop offset="0.5" stop-color="var(--app-accent-heart)" stop-opacity="0.75" />
                <stop offset="1" stop-color="var(--app-border-strong)" stop-opacity="0.2" />
              </linearGradient>
            </defs>

            <path d="M70 90H650" stroke="url(#support-signal-line)" stroke-width="1.5" stroke-linecap="round" />
            <path d="M170 90C220 90 235 52 285 52C335 52 350 90 400 90" stroke="var(--app-border-strong)" stroke-width="1.25" stroke-linecap="round" stroke-opacity="0.55" />
            <path d="M320 90C370 90 385 128 435 128C485 128 500 90 550 90" stroke="var(--app-border-strong)" stroke-width="1.25" stroke-linecap="round" stroke-opacity="0.55" />

            <g class="support__signal-node support__signal-node--left">
              <circle cx="120" cy="90" r="18" stroke="var(--app-border-strong)" stroke-width="1.5" fill="var(--app-surface)" />
              <circle cx="120" cy="90" r="5" fill="var(--app-muted-2)" />
            </g>

            <g class="support__signal-node support__signal-node--center">
              <circle cx="360" cy="90" r="28" stroke="var(--app-accent-heart)" stroke-width="1.5" fill="var(--app-surface)" />
              <circle cx="360" cy="90" r="34" stroke="var(--app-accent-heart)" stroke-opacity="0.2" stroke-width="1" />
              <path d="M360 78V102M348 90H372" stroke="var(--app-accent-heart)" stroke-width="1.8" stroke-linecap="round" />
            </g>

            <g class="support__signal-node support__signal-node--right">
              <circle cx="600" cy="90" r="18" stroke="var(--app-border-strong)" stroke-width="1.5" fill="var(--app-surface)" />
              <circle cx="600" cy="90" r="5" fill="var(--app-muted-2)" />
            </g>

            <g class="support__signal-dots">
              <circle cx="220" cy="90" r="2.5" fill="var(--app-muted-2)" />
              <circle cx="260" cy="90" r="2.5" fill="var(--app-muted-2)" />
              <circle cx="460" cy="90" r="2.5" fill="var(--app-muted-2)" />
              <circle cx="500" cy="90" r="2.5" fill="var(--app-muted-2)" />
            </g>

            <text x="120" y="132" text-anchor="middle" class="support__signal-label">Custom built</text>
            <text x="360" y="145" text-anchor="middle" class="support__signal-label support__signal-label--accent">Built full time</text>
            <text x="600" y="132" text-anchor="middle" class="support__signal-label">Open source</text>
          </svg>
        </div>
      </header>

      <section class="support__stats" aria-label="Why support matters">
        <article class="support-stat">
          <p class="support-stat__value">Custom</p>
          <p class="support-stat__label">Built from scratch</p>
          <p class="support-stat__note">Almost everything in Gupt is custom built — the app, encryption, sync, and tooling — developed and maintained in the open.</p>
        </article>
        <article class="support-stat">
          <p class="support-stat__value">Full time</p>
          <p class="support-stat__label">Independent development</p>
          <p class="support-stat__note">We build open source full time, and we run Rabta relay infrastructure for 5,000+ people who rely on it.</p>
        </article>
      </section>

      <section class="support-goal" aria-labelledby="support-goal-title">
        <div class="support-goal__head">
          <div>
            <p class="support-goal__eyebrow">Monthly funding</p>
            <h2 id="support-goal-title" class="support-goal__title">Help cover the work</h2>
          </div>
          <p class="support-goal__pct">{{ displayPct.toFixed(0) }}% reached</p>
        </div>

        <p class="support-goal__amount">
          <span class="support-goal__now">
            {{ hasUsd ? formatUsd(displayReceivedSat) : displayReceivedSat.toLocaleString() }}
          </span>
          <span class="support-goal__target">
            <template v-if="hasUsd">of {{ formatUsd(goalSat) }}</template>
            <template v-else>of {{ goalSat.toLocaleString() }} sats</template>
          </span>
        </p>

        <label class="support-goal__meter" for="support-goal-progress">
          <span class="visually-hidden">Monthly funding progress</span>
          <progress
            id="support-goal-progress"
            class="support-goal__progress"
            :value="Math.max(0, Math.min(goalSat, receivedSat))"
            :max="goalSat || 1"
          >
            {{ Math.round(fundedPct) }}%
          </progress>
        </label>

        <p class="support-goal__foot">
          Totals come from public records. Every contribution goes toward full-time open-source development and the infrastructure people rely on.
        </p>
      </section>

      <section class="support-build" aria-labelledby="support-build-title">
        <div class="support-build__head">
          <p class="support-goal__eyebrow">What we build</p>
          <h2 id="support-build-title" class="support-goal__title">Custom work, end to end</h2>
          <p class="support-build__lede">
            Because Gupt handles private data, we hand-code core pieces instead of trusting external packages. It’s harder work, but it makes the product more trustworthy.
          </p>
        </div>

        <div class="support-build__grid">
          <article class="build-item">
            <span class="build-item__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                <path d="M12 15v2" />
              </svg>
            </span>
            <div>
              <h3 class="build-item__title">Custom crypto</h3>
              <p class="build-item__text">Encryption and identity flows built for private, accountless communication.</p>
            </div>
          </article>

          <article class="build-item">
            <span class="build-item__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4 7h11a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h11" />
                <path d="m7 4-3 3 3 3" />
                <path d="m17 16 3 3-3 3" />
              </svg>
            </span>
            <div>
              <h3 class="build-item__title">Sync engine</h3>
              <p class="build-item__text">Local-first data and relay sync designed to keep devices consistent.</p>
            </div>
          </article>

          <article class="build-item">
            <span class="build-item__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <rect x="4" y="4" width="16" height="16" rx="3" />
                <path d="M8 9h8M8 13h5" />
                <circle cx="16.5" cy="16.5" r="2.5" />
              </svg>
            </span>
            <div>
              <h3 class="build-item__title">PWA experience</h3>
              <p class="build-item__text">Installable, offline-aware interface tuned for fast everyday use.</p>
            </div>
          </article>

          <article class="build-item">
            <span class="build-item__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="6" cy="12" r="2" />
                <circle cx="18" cy="7" r="2" />
                <circle cx="18" cy="17" r="2" />
                <path d="M8 11l8-3M8 13l8 3" />
                <path d="M12 8v8" />
              </svg>
            </span>
            <div>
              <h3 class="build-item__title">Relay tooling</h3>
              <p class="build-item__text">Rabta relay operations and tooling that keep messaging available at scale.</p>
            </div>
          </article>

          <article class="build-item">
            <span class="build-item__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3.5" y="4.5" width="17" height="12" rx="2" />
                <path d="M8 20h8M12 16.5V20" />
                <path d="M8 10l2 2-2 2M12.5 14H15" />
              </svg>
            </span>
            <div>
              <h3 class="build-item__title">Custom UI</h3>
              <p class="build-item__text">Hand-built interfaces, components, and interactions — no generic template shell.</p>
            </div>
          </article>
        </div>
      </section>

      <section class="support-actions" aria-label="Ways to support">
        <p class="support-actions__intro">
          If you want to donate anonymously, use Bitcoin. If you’d like to support us monthly,
          sponsor us on GitHub Sponsors. We’ll appreciate anything — every bit helps.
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
                <button type="button" class="support-btn" @click="copyBtcAddress">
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
      </section>
    </div>
  </main>
</template>

<style scoped>
.support {
  min-height: 100dvh;
  padding-bottom: calc(var(--app-space-8) + env(safe-area-inset-bottom, 0px));
  background: var(--app-bg);
  color: var(--app-text);
}

.support__inner {
  width: 100%;
  max-width: 46rem;
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4) var(--app-space-8);
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
}

.support__hero,
.support-stat,
.support-goal,
.support-card,
.support-build {
  animation: support-rise 560ms var(--app-ease-emphasized) both;
}

.support__hero {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  padding: clamp(1.25rem, 3vw, 2rem);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background:
    radial-gradient(circle at top right, color-mix(in oklab, var(--app-accent-heart) 10%, transparent), transparent 42%),
    linear-gradient(180deg, color-mix(in oklab, var(--app-surface) 92%, transparent), var(--app-surface));
  overflow: clip;
}

.support__eyebrow,
.support-goal__eyebrow,
.support-card__eyebrow,
.support-stat__label,
.support-btc__label {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.support__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}

.support__eyebrow-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  color: var(--app-accent-heart);
  background: color-mix(in oklab, var(--app-accent-heart) 12%, transparent);
}

.support__eyebrow-icon {
  width: 0.75rem;
  height: 0.75rem;
}

.support__title {
  margin: 0;
  max-width: 11ch;
  font-size: clamp(2.4rem, 8vw, 4.8rem);
  line-height: 0.95;
  letter-spacing: -0.045em;
  font-weight: 600;
  text-wrap: balance;
}

.support__title-accent {
  display: block;
  color: color-mix(in oklab, var(--app-accent-heart) 72%, var(--app-text));
}

.support__lede {
  max-width: 38rem;
  margin: 0;
  font-size: clamp(1rem, 2.4vw, 1.15rem);
  line-height: 1.7;
  color: var(--app-muted);
  text-wrap: pretty;
}

.support__lede-strong {
  color: var(--app-text);
  font-weight: 600;
}

.support__signal {
  margin-top: var(--app-space-2);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: color-mix(in oklab, var(--app-surface-soft) 82%, transparent);
}

.support__signal-svg {
  display: block;
  width: 100%;
  height: auto;
}

.support__signal-label {
  fill: var(--app-muted-2);
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.support__signal-label--accent {
  fill: var(--app-accent-heart);
}

.support__signal-node--center {
  transform-origin: 360px 90px;
  animation: support-pulse 3.6s var(--app-ease-standard) infinite;
}

.support__signal-dots circle {
  --stagger-step: 180ms;
  animation: support-float 2.8s var(--app-ease-standard) infinite alternate;
}

/* Stagger by position; the literal time in @supports keeps older browsers
   from accepting the declaration and then discarding it at computed-value time. */
@supports (animation-delay: calc(sibling-index() * 0.1s)) {
  .support__signal-dots circle {
    animation-delay: calc((sibling-index() - 1) * var(--stagger-step));
  }
}

@supports not (animation-delay: calc(sibling-index() * 0.1s)) {
  .support__signal-dots circle:nth-child(2) { animation-delay: 180ms; }
  .support__signal-dots circle:nth-child(3) { animation-delay: 360ms; }
  .support__signal-dots circle:nth-child(4) { animation-delay: 540ms; }
}

.support__stats {
  display: grid;
  gap: var(--app-space-4);
}

.support-stat {
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.support-stat:nth-child(2) {
  animation-delay: 80ms;
}

.support-stat__value {
  margin: 0;
  font-size: clamp(1.8rem, 5vw, 2.8rem);
  line-height: 1;
  letter-spacing: -0.04em;
  font-weight: 600;
  color: var(--app-text);
}

.support-stat__label {
  margin-top: var(--app-space-2);
}

.support-stat__note {
  margin: var(--app-space-3) 0 0;
  font-size: 0.95rem;
  line-height: 1.65;
  color: var(--app-muted);
}

.support-build {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation-delay: 160ms;
}

.support-build__head {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.support-build__lede {
  margin: var(--app-space-2) 0 0;
  max-width: 38rem;
  font-size: 0.95rem;
  line-height: 1.65;
  color: var(--app-muted);
}

.support-build__grid {
  display: grid;
  gap: var(--app-space-3);
}

.build-item {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: var(--app-space-3);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: color-mix(in oklab, var(--app-surface-soft) 72%, transparent);
  --stagger-base: 200ms;
  --stagger-step: 40ms;
  animation: support-rise 560ms var(--app-ease-emphasized) both;
}

@supports (animation-delay: calc(sibling-index() * 0.1s)) {
  .build-item {
    animation-delay: calc(var(--stagger-base) + (sibling-index() - 1) * var(--stagger-step));
  }
}

@supports not (animation-delay: calc(sibling-index() * 0.1s)) {
  .build-item:nth-child(1) { animation-delay: 200ms; }
  .build-item:nth-child(2) { animation-delay: 240ms; }
  .build-item:nth-child(3) { animation-delay: 280ms; }
  .build-item:nth-child(4) { animation-delay: 320ms; }
  .build-item:nth-child(5) { animation-delay: 360ms; }
}

.build-item__icon {
  flex-shrink: 0;
  width: 2.5rem;
  height: 2.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--app-border);
  border-radius: 0.75rem;
  background: var(--app-surface);
  color: var(--app-accent-heart);
}

.build-item__icon svg {
  width: 1.2rem;
  height: 1.2rem;
}

.build-item__title {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.3;
  color: var(--app-text);
}

.build-item__text {
  margin: 0.3rem 0 0;
  font-size: 0.88rem;
  line-height: 1.6;
  color: var(--app-muted);
}

.support-goal,
.support-card {
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.support-goal {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  animation-delay: 120ms;
  border-color: color-mix(in oklab, var(--app-accent-heart) 28%, var(--app-border));
  background:
    radial-gradient(circle at top right, color-mix(in oklab, var(--app-accent-heart) 14%, transparent), transparent 38%),
    linear-gradient(180deg, color-mix(in oklab, var(--app-surface-soft) 88%, transparent), var(--app-surface));
  box-shadow: 0 0 0 1px color-mix(in oklab, var(--app-accent-heart) 8%, transparent);
}

.support-goal__head,
.support-card__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.support-goal .support-goal__eyebrow {
  color: var(--app-accent-heart);
}

.support-goal__title,
.support-card__title {
  margin: 0.25rem 0 0;
  font-size: 1.25rem;
  line-height: 1.2;
  letter-spacing: -0.02em;
  font-weight: 600;
}

.support-goal__pct {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.8rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-accent-heart);
  white-space: nowrap;
}

.support-goal__amount {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.4rem 0.75rem;
}

.support-goal__now {
  font-size: clamp(2.4rem, 8vw, 4rem);
  line-height: 0.95;
  letter-spacing: -0.045em;
  font-weight: 600;
}

.support-goal__target {
  font-family: var(--font-mono);
  font-size: 0.85rem;
  color: var(--app-muted-2);
}

.support-goal__meter {
  display: block;
}

.support-goal__progress {
  width: 100%;
  height: 0.875rem;
  appearance: none;
  border: 0 solid;
  border-radius: 999px;
  overflow: clip;
  background: var(--app-surface-inset-strong);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.08);
}

.support-goal__progress::-webkit-progress-bar {
  background: transparent;
}

.support-goal__progress::-webkit-progress-value {
  background: linear-gradient(
    90deg,
    color-mix(in oklab, var(--app-accent-heart) 72%, var(--app-text)),
    var(--app-accent-heart)
  );
  border-radius: 999px;
  transition: inline-size 0.35s var(--app-ease-emphasized);
}

.support-goal__progress::-moz-progress-bar {
  background: linear-gradient(
    90deg,
    color-mix(in oklab, var(--app-accent-heart) 72%, var(--app-text)),
    var(--app-accent-heart)
  );
  border-radius: 999px;
  transition: inline-size 0.35s var(--app-ease-emphasized);
}

.support-goal__foot,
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

@keyframes support-rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes support-pulse {
  0%, 100% {
    transform: scale(1);
    opacity: 1;
  }
  50% {
    transform: scale(1.03);
    opacity: 0.92;
  }
}

@keyframes support-float {
  from {
    transform: translateY(0);
    opacity: 0.55;
  }
  to {
    transform: translateY(-4px);
    opacity: 1;
  }
}

@media (min-width: 40rem) {
  .support__inner {
    padding-inline: var(--app-space-6);
  }

  .support__stats,
  .support-build__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .support-btc__actions .support-btn {
    flex: 1 1 10rem;
  }
}

@media (hover: hover) {
  .support-stat,
  .support-goal,
  .support-card,
  .support-build,
  .build-item {
    transition:
      border-color var(--app-dur-fast) var(--app-ease-standard),
      transform var(--app-dur-fast) var(--app-ease-standard),
      background-color var(--app-dur-fast) var(--app-ease-standard);
  }

  .support-stat:hover,
  .support-goal:hover,
  .support-card:hover,
  .support-build:hover {
    border-color: var(--app-border-strong);
    transform: translateY(-1px);
  }

  .build-item:hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-soft);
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
  .support__hero,
  .support-stat,
  .support-goal,
  .support-card,
  .support-build,
  .build-item,
  .support__signal-node--center,
  .support__signal-dots circle {
    animation: none;
  }

  .support-stat,
  .support-goal,
  .support-card,
  .support-build,
  .build-item,
  .support-btn,
  .support-goal__progress::-webkit-progress-value,
  .support-goal__progress::-moz-progress-bar {
    transition: none;
  }
}
</style>
