import { fileURLToPath, URL } from "node:url";
import fs from "node:fs";
import path from "node:path";

const pkg = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf-8"));
const appVersion = process.env.APP_VERSION || pkg.version;
const buildTime = new Date().toISOString();

import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import vueDevTools from "vite-plugin-vue-devtools";
import { deriveBuildId, renderServiceWorker } from "./pwa-build.js";

// Vite's dev client needs `unsafe-eval` for hot-module replacement and
// `unsafe-inline` for its injected styles, so `npm run dev` would be blocked by
// the strict policy in index.html. Swap in a relaxed copy while serving; the
// built output keeps the strict one.
//
// The reloadable tail must track index.html exactly, or dev stops reproducing
// production: a dev-only policy that quietly permits more than the shipped one
// hides violations until after deploy. frame-src / worker-src / manifest-src
// are listed for the same reason as in index.html.
const devCspPlugin = {
  name: "dev-csp",
  apply: "serve",
  transformIndexHtml(html) {
    const relaxed = html.replace(
      /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")[^"]*(")/,
      "$1default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss: http: https:; img-src 'self' data: blob: http: https:; media-src 'self' blob: data: http: https:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'self'; worker-src 'self'; manifest-src 'self'$2",
    );
    return relaxed;
  },
};

// Writes the hand-rolled service worker (src/sw.js, no imports to bundle)
// into the output with a fresh build stamp. The stamp makes every deploy
// produce different sw.js bytes, which is what triggers the client update;
// see pwa-build.js.
const serviceWorkerPlugin = () => {
  let outDir = null;
  return {
    name: "gupt-service-worker",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const swSource = fs.readFileSync(new URL("./src/sw.js", import.meta.url), "utf-8");
      const buildId = deriveBuildId({ swSource, version: appVersion, buildTime });
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, "sw.js"), renderServiceWorker(swSource, buildId));
    },
  };
};

export default defineConfig({
  base: "/",
  define: {
    __APP_BUILD_TIME__: JSON.stringify(buildTime),
    // Build-time only: feeds the writer stamp in src/lib/writerVersion.js.
    // Never displayed in the UI (Settings shows the build date).
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  plugins: [vue(), vueDevTools(), devCspPlugin, serviceWorkerPlugin()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    allowedHosts: ["nuc", ".trycloudflare.com"],
    watch: {
      ignored: ["**/build/**", "**/build-dir/**", "**/bundle/**", "**/dist/**", "**/dev-dist/**"],
    },
  },
  esbuild: {
    // Drop only noisy debug logs. Keep console.warn / console.error so that
    // SW cache issues and runtime errors remain visible in production DevTools.
    pure: ["console.log", "console.debug"],
    drop: ["debugger"],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "vue-core",
              test: /node_modules[\\/](?:vue|vue-router|pinia)(?:[\\/]|$)/,
            },
            {
              name: "crypto",
              test: /node_modules[\\/]@noble[\\/](?:ciphers|hashes|curves)(?:[\\/]|$)/,
            },
          ],
        },
      },
    },
  },
});
