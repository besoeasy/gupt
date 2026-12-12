<script setup>
import { computed, onMounted, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { Heart, House, MessageCircle, Moon, Shield, Sun } from "@/icons";

import { useThemeStore } from "@/stores/theme";
import { useIdentityStore } from "@/stores/identity";
import RabtaNavStatus from "@/components/rabta/RabtaNavStatus.vue";

const route = useRoute();
const router = useRouter();
const { isDark, toggle } = useThemeStore();
const identity = useIdentityStore();

const DONATE_REVEAL_DELAY_MS = 15000;

// The navbar unmounts on call routes, so this lives at module scope: the delay
// counts from the first mount of the app, not from the latest remount.
const donateRevealed = ref(false);
let donateRevealStarted = false;

function startDonateReveal() {
  if (donateRevealStarted) return;
  donateRevealStarted = true;
  setTimeout(() => {
    donateRevealed.value = true;
  }, DONATE_REVEAL_DELAY_MS);
}

onMounted(startDonateReveal);

/**
 * Minimal bar, navigation lives on /home: a House button back to the hub,
 * the current page's name, and Chat kept one tap away as the primary surface.
 * Everything else is reachable from the Home cards (and Settings via Rabta).
 */
const isHomeRoute = computed(() => route.path === "/home");
const isChatRoute = computed(() => route.path.startsWith("/chat"));
const isWelcomeRoute = computed(() => route.meta.welcomeOnly);

const pageTitle = computed(() => route.meta.title || "gupt");

function navigateTo(targetPath) {
  if (route.path === targetPath) return;
  router.push(targetPath);
}
</script>

<template>
  <header class="app-navbar">
    <div class="app-navbar__inner">
      <div class="app-navbar__left">
        <button
          v-if="identity.isReady && !isHomeRoute"
          @click="navigateTo('/home')"
          class="nav-item nav-item--home"
          aria-label="Home"
          title="Home"
        >
          <span class="nav-item__mark">
            <House class="nav-item__icon" :stroke-width="1.8" aria-hidden="true" />
          </span>
          <span class="nav-item__label nav-item__label--home">Home</span>
        </button>

        <button
          v-else-if="!identity.isReady"
          @click="navigateTo('/welcome')"
          class="nav-item nav-item--switch"
          :class="{ 'nav-item--active': isWelcomeRoute }"
          aria-label="Account"
          title="Account"
          :aria-current="isWelcomeRoute ? 'page' : undefined"
        >
          <span class="nav-item__mark">
            <Shield
              class="nav-item__icon nav-item__icon--switch"
              :stroke-width="1.8"
              aria-hidden="true"
            />
          </span>
          <span class="nav-item__label">Account</span>
        </button>

        <span v-if="identity.isReady && !isHomeRoute" class="app-navbar__divider" aria-hidden="true" />

        <Transition name="page-title" mode="out-in">
          <span
            v-if="identity.isReady && !isHomeRoute"
            :key="pageTitle"
            class="app-navbar__page-title"
            aria-hidden="true"
          >
            {{ pageTitle }}
          </span>
        </Transition>

        <button
          v-if="identity.isReady && !isChatRoute"
          @click="navigateTo('/chat')"
          class="nav-item nav-item--chat"
          aria-label="Chat"
          title="Chat"
        >
          <span class="nav-item__mark">
            <MessageCircle class="nav-item__icon" :stroke-width="1.8" aria-hidden="true" />
          </span>
          <span class="nav-item__label">Chat</span>
        </button>
      </div>

      <RabtaNavStatus />

      <button
        @click="toggle"
        class="app-navbar__utility"
        :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
        :title="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
      >
        <Transition name="theme-icon" mode="out-in">
          <Sun
            v-if="isDark"
            key="sun"
            class="app-navbar__utility-icon app-navbar__utility-icon--sun"
            :stroke-width="1.8"
            aria-hidden="true"
          />
          <Moon
            v-else
            key="moon"
            class="app-navbar__utility-icon app-navbar__utility-icon--moon"
            :stroke-width="1.8"
            aria-hidden="true"
          />
        </Transition>
      </button>

      <RouterLink
        v-if="donateRevealed"
        to="/donate"
        class="app-navbar__utility app-navbar__utility--donate"
        aria-label="Donate"
        title="Donate"
      >
        <Heart
          class="app-navbar__utility-icon app-navbar__utility-icon--donate"
          :stroke-width="1.8"
          aria-hidden="true"
        />
      </RouterLink>
    </div>
  </header>
</template>

<style scoped>
/* ---------------------------------------------------------------
   Minimal bar — Ledger chrome: opaque, one hairline. Navigation
   lives on /home; here it's just the way back, where you are,
   and Chat. Utilities stay on the right.
   --------------------------------------------------------------- */

.app-navbar {
  position: sticky;
  top: 0;
  z-index: 30;
  width: 100%;
  flex-shrink: 0;
  background: var(--app-bg);
}

.app-navbar__inner {
  display: flex;
  align-items: center;
  gap: 2px;
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding-inline: var(--app-space-3);
  animation: ledger-fade var(--app-dur-slow) var(--app-ease-standard) both;
}

@media (min-width: 40rem) {
  .app-navbar__inner {
    padding-inline: var(--app-space-5);
  }
}

.app-navbar__left {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  margin-inline-end: var(--app-space-3);
}

.app-navbar__divider {
  width: 1px;
  height: 20px;
  margin-inline: var(--app-space-2);
  flex-shrink: 0;
  background: var(--app-border-strong);
}

.app-navbar__page-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.005em;
  color: var(--app-text);
}

.page-title-enter-active {
  transition:
    opacity var(--app-dur-base) var(--app-ease-standard),
    transform var(--app-dur-base) var(--app-ease-swift);
}

.page-title-leave-active {
  transition:
    opacity 120ms var(--app-ease-in),
    transform 120ms var(--app-ease-in);
}

.page-title-enter-from {
  opacity: 0;
  transform: translateY(3px);
}

.page-title-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}

.nav-item {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  min-width: var(--app-touch-h);
  height: 56px;
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--app-muted);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: -0.005em;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  animation: ledger-rise 420ms var(--app-ease-emphasized) backwards;
  animation-delay: 40ms;
  transition:
    color var(--app-dur-base) var(--app-ease-swift),
    background-color var(--app-dur-base) var(--app-ease-swift),
    padding var(--app-dur-base) var(--app-ease-swift);
}

/* The rule under the button for the page you're on (Account on /welcome). */

.nav-item::after {
  content: "";
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 0;
  height: 2px;
  border-radius: 1px;
  background-color: var(--app-text);
  transform: scaleX(0);
  transform-origin: center;
  transition: transform var(--app-dur-slow) var(--app-ease-emphasized);
}

.nav-item:hover {
  color: var(--app-text);
  background-color: var(--app-surface-soft);
}

.nav-item:focus-visible {
  padding: 0 12px;
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: -2px;
  border-radius: var(--app-radius-sm);
}

.nav-item--active {
  padding: 0 12px;
  color: var(--app-text);
  font-weight: 600;
}

.nav-item--active::after {
  transform: scaleX(1);
}

.nav-item--switch {
  color: var(--app-success);
}

.nav-item--switch::after {
  background-color: var(--app-success);
}

/* Home is the way back: its label is always out, not revealed on hover. */
.nav-item--home .nav-item__label--home {
  max-width: 120px;
  margin-left: 7px;
  opacity: 1;
}

.nav-item__mark {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
}

.nav-item__icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  transition:
    transform var(--app-dur-base) var(--app-ease-swift),
    filter var(--app-dur-base) var(--app-ease-swift);
}

.nav-item:hover .nav-item__icon,
.nav-item--active .nav-item__icon {
  transform: translateY(-1px) scale(1.04);
}

/* A whisper of the old gold, only while the pointer is on a neutral item. */

.nav-item:not(.nav-item--active, .nav-item--switch):hover .nav-item__icon {
  filter: drop-shadow(0 0 6px color-mix(in srgb, var(--app-warning) 45%, transparent));
}

.nav-item__icon--switch {
  fill: color-mix(in srgb, var(--app-success) 25%, transparent);
}

.nav-item__label {
  max-width: 0;
  margin-left: 0;
  overflow: hidden;
  opacity: 0;
  font-size: 12.5px;
  font-weight: inherit;
  line-height: 1;
  white-space: nowrap;
  transition:
    max-width var(--app-dur-base) var(--app-ease-swift),
    margin-left var(--app-dur-base) var(--app-ease-swift),
    opacity var(--app-dur-base) var(--app-ease-swift);
}

.nav-item--active .nav-item__label,
.nav-item:hover .nav-item__label,
.nav-item:focus-visible .nav-item__label {
  max-width: 120px;
  margin-left: 7px;
  opacity: 1;
}

.app-navbar__utility {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--app-touch-h);
  height: var(--app-touch-h);
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    background-color var(--app-dur-base) var(--app-ease-swift),
    color var(--app-dur-base) var(--app-ease-swift),
    transform var(--app-dur-fast) var(--app-ease-swift);
}

.app-navbar__utility:hover {
  background-color: var(--app-surface-soft);
  color: var(--app-text);
}

.app-navbar__utility:active {
  transform: scale(0.94);
}

.app-navbar__utility:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: -2px;
}

.app-navbar__utility--donate {
  color: var(--app-accent-heart);
}

.app-navbar__utility--donate:hover {
  background-color: color-mix(in srgb, var(--app-accent-heart) 12%, transparent);
  color: var(--app-accent-heart);
}

.app-navbar__utility-icon--donate {
  fill: color-mix(in srgb, var(--app-accent-heart) 30%, transparent);
}

.app-navbar__utility-icon {
  width: 18px;
  height: 18px;
  transition: transform 300ms var(--app-ease-swift);
}

.app-navbar__utility:hover .app-navbar__utility-icon--sun {
  transform: rotate(90deg);
}

.app-navbar__utility:hover .app-navbar__utility-icon--moon {
  transform: rotate(-12deg);
}

.app-navbar__utility:hover .app-navbar__utility-icon--donate {
  animation: donate-heart-beat 900ms var(--app-ease-spring) both;
}

@keyframes donate-heart-beat {
  0%,
  100% {
    transform: scale(1);
  }
  35% {
    transform: scale(1.18);
  }
  60% {
    transform: scale(0.96);
  }
}

@media (max-width: 40rem) {
  .nav-item {
    height: 56px;
    padding: 0;
    font-size: 12px;
  }

  .nav-item--active,
  .nav-item:focus-visible {
    padding: 0 10px;
  }

  .nav-item__label {
    font-size: 12px;
  }

  .app-navbar__inner {
    gap: 0;
    padding-inline: 0 var(--app-space-2);
  }
}

@media (prefers-reduced-motion: reduce) {
  .nav-item,
  .app-navbar__utility:hover .app-navbar__utility-icon--donate {
    animation: none;
  }

  .nav-item__label,
  .page-title-enter-active,
  .page-title-leave-active {
    transition: none;
  }
}
</style>
