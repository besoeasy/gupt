# AGENTS.md

1. **Custom CSS.** Hand-write scoped styles; no Tailwind, utilities or `@layer`; tokens for both themes.
2. **Custom SVG.** Hand-draw every mark; no stock art, logo packages, CDN or hotlinks.
3. **Lots of animation.** Fade screens in, animate hover and touch, respect `prefers-reduced-motion`.
4. **IndexedDB is disposable.** Relays hold the truth; no migrations, `DB_VERSION` or upgrade code.
5. **Honour the support window.** Read `src/config/compat.js`; date every shim, delete at expiry.
6. **Delete expired migrations first.** Run `grep -rn "COMPAT: remove after" src` before every release.
7. **Never rename a storage key.** Keep keys stable; version payloads with `v` and `w`.
8. **Use the live Rabta API.** Fetch https://raw.githubusercontent.com/besoeasy/rabta/main/api.md before any Rabta work and follow it; never assume endpoints or payloads.
9. **Rabta client only.** This app has client access to configured relays, nothing more: no relay admin, deploy config or node keys. `/api/v1/sync` and `SYNC` peers are operator-only; if a feature needs operator access, say so instead of assuming it.
