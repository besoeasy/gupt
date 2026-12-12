<script setup>
import { ArrowUpRight } from "@/icons";
import SettingsRow from "@/components/settings/SettingsRow.vue";

const REPO_URL = "https://github.com/besoeasy/gupt";
const WEBSITE_URL = "https://gupt.app";
const ISSUES_URL = "https://github.com/besoeasy/gupt/issues";
const DOCKER_URL = "https://github.com/besoeasy/gupt/pkgs/container/gupt";
const LICENSE_URL = "https://github.com/besoeasy/gupt/blob/main/LICENSE";
</script>

<template>
  <div class="github-panel">
    <div class="github-panel__card">
      <div class="github-panel__head">
        <svg class="github-panel__mark" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill-rule="evenodd"
            clip-rule="evenodd"
            d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
          />
        </svg>
        <div class="github-panel__intro">
          <p class="github-panel__eyebrow">Open source · Apache-2.0</p>
          <p class="github-panel__slug">besoeasy/gupt</p>
        </div>
      </div>

      <p class="github-panel__desc">
        Your complete anonymous digital life — encrypted chat and calls, passwords, notes,
        bookmarks and ephemeral sharing, with no phone number, no email and no server account.
        Relays only ever hold ciphertext.
      </p>

      <a
        :href="REPO_URL"
        target="_blank"
        rel="noopener noreferrer"
        class="github-panel__cta"
      >
        View on GitHub
        <ArrowUpRight class="github-panel__cta-icon" :stroke-width="2" aria-hidden="true" />
      </a>
    </div>

    <SettingsRow title="Website" description="gupt.app — the hosted web app.">
      <a
        :href="WEBSITE_URL"
        target="_blank"
        rel="noopener noreferrer"
        class="github-panel__link"
        aria-label="Visit gupt.app (opens in a new tab)"
      >
        Visit
      </a>
    </SettingsRow>

    <SettingsRow title="Issues" description="Report a bug or request a feature.">
      <a
        :href="ISSUES_URL"
        target="_blank"
        rel="noopener noreferrer"
        class="github-panel__link"
        aria-label="Open GitHub issues (opens in a new tab)"
      >
        Open
      </a>
    </SettingsRow>

    <SettingsRow title="Docker image" description="Self-host the GUPT container image.">
      <a
        :href="DOCKER_URL"
        target="_blank"
        rel="noopener noreferrer"
        class="github-panel__link"
        aria-label="View the Docker image (opens in a new tab)"
      >
        View
      </a>
    </SettingsRow>

    <SettingsRow title="License" description="Apache-2.0 — read the terms.">
      <a
        :href="LICENSE_URL"
        target="_blank"
        rel="noopener noreferrer"
        class="github-panel__link"
        aria-label="Read the Apache-2.0 license (opens in a new tab)"
      >
        Read
      </a>
    </SettingsRow>
  </div>
</template>

<style scoped>
.github-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.github-panel__card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--app-space-4);
  padding: var(--app-space-6);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background-color: var(--app-surface-soft);
  transition: border-color var(--app-dur-base) var(--app-ease-standard);
}

.github-panel__card:hover {
  border-color: var(--app-border-strong);
}

.github-panel__head {
  display: flex;
  align-items: center;
  gap: var(--app-space-4);
  min-width: 0;
}

.github-panel__mark {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  fill: currentColor;
  color: var(--app-text);
  transition: transform var(--app-dur-base) var(--app-ease-swift);
}

.github-panel__card:hover .github-panel__mark {
  transform: scale(1.06);
}

.github-panel__intro {
  min-width: 0;
}

.github-panel__eyebrow {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.github-panel__slug {
  margin: 2px 0 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-heading);
  line-height: 1.2;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--app-text);
  overflow-wrap: anywhere;
}

.github-panel__desc {
  margin: 0;
  max-width: 58ch;
  font-size: var(--app-text-body);
  line-height: var(--app-leading-body);
  color: var(--app-muted);
}

.github-panel__cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--app-space-2);
  min-height: 36px;
  padding-inline: var(--app-space-5);
  border: 1px solid var(--app-text);
  border-radius: var(--app-radius-sm);
  background-color: var(--app-text);
  color: var(--app-bg);
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-decoration: none;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-swift);
}

.github-panel__cta-icon {
  width: 14px;
  height: 14px;
  transition: transform var(--app-dur-fast) var(--app-ease-swift);
}

.github-panel__link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding-inline: var(--app-space-4);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background-color: transparent;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-text);
  text-decoration: none;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-swift);
}

.github-panel__cta:focus-visible,
.github-panel__link:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}

@media (hover: hover) {
  .github-panel__cta:hover {
    background-color: color-mix(in srgb, var(--app-text) 92%, var(--app-bg));
    transform: translateY(-1px);
  }

  .github-panel__cta:hover .github-panel__cta-icon {
    transform: translate(2px, -2px);
  }

  .github-panel__link:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-soft);
    transform: translateX(2px);
  }
}

@media (pointer: coarse) {
  .github-panel__cta,
  .github-panel__link {
    min-height: var(--app-touch-h);
  }
}

@media (max-width: 26rem) {
  .github-panel__card {
    padding: var(--app-space-5);
  }
}

@media (prefers-reduced-motion: reduce) {
  .github-panel__card,
  .github-panel__mark,
  .github-panel__cta,
  .github-panel__cta-icon,
  .github-panel__link {
    transition: none;
  }
}
</style>
