<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import {
  Bell,
  Bookmark,
  Bot,
  ChevronRight,
  Container,
  MessageCircle,
} from "@/icons";

// Full-bleed integrations showcase for Home: two counter-scrolling
// marquee rows (integration cards, then principle pills) bleeding off
// both viewport edges under an edge-fade mask. Each row repeats its
// set until the set is wider than the window, then loops by exactly
// one set width at a constant px/s speed, so the seam never shows at
// any viewport. Hover or keyboard focus pauses the rows so cards stay
// clickable; under reduced motion the rows stop and the window
// scrolls horizontally instead. Duplicate sets are aria-hidden and
// their links are removed from the tab order.
const integrations = [
  {
    name: "gupt-mark",
    tagline: "Browser bookmarklet",
    description:
      "Save the page you're on straight from your browser's bookmarks bar. Works signed out too — queued links are encrypted on your next visit.",
    to: "/integrations/gupt-mark",
    icon: Bookmark,
    accent: "var(--app-warning)",
    cta: "Install",
  },
  {
    name: "Ntfy",
    tagline: "Offline notifications",
    description:
      "Free, open-source push pings. When a contact taps PING while you're away, ntfy wakes you up — no message content ever leaves the encrypted chat.",
    to: "/integrations/ntfy",
    icon: Bell,
    accent: "var(--app-primary)",
    cta: "Set up",
  },
  {
    name: "DM notifier",
    tagline: "For AI agents",
    description:
      "Hand your agent a prompt and it builds a notifier that sends you an encrypted DM — task finished, build failed, server down, anything.",
    to: "/integrations/dm-notifier",
    icon: MessageCircle,
    accent: "var(--app-warning)",
    cta: "Get prompt",
  },
  {
    name: "Build your own bot",
    tagline: "Bot template",
    description:
      "Start from working bots — media downloads, prices, music, torrents — that already work with gupt. Copy it, point your helper program at it, and add your own commands.",
    to: "/integrations/bots",
    icon: Bot,
    accent: "var(--app-primary)",
    cta: "View template",
  },
  {
    name: "Local backup node",
    tagline: "Backup server",
    description:
      "This browser already keeps a full copy of your account. Run your own backup server, outside this browser — the command is made for your account.",
    to: "/integrations/backup-node",
    icon: Container,
    accent: "var(--app-success)",
    cta: "Run a node",
  },
];

const principles = [
  "No central server",
  "Nothing sees message contents",
  "Runs on your machine",
  "Works signed out",
  "Self-hosted relays",
  "Open protocol",
];

const CARD_SPEED = 55; // px per second
const PILL_SPEED = 38;

const cardsWindow = ref(null);
const pillsWindow = ref(null);
const cardsTrack = ref(null);
const pillsTrack = ref(null);
const cardRepeats = ref(3);
const pillRepeats = ref(3);
const cardSetWidth = ref(0);
const pillSetWidth = ref(0);

const cardDuration = computed(() =>
  cardSetWidth.value ? `${Math.max(10, cardSetWidth.value / CARD_SPEED)}s` : "48s",
);
const pillDuration = computed(() =>
  pillSetWidth.value ? `${Math.max(10, pillSetWidth.value / PILL_SPEED)}s` : "48s",
);

function repeatsFor(windowWidth, setWidth, max) {
  if (!windowWidth || !setWidth) return 3;
  return Math.min(max, Math.max(2, Math.ceil((windowWidth + setWidth) / setWidth)));
}

function measure() {
  // Set width comes from the track's first set; every set is identical.
  const cardSet = cardsTrack.value?.firstElementChild?.offsetWidth || 0;
  const pillSet = pillsTrack.value?.firstElementChild?.offsetWidth || 0;
  if (cardSet) {
    cardSetWidth.value = cardSet;
    cardRepeats.value = repeatsFor(
      cardsWindow.value?.clientWidth || 0,
      cardSet,
      6,
    );
  }
  if (pillSet) {
    pillSetWidth.value = pillSet;
    pillRepeats.value = repeatsFor(
      pillsWindow.value?.clientWidth || 0,
      pillSet,
      8,
    );
  }
}

let observer = null;

onMounted(() => {
  measure();
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(measure);
    for (const el of [
      cardsWindow.value,
      pillsWindow.value,
      cardsTrack.value,
      pillsTrack.value,
    ]) {
      if (el) observer.observe(el);
    }
  }
});

onBeforeUnmount(() => {
  observer?.disconnect();
});
</script>

<template>
  <section class="integrations-band" aria-label="Integrations">
    <div class="integrations-band__inner">
      <p class="integrations-band__eyebrow">Integrations</p>
      <h2 class="integrations-band__title">Connect gupt to other tools</h2>
      <p class="integrations-band__lede">
        Everything gupt can talk to. Gupt has no central server, so integrations
        are things you run or subscribe to yourself — nothing here sees your
        message contents.
      </p>
    </div>

    <div class="integrations-band__window" ref="cardsWindow">
      <div
        ref="cardsTrack"
        class="integrations-band__track"
        :style="{
          '--set-width': `${cardSetWidth}px`,
          animationDuration: cardDuration,
        }"
      >
        <div
          v-for="copy in cardRepeats"
          :key="copy"
          class="integrations-band__set"
          :aria-hidden="copy > 1 || undefined"
        >
          <RouterLink
            v-for="integration in integrations"
            :key="integration.name"
            :to="integration.to"
            :tabindex="copy > 1 ? -1 : undefined"
            class="integration-card"
            :style="{ '--accent': integration.accent }"
          >
            <span class="integration-card__mark" aria-hidden="true">
              <component
                :is="integration.icon"
                class="integration-card__mark-icon"
                :stroke-width="1.8"
              />
            </span>
            <span class="integration-card__tagline">{{
              integration.tagline
            }}</span>
            <span class="integration-card__name">{{ integration.name }}</span>
            <span class="integration-card__description">{{
              integration.description
            }}</span>
            <span class="integration-card__cta">
              {{ integration.cta }}
              <ChevronRight
                class="integration-card__chevron"
                :stroke-width="2"
                aria-hidden="true"
              />
            </span>
          </RouterLink>
        </div>
      </div>
    </div>

    <div class="integrations-band__window" ref="pillsWindow">
      <div
        ref="pillsTrack"
        class="integrations-band__track integrations-band__track--reverse"
        aria-hidden="true"
        :style="{
          '--set-width': `${pillSetWidth}px`,
          animationDuration: pillDuration,
        }"
      >
        <div
          v-for="copy in pillRepeats"
          :key="copy"
          class="integrations-band__set integrations-band__set--pills"
        >
          <span
            v-for="principle in principles"
            :key="principle"
            class="integration-pill"
            >{{ principle }}</span
          >
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* Full-bleed band: slightly raised surface between hairlines, head in
   the content column, tracks bleeding edge to edge under a fade mask. */
.integrations-band {
  background: color-mix(in oklab, var(--app-text) 4%, var(--app-bg));
  border-block: 1px solid var(--app-border-strong);
  padding-block: var(--app-space-6);
}

.integrations-band__inner {
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding-inline: var(--app-space-4);
}

.integrations-band__eyebrow {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}

.integrations-band__eyebrow::before {
  content: "";
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  background: var(--app-primary);
}

.integrations-band__title {
  margin: var(--app-space-3) 0 0;
  font-size: clamp(1.5rem, 3vw, 2rem);
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: -0.02em;
  color: var(--app-text);
}

.integrations-band__lede {
  max-width: 60ch;
  margin: var(--app-space-3) 0 0;
  font-size: var(--app-text-body);
  line-height: 1.65;
  color: var(--app-muted);
}

/* Marquee window: overflow hidden, edges faded by mask, partial cards
   peek at both sides. Tracks loop by one measured set width. */
.integrations-band__window {
  margin-top: var(--app-space-5);
  overflow: hidden;
  mask-image: linear-gradient(
    to right,
    transparent 0%,
    black 7%,
    black 93%,
    transparent 100%
  );
  -webkit-mask-image: linear-gradient(
    to right,
    transparent 0%,
    black 7%,
    black 93%,
    transparent 100%
  );
}

.integrations-band__track {
  display: flex;
  width: max-content;
  will-change: transform;
  animation: integrations-marquee linear infinite;
}

.integrations-band__track--reverse {
  animation-direction: reverse;
}

.integrations-band__track:hover,
.integrations-band__window:focus-within .integrations-band__track {
  animation-play-state: paused;
}

.integrations-band__set {
  display: flex;
  gap: var(--app-space-3);
  padding-right: var(--app-space-3);
  flex-shrink: 0;
}

.integrations-band__set--pills {
  align-items: center;
}

@keyframes integrations-marquee {
  to {
    transform: translateX(calc(-1 * var(--set-width, 0px)));
  }
}

/* Integration cards: flat ledger boxes, accent tag, clamped desc. */
.integration-card {
  display: flex;
  flex-direction: column;
  width: 248px;
  flex-shrink: 0;
  padding: var(--app-space-4);
  border: 1px solid var(--app-border);
  border-radius: 0;
  background: var(--app-surface);
  color: var(--app-text);
  text-decoration: none;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-swift);
}

.integration-card__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: flex-start;
  width: 30px;
  height: 30px;
  margin-bottom: var(--app-space-3);
  border-radius: var(--app-radius-sm);
  background: color-mix(in oklab, var(--accent) 12%, var(--app-surface));
  color: var(--accent);
}

.integration-card__mark-icon {
  width: 14px;
  height: 14px;
}

.integration-card__tagline {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.integration-card__name {
  margin-top: 4px;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.015em;
}

.integration-card__description {
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--app-muted);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.integration-card__cta {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: auto;
  padding-top: var(--app-space-3);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.integration-card__chevron {
  width: 11px;
  height: 11px;
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}

.integration-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.integration-pill {
  flex-shrink: 0;
  padding: 7px 12px;
  border: 1px solid var(--app-border-strong);
  border-radius: 0;
  background: var(--app-surface);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--app-muted);
}

@media (min-width: 40rem) {
  .integrations-band__inner {
    padding-inline: var(--app-space-6);
  }
}

@media (max-width: 30rem) {
  .integration-card {
    width: 204px;
  }
}

@media (hover: hover) {
  .integration-card:hover {
    border-color: var(--app-border-strong);
    background: var(--app-surface-raised);
    transform: translateY(-3px);
  }

  .integration-card:hover .integration-card__name {
    color: var(--accent);
  }

  .integration-card:hover .integration-card__cta {
    color: var(--app-text);
  }

  .integration-card:hover .integration-card__chevron {
    transform: translateX(2px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .integrations-band__track {
    animation: none;
  }

  .integrations-band__window {
    overflow-x: auto;
    mask-image: none;
    -webkit-mask-image: none;
  }

  .integration-card,
  .integration-card__chevron,
  .integration-card__cta {
    transition: none;
  }
}
</style>
