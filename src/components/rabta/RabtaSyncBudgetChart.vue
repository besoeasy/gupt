<script setup>
import { ref, computed, watch } from "vue";
import { ChartColumn } from "@/icons";

const props = defineProps({
  history: {
    type: Array,
    default: () => [],
  },
  currentBudgetUsed: {
    type: Number,
    default: 0,
  },
  maxBudget: {
    type: Number,
    default: 50,
  },
});

const MAX_SLOTS = 15;
const selectedIndex = ref(null);

watch(
  () => props.history.length,
  (newLen) => {
    if (newLen > 0) {
      selectedIndex.value = newLen - 1;
    }
  },
  { immediate: true },
);

const displaySlots = computed(() => {
  const items = props.history.slice(-MAX_SLOTS);
  const slots = [];
  const emptyCount = Math.max(0, MAX_SLOTS - items.length);

  for (let i = 0; i < emptyCount; i++) {
    slots.push({ isPlaceholder: true, key: `empty-${i}` });
  }

  items.forEach((item, i) => {
    const rawBudget = item.budgetUsed || 0;
    const max = item.maxBudget || props.maxBudget || 50;
    const pct = Math.min(100, Math.round((rawBudget / max) * 100));
    const heightPct = rawBudget > 0 ? Math.max(14, pct) : 7;

    slots.push({
      isPlaceholder: false,
      key: `round-${item.round}-${i}`,
      historyIndex: i,
      round: item.round,
      budgetUsed: rawBudget,
      maxBudget: max,
      budgetPct: pct,
      heightPct,
      eventsSynced: item.eventsSynced || 0,
      blobsSynced: item.blobsSynced || 0,
      durationMs: item.durationMs || 0,
      timestamp: item.timestamp || Date.now(),
    });
  });

  return slots;
});

const activeRound = computed(() => {
  if (!props.history.length) return null;
  const idx = selectedIndex.value != null ? selectedIndex.value : props.history.length - 1;
  const safeIdx = Math.max(0, Math.min(props.history.length - 1, idx));
  const item = props.history[safeIdx];
  if (!item) return null;

  const rawBudget = item.budgetUsed || 0;
  const max = item.maxBudget || props.maxBudget || 50;
  const pct = Math.min(100, Math.round((rawBudget / max) * 100));

  return {
    ...item,
    budgetUsed: rawBudget,
    maxBudget: max,
    budgetPct: pct,
  };
});

function selectSlot(slot) {
  if (slot.isPlaceholder) return;
  const items = props.history.slice(-MAX_SLOTS);
  selectedIndex.value = props.history.length - items.length + slot.historyIndex;
}

function formatAgo(ts) {
  if (!ts) return "just now";
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}
</script>

<template>
  <section class="budget-card" aria-label="Sync budget utilization">
    <header class="budget-card__head">
      <div class="budget-card__title-group">
        <span class="budget-card__icon-wrap" aria-hidden="true">
          <ChartColumn class="budget-card__icon" :stroke-width="1.9" />
        </span>
        <div>
          <h2 class="budget-card__title">Budget utilization</h2>
          <p class="budget-card__sub">
            Max {{ maxBudget }} units/run · text = 1 · blob = 10
          </p>
        </div>
      </div>

      <span
        class="budget-card__pill"
        :class="{
          'budget-card__pill--full': currentBudgetUsed >= maxBudget,
          'budget-card__pill--live': currentBudgetUsed > 0 && currentBudgetUsed < maxBudget,
        }"
        :title="`Current round budget used: ${currentBudgetUsed} / ${maxBudget}`"
      >
        <span class="budget-card__pill-dot" aria-hidden="true" />
        <span>{{ currentBudgetUsed }} / {{ maxBudget }}</span>
      </span>
    </header>

    <div v-if="history.length" class="budget-card__body">
      <div class="budget-bars-wrap">
        <div class="budget-bars-wrap__cap" aria-hidden="true" />
        <div class="budget-bars">
          <button
            v-for="slot in displaySlots"
            :key="slot.key"
            type="button"
            :disabled="slot.isPlaceholder"
            class="budget-bar-btn"
            :class="{ 'is-active': !slot.isPlaceholder && activeRound?.round === slot.round }"
            :title="
              slot.isPlaceholder
                ? 'Awaiting round'
                : `Round #${slot.round}: ${slot.budgetUsed}/${slot.maxBudget} units (${slot.eventsSynced} events)`
            "
            @click="selectSlot(slot)"
          >
            <span class="budget-bar-btn__track">
              <span
                v-if="!slot.isPlaceholder"
                class="budget-bar-btn__fill"
                :class="{
                  'is-full': slot.budgetUsed >= slot.maxBudget,
                  'is-live': slot.budgetUsed > 0 && slot.budgetUsed < slot.maxBudget,
                  'is-empty': slot.budgetUsed === 0,
                }"
                :style="{ height: `${slot.heightPct}%` }"
              />
              <span v-else class="budget-bar-btn__fill is-ghost" />
            </span>
            <span class="budget-bar-btn__label" :class="{ 'is-ghost': slot.isPlaceholder }">
              {{ slot.isPlaceholder ? "·" : slot.round }}
            </span>
          </button>
        </div>
      </div>

      <div v-if="activeRound" class="budget-inspect">
        <div class="budget-inspect__top">
          <span class="budget-inspect__round">Round #{{ activeRound.round }}</span>
          <span
            class="budget-inspect__pct"
            :class="{ 'is-full': activeRound.budgetUsed >= activeRound.maxBudget }"
          >
            {{ activeRound.budgetPct }}% used
          </span>
        </div>

        <div class="budget-meter" aria-hidden="true">
          <span
            class="budget-meter__fill"
            :class="{ 'is-full': activeRound.budgetUsed >= activeRound.maxBudget }"
            :style="{ width: `${activeRound.budgetPct}%` }"
          />
        </div>

        <div class="budget-facts">
          <div class="budget-fact">
            <span class="budget-fact__label">Events</span>
            <span class="budget-fact__value">+{{ activeRound.eventsSynced }}</span>
          </div>
          <div class="budget-fact">
            <span class="budget-fact__label">Blobs</span>
            <span class="budget-fact__value">+{{ activeRound.blobsSynced }}</span>
          </div>
          <div class="budget-fact">
            <span class="budget-fact__label">Result</span>
            <span
              class="budget-fact__value"
              :class="{ 'is-full': activeRound.budgetUsed >= activeRound.maxBudget }"
            >
              {{
                activeRound.budgetUsed >= activeRound.maxBudget
                  ? "Cap hit"
                  : activeRound.eventsSynced > 0
                    ? "Synced"
                    : "In sync"
              }}
            </span>
          </div>
          <div class="budget-fact">
            <span class="budget-fact__label">Timing</span>
            <span class="budget-fact__value">
              {{ activeRound.durationMs ? `${activeRound.durationMs}ms` : formatAgo(activeRound.timestamp) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="budget-empty">
      <svg class="budget-empty__svg" viewBox="0 0 64 28" aria-hidden="true">
        <rect class="budget-empty__bar b1" x="6" y="16" width="6" height="10" rx="2" />
        <rect class="budget-empty__bar b2" x="17" y="10" width="6" height="16" rx="2" />
        <rect class="budget-empty__bar b3" x="28" y="4" width="6" height="22" rx="2" />
        <rect class="budget-empty__bar b4" x="39" y="12" width="6" height="14" rx="2" />
        <rect class="budget-empty__bar b5" x="50" y="18" width="6" height="8" rx="2" />
      </svg>
      <p class="budget-empty__title">Waiting for round telemetry…</p>
      <p class="budget-empty__body">
        Each sync cycle will graph budget usage and replicated items here automatically.
      </p>
    </div>
  </section>
</template>

<style scoped>
.budget-card {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  overflow: hidden;
  animation: ledger-rise 420ms var(--app-ease-emphasized) 100ms both;
}

.budget-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 15px 18px;
  border-bottom: 1px solid var(--app-border);
}

.budget-card__title-group {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.budget-card__icon-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: var(--app-radius-sm);
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

.budget-card__icon {
  width: 15px;
  height: 15px;
}

.budget-card__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--app-text);
  letter-spacing: -0.01em;
}

.budget-card__sub {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--app-muted-2);
}

.budget-card__pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: var(--app-bg-soft);
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  color: var(--app-muted);
  font-variant-numeric: tabular-nums;
}

.budget-card__pill-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--app-border-strong);
}

.budget-card__pill--live {
  border-color: color-mix(in srgb, var(--app-success) 32%, transparent);
  background: var(--app-success-soft);
  color: var(--app-success);
}

.budget-card__pill--live .budget-card__pill-dot {
  background: var(--app-success);
}

.budget-card__pill--full {
  border-color: color-mix(in srgb, var(--app-warning) 36%, transparent);
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

.budget-card__pill--full .budget-card__pill-dot {
  background: var(--app-warning);
  animation: ledger-dot-pulse 1.4s ease-out infinite;
}

.budget-card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.budget-bars-wrap {
  position: relative;
  padding: 20px 16px 12px;
}

.budget-bars-wrap__cap {
  position: absolute;
  top: 20px;
  right: 16px;
  left: 16px;
  border-top: 1px dashed color-mix(in srgb, var(--app-border-strong) 70%, transparent);
  pointer-events: none;
}

.budget-bars {
  display: flex;
  align-items: flex-end;
  gap: 5px;
  min-height: 116px;
}

.budget-bar-btn {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-width: 16px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.budget-bar-btn:disabled {
  cursor: default;
}

.budget-bar-btn:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
  border-radius: 4px;
}

.budget-bar-btn__track {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: 100%;
  height: 92px;
  border-bottom: 1px solid var(--app-border);
}

.budget-bar-btn__fill {
  width: 100%;
  max-width: 22px;
  min-height: 3px;
  border-radius: 5px 5px 2px 2px;
  background: var(--app-border-strong);
  transform-origin: bottom;
  animation: budget-bar-in 420ms var(--app-ease-emphasized) both;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    opacity var(--app-dur-fast) var(--app-ease-standard);
}

.budget-bar-btn__fill.is-live {
  background: color-mix(in srgb, var(--app-primary) 72%, var(--app-surface));
}

.budget-bar-btn__fill.is-full {
  background: var(--app-warning);
}

.budget-bar-btn__fill.is-empty {
  background: var(--app-border-strong);
}

.budget-bar-btn__fill.is-ghost {
  height: 4px;
  background: color-mix(in srgb, var(--app-border) 65%, transparent);
}

.budget-bar-btn.is-active .budget-bar-btn__fill {
  background: var(--app-text);
}

.budget-bar-btn.is-active .budget-bar-btn__track {
  border-bottom-color: var(--app-text);
}

.budget-bar-btn__label {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted);
  font-variant-numeric: tabular-nums;
}

.budget-bar-btn__label.is-ghost {
  color: var(--app-border-strong);
}

.budget-bar-btn.is-active .budget-bar-btn__label {
  font-weight: 600;
  color: var(--app-text);
}

.budget-inspect {
  margin-top: auto;
  padding: 14px 18px 16px;
  border-top: 1px solid var(--app-border);
  background: var(--app-bg-soft);
}

.budget-inspect__top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.budget-inspect__round {
  font-size: 13px;
  font-weight: 600;
  color: var(--app-text);
}

.budget-inspect__pct {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  color: var(--app-primary);
  font-variant-numeric: tabular-nums;
}

.budget-inspect__pct.is-full {
  color: var(--app-warning);
}

.budget-meter {
  height: 6px;
  margin-top: 9px;
  border-radius: 999px;
  background: var(--app-border);
  overflow: hidden;
}

.budget-meter__fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--app-primary);
  transition: width 500ms var(--app-ease-emphasized);
}

.budget-meter__fill.is-full {
  background: var(--app-warning);
}

.budget-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

@media (min-width: 34rem) {
  .budget-facts {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.budget-fact {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface);
}

.budget-fact__label {
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
}

.budget-fact__value {
  font-family: var(--font-mono);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--app-text);
  font-variant-numeric: tabular-nums;
}

.budget-fact__value.is-full {
  color: var(--app-warning);
}

.budget-empty {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: var(--app-space-7) var(--app-space-5);
  text-align: center;
}

.budget-empty__svg {
  width: 64px;
  height: 28px;
}

.budget-empty__bar {
  fill: var(--app-border-strong);
  opacity: 0.55;
  transform-origin: bottom;
  animation: budget-idle 2.2s ease-in-out infinite;
}

.budget-empty__bar.b2 { animation-delay: 0.18s; }
.budget-empty__bar.b3 { animation-delay: 0.36s; fill: var(--app-primary); opacity: 0.65; }
.budget-empty__bar.b4 { animation-delay: 0.54s; }
.budget-empty__bar.b5 { animation-delay: 0.72s; }

.budget-empty__title {
  margin: 4px 0 0;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--app-text);
}

.budget-empty__body {
  max-width: 34ch;
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--app-muted);
}

@keyframes budget-bar-in {
  from {
    transform: scaleY(0);
    opacity: 0.4;
  }
  to {
    transform: scaleY(1);
    opacity: 1;
  }
}

@keyframes budget-idle {
  0%, 100% {
    transform: scaleY(0.55);
    opacity: 0.4;
  }
  50% {
    transform: scaleY(1);
    opacity: 0.9;
  }
}

@media (max-width: 30rem) {
  .budget-bars {
    overflow-x: auto;
    scrollbar-width: none;
  }

  .budget-bars::-webkit-scrollbar {
    display: none;
  }

  .budget-bar-btn {
    flex: 0 0 18px;
  }
}

@media (hover: hover) {
  .budget-bar-btn:not(:disabled):hover .budget-bar-btn__fill {
    background: var(--app-text-soft);
  }
}

@media (pointer: coarse) {
  .budget-bar-btn {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .budget-card,
  .budget-bar-btn__fill,
  .budget-empty__bar,
  .budget-card__pill--full .budget-card__pill-dot {
    animation: none;
  }

  .budget-bar-btn__fill,
  .budget-meter__fill {
    transition: none;
  }
}
</style>
