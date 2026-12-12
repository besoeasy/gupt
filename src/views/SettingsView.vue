<script setup>
import { computed, nextTick, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";

import SettingsAccountPanel from "@/components/settings/SettingsAccountPanel.vue";
import SettingsRow from "@/components/settings/SettingsRow.vue";
import SettingsAppPanel from "@/components/settings/SettingsAppPanel.vue";
import SettingsCachePanel from "@/components/settings/SettingsCachePanel.vue";
import SettingsSyncPanel from "@/components/settings/SettingsSyncPanel.vue";
import SettingsGitHubPanel from "@/components/settings/SettingsGitHubPanel.vue";
import CustomRelaysPanel from "@/components/settings/CustomRelaysPanel.vue";
import RelaySuggestionsPanel from "@/components/settings/RelaySuggestionsPanel.vue";

import { shortId } from "@/lib/crypto";
import { useIdentityStore } from "@/stores/identity";

const SECTIONS = ["relays", "sync", "data", "account"];

/** Old section deep links land on the section that absorbed them. */
const LEGACY_FOCUS = {
  relays: "relays",
  analytics: "relays",
  sync: "sync",
  "app-data": "data",
  account: "account",
};

const route = useRoute();
const identity = useIdentityStore();

const buildDate = new Date(__APP_BUILD_TIME__).toLocaleString(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const appVersion = __APP_VERSION__;

const identityLabel = computed(() =>
  identity.pubkeyHex ? shortId(identity.pubkeyHex, 8, 4) : "—",
);

function sectionFromQuery() {
  const direct = String(route.query.tab || "");
  if (SECTIONS.includes(direct)) return direct;
  return LEGACY_FOCUS[String(route.query.focus || "")] || null;
}

// One stacked page: deep links scroll to their section instead of switching tabs.
watch(
  () => [route.query.tab, route.query.focus],
  async () => {
    const id = sectionFromQuery();
    if (!id) return;
    await nextTick();
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    document
      .getElementById(`settings-section-${id}`)
      ?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  },
  { immediate: true },
);
</script>

<template>
  <div class="settings-view">
    <main class="settings-view__main">
      <header class="settings-view__header">
        <p class="settings-view__eyebrow">Preferences</p>
        <h1 class="settings-view__title">Settings</h1>
        <p class="settings-view__subtitle">
          Signed in as <span class="settings-view__key">{{ identityLabel }}</span> · v{{ appVersion }}
          · built {{ buildDate }}
        </p>
      </header>

      <div class="settings-pane">
        <div class="settings-pane__body">
          <section id="settings-section-relays" class="settings-section" aria-label="Relays">
            <CustomRelaysPanel />
            <RelaySuggestionsPanel />
          </section>

          <section id="settings-section-sync" class="settings-section" aria-label="Sync">
            <SettingsSyncPanel />
          </section>

          <section id="settings-section-data" class="settings-section" aria-label="Data">
            <SettingsAppPanel />
            <SettingsCachePanel />
          </section>

          <section
            id="settings-section-account"
            class="settings-section"
            aria-label="Account"
          >
            <SettingsAccountPanel />
            <SettingsRow
              title="Local backup node"
              description="Run a Rabta node for an off-device backup — the Docker or Podman command is generated for your key on its own page."
            >
              <RouterLink to="/integrations/backup-node" class="settings-backup-link">
                Set up
              </RouterLink>
            </SettingsRow>
          </section>
        </div>
      </div>

      <section class="settings-github" aria-label="GitHub">
        <SettingsGitHubPanel />
      </section>
    </main>
  </div>
</template>

<style scoped>

.settings-view {
  min-height: 100%;
  animation: ledger-fade var(--app-dur-base) var(--app-ease-standard) both;
}

.settings-view__main {
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4) var(--app-space-8);
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
}

.settings-view__header {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
}

.settings-view__eyebrow {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  animation: ledger-rise 480ms var(--app-ease-emphasized) 40ms backwards;
}

.settings-view__title {
  margin: 0;
  font-size: var(--app-text-display);
  line-height: 1.05;
  font-weight: 600;
  letter-spacing: var(--app-tracking-display);
  color: var(--app-text);
  animation: ledger-rise 520ms var(--app-ease-emphasized) 90ms backwards;
}

.settings-view__subtitle {
  margin: 0;
  max-width: 60ch;
  font-size: var(--app-text-body);
  line-height: var(--app-leading-body);
  color: var(--app-text-soft);
  animation: ledger-rise 520ms var(--app-ease-emphasized) 150ms backwards;
}

.settings-view__key {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--app-text);
}

.settings-pane {
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background-color: transparent;
}

.settings-pane__body {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
  min-width: 0;
  animation: ledger-fade var(--app-dur-base) var(--app-ease-standard) both;
}

/* Each section settles in turn as the page arrives. */

.settings-pane__body > * {
  --stagger-base: 40ms;
  --stagger-step: 50ms;
  animation: ledger-rise 460ms var(--app-ease-emphasized) backwards;
}

/* Stagger by position; the literal time in @supports keeps older browsers
   from accepting the declaration and then discarding it at computed-value time. */
@supports (animation-delay: calc(sibling-index() * 0.1s)) {
  .settings-pane__body > * {
    animation-delay: calc(var(--stagger-base) + (sibling-index() - 1) * var(--stagger-step));
  }
}

@supports not (animation-delay: calc(sibling-index() * 0.1s)) {
  .settings-pane__body > *:nth-child(1) {
    animation-delay: 40ms;
  }

  .settings-pane__body > *:nth-child(2) {
    animation-delay: 90ms;
  }

  .settings-pane__body > *:nth-child(3) {
    animation-delay: 140ms;
  }

  .settings-pane__body > *:nth-child(4) {
    animation-delay: 190ms;
  }
}

/* Stacked sections, no titles: panels group under an aria-label, and deep
   links scroll here clear of the sticky navbar. */
.settings-section,
.settings-github {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
  min-width: 0;
  scroll-margin-top: calc(var(--app-space-4) + 56px);
}

.settings-backup-link {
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

.settings-backup-link:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}

@media (hover: hover) {
  .settings-backup-link:hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-soft);
    transform: translateX(2px);
  }
}

@media (pointer: coarse) {
  .settings-backup-link {
    min-height: var(--app-touch-h);
  }
}

@media (min-width: 40rem) {
  .settings-view__main {
    padding-inline: var(--app-space-6);
  }
}

@media (max-width: 26rem) {
  .settings-view__main {
    padding: var(--app-space-6) var(--app-space-4) var(--app-space-7);
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings-view,
  .settings-view__eyebrow,
  .settings-view__title,
  .settings-view__subtitle,
  .settings-pane__body,
  .settings-pane__body > * {
    animation: none;
  }

  .settings-backup-link {
    transition: none;
  }
}
</style>
