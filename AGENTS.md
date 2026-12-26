# AGENTS.md

## Design Language
1. **Custom CSS.** Hand-write scoped styles; no Tailwind, utilities or `@layer`; tokens for both themes.
2. **Custom SVG.** Hand-draw every mark; no stock art, logo packages, CDN or hotlinks.
3. **Lots of animation.** Fade screens in, animate hover and touch, respect `prefers-reduced-motion`.

## Rules 
1. **Never rename a storage key.** Keep keys stable; version payloads with `v` and `w`.
2. **Use the live Rabta API.** Fetch https://raw.githubusercontent.com/besoeasy/rabta/main/api.md before any Rabta work and follow it; never assume endpoints or payloads.
3. **IndexedDB is disposable.** Relays hold the truth: no migrations, `DB_VERSION` or upgrade code (the key vault's own version aside).
