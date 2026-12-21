<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ArrowUpRight, Copy, QrCode as QrIcon, X, Zap } from "@/icons";
import AppDialog from "@/components/AppDialog.vue";
import QrCode from "@/components/QrCode.vue";
import { copyToClipboard } from "@/lib/clipboard";
import { getFundingAddress, getLightningAddress } from "@/lib/funding";

const GITHUB_REPO_URL = "https://github.com/besoeasy/gupt";
const GITHUB_SPONSORS_URL = "https://github.com/sponsors/besoeasy";

const props = defineProps({
  mode: { type: String, default: "unknown" }, // "unknown" | "normal" | "needs-help" | "met"
  pct: { type: Number, default: 0 },
  receivedSat: { type: Number, default: 0 },
  goalSat: { type: Number, default: 0 },
  remainingSat: { type: Number, default: 0 },
});

const emit = defineEmits(["dismiss"]);

const btcAddress = ref("");
const lightningAddress = ref("");
const copied = ref("");
const qrKind = ref(null);
const expandedMet = ref(false);
let copyTimer = 0;

// SVG dial math (r = 34 => circumference ≈ 213.63)
const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const clampedPct = computed(() => Math.min(100, Math.max(0, Number(props.pct) || 0)));
const ringOffset = computed(() => {
  if (props.mode === "met") return 0;
  if (props.mode === "unknown") return RING_CIRCUMFERENCE * 0.72;
  return RING_CIRCUMFERENCE * (1 - clampedPct.value / 100);
});

// 12 subtle radial tick marks around the hand-drawn gauge
const dialTicks = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * 30 - 90) * (Math.PI / 180);
  const inner = 40;
  const outer = i % 3 === 0 ? 44.5 : 42.8;
  return {
    key: i,
    x1: (48 + Math.cos(angle) * inner).toFixed(2),
    y1: (48 + Math.sin(angle) * inner).toFixed(2),
    x2: (48 + Math.cos(angle) * outer).toFixed(2),
    y2: (48 + Math.sin(angle) * outer).toFixed(2),
    major: i % 3 === 0,
  };
});

const isLoud = computed(() => props.mode === "needs-help");
const isMetCompact = computed(() => props.mode === "met" && !expandedMet.value);

const eyebrowText = computed(() => {
  if (props.mode === "met") return "On-chain goal · Met";
  if (props.mode === "needs-help") return `On-chain goal · ${Math.round(clampedPct.value)}% reached`;
  if (props.mode === "normal") return `On-chain goal · ${Math.round(clampedPct.value)}%`;
  return "Independent & open source";
});

const headlineText = computed(() => {
  if (props.mode === "met") return "Monthly relay goal reached — thank you";
  if (props.mode === "needs-help") return "Keep Gupt’s default relays online this month";
  if (props.mode === "normal") return "Funding Gupt’s default relays";
  return "Built in the open, funded by people";
});

const sublineText = computed(() => {
  if (props.mode === "needs-help") {
    return `No ads, no accounts, no tracking. ${props.remainingSat.toLocaleString()} sats left on-chain — Sponsors & Lightning also help.`;
  }
  if (props.mode === "normal") {
    return `${props.receivedSat.toLocaleString()} / ${props.goalSat.toLocaleString()} sats on-chain · Sponsors & LN also help.`;
  }
  if (props.mode === "met") {
    return `${props.receivedSat.toLocaleString()} / ${props.goalSat.toLocaleString()} sats received on-chain this month.`;
  }
  return "No ads, no accounts, no tracking — BTC on-chain, Lightning & GitHub Sponsors.";
});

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
  <section
    class="fund-card"
    :class="`fund-card--${mode}`"
    aria-label="Funding goal and open source repository"
  >
    <!-- Ambient radial wash for needs-help state -->
    <span v-if="isLoud" class="fund-card__glow" aria-hidden="true" />

    <!-- Celebratory compact row when goal is met -->
    <div v-if="isMetCompact" class="fund-met">
      <div class="fund-met__left">
        <svg class="fund-met__svg" viewBox="0 0 36 36" aria-hidden="true">
          <circle class="fund-met__ring" cx="18" cy="18" r="15" />
          <path class="fund-met__check" d="M12 18.5l4 4 8.5-9" />
        </svg>
        <div class="fund-met__text">
          <span class="fund-met__title">Monthly goal met · Thank you</span>
          <span class="fund-met__sub">
            {{ receivedSat.toLocaleString() }} / {{ goalSat.toLocaleString() }} sats on-chain
          </span>
        </div>
      </div>

      <div class="fund-met__right">
        <a
          class="fund-gh-chip"
          :href="GITHUB_REPO_URL"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub repository besoeasy/gupt (opens in a new tab)"
        >
          <svg class="fund-gh-chip__mark" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 2.2a9.8 9.8 0 0 0-3.1 19.1c.5.1.7-.2.7-.5v-1.8c-2.7.6-3.3-1.2-3.3-1.2-.4-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.2-.2-4.5-1.1-4.5-4.9 0-1.1.4-2 1-2.6-.1-.2-.4-1.2.1-2.5 0 0 .8-.3 2.7 1a9.4 9.4 0 0 1 4.9 0c1.9-1.3 2.7-1 2.7-1 .5 1.3.2 2.3.1 2.5.6.7 1 1.5 1 2.6 0 3.8-2.3 4.6-4.5 4.9.4.3.7.9.7 1.8v2.7c0 .3.2.6.7.5A9.8 9.8 0 0 0 12 2.2Z"
            />
          </svg>
          <span>besoeasy/gupt</span>
          <ArrowUpRight class="fund-gh-chip__ext" :stroke-width="2" aria-hidden="true" />
        </a>

        <button
          type="button"
          class="fund-met__expand"
          @click="expandedMet = true"
        >
          Support
        </button>
      </div>
    </div>

    <!-- Full / compact adaptive card -->
    <template v-else>
      <div class="fund-card__body">
        <!-- Hand-drawn SVG progress gauge -->
        <div class="fund-gauge" aria-hidden="true">
          <svg class="fund-gauge__svg" viewBox="0 0 96 96">
            <g class="fund-gauge__ticks">
              <line
                v-for="tick in dialTicks"
                :key="tick.key"
                :x1="tick.x1"
                :y1="tick.y1"
                :x2="tick.x2"
                :y2="tick.y2"
                :class="{ 'is-major': tick.major }"
              />
            </g>
            <circle class="fund-gauge__track" cx="48" cy="48" :r="RING_RADIUS" />
            <circle
              class="fund-gauge__arc"
              cx="48"
              cy="48"
              :r="RING_RADIUS"
              :stroke-dasharray="RING_CIRCUMFERENCE"
              :stroke-dashoffset="ringOffset"
            />
            <!-- Subtle pulse beacon when goal is low -->
            <circle
              v-if="isLoud"
              class="fund-gauge__beacon"
              cx="48"
              cy="14"
              r="3.2"
            />
            <!-- Center readout -->
            <text
              v-if="mode === 'needs-help' || mode === 'normal'"
              class="fund-gauge__pct"
              x="48"
              y="46"
              text-anchor="middle"
              dominant-baseline="central"
            >
              {{ Math.round(clampedPct) }}%
            </text>
            <text
              v-if="mode === 'needs-help' || mode === 'normal'"
              class="fund-gauge__cap"
              x="48"
              y="60"
              text-anchor="middle"
            >
              GOAL
            </text>
            <path
              v-else-if="mode === 'met'"
              class="fund-gauge__check"
              d="M36 49l8 8 17-18"
            />
            <!-- Relay node emblem when stats are unknown / offline -->
            <g v-else class="fund-gauge__emblem">
              <circle cx="48" cy="48" r="3.6" />
              <circle cx="38" cy="40" r="2.2" />
              <circle cx="58" cy="40" r="2.2" />
              <circle cx="48" cy="60" r="2.2" />
              <line x1="48" y1="48" x2="38" y2="40" />
              <line x1="48" y1="48" x2="58" y2="40" />
              <line x1="48" y1="48" x2="48" y2="60" />
            </g>
          </svg>
        </div>

        <div class="fund-card__content">
          <div class="fund-card__head">
            <div class="fund-card__titles">
              <p class="fund-card__eyebrow">
                <span v-if="isLoud" class="fund-card__dot" aria-hidden="true" />
                {{ eyebrowText }}
              </p>
              <h2 class="fund-card__title">{{ headlineText }}</h2>
              <p class="fund-card__sub">{{ sublineText }}</p>
            </div>

            <button
              v-if="isLoud"
              type="button"
              class="fund-card__dismiss"
              aria-label="Make this compact until next month"
              title="Make compact until next month"
              @click="emit('dismiss')"
            >
              <X class="fund-card__dismiss-icon" :stroke-width="2" aria-hidden="true" />
            </button>
          </div>

          <div
            v-if="mode === 'needs-help' || mode === 'normal'"
            class="fund-bar"
            role="progressbar"
            aria-label="Monthly on-chain funding progress"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(clampedPct)"
          >
            <span class="fund-bar__fill" :style="{ width: `${clampedPct}%` }" />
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
      </div>

      <!-- Integrated open-source / GitHub bar -->
      <div class="fund-oss">
        <a
          class="fund-gh-card"
          :href="GITHUB_REPO_URL"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Star besoeasy/gupt on GitHub (opens in a new tab)"
        >
          <svg class="fund-gh-card__mark" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 2.2a9.8 9.8 0 0 0-3.1 19.1c.5.1.7-.2.7-.5v-1.8c-2.7.6-3.3-1.2-3.3-1.2-.4-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.2-.2-4.5-1.1-4.5-4.9 0-1.1.4-2 1-2.6-.1-.2-.4-1.2.1-2.5 0 0 .8-.3 2.7 1a9.4 9.4 0 0 1 4.9 0c1.9-1.3 2.7-1 2.7-1 .5 1.3.2 2.3.1 2.5.6.7 1 1.5 1 2.6 0 3.8-2.3 4.6-4.5 4.9.4.3.7.9.7 1.8v2.7c0 .3.2.6.7.5A9.8 9.8 0 0 0 12 2.2Z"
            />
          </svg>
          <span class="fund-gh-card__repo">besoeasy/gupt</span>
          <span class="fund-gh-card__badge">Apache-2.0</span>
          <span class="fund-gh-card__cta">
            Star on GitHub
            <ArrowUpRight class="fund-gh-card__ext" :stroke-width="2" aria-hidden="true" />
          </span>
        </a>
      </div>
    </template>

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

.fund-card--needs-help {
  border-color: color-mix(in srgb, var(--app-warning) 48%, var(--app-border-strong));
  background:
    radial-gradient(
      360px 180px at 56px 52px,
      color-mix(in srgb, var(--app-warning) 16%, transparent),
      transparent 70%
    ),
    var(--app-surface);
}

.fund-card--met {
  border-color: color-mix(in srgb, var(--app-primary) 35%, var(--app-border));
}

.fund-card__glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(
    115deg,
    color-mix(in srgb, var(--app-warning) 8%, transparent) 0%,
    transparent 45%
  );
}

/* Main body layout */
.fund-card__body {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  padding: var(--app-space-4) var(--app-space-5);
}

.fund-card--needs-help .fund-card__body {
  padding: var(--app-space-5);
}

@media (min-width: 40rem) {
  .fund-card__body {
    flex-direction: row;
    align-items: center;
    gap: var(--app-space-5);
  }
}

/* Hand-drawn SVG gauge */
.fund-gauge {
  flex-shrink: 0;
  width: 82px;
  height: 82px;
}

.fund-card--needs-help .fund-gauge {
  width: 96px;
  height: 96px;
}

.fund-gauge__svg {
  width: 100%;
  height: 100%;
  display: block;
}

.fund-gauge__ticks line {
  stroke: var(--app-border-strong);
  stroke-width: 1;
  stroke-linecap: round;
  opacity: 0.45;
}

.fund-gauge__ticks line.is-major {
  stroke-width: 1.4;
  opacity: 0.75;
}

.fund-gauge__track {
  fill: none;
  stroke: var(--app-border);
  stroke-width: 5.5;
}

.fund-gauge__arc {
  fill: none;
  stroke: var(--app-primary);
  stroke-width: 5.5;
  stroke-linecap: round;
  transform: rotate(-90deg);
  transform-origin: 48px 48px;
  transition: stroke-dashoffset 680ms var(--app-ease-emphasized);
}

.fund-card--needs-help .fund-gauge__arc {
  stroke: var(--app-warning);
}

.fund-card--unknown .fund-gauge__arc {
  stroke: var(--app-primary);
  opacity: 0.45;
}

.fund-gauge__beacon {
  fill: var(--app-warning);
  transform-origin: 48px 14px;
  animation: fund-beacon-pulse 1.9s ease-out infinite;
}

.fund-gauge__pct {
  fill: var(--app-text);
  font-family: var(--font-mono);
  font-size: 18px;
  font-weight: 700;
}

.fund-gauge__cap {
  fill: var(--app-muted-2);
  font-family: var(--font-sans);
  font-size: 7.5px;
  font-weight: 600;
  letter-spacing: 0.16em;
}

.fund-gauge__check {
  fill: none;
  stroke: var(--app-primary);
  stroke-width: 4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.fund-gauge__emblem circle {
  fill: var(--app-primary);
}

.fund-gauge__emblem line {
  stroke: var(--app-primary);
  stroke-width: 1.6;
  opacity: 0.65;
}

/* Copy + bar + actions */
.fund-card__content {
  flex: 1;
  min-width: 0;
}

.fund-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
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
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-primary);
}

.fund-card--needs-help .fund-card__eyebrow {
  color: var(--app-warning);
}

.fund-card__dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--app-warning);
  animation: ledger-dot-pulse 1.5s ease-out infinite;
}

.fund-card__title {
  margin: 4px 0 0;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.015em;
  line-height: 1.25;
  color: var(--app-text);
}

.fund-card--needs-help .fund-card__title {
  font-size: clamp(1.05rem, 2.2vw, 1.2rem);
}

.fund-card__sub {
  margin: 4px 0 0;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--app-muted);
}

.fund-card__dismiss {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border-radius: var(--app-radius-sm);
  color: var(--app-muted-2);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.fund-card__dismiss:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 1px;
}

.fund-card__dismiss-icon {
  width: 15px;
  height: 15px;
}

.fund-bar {
  height: 6px;
  margin-top: var(--app-space-3);
  border-radius: 999px;
  overflow: hidden;
  border: 1px solid var(--app-border);
  background: var(--app-bg-soft);
}

.fund-bar__fill {
  display: block;
  height: 100%;
  min-width: 5px;
  border-radius: inherit;
  background: var(--app-primary);
  transition: width 600ms var(--app-ease-emphasized);
}

.fund-card--needs-help .fund-bar__fill {
  background: linear-gradient(90deg, var(--app-warning), var(--app-warning-strong, var(--app-warning)));
}

/* Action buttons */
.fund-actions {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
  margin-top: var(--app-space-3);
}

@media (min-width: 48rem) {
  .fund-actions {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.fund-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  box-sizing: border-box;
  height: 36px;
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
.fund-split__qr:focus-visible,
.fund-gh-card:focus-visible,
.fund-gh-chip:focus-visible,
.fund-met__expand:focus-visible {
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
  height: 36px;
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
  width: 36px;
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

/* Integrated GitHub / open-source strip */
.fund-oss {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px 16px;
  padding: 11px var(--app-space-5);
  border-top: 1px solid var(--app-border);
  background: var(--app-bg-soft);
}

.fund-gh-card {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--app-text);
  text-decoration: none;
  border-radius: var(--app-radius-sm);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.fund-gh-card__mark,
.fund-gh-chip__mark {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  fill: currentColor;
}

.fund-gh-card__repo {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
}

.fund-gh-card__badge {
  padding: 2px 6px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  color: var(--app-muted);
}

.fund-gh-card__cta {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: var(--app-muted);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.fund-gh-card__ext,
.fund-gh-chip__ext {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}

/* Celebratory compact row (met) */
.fund-met {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px var(--app-space-4);
}

.fund-met__left {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}

.fund-met__svg {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
}

.fund-met__ring {
  fill: var(--app-primary-soft);
  stroke: var(--app-primary);
  stroke-width: 1.8;
}

.fund-met__check {
  fill: none;
  stroke: var(--app-primary);
  stroke-width: 2.3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.fund-met__text {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.fund-met__title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--app-text);
}

.fund-met__sub {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--app-muted);
}

.fund-met__right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.fund-gh-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: var(--app-bg-soft);
  color: var(--app-text);
  font-family: var(--font-mono);
  font-size: 11px;
  text-decoration: none;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.fund-met__expand {
  height: 30px;
  padding: 0 11px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: transparent;
  color: var(--app-muted);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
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
  font-size: 11px;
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
  .fund-card__dismiss:hover,
  .fund-qr__close:hover {
    background: var(--app-surface-raised);
    color: var(--app-text);
  }

  .fund-btn:not(:disabled):hover,
  .fund-gh-chip:hover,
  .fund-met__expand:hover {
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

  .fund-gh-card:hover .fund-gh-card__cta {
    color: var(--app-text);
  }

  .fund-gh-card:hover .fund-gh-card__ext,
  .fund-gh-chip:hover .fund-gh-chip__ext {
    transform: translate(2px, -2px);
  }
}

@keyframes fund-beacon-pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.45;
    transform: scale(1.45);
  }
}

@media (prefers-reduced-motion: reduce) {
  .fund-card,
  .fund-gauge__beacon,
  .fund-card__dot {
    animation: none;
  }

  .fund-gauge__arc,
  .fund-bar__fill,
  .fund-card__dismiss,
  .fund-btn,
  .fund-split,
  .fund-split__main,
  .fund-split__qr,
  .fund-gh-card,
  .fund-gh-card__cta,
  .fund-gh-card__ext,
  .fund-gh-chip,
  .fund-gh-chip__ext,
  .fund-met__expand {
    transition: none;
  }
}
</style>
