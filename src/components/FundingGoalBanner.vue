<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";
import { ArrowUpRight, Copy, X, Zap } from "@/icons";
import { copyToClipboard } from "@/lib/clipboard";
import { getFundingAddress, getLightningAddress } from "@/lib/funding";

const GITHUB_SPONSORS_URL = "https://github.com/sponsors/besoeasy";

defineProps({
  pct: { type: Number, default: 0 },
  receivedSat: { type: Number, default: 0 },
  goalSat: { type: Number, default: 0 },
  remainingSat: { type: Number, default: 0 },
});

const emit = defineEmits(["dismiss"]);

const btcAddress = ref("");
const lightningAddress = ref("");
const copied = ref("");
let copyTimer = 0;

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
  <section class="fund-banner" aria-label="Monthly funding goal">
    <div class="fund-banner__top">
      <div class="fund-banner__copy">
        <p class="fund-banner__eyebrow">
          On-chain goal · {{ Math.round(pct) }}% reached
        </p>
        <h2 class="fund-banner__title">
          Help keep Gupt’s default relays online this month
        </h2>
        <p class="fund-banner__sub">
          No ads, no accounts, no tracking — {{ remainingSat.toLocaleString() }} sats to go
          on-chain. Sponsors &amp; Lightning also help.
        </p>
      </div>

      <button
        type="button"
        class="fund-banner__dismiss"
        aria-label="Hide until next month"
        title="Hide until next month"
        @click="emit('dismiss')"
      >
        <X class="fund-banner__dismiss-icon" :stroke-width="2" aria-hidden="true" />
      </button>
    </div>

    <div
      class="fund-banner__track"
      role="progressbar"
      aria-label="Monthly on-chain funding progress"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="Math.round(pct)"
    >
      <span class="fund-banner__fill" :style="{ width: `${pct}%` }" />
    </div>

    <div class="fund-banner__meta">
      <span class="fund-banner__numbers">
        {{ receivedSat.toLocaleString() }} / {{ goalSat.toLocaleString() }} sats
      </span>

      <div class="fund-banner__actions">
        <a
          class="fund-banner__btn fund-banner__btn--primary"
          :href="GITHUB_SPONSORS_URL"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span>Sponsor</span>
          <ArrowUpRight class="fund-banner__btn-icon" :stroke-width="2" aria-hidden="true" />
        </a>
        <button
          type="button"
          class="fund-banner__btn"
          :disabled="!btcAddress"
          @click="copy('btc')"
        >
          <Copy class="fund-banner__btn-icon" :stroke-width="2" aria-hidden="true" />
          <span>{{ copied === "btc" ? "BTC copied" : "Bitcoin" }}</span>
        </button>
        <button
          type="button"
          class="fund-banner__btn"
          :disabled="!lightningAddress"
          @click="copy('lightning')"
        >
          <Zap class="fund-banner__btn-icon" :stroke-width="2" aria-hidden="true" />
          <span>{{ copied === "lightning" ? "LN copied" : "Lightning" }}</span>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.fund-banner {
  margin-top: var(--app-space-6);
  padding: var(--app-space-4) var(--app-space-5);
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  color: var(--app-text);
  animation: ledger-rise 420ms var(--app-ease-emphasized) 100ms both;
}

.fund-banner__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.fund-banner__copy {
  min-width: 0;
}

.fund-banner__eyebrow {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-warning);
}

.fund-banner__title {
  margin: 4px 0 0;
  font-size: 15.5px;
  font-weight: 600;
  letter-spacing: -0.015em;
  line-height: 1.3;
  color: var(--app-text);
}

.fund-banner__sub {
  margin: 4px 0 0;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--app-muted);
}

.fund-banner__dismiss {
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

.fund-banner__dismiss:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 1px;
}

.fund-banner__dismiss-icon {
  width: 15px;
  height: 15px;
}

.fund-banner__track {
  position: relative;
  height: 6px;
  margin-top: var(--app-space-3);
  border-radius: 999px;
  overflow: hidden;
  background: var(--app-bg-soft);
  border: 1px solid var(--app-border);
}

.fund-banner__fill {
  display: block;
  height: 100%;
  min-width: 4px;
  border-radius: inherit;
  background: var(--app-warning);
  transition: width 500ms var(--app-ease-emphasized);
}

.fund-banner__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  margin-top: var(--app-space-3);
}

.fund-banner__numbers {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--app-muted);
}

.fund-banner__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.fund-banner__btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 11px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg-soft);
  color: var(--app-text);
  font-size: 12.5px;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-spring);
}

.fund-banner__btn--primary {
  border-color: transparent;
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

.fund-banner__btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.fund-banner__btn:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.fund-banner__btn-icon {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
}

@media (hover: hover) {
  .fund-banner__dismiss:hover {
    background: var(--app-surface-raised);
    color: var(--app-text);
  }

  .fund-banner__btn:not(:disabled):hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-raised);
    transform: translateY(-1px);
  }

  .fund-banner__btn--primary:hover {
    border-color: var(--app-primary);
    background: var(--app-primary-soft);
  }
}

@media (prefers-reduced-motion: reduce) {
  .fund-banner {
    animation: none;
  }

  .fund-banner__dismiss,
  .fund-banner__fill,
  .fund-banner__btn {
    transition: none;
  }
}
</style>
