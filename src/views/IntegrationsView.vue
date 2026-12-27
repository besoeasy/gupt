<script setup>
import { RouterLink } from "vue-router";
import { ChevronRight } from "@/icons";

import PageHeader from "@/components/PageHeader.vue";

// Every integration gets its own page; this index is the ledger that links to
// them. Add new ones here and give them a route + view under /integrations/*.
const integrations = [
  {
    id: "gupt-mark",
    name: "gupt-mark",
    tagline: "Browser bookmarklet",
    description:
      "Save the page you're on straight from your browser's bookmarks bar. Works signed out too — queued links are encrypted on your next visit.",
    to: "/integrations/gupt-mark",
    accent: "var(--app-warning)",
    meta: ["Works signed out", "One-click"],
    cta: "Install",
  },
  {
    id: "bookmark-import",
    name: "Bookmark import",
    tagline: "Chrome HTML export",
    description:
      "Import bookmarks from a Chrome-exported bookmarks.html file. Links are parsed locally and saved into your encrypted bookmark stream.",
    to: "/integrations/bookmark-import",
    accent: "var(--app-warning)",
    meta: ["Local parsing", "Deduplicated"],
    cta: "Import",
  },
  {
    id: "dm-notifier",
    name: "DM notifier",
    tagline: "For AI agents",
    description:
      "Hand your agent a prompt and it builds a notifier that sends you an encrypted DM — task finished, build failed, server down, anything.",
    to: "/integrations/dm-notifier",
    accent: "var(--app-primary)",
    meta: ["Your key prefilled"],
    cta: "Get prompt",
  },
  {
    id: "bots",
    name: "Build your own bot",
    tagline: "Bot template",
    description:
      "Start from working bots — media downloads, prices, music, torrents — that already work with gupt. Copy it, point your helper program at it, and add your own commands.",
    to: "/integrations/bots",
    accent: "var(--app-primary)",
    meta: ["Open source"],
    cta: "View template",
  },
];
</script>

<template>
  <main class="integrations-view">
    <div class="integrations-view__main">
      <PageHeader eyebrow="Integrations" title="Connect gupt to other tools">
        <p class="integrations-view__lede">
          Everything gupt can talk to. Gupt has no central server, so integrations are things you
          run or subscribe to yourself — nothing here sees your message contents.
        </p>
      </PageHeader>

      <section class="integrations-section">
        <h2 class="integrations-section__label">All integrations</h2>
        <ul class="integrations-ledger">
          <li v-for="(integration, index) in integrations" :key="integration.id">
            <RouterLink
              :to="integration.to"
              :style="{
                '--accent': integration.accent,
                '--app-item-delay': `${80 + index * 40}ms`,
              }"
              class="integration-row"
            >
              <span class="integration-row__num" aria-hidden="true">
                {{ String(index + 1).padStart(2, "0") }}
              </span>

              <div class="integration-row__body">
                <div class="integration-row__titleline">
                  <h3 class="integration-row__name">{{ integration.name }}</h3>
                  <span class="integration-row__tagline">{{ integration.tagline }}</span>
                </div>
                <p class="integration-row__description">{{ integration.description }}</p>
                <div v-if="integration.meta?.length" class="integration-row__meta">
                  <span v-for="m in integration.meta" :key="m">{{ m }}</span>
                </div>
              </div>

              <span class="integration-row__cta">
                <span class="integration-row__cta-text">{{ integration.cta }}</span>
                <ChevronRight
                  class="integration-row__chevron"
                  :stroke-width="2"
                  aria-hidden="true"
                />
              </span>
            </RouterLink>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>

<style scoped>
/* Ledger pass: integrations are numbered rows in a single ledger. */

.integrations-view {
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.integrations-view__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  /* Tighter top than other pages: the 40px navbar already separates
     this content from the viewport edge. */
  padding: var(--app-space-4) var(--app-gutter) var(--app-space-6);
}

/* PageHeader's shared bottom padding (space-6) stacks on the flex
   gap above; pull it in on this page only. */
.integrations-view__main :deep(.page-header__header) {
  padding-bottom: var(--app-space-4);
}

.integrations-view__lede {
  max-width: 60ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.65;
  color: var(--app-muted);
}

.integrations-section {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.integrations-section__label {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.integrations-ledger {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--app-border);
}

.integration-row {
  position: relative;
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr) auto;
  gap: var(--app-space-3);
  align-items: start;
  padding: 14px var(--app-space-2) 14px var(--app-space-3);
  border-bottom: 1px solid var(--app-border);
  color: var(--app-text);
  text-decoration: none;
  cursor: pointer;
  animation: ledger-rise 480ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--app-item-delay, 0ms);
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.integration-row::before {
  content: "";
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--accent);
  transform: scaleY(0);
  transform-origin: top;
  transition: transform var(--app-dur-base) var(--app-ease-emphasized);
}

.integration-row:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}

.integration-row__num {
  padding-top: 2px;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: 0.04em;
  color: var(--app-muted-2);
}

.integration-row__body {
  min-width: 0;
}

.integration-row__titleline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

.integration-row__name {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.005em;
  color: var(--app-text);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.integration-row__tagline {
  display: inline-flex;
  align-items: center;
  padding: 1px 5px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  background: var(--app-surface-soft);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-muted);
}

.integration-row__description {
  margin: 6px 0 0;
  max-width: 62ch;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}

.integration-row__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 8px;
}

.integration-row__meta span {
  padding: 1px 5px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.integration-row__cta {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  padding-top: 2px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.integration-row__chevron {
  width: 11px;
  height: 11px;
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}

@media (max-width: 30rem) {
  .integration-row__cta-text {
    display: none;
  }
}

@media (hover: hover) {
  .integration-row:hover {
    background: var(--app-surface);
  }

  .integration-row:hover::before {
    transform: scaleY(1);
  }

  .integration-row:hover .integration-row__name {
    color: var(--accent);
  }

  .integration-row:hover .integration-row__cta {
    color: var(--app-text);
  }

  .integration-row:hover .integration-row__chevron {
    transform: translateX(2px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .integrations-view,
  .integration-row {
    animation: none;
  }

  .integration-row,
  .integration-row::before,
  .integration-row__name,
  .integration-row__cta,
  .integration-row__chevron {
    transition: none;
  }
}
</style>
