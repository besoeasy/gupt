<template>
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
</template>

<style scoped>
.support {
  min-height: 100dvh;
  padding-bottom: calc(var(--app-space-8) + env(safe-area-inset-bottom, 0px));
  background: var(--app-bg);
  color: var(--app-text);
}
.support-stat {
  animation: support-rise 560ms var(--app-ease-emphasized) both;
}
.support-stat__label {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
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
@media (min-width: 40rem) {
  .support__stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (hover: hover) {
  .support-stat {
    transition:
      border-color var(--app-dur-fast) var(--app-ease-standard),
      transform var(--app-dur-fast) var(--app-ease-standard),
      background-color var(--app-dur-fast) var(--app-ease-standard);
  }
  .support-stat:hover {
    border-color: var(--app-border-strong);
    transform: translateY(-1px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .support-stat {
    animation: none;
  }
  .support-stat {
    transition: none;
  }
}
</style>
