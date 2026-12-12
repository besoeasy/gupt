<script setup>
import { Bot, Container, Copy, ExternalLink, ShieldCheck, Sparkles, Terminal } from "@/icons";

import PageHeader from "@/components/PageHeader.vue";

// The bot template lives in its own repo, so agents can start from working
// code instead of a spec.
const BOT_TEMPLATE_URL = "https://github.com/t3nklabs/gupt-bots";

const steps = [
  {
    icon: Copy,
    title: "Fork the template",
    body: "Start from working bots instead of a blank page — the template already speaks the gupt wire format.",
  },
  {
    icon: Sparkles,
    title: "Point your agent at it",
    body: "Hand your fork to your agent and tell it what you want the bot to do.",
  },
  {
    icon: Terminal,
    title: "Make it yours",
    body: "It fills in your own commands — media downloads, prices, music, torrents are all just messages in and out.",
  },
];
</script>

<template>
  <main class="bot-template">
    <div class="bot-template__main">
      <PageHeader eyebrow="Bot template" title="Build your own bot">
        <p class="bot-template__lede">
          Start from working bots — media downloads, prices, music, torrents — that already
          speak the gupt wire format. Fork it, point your agent at it, and it fills in your own
          commands. Better than starting from a blank page.
        </p>
      </PageHeader>

      <section class="bot-template-section">
        <h2 class="bot-template-section__label">Template</h2>

        <div class="bot-template-card">
          <div class="bot-template-card__head">
            <span class="bot-template-card__mark" aria-hidden="true">
              <Bot class="bot-template-card__mark-icon" :stroke-width="1.8" />
            </span>
            <div class="bot-template-card__body">
              <div class="bot-template-card__titleline">
                <h3 class="bot-template-card__title">gupt-bots</h3>
                <span class="bot-template-card__badge">Template</span>
              </div>
              <p class="bot-template-card__tagline">github.com/t3nklabs/gupt-bots</p>
              <p class="bot-template-card__description">
                Two-way bots in a Docker app, in their own repo — no gist in the middle.
              </p>
            </div>
          </div>

          <div class="bot-template-install">
            <a
              :href="BOT_TEMPLATE_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="bot-template-chip"
            >
              <Bot class="bot-template-chip__icon" :stroke-width="1.8" aria-hidden="true" />
              <span>Fork the template</span>
              <ExternalLink class="bot-template-chip__arrow" :stroke-width="2" aria-hidden="true" />
            </a>
            <p class="bot-template-install__hint">
              Fork it on GitHub, then point your agent at your fork.
            </p>
          </div>
        </div>
      </section>

      <section class="bot-template-section">
        <h2 class="bot-template-section__label">How it works</h2>
        <ol class="bot-template-steps">
          <li v-for="(step, index) in steps" :key="step.title" class="bot-template-step">
            <span class="bot-template-step__index" aria-hidden="true">
              {{ String(index + 1).padStart(2, "0") }}
            </span>
            <div class="bot-template-step__body">
              <h3 class="bot-template-step__title">
                <component
                  :is="step.icon"
                  class="bot-template-step__icon"
                  :stroke-width="1.8"
                  aria-hidden="true"
                />
                {{ step.title }}
              </h3>
              <p class="bot-template-step__text">{{ step.body }}</p>
            </div>
          </li>
        </ol>
      </section>

      <section class="bot-template-section">
        <h2 class="bot-template-section__label">Good to know</h2>
        <div class="bot-template-notes">
          <div class="bot-template-note">
            <Container class="bot-template-note__icon" :stroke-width="1.8" aria-hidden="true" />
            <p class="bot-template-note__text">
              <span class="bot-template-note__lead">Runs in Docker.</span> Two-way bots in a
              Docker app — run it anywhere you run containers, under your own control.
            </p>
          </div>
          <div class="bot-template-note">
            <ShieldCheck class="bot-template-note__icon" :stroke-width="1.8" aria-hidden="true" />
            <p class="bot-template-note__text">
              <span class="bot-template-note__lead">Speaks gupt.</span> Bots talk the gupt wire
              format, so they join chats and DMs like any other gupt client.
            </p>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
/* Ledger pass: one template record and a short procedure, like gupt-mark. */

.bot-template {
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.bot-template__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
}

.bot-template__lede {
  max-width: 58ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.65;
  color: var(--app-muted);
}

.bot-template-section {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.bot-template-section__label {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.bot-template-card {
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  overflow: hidden;
  animation: ledger-rise 480ms var(--app-ease-emphasized) both;
}

.bot-template-card__head {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: 14px;
  border-bottom: 1px solid var(--app-border);
}

.bot-template-card__mark {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: var(--app-radius-sm);
  background: color-mix(in oklab, var(--app-primary) 12%, var(--app-surface));
  color: var(--app-primary);
}

.bot-template-card__mark-icon {
  width: 14px;
  height: 14px;
}

.bot-template-card__body {
  min-width: 0;
}

.bot-template-card__titleline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.bot-template-card__title {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 500;
  color: var(--app-text);
}

.bot-template-card__badge {
  padding: 1px 5px;
  border: 1px solid var(--app-border);
  border-radius: 3px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.bot-template-card__tagline {
  margin: 2px 0 0;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.02em;
  color: var(--app-muted-2);
  overflow-wrap: anywhere;
}

.bot-template-card__description {
  margin: 6px 0 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--app-muted);
}

.bot-template-install {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--app-space-3);
  padding: 14px;
  background: var(--app-surface-soft);
}

.bot-template-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding-inline: 12px;
  border: 1px solid var(--app-text);
  border-radius: var(--app-radius-sm);
  background: var(--app-text);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: var(--app-bg);
  text-decoration: none;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.bot-template-chip:active {
  transform: translateY(1px);
}

.bot-template-chip:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}

.bot-template-chip__icon {
  width: 12px;
  height: 12px;
}

.bot-template-chip__arrow {
  width: 11px;
  height: 11px;
  color: color-mix(in oklab, var(--app-bg) 60%, transparent);
  transition: transform var(--app-dur-fast) var(--app-ease-swift);
}

.bot-template-install__hint {
  margin: 0;
  font-size: 11px;
  color: var(--app-muted);
}

.bot-template-steps {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  overflow: hidden;
  animation: ledger-rise 480ms var(--app-ease-emphasized) 60ms both;
}

.bot-template-step {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: 14px;
}

.bot-template-step + .bot-template-step {
  border-top: 1px solid var(--app-border);
}

.bot-template-step__index {
  padding-top: 1px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.05em;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}

.bot-template-step__body {
  min-width: 0;
}

.bot-template-step__title {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--app-text);
}

.bot-template-step__icon {
  width: 13px;
  height: 13px;
  color: var(--app-muted-2);
}

.bot-template-step__text {
  margin: 4px 0 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}

.bot-template-notes {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  overflow: hidden;
}

.bot-template-note {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;
}

.bot-template-note + .bot-template-note {
  border-top: 1px solid var(--app-border);
}

.bot-template-note__icon {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  margin-top: 2px;
  color: var(--app-success);
}

.bot-template-note__text {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}

.bot-template-note__lead {
  color: var(--app-text);
  font-weight: 500;
}

@media (min-width: 40rem) {
  .bot-template__main {
    padding-inline: var(--app-space-6);
  }

  .bot-template-card__head,
  .bot-template-step,
  .bot-template-note,
  .bot-template-install {
    padding: 16px;
  }
}

@media (hover: hover) {
  .bot-template-chip:hover {
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
  }

  .bot-template-chip:hover .bot-template-chip__arrow {
    transform: translate(2px, -2px);
  }
}

@media (pointer: coarse) {
  .bot-template-chip {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .bot-template,
  .bot-template-card,
  .bot-template-steps {
    animation: none;
  }

  .bot-template-chip,
  .bot-template-chip__arrow {
    transition: none;
  }
}
</style>
