import { createApp } from "vue";
import { createPinia } from "pinia";

import "./index.css";
import App from "./App.vue";
import router from "./router";
import { initRelays } from "./lib/api.js";
import { purgeExpiredCache, startCacheMaintenance } from "./lib/idb.js";
import { setupCacheBroadcast } from "./stores/messenger.js";
import { purgeAllAppStateForUpdate } from "./lib/appReset.js";
import { logStartup } from "./lib/startupMetrics.js";
import { useThemeStore } from "./stores/theme.js";
import { useSettingsStore } from "./stores/settings.js";
import { runtime } from "./lib/runtime.js";

let pwaUpdateInFlight = false;

async function handleSwUpdate() {
  if (pwaUpdateInFlight) return;
  pwaUpdateInFlight = true;
  await purgeAllAppStateForUpdate();
  window.location.reload();
}

if (
  runtime.isWeb &&
  import.meta.env.PROD &&
  typeof navigator !== "undefined" &&
  "serviceWorker" in navigator
) {
  // A fresh install is claimed by its first worker without a controller
  // before it; that takeover must not trigger the update purge.
  let hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    void handleSwUpdate();
  });

  navigator.serviceWorker
    .register("/sw.js", { scope: "/" })
    .then((registration) => {
      const checkForUpdate = () => void registration.update().catch(() => {});
      setInterval(checkForUpdate, 60 * 60 * 1000);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") checkForUpdate();
      });
    })
    .catch(() => {});
}

logStartup("boot:start", { path: window.location.pathname });

logStartup("theme:ready");

startCacheMaintenance();
setupCacheBroadcast();
logStartup("cache-maintenance:started");
const app = createApp(App);

app.use(createPinia());
app.use(router);

useThemeStore();
// Instantiate settings too: its watchers persist theme/sound changes made
// outside the settings panel (e.g. the home header toggle) to the synced
// prefs stream. Instantiation alone performs no writes.
useSettingsStore();
app.mount("#app");
logStartup("vue:mounted");

logStartup("cache-purge:start");
void purgeExpiredCache()
  .then(() => {
    logStartup("cache-purge:done");
  })
  .catch(() => {});

logStartup("relays:init:start");
void initRelays()
  .then(() => {
    logStartup("relays:init:done");
  })
  .catch(() => {});
