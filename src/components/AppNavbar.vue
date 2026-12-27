<script setup>
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ArrowLeft, House } from "@/icons";

const route = useRoute();
const router = useRouter();

// Vue Router stores the previous in-app location in history state (`back`).
// Direct loads have no previous entry, so Back falls through to home.
const canGoBack = computed(() => {
  // Touch the route so a navigation re-reads history.state.
  route.fullPath;
  if (typeof window === "undefined") return false;
  return Boolean(window.history.state?.back);
});

const backLabel = computed(() => (canGoBack.value ? "Back" : "Back to home"));

function goBack() {
  if (canGoBack.value) {
    router.back();
    return;
  }
  void router.push("/home");
}

function goHome() {
  void router.push("/home");
}
</script>

<template>
  <header class="app-navbar">
    <div class="app-navbar__inner">
      <button type="button" class="app-navbar__link app-navbar__back" :aria-label="backLabel" @click="goBack">
        <ArrowLeft class="app-navbar__icon" :stroke-width="1.8" aria-hidden="true" />
        <span class="app-navbar__label">{{ backLabel }}</span>
      </button>
      <span class="app-navbar__divider" aria-hidden="true"></span>
      <button type="button" class="app-navbar__link app-navbar__home" aria-label="Home" @click="goHome">
        <House class="app-navbar__icon" :stroke-width="1.8" aria-hidden="true" />
        <span class="app-navbar__label">Home</span>
      </button>
    </div>
  </header>
</template>

<style scoped>
/* ---------------------------------------------------------------
   Minimal bar — Back + Home sit side by side at the start of the
   column. Back is one step (falls through to /home on a direct
   load); Home jumps straight to /home however deep the stack is.
   44px tall (48px on touch), one hairline under it.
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

.app-navbar__inner {
  display: flex;
  align-items: stretch;
  width: 100%;
  height: var(--app-navbar-h);
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding-inline: var(--app-gutter);
  animation: ledger-fade var(--app-dur-slow) var(--app-ease-standard) both;
}

.app-navbar__link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 12px;
  border: 0;
  appearance: none;
  background: transparent;
  font: inherit;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    background-color var(--app-dur-base) var(--app-ease-swift),
    color var(--app-dur-base) var(--app-ease-swift);
}

.app-navbar__back {
  padding-left: 0;
}

/* The global press-down scale is for buttons; scaling the bar
   controls on tap would look broken. */
.app-navbar__link:active {
  scale: 1;
}

.app-navbar__link:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.app-navbar__divider {
  width: 1px;
  align-self: stretch;
  margin-block: 11px;
  background: var(--app-border);
}

.app-navbar__icon {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  transition:
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-base) var(--app-ease-swift);
}

.app-navbar__label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: 0.14em;
  line-height: 1;
  text-transform: uppercase;
  white-space: nowrap;
}

@media (hover: hover) {
  .app-navbar__link:hover {
    background: var(--app-surface-raised);
    color: var(--app-text);
  }

  .app-navbar__link:hover .app-navbar__icon {
    color: var(--app-primary);
  }

  .app-navbar__back:hover .app-navbar__icon {
    transform: translateX(-2px);
  }

  .app-navbar__home:hover .app-navbar__icon {
    transform: translateY(-1px);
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
