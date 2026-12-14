# Screenshots

The PNGs in this folder are the ones embedded in the top-level `README.md`.
They are **not** mockups: each one is a real browser screenshot of the
actual Vue components (`ChatMessageBubble`, `FeedPostCard`,
`PasswordDetailRead`, `RelayCard`, `CallControls`, …) mounted with dummy
props, using the app's own CSS tokens and dark theme.

No real account, message, key or credential appears in them. Names,
pubkeys, relay hosts (`*.example.com`) and the TOTP code are invented
deterministically in the harness, and every panel is labelled
"GUPT · dummy data".

## Files

| File           | Scene (`?scene=`) | What it shows                                             |
| -------------- | ----------------- | --------------------------------------------------------- |
| `chat.png`     | `chat`            | Conversation list + thread: reply, reactions, read ticks, call line |
| `feed.png`     | `feed`            | Two feed posts with reactions, comments and an expiry badge |
| `vault.png`    | `vault`           | Password entry with live-looking TOTP + an encrypted note |
| `relays.png`   | `relays`          | Relay cards: good / degraded (read-only) / offline        |
| `call.png`     | `call`            | Active-call controls and the incoming-call actions        |
| `identity.png` | `identity`        | Generated avatars, public-key card and PIN strength meter |

## Regenerate

1. Start the dev server: `npm run dev`
2. Open a scene, e.g.
   `http://127.0.0.1:5173/docs/screenshots/index.html?scene=chat&static=1`
   (`static=1` freezes entrance animations; add `theme=light` for the
   light token set.)
3. Viewport: 1440 px wide, dark colour scheme, reduced motion on.
4. Screenshot the element matching `[data-shot]` (the framed panel)
   and save it over the PNG in this folder.

The harness itself lives in:

- `docs/screenshots/index.html` — dev-only entry page (never built)
- `src/showcase/main.js` — mounts Pinia + a stub router
- `src/showcase/Showcase.vue` — scenes and all dummy data

To change what a screenshot shows, edit the dummy props in
`Showcase.vue` and re-capture that scene — don't edit the PNGs directly.

## Social banner (`public/social-banner.png`, 1200×630)

The Open Graph / Twitter image (`og:image` in `index.html`) is built from
`chat.png`: left-hand brand copy plus the chat thread cropped to
`chat-banner-crop.png` (`chat.png` cropped at 395,165..1105,884).

- `banner.html` (this folder) is the generation source for the PNG —
  serve the repo root (`python3 -m http.server 5199`), open
  `/docs/screenshots/banner.html` at a 1200×630 viewport and screenshot
  the `.stage` element over `public/social-banner.png`.
- `public/social-banner.svg` is the same layout in SVG source form, with
  the crop embedded as a data URI, so the design stays editable without
  the HTML step. (Some SVG rasterisers mishandle `letter-spacing`;
  browsers render it correctly, and `og:image` uses the PNG.)
