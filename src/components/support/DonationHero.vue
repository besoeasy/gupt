<script setup>
import { Heart } from "@/icons";
</script>

<template>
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
</template>

<style scoped>
.support {
  min-height: 100dvh;
  padding-bottom: calc(var(--app-space-8) + env(safe-area-inset-bottom, 0px));
  background: var(--app-bg);
  color: var(--app-text);
}
.support__hero {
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
.support__eyebrow {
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
@media (prefers-reduced-motion: reduce) {
  .support__hero {
    animation: none;
  }
  .support__signal-node--center {
    animation: none;
  }
  .support__signal-dots circle {
    animation: none;
  }
}
</style>
