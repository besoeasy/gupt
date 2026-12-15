<script setup>
import { RouterLink } from "vue-router";
import { Bell, Bot, Bookmark, ChevronRight, Container, MessageCircle } from "@/icons";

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
  {
    id: "bots",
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
    id: "backup-node",
    name: "Local backup node",
    tagline: "Your own backup server",
    description:
      "This browser already keeps a full copy of your account. Run your own backup server, outside this browser — the command is made for your account.",
    to: "/integrations/backup-node",
    icon: Container,
    accent: "var(--app-success)",
    cta: "Run a node",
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
  gap: var(--app-space-4);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  /* Tighter top than other pages: the 40px navbar already separates
     this content from the viewport edge. */
  padding: var(--app-space-4) var(--app-space-4) var(--app-space-6);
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
  font-family: var(--font-sans);
  font-size: 9px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-muted-2);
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
  font-family: var(--font-sans);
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
  .integration-row__chevron {
    transition: none;
  }
}
</style>
