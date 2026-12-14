import { createApp } from "vue";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";

import "../index.css";
import Showcase from "./Showcase.vue";

// Dev-only harness for the README screenshots in docs/screenshots/.
// It mounts the real components with dummy props — nothing here is
// shipped in the production build (vite only bundles index.html).
const stub = { template: "<div />" };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: "/", component: stub },
    { path: "/profile/:pubkey", component: stub },
  ],
});

const app = createApp(Showcase);
app.use(createPinia());
app.use(router);

// ?static=1 freezes entrance animations so a headless screenshot is
// deterministic; ?theme=light flips the token set.
const params = new URLSearchParams(window.location.search);
if (params.get("static") === "1") document.documentElement.dataset.shotStatic = "";
if (params.get("theme") === "light") document.documentElement.dataset.theme = "light";

app.mount("#app");
