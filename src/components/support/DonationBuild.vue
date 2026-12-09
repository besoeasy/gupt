<template>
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
</template>

<style scoped>
.support-build {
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
@media (min-width: 40rem) {
  .support-build__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (hover: hover) {
  .support-build {
    transition:
      border-color var(--app-dur-fast) var(--app-ease-standard),
      transform var(--app-dur-fast) var(--app-ease-standard),
      background-color var(--app-dur-fast) var(--app-ease-standard);
  }
  .build-item {
    transition:
      border-color var(--app-dur-fast) var(--app-ease-standard),
      transform var(--app-dur-fast) var(--app-ease-standard),
      background-color var(--app-dur-fast) var(--app-ease-standard);
  }
  .support-build:hover {
    border-color: var(--app-border-strong);
    transform: translateY(-1px);
  }
  .build-item:hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-soft);
    transform: translateY(-1px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .support-build {
    animation: none;
  }
  .build-item {
    animation: none;
  }
  .support-build {
    transition: none;
  }
  .build-item {
    transition: none;
  }
}
</style>
