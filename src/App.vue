<script setup>
import { computed, onUnmounted, ref, watch } from "vue";
import { RouterView, useRoute, useRouter } from "vue-router";
import { CloudOff } from "@/icons";
import AppNavbar from "@/components/AppNavbar.vue";
import AppConfirmDialog from "@/components/AppConfirmDialog.vue";
import AppRouteSkeleton from "@/components/AppRouteSkeleton.vue";
import AppErrorBoundary from "@/components/AppErrorBoundary.vue";
import AppIncomingCallBanner from "@/components/AppIncomingCallBanner.vue";
import AppCallPiP from "@/components/AppCallPiP.vue";
import CommandPalette from "@/components/CommandPalette.vue";
import { useCommandPalette } from "@/composables/useCommandPalette";

import { callPathForPubkey } from "@/composables/useCallNavigation";

import { shortId } from "@/lib/crypto";
import { onEngineSummary } from "@/lib/engine/bridge";
import { VAULT_TTL_MS } from "@/lib/keyVault";
import { logStartupOnce } from "@/lib/startupMetrics";
import { reconcileFromCache, startAppSync, setCallSignalHandler } from "@/lib/sync";
import { useReplicationStore } from "@/stores/replication";
import { useRabtaSyncStore } from "@/stores/rabtaSync";
import { useIdentityStore } from "@/stores/identity";
import { useContactsStore } from "@/stores/contacts";
import { useCallStore } from "@/stores/calls";
import { warmUpAudio } from "@/lib/notifications";
import { routeTransitionName, routeTransitionMode } from "@/composables/useRouteTransition";
import { pendingLeave, resolvePendingLeave } from "@/composables/useDirtyGuard";

const identity = useIdentityStore();
const callStore = useCallStore();
const contactsStore = useContactsStore();
const replicationStore = useReplicationStore();
const rabtaSyncStore = useRabtaSyncStore();
const commandPalette = useCommandPalette();

// Mount the independent Rabta server sync worker to root
rabtaSyncStore.initWorker();

let stopProfileSummaryListener = null;

onUnmounted(() => {
  stopProfileSummaryListener?.();
  stopProfileSummaryListener = null;
  replicationStore.stopWorker();
  rabtaSyncStore.stopWorker();
});
const route = useRoute();
const router = useRouter();

const scrollContainer = ref(null);

// Wait a beat before swapping the current view for the skeleton, so a route
// whose chunk is already cached lands directly instead of flashing shimmer.
const ROUTE_SKELETON_DELAY_MS = 120;

/**
 * Each routed view arrives at its own top, and keyboard focus follows the
 * route so a view change is announced and the next Tab starts inside the new
 * page instead of at the old scroll offset. Scroll resets before the enter
 * transition and focus waits for the new element to be mounted.
 */
function onRouteViewEnter(el) {
  if (scrollContainer.value) scrollContainer.value.scrollTop = 0;

  const view =
    el && typeof el.querySelector === "function" ? el : scrollContainer.value?.firstElementChild;
  if (!view || typeof view.querySelector !== "function") return;
  const target =
    view.matches?.("h1") ? view : view.querySelector("h1") || view;
  if (!target || typeof target.focus !== "function") return;

  target.setAttribute("data-route-focus", "");
  target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
  target.addEventListener(
    "blur",
    () => {
      target.removeAttribute("data-route-focus");
      target.removeAttribute("tabindex");
    },
    { once: true },
  );
}

// Browser connectivity is the one outage the app can name for sure; relay
// reachability has its own pill in the navbar. Start from the current hint,
// then follow the online/offline events.
const isOffline = ref(typeof navigator !== "undefined" && navigator.onLine === false);
const onOffline = () => {
  isOffline.value = true;
};
const onOnline = () => {
  isOffline.value = false;
};
window.addEventListener("offline", onOffline);
window.addEventListener("online", onOnline);

const isChatViewRoute = computed(() => route.path.startsWith("/chat"));
const isCallRoute = computed(() => route.path.startsWith("/call/"));
const isFullHeightRoute = computed(() => isCallRoute.value || isChatViewRoute.value);
const canUseCommandPalette = computed(
  () => Boolean(identity.pubkeyHex) && !isCallRoute.value && route.path !== "/welcome",
);

function onGlobalCommandKey(event) {
  if (!canUseCommandPalette.value) return;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    commandPalette.toggle();
  }
}
window.addEventListener("keydown", onGlobalCommandKey);

const showNavbar = computed(() => {
  if (isCallRoute.value) return false;
  // /home is the root; /welcome is the signed-out onboarding screen, where a
  // back control would only bounce through the auth guard.
  return route.path !== "/home" && route.path !== "/welcome";
});

const showCallPiP = computed(() => {
  const active = ["requesting-media", "outgoing", "connecting", "connected"];
  return active.includes(callStore.callState) && !isCallRoute.value;
});

const showIncomingBanner = computed(() => callStore.callState === "incoming" && !isCallRoute.value);

watch(
  () => callStore.callState,
  (state) => {
    if (state !== "incoming" || !callStore.activePeerPubkey) return;
    const target = callPathForPubkey(callStore.activePeerPubkey);
    if (route.path !== target) {
      void router.push(target);
    }
  },
);

let vaultWatchdog = 0;
let hiddenAt = 0;

identity.init().then(() => {
  logStartupOnce("identity-ready", "identity:ready", { pubkey: shortId(identity.pubkeyHex) });
  logStartupOnce("sync-started", "sync:started");
  setCallSignalHandler((row) => callStore.handleSignalRow(row));
  void startAppSync(identity);
  void identity.loadProfile();
  stopProfileSummaryListener?.();
  stopProfileSummaryListener = onEngineSummary((s) => {
    if (s?.pulledEvents > 0 && identity.pubkeyHex) {
      void identity.loadProfile({ skipSync: true });
    }
  });
  void contactsStore.ensureLoaded(identity);
  replicationStore.startWorker(identity);
  armVaultWatchdog();

  document.addEventListener("visibilitychange", onVisibilityChange);
  // Any interaction counts as "using the app", which is what the window
  // measures. keyVault throttles the actual write, so this stays cheap.
  document.addEventListener("pointerdown", onVaultActivity, { passive: true });
  document.addEventListener("keydown", onVaultActivity, { passive: true });
  document.addEventListener("wheel", onVaultActivity, { passive: true });
});

function onVaultActivity() {
  void identity.touchVault();
}

function onVisibilityChange() {
  if (document.hidden) {
    hiddenAt = Date.now();
    // Backgrounding counts as activity; browsing then hiding must not look
    // like the window running out.
    void identity.touchVault();
    return;
  }

  // A tab left open for days is not an opened account: re-check the vault
  // window on the way back in, and fall back to /welcome if it lapsed.
  void identity.validateVault().then((stillValid) => {
    if (!stillValid) lockToWelcome();
  });

  if (Date.now() - hiddenAt > 10_000) {
    void reconcileFromCache(identity);
  }
}

function stopVaultWatchdog() {
  if (!vaultWatchdog) return;
  clearInterval(vaultWatchdog);
  vaultWatchdog = 0;
}

function lockToWelcome() {
  stopVaultWatchdog();
  void router.replace({ path: "/welcome", query: { next: route.fullPath } });
}

/**
 * A tab left visible must still lose its account when the window runs out, so
 * check four times per window (30 s – 5 min). The check never writes
 * `lastSeenAt`; only real activity does, or it would keep itself alive.
 */
function armVaultWatchdog() {
  stopVaultWatchdog();
  if (!identity.remembersDevice) return;
  const ttl = identity.vaultTtlMs || VAULT_TTL_MS;
  const every = Math.min(5 * 60 * 1000, Math.max(30 * 1000, ttl / 4));
  vaultWatchdog = setInterval(() => {
    void identity.validateVault({ touch: false }).then((stillValid) => {
      if (!stillValid) lockToWelcome();
    });
  }, every);
}

onUnmounted(() => {
  stopVaultWatchdog();
  window.removeEventListener("offline", onOffline);
  window.removeEventListener("online", onOnline);
  window.removeEventListener("keydown", onGlobalCommandKey);
  document.removeEventListener("visibilitychange", onVisibilityChange);
  document.removeEventListener("pointerdown", onVaultActivity);
  document.removeEventListener("keydown", onVaultActivity);
  document.removeEventListener("wheel", onVaultActivity);
});

watch(
  () => identity.pubkeyHex,
  (pk, prev) => {
    if (!pk || pk === prev) return;
    void startAppSync(identity);
    void contactsStore.ensureLoaded(identity, { force: true });
    armVaultWatchdog();
  },
);

// A login inside this page flips this after the vault is written; arming on the
// pubkey alone would run before the vault exists and leave no watchdog.
watch(
  () => identity.remembersDevice,
  (remembers) => {
    if (remembers) armVaultWatchdog();
    else stopVaultWatchdog();
  },
);
</script>

<template>
  <div
    class="app-shell"
    :class="isFullHeightRoute ? 'app-shell--full' : 'app-shell--flow'"
    @click.once="warmUpAudio"
    @keydown.once="warmUpAudio"
  >
    <AppNavbar v-if="showNavbar" />
    <Transition name="app-offline">
      <div v-if="isOffline" class="app-offline" role="status" aria-live="polite">
        <CloudOff class="app-offline__icon" :stroke-width="1.8" aria-hidden="true" />
        <span>You're offline</span>
      </div>
    </Transition>
    <AppIncomingCallBanner v-if="showIncomingBanner" :below-nav="showNavbar" />
    <AppCallPiP v-if="showCallPiP" />

    <div class="app-shell__body">
      <main ref="scrollContainer" class="app-shell__main">
        <RouterView v-slot="{ Component, route: currentRoute }">
          <AppErrorBoundary>
            <Suspense :timeout="ROUTE_SKELETON_DELAY_MS">
              <Transition :name="routeTransitionName" :mode="routeTransitionMode">
                <component
                  :is="Component"
                  :key="currentRoute.fullPath"
                  class="app-shell__view"
                  @before-enter="onRouteViewEnter"
                />
              </Transition>
              <template #fallback>
                <AppRouteSkeleton
                  :key="`skeleton-${currentRoute.fullPath}`"
                  :kind="currentRoute.meta.skeleton || 'list'"
                />
              </template>
            </Suspense>
          </AppErrorBoundary>
        </RouterView>
      </main>
    </div>

    <AppConfirmDialog
      :open="Boolean(pendingLeave)"
      :message="pendingLeave?.message || ''"
      title="Discard changes?"
      confirm-label="Discard"
      tone="danger"
      @confirm="resolvePendingLeave(true)"
      @cancel="resolvePendingLeave(false)"
    />

    <CommandPalette v-if="canUseCommandPalette" />
  </div>
</template>

<style scoped>
/* Ledger pass: the shell is one flat column, routes own their own chrome. */

.app-shell {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  width: 100%;
  /* The shell paints the notch and status-bar areas with its own background,
     so no page content has to live there. Fixed overlays sit inside the
     routed view and carry their own insets. */
  padding-top: env(safe-area-inset-top, 0px);
  padding-inline: env(safe-area-inset-left, 0px) env(safe-area-inset-right, 0px);
  background: var(--app-bg);
  color: var(--app-text);
}

.app-shell--full {
  height: 100dvh;
  overflow: hidden;
}

/* Flow routes scroll inside the main column, so the shell owns the viewport
   height and the column below it does the scrolling. A `min-height` here
   would let the page outgrow the column and gain a phantom scrollbar. */
.app-shell--flow {
  height: 100dvh;
  overflow: hidden;
}

.app-shell__body {
  display: flex;
  flex: 1;
  width: 100%;
  min-height: 0;
}

.app-shell__main {
  position: relative;
  isolation: isolate;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.app-shell--full .app-shell__main {
  height: 100%;
  overflow: hidden;
}

.app-shell--flow .app-shell__main {
  overflow-y: auto;
}

/* A flow view fills the column when its content is short and grows past it
   when it is not. A fixed `height` would pin the box to one screen and push
   each page's bottom padding out of reach on long pages. */
.app-shell__view {
  position: relative;
  isolation: isolate;
  height: auto;
  min-height: 100%;
  will-change: transform;
}

.app-shell--full .app-shell__view {
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

@media (prefers-reduced-motion: reduce) {
  .app-shell__view {
    will-change: auto;
  }
}

/* Focus lands on a heading for screen readers; the ring is for controls. */
.app-shell :deep([data-route-focus]:focus) {
  outline: none;
}

/* Connectivity strip: in flow under the navbar, so nothing is covered. */
.app-offline {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: var(--app-space-2);
  padding: 6px var(--app-space-4);
  border-bottom: 1px solid color-mix(in oklab, var(--app-warning) 30%, transparent);
  background: var(--app-warning-soft);
  color: var(--app-warning);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
}

.app-offline__icon {
  width: 12px;
  height: 12px;
}

.app-offline-enter-active,
.app-offline-leave-active {
  transition:
    opacity var(--app-dur-base) var(--app-ease-standard),
    transform var(--app-dur-base) var(--app-ease-standard);
}

.app-offline-enter-from,
.app-offline-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (prefers-reduced-motion: reduce) {
  .app-offline-enter-active,
  .app-offline-leave-active {
    transition: none;
  }
}
</style>
