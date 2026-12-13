<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ArrowUpRight } from "@/icons";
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
        <span>Monthly goal</span>
        <span
          >{{ receivedSat.toLocaleString() }} /
          {{ goalSat.toLocaleString() }} sats</span
        >
      </p>
      <div
        class="donation-goal__track"
        role="progressbar"
        aria-label="Monthly funding progress"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="Math.round(goalPct)"
      >
        <span class="donation-goal__fill" :style="{ width: `${goalPct}%` }" />
      </div>
    </div>

    <p class="visually-hidden" role="status" aria-live="polite">
      {{ copyStatus }}
    </p>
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
  font-family: var(--font-mono);
  font-size: 10px;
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
  font-family: var(--font-mono);
  font-size: 10px;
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

@media (prefers-reduced-motion: reduce) {
  .donation-rail__row,
  .donation-rail__action,
  .donation-goal__fill {
    transition: none;
  }
}
</style>
