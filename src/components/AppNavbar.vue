<script setup>
import { RouterLink } from "vue-router";
import { ArrowLeft } from "@/icons";
</script>

<template>
  <header class="app-navbar">
    <RouterLink to="/home" class="app-navbar__link" aria-label="Back to home">
      <span class="app-navbar__inner">
        <ArrowLeft class="app-navbar__icon" :stroke-width="1.8" aria-hidden="true" />
        <span class="app-navbar__label">Back to home</span>
      </span>
    </RouterLink>
  </header>
</template>

<style scoped>
/* ---------------------------------------------------------------
   Minimal bar — the whole strip is the one way back: a single
   full-width link to /home, 40px tall, one hairline under it.
   Navigation lives on /home itself; nothing else lives here.
   --------------------------------------------------------------- */

.app-navbar {
  position: sticky;
  top: 0;
  z-index: 30;
  width: 100%;
  flex-shrink: 0;
  border-bottom: 1px solid var(--app-border);
  background: var(--app-bg);
}

.app-navbar__link {
  display: block;
  width: 100%;
  color: var(--app-muted);
  text-decoration: none;
  transition:
    background-color var(--app-dur-base) var(--app-ease-swift),
    color var(--app-dur-base) var(--app-ease-swift);
}

/* The global press-down scale is for buttons; scaling the whole
   bar on tap would look broken. */
.app-navbar__link:active {
  scale: 1;
}

.app-navbar__link:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.app-navbar__inner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: var(--app-navbar-h);
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding-inline: var(--app-space-4);
  animation: ledger-fade var(--app-dur-slow) var(--app-ease-standard) both;
}

.app-navbar__icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  transition:
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-base) var(--app-ease-swift);
}

.app-navbar__label {
  font-family: var(--font-sans);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.14em;
  line-height: 1;
  text-transform: uppercase;
}

@media (min-width: 40rem) {
  .app-navbar__inner {
    padding-inline: var(--app-space-6);
  }
}

@media (hover: hover) {
  .app-navbar__link:hover {
    background: var(--app-surface-raised);
    color: var(--app-text);
  }

  .app-navbar__link:hover .app-navbar__icon {
    color: var(--app-primary);
    transform: translateX(-2px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-navbar__inner {
    animation: none;
  }

  .app-navbar__link,
  .app-navbar__icon {
    transition: none;
  }
}
</style>
