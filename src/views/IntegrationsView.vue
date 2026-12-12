<script setup>
import { RouterLink } from "vue-router";
import { Bell, Bot, Bookmark, ChevronRight, ExternalLink, MessageCircle } from "@/icons";

import PageHeader from "@/components/PageHeader.vue";

// Every integration gets its own page; this index is the grid that links to
// them. Add new ones here and give them a route + view under /integrations/*.
const integrations = [
  {
    id: "gupt-mark",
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
    id: "ntfy",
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
    id: "dm-notifier",
    name: "DM notifier",
    tagline: "For AI agents",
    description:
      "Hand your agent a prompt and it builds a notifier that sends you an encrypted DM — task finished, build failed, server down, anything.",
    to: "/integrations/dm-notifier",
    icon: MessageCircle,
    accent: "var(--app-warning)",
    cta: "Get prompt",
  },
];

// The bot template lives in its own repo, so agents can start from working
// code instead of a spec.
const BOT_TEMPLATE_URL = "https://github.com/t3nklabs/gupt-bots";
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
        <div class="integrations-grid">
          <RouterLink
            v-for="(integration, index) in integrations"
            :key="integration.id"
            :to="integration.to"
            :style="{
              '--accent': integration.accent,
              '--app-item-delay': `${80 + index * 40}ms`,
            }"
            class="integration-card"
          >
            <span class="integration-row__mark" aria-hidden="true">
              <component
                :is="integration.icon"
                class="integration-row__mark-icon"
                :stroke-width="1.8"
              />
            </span>

            <div class="integration-row__body">
              <div class="integration-row__titleline">
                <h3 class="integration-row__name">{{ integration.name }}</h3>
                <span class="integration-row__tagline">{{ integration.tagline }}</span>
              </div>
              <p class="integration-row__description">{{ integration.description }}</p>
            </div>

            <span class="integration-row__cta">
              {{ integration.cta }}
              <ChevronRight class="integration-row__chevron" :stroke-width="2" aria-hidden="true" />
            </span>
          </RouterLink>

          <a
            :href="BOT_TEMPLATE_URL"
            target="_blank"
            rel="noopener noreferrer"
            class="integration-card"
            style="--accent: var(--app-primary); --app-item-delay: 200ms"
          >
            <span class="integration-row__mark" aria-hidden="true">
              <Bot class="integration-row__mark-icon" :stroke-width="1.8" />
            </span>

            <div class="integration-row__body">
              <div class="integration-row__titleline">
                <h3 class="integration-row__name">Build your own bot</h3>
                <span class="integration-row__badge">Template</span>
              </div>
              <p class="integration-row__tagline integration-row__tagline--plain">
                Two-way bots in a Docker app
              </p>
              <p class="integration-row__description">
                Start from working bots — media downloads, prices, music, torrents — that already
                speak the gupt wire format. Fork it, point your agent at it, and it fills in your
                own commands.
              </p>
            </div>

            <span class="integration-row__cta">
              Fork it
              <ExternalLink
                class="integration-card__external"
                :stroke-width="2"
                aria-hidden="true"
              />
            </span>
          </a>
        </div>
      </section>

    </div>
  </main>
</template>

<style scoped>
/* Ledger pass: integrations are cards in a grid. */

.integrations-view {
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.integrations-view__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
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
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.integrations-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-3);
}

.integration-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--app-space-3);
  padding: 16px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  color: var(--app-text);
  text-decoration: none;
  cursor: pointer;
  animation: ledger-rise 480ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--app-item-delay, 0ms);
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-swift);
}

.integration-card .integration-row__mark {
  align-self: flex-start;
}

.integration-card .integration-row__cta {
  align-self: flex-start;
}

.integration-card:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}

.integration-card__external {
  width: 11px;
  height: 11px;
  transition: transform var(--app-dur-fast) var(--app-ease-swift);
}

.integration-row__mark {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: var(--app-radius-sm);
  background: color-mix(in oklab, var(--accent) 12%, var(--app-surface));
  color: var(--accent);
}

.integration-row__mark-icon {
  width: 14px;
  height: 14px;
}

.integration-row__body {
  flex: 1;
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
}

.integration-row__tagline {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.integration-row__tagline--plain {
  display: block;
  margin: 2px 0 0;
  text-transform: none;
  letter-spacing: 0.02em;
  font-size: 9.5px;
}

.integration-row__badge {
  padding: 1px 5px;
  border: 1px solid var(--app-border);
  border-radius: 3px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-muted);
}

.integration-row__description {
  margin: 6px 0 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}

.integration-row__cta {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  padding-top: 1px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.integration-row__chevron {
  width: 11px;
  height: 11px;
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}

@media (min-width: 40rem) {
  .integrations-view__main {
    padding-inline: var(--app-space-6);
  }

  .integrations-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .integration-card {
    padding: 20px;
  }
}

@media (min-width: 64rem) {
  .integrations-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 30rem) {
  .integration-row__cta {
    align-self: center;
  }

  .integration-row__cta span {
    display: none;
  }

}

@media (hover: hover) {
  .integration-card:hover {
    background: var(--app-surface-soft);
    border-color: var(--app-border-strong);
    transform: translateY(-2px);
  }

  .integration-card:hover .integration-row__chevron {
    transform: translateX(2px);
  }

  .integration-card:hover .integration-card__external {
    transform: translate(2px, -2px);
  }

  .integration-card:hover .integration-row__name {
    color: var(--app-primary);
  }

}

@media (prefers-reduced-motion: reduce) {
  .integrations-view,
  .integration-card {
    animation: none;
  }

  .integration-card,
  .integration-card__external,
  .integration-row__chevron {
    transition: none;
  }
}
</style>
