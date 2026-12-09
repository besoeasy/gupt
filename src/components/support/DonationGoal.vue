<script setup>
defineProps({
  displayPct: { type: Number, default: 0 },
  nowLabel: { type: String, default: "" },
  targetLabel: { type: String, default: "" },
  progressValue: { type: Number, default: 0 },
  progressMax: { type: Number, default: 1 },
  fundedPct: { type: Number, default: 0 },
});
</script>

<template>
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
        {{ nowLabel }}
      </span>
      <span class="support-goal__target">
        of {{ targetLabel }}
      </span>
    </p>

    <label class="support-goal__meter" for="support-goal-progress">
      <span class="visually-hidden">Monthly funding progress</span>
      <progress
        id="support-goal-progress"
        class="support-goal__progress"
        :value="progressValue"
        :max="progressMax"
      >
        {{ Math.round(fundedPct) }}%
      </progress>
    </label>

    <p class="support-goal__foot">
      Totals come from public records. Every contribution goes toward full-time open-source development and the infrastructure people rely on.
    </p>
  </section>
</template>

<style scoped>
.support-goal {
  animation: support-rise 560ms var(--app-ease-emphasized) both;
}
.support-goal__eyebrow {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.support-goal {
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
.support-goal__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-3);
}
.support-goal .support-goal__eyebrow {
  color: var(--app-accent-heart);
}
.support-goal__title {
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
.support-goal__foot {
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.65;
  color: var(--app-muted);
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
@media (hover: hover) {
  .support-goal {
    transition:
      border-color var(--app-dur-fast) var(--app-ease-standard),
      transform var(--app-dur-fast) var(--app-ease-standard),
      background-color var(--app-dur-fast) var(--app-ease-standard);
  }
  .support-goal:hover {
    border-color: var(--app-border-strong);
    transform: translateY(-1px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .support-goal {
    animation: none;
  }
  .support-goal {
    transition: none;
  }
  .support-goal__progress::-webkit-progress-value {
    transition: none;
  }
  .support-goal__progress::-moz-progress-bar {
    transition: none;
  }
}
</style>
