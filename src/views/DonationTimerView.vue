<script setup>
import { ref, computed, onMounted, watch, nextTick, onBeforeUnmount } from "vue";
import DonationActions from "@/components/support/DonationActions.vue";
import DonationBuild from "@/components/support/DonationBuild.vue";
import DonationGoal from "@/components/support/DonationGoal.vue";
import DonationHero from "@/components/support/DonationHero.vue";
import DonationStats from "@/components/support/DonationStats.vue";
import {
  getFundingAddress,
  getLightningAddress,
  getMonthlyStats,
  getCachedMonthlyStatsSync,
  getBtcUsdPrice,
  GOAL_SAT,
} from "@/lib/funding";
import { copyToClipboard } from "@/lib/clipboard";

const receivedSat = ref(0);
const goalSat = ref(GOAL_SAT);
const fundingAddress = ref("");
const lightningAddress = ref("");
const copiedAddress = ref(false);
const copiedLightning = ref(false);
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

const nowLabel = computed(() =>
  hasUsd.value ? formatUsd(displayReceivedSat.value) : displayReceivedSat.value.toLocaleString(),
);
const targetLabel = computed(() =>
  hasUsd.value ? formatUsd(goalSat.value) : `${goalSat.value.toLocaleString()} sats`,
);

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

async function copyLightningAddress() {
  if (!lightningAddress.value) return;
  try {
    await copyToClipboard(lightningAddress.value);
    copiedLightning.value = true;
    copyStatus.value = "Lightning address copied";
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copiedLightning.value = false;
      copyStatus.value = "";
    }, 2000);
  } catch {
    copyStatus.value = "Could not copy Lightning address";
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

  getLightningAddress().then((addr) => {
    if (addr) lightningAddress.value = addr;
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
      <DonationHero />

      <DonationStats />

      <DonationGoal
        :display-pct="displayPct"
        :now-label="nowLabel"
        :target-label="targetLabel"
        :progress-value="Math.max(0, Math.min(goalSat, receivedSat))"
        :progress-max="goalSat || 1"
        :funded-pct="fundedPct"
      />

      <DonationBuild />

      <DonationActions
        :funding-address="fundingAddress"
        :lightning-address="lightningAddress"
        :copied-address="copiedAddress"
        :copied-lightning="copiedLightning"
        :copy-status="copyStatus"
        @copy-address="copyBtcAddress"
        @copy-lightning="copyLightningAddress"
      />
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
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4) var(--app-space-8);
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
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
  0% {
    transform: scale(1);
    opacity: 1;
  }
  100% {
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
}
</style>
