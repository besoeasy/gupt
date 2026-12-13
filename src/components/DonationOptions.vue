<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ArrowUpRight, Check, Copy, Wallet } from "@/icons";
import { copyToClipboard } from "@/lib/clipboard";
import {
  GOAL_SAT,
  getCachedMonthlyStatsSync,
  getFundingAddress,
  getLightningAddress,
  getMonthlyStats,
} from "@/lib/funding";

// Donation options for the foot of Home: GitHub Sponsors, Bitcoin and
// Lightning, in the same numbered-row ledger as the rest of the page.
// Addresses load live from DNS TXT (see lib/funding) and the monthly
// goal bar reads the same cached stats the old donate page used; the
// rows copy the address or hand off to the visitor's wallet. There is
// deliberately no QR here — that lived on the donate page, and a Home
// row is a glance-and-act surface, not a scan surface.
const props = defineProps({
  startNumber: { type: Number, default: 19 },
  // Cards layout renders the same options as bordered cards in a
  // three-column grid (used inside Home's dark Support band) instead
  // of ledger rows.
  cards: { type: Boolean, default: false },
});

const GITHUB_SPONSORS_URL = "https://github.com/sponsors/besoeasy";

const fundingAddress = ref("");
const lightningAddress = ref("");
const copiedBtc = ref(false);
const copiedLightning = ref(false);
const copyStatus = ref("");
const receivedSat = ref(0);
const goalSat = ref(GOAL_SAT);

let copyTimer = 0;

const goalPct = computed(() => {
  if (!goalSat.value) return 0;
  return Math.min(100, Math.max(0, (receivedSat.value / goalSat.value) * 100));
});

function rowDelay(index) {
  return `${(props.startNumber - 1 + index) * 40 + 80}ms`;
}

function pad(num) {
  return String(num).padStart(2, "0");
}

async function copyAddress(kind) {
  const value = kind === "btc" ? fundingAddress.value : lightningAddress.value;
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

onMounted(() => {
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
  getMonthlyStats()
    .then((stats) => {
      receivedSat.value = stats.receivedSat;
      goalSat.value = stats.goalSat || GOAL_SAT;
    })
    .catch(() => {});
});

onBeforeUnmount(() => {
  clearTimeout(copyTimer);
});
</script>

<template>
  <div
    class="donation-options"
    :class="{ 'donation-options--cards': cards }"
  >
    <div class="donation-options__grid">
      <a
        class="donation-row"
        :href="GITHUB_SPONSORS_URL"
        target="_blank"
        rel="noopener noreferrer"
        :style="{
          '--accent': 'var(--app-accent-heart)',
          '--app-item-delay': rowDelay(0),
        }"
      >
        <span class="donation-row__index" aria-hidden="true">{{
          pad(startNumber)
        }}</span>
        <div class="donation-row__body">
          <h3 class="donation-row__name">Sponsor on GitHub</h3>
          <p class="donation-row__description">
            Monthly support that keeps development going, via GitHub Sponsors.
          </p>
        </div>
        <span class="donation-row__side">
          <span class="donation-row__cta">Sponsor</span>
          <ArrowUpRight
            class="donation-row__arrow"
            :stroke-width="2"
            aria-hidden="true"
          />
        </span>
      </a>

      <div
        class="donation-row"
        :style="{
          '--accent': 'var(--app-warning)',
          '--app-item-delay': rowDelay(1),
        }"
      >
        <span class="donation-row__index" aria-hidden="true">{{
          pad(startNumber + 1)
        }}</span>
        <div class="donation-row__body">
          <h3 class="donation-row__name">Bitcoin</h3>
          <p class="donation-row__description">
            Anonymous, on-chain. Copy the address or open your wallet.
          </p>
          <p
            v-if="fundingAddress"
            class="donation-row__address"
            :title="fundingAddress"
          >
            {{ fundingAddress }}
          </p>
          <p v-else class="donation-row__address">Loading Bitcoin address…</p>
        </div>
        <span class="donation-row__side donation-row__side--actions">
          <button
            type="button"
            class="donation-action"
            :disabled="!fundingAddress"
            @click="copyAddress('btc')"
          >
            <Check
              v-if="copiedBtc"
              class="donation-action__icon donation-action__icon--success"
              :stroke-width="2"
              aria-hidden="true"
            />
            <Copy
              v-else
              class="donation-action__icon"
              :stroke-width="1.9"
              aria-hidden="true"
            />
            <span>{{ copiedBtc ? "Copied" : "Copy" }}</span>
          </button>
          <a
            v-if="fundingAddress"
            class="donation-action"
            :href="`bitcoin:${fundingAddress}`"
          >
            <Wallet
              class="donation-action__icon"
              :stroke-width="1.9"
              aria-hidden="true"
            />
            <span>Wallet</span>
          </a>
          <button v-else type="button" class="donation-action" disabled>
            <Wallet
              class="donation-action__icon"
              :stroke-width="1.9"
              aria-hidden="true"
            />
            <span>Wallet</span>
          </button>
        </span>
      </div>

      <div
        class="donation-row"
        :style="{
          '--accent': 'var(--app-warning)',
          '--app-item-delay': rowDelay(2),
        }"
      >
        <span class="donation-row__index" aria-hidden="true">{{
          pad(startNumber + 2)
        }}</span>
        <div class="donation-row__body">
          <h3 class="donation-row__name">Lightning</h3>
          <p class="donation-row__description">
            Fast and cheap for small amounts, via any Lightning wallet.
          </p>
          <p
            v-if="lightningAddress"
            class="donation-row__address"
            :title="lightningAddress"
          >
            {{ lightningAddress }}
          </p>
          <p v-else class="donation-row__address">
            Loading Lightning address…
          </p>
        </div>
        <span class="donation-row__side donation-row__side--actions">
          <button
            type="button"
            class="donation-action"
            :disabled="!lightningAddress"
            @click="copyAddress('lightning')"
          >
            <Check
              v-if="copiedLightning"
              class="donation-action__icon donation-action__icon--success"
              :stroke-width="2"
              aria-hidden="true"
            />
            <Copy
              v-else
              class="donation-action__icon"
              :stroke-width="1.9"
              aria-hidden="true"
            />
            <span>{{ copiedLightning ? "Copied" : "Copy" }}</span>
          </button>
          <a
            v-if="lightningAddress"
            class="donation-action"
            :href="`lightning:${lightningAddress}`"
          >
            <Wallet
              class="donation-action__icon"
              :stroke-width="1.9"
              aria-hidden="true"
            />
            <span>Wallet</span>
          </a>
          <button v-else type="button" class="donation-action" disabled>
            <Wallet
              class="donation-action__icon"
              :stroke-width="1.9"
              aria-hidden="true"
            />
            <span>Wallet</span>
          </button>
        </span>
      </div>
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
        <span
          class="donation-goal__fill"
          :style="{ width: `${goalPct}%` }"
        />
      </div>
    </div>

    <p class="visually-hidden" role="status" aria-live="polite">
      {{ copyStatus }}
    </p>
  </div>
</template>

<style scoped>
/* Same ledger rows as Home (.home-row), duplicated at component scope:
   numbered rows under hairlines, accent tick drawn in on hover. */
.donation-options__grid {
  border-bottom: 1px solid var(--app-border-strong);
}

.donation-row {
  position: relative;
  display: grid;
  grid-template-columns: 2.75rem minmax(0, 1fr) auto;
  align-items: start;
  column-gap: var(--app-space-4);
  padding: 20px 8px;
  border-top: 1px solid var(--app-border);
  border-radius: 0;
  background: transparent;
  color: var(--app-text);
  text-decoration: none;
  animation: donation-row-in 480ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--app-item-delay, 0ms);
  transition: background-color var(--app-dur-slow) var(--app-ease-standard);
}

.donation-row::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 3px;
  background: var(--accent);
  transform: scaleY(0);
  transform-origin: top;
  transition: transform var(--app-dur-base) var(--app-ease-standard);
  pointer-events: none;
}

.donation-row:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.donation-row__index {
  padding-top: 7px;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--app-muted-2);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.donation-row__body {
  min-width: 0;
  transition: transform var(--app-dur-base) var(--app-ease-swift);
}

.donation-row__name {
  margin: 0;
  font-size: 21px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.02em;
  color: var(--app-text);
}

.donation-row__description {
  margin: 5px 0 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--app-muted);
  max-width: 52ch;
}

.donation-row__address {
  margin: 8px 0 0;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.02em;
  color: var(--app-muted-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.donation-row__side {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding-top: 4px;
}

.donation-row__side--actions {
  gap: var(--app-space-2);
}

.donation-row__cta {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--app-muted);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.donation-row__arrow {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: var(--app-muted-2);
  transition:
    transform var(--app-dur-base) var(--app-ease-swift),
    color var(--app-dur-fast) var(--app-ease-standard);
}

/* Copy / wallet chips: flat square mono buttons like the theme toggle. */
.donation-action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border: 1px solid var(--app-border-strong);
  border-radius: 0;
  background: transparent;
  color: var(--app-text);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  text-decoration: none;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.donation-action:active {
  transform: translateY(1px);
}

.donation-action:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.donation-action:disabled {
  opacity: 0.45;
  cursor: default;
}

.donation-action__icon {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
}

.donation-action__icon--success {
  color: var(--app-success);
}

/* Slim monthly-goal bar under the rows, sats only (no USD fetch). */
.donation-goal {
  margin-top: var(--app-space-4);
}

.donation-goal__line {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 12px;
  margin: 0 0 8px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.donation-goal__track {
  height: 5px;
  background: var(--app-border);
}

.donation-goal__fill {
  display: block;
  height: 100%;
  background: var(--app-warning);
  transition: width 900ms var(--app-ease-standard);
}

/* Cards layout (dark Support band): the same rows become bordered
   cards in a three-column grid, actions pinned to the card foot. */
.donation-options--cards .donation-options__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--app-space-3);
  border-bottom: none;
}

.donation-options--cards .donation-row {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  border: 1px solid var(--app-border);
  padding: var(--app-space-4);
}

.donation-options--cards .donation-row::before {
  display: none;
}

.donation-options--cards .donation-row__body {
  flex: 1;
}

.donation-options--cards .donation-row__side {
  grid-column: auto;
  margin-top: auto;
  padding-top: var(--app-space-3);
}

.donation-options--cards .donation-row:hover {
  border-color: var(--app-border-strong);
}

.donation-options--cards .donation-row:hover .donation-row__body {
  transform: none;
}

@media (max-width: 48rem) {
  .donation-options--cards .donation-options__grid {
    grid-template-columns: 1fr;
  }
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

@media (min-width: 40rem) {
  .donation-row {
    grid-template-columns: 3.5rem minmax(0, 1fr) auto;
    padding: 24px 12px;
  }

  .donation-row__name {
    font-size: 24px;
  }

  .donation-row__index {
    font-size: 13px;
  }
}

@media (max-width: 30rem) {
  .donation-row {
    grid-template-columns: 2.25rem minmax(0, 1fr);
    padding: 18px 4px;
  }

  .donation-row__name {
    font-size: 19px;
  }

  .donation-row__side {
    grid-column: 2;
    padding-top: 10px;
  }

  .donation-row__cta {
    display: none;
  }
}

@media (hover: hover) {
  .donation-row:hover {
    background: var(--app-surface-raised);
  }

  .donation-row:hover::before {
    transform: scaleY(1);
  }

  .donation-row:hover .donation-row__index {
    color: var(--accent);
  }

  .donation-row:hover .donation-row__body {
    transform: translateX(6px);
  }

  .donation-row:hover .donation-row__cta {
    color: var(--app-text);
  }

  .donation-row:hover .donation-row__arrow {
    color: var(--accent);
    transform: translate(2px, -2px);
  }

  .donation-action:hover:not(:disabled) {
    border-color: var(--app-primary);
    background: var(--app-surface-raised);
  }
}

@keyframes donation-row-in {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .donation-row,
  .donation-row::before,
  .donation-row__body,
  .donation-row__index,
  .donation-row__cta,
  .donation-row__arrow,
  .donation-action,
  .donation-goal__fill {
    animation: none;
    transition: none;
  }
}
</style>
