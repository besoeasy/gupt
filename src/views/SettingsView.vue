<script setup>
import { nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute } from "vue-router";

import SettingsAccountPanel from "@/components/settings/SettingsAccountPanel.vue";
import SettingsAppPanel from "@/components/settings/SettingsAppPanel.vue";
import SettingsCachePanel from "@/components/settings/SettingsCachePanel.vue";
import SettingsSyncPanel from "@/components/settings/SettingsSyncPanel.vue";
import SettingsGitHubPanel from "@/components/settings/SettingsGitHubPanel.vue";
import CustomRelaysPanel from "@/components/settings/CustomRelaysPanel.vue";

const SECTIONS = [
  { id: "relays", label: "Relays" },
  { id: "sync", label: "Sync" },
  { id: "device", label: "Device" },
  { id: "account", label: "Account" },
  { id: "about", label: "About" },
];

/** Old section deep links land on the section that absorbed them. */
const LEGACY_FOCUS = {
  relays: "relays",
  analytics: "relays",
  sync: "sync",
  data: "device",
  "app-data": "device",
  account: "account",
  github: "about",
};

const route = useRoute();
const activeSection = ref("relays");

const buildDate = new Date(__APP_BUILD_TIME__).toLocaleString(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const appVersion = __APP_VERSION__;

function sectionFromQuery() {
  const tab = String(route.query.tab || "");
  if (tab) {
    if (SECTIONS.some((entry) => entry.id === tab)) return tab;
    return LEGACY_FOCUS[tab] || null;
  }
  return LEGACY_FOCUS[String(route.query.focus || "")] || null;
}

function scrollToSection(id) {
  const el = document.getElementById(`settings-section-${id}`);
  if (!el) return;
  activeSection.value = id;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
}

// One stacked page: deep links scroll to their section instead of switching tabs.
watch(
  () => [route.query.tab, route.query.focus],
  async () => {
    const id = sectionFromQuery();
    if (!id) return;
    await nextTick();
    scrollToSection(id);
  },
  { immediate: true },
);

// The gutter is an outline, not tabs: it highlights whichever section owns
// the middle of the screen as you scroll.
let sectionObserver = null;

onMounted(() => {
  const elements = SECTIONS.map((entry) =>
    document.getElementById(`settings-section-${entry.id}`),
  ).filter(Boolean);

  sectionObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .map((entry) => entry.target)
        .sort((a, b) => a.offsetTop - b.offsetTop);
      if (!visible.length) return;
      activeSection.value = visible[0].id.replace("settings-section-", "");
    },
    { rootMargin: "-40% 0px -55% 0px" },
  );

  elements.forEach((el) => sectionObserver.observe(el));
});

onUnmounted(() => sectionObserver?.disconnect());
</script>

<template>
  <div class="settings-view">
    <main class="settings-view__main">
      <header class="settings-view__header">
        <h1 class="settings-view__title">Settings</h1>
      </header>

      <div class="settings-layout">
        <nav class="settings-gutter" aria-label="Settings sections">
          <button
            v-for="section in SECTIONS"
            :key="section.id"
            type="button"
            class="settings-gutter__item"
            :class="{ 'settings-gutter__item--active': activeSection === section.id }"
            :aria-current="activeSection === section.id ? 'true' : undefined"
            @click="scrollToSection(section.id)"
          >
            {{ section.label }}
          </button>
        </nav>

        <div class="settings-content">
          <section id="settings-section-relays" class="settings-section" aria-label="Relays">
            <p class="settings-section__label">Relays</p>
            <CustomRelaysPanel />
          </section>

          <section id="settings-section-sync" class="settings-section" aria-label="Sync">
            <p class="settings-section__label">Sync</p>
            <SettingsSyncPanel />
          </section>

          <section id="settings-section-device" class="settings-section" aria-label="Device">
            <p class="settings-section__label">Device</p>
            <SettingsAppPanel />
            <SettingsCachePanel />
          </section>

          <section id="settings-section-account" class="settings-section" aria-label="Account">
            <p class="settings-section__label">Account</p>
            <SettingsAccountPanel />
          </section>

          <section id="settings-section-about" class="settings-section" aria-label="About">
            <p class="settings-section__label">About</p>
            <p class="settings-version">v{{ appVersion }} · built {{ buildDate }}</p>
            <SettingsGitHubPanel />
          </section>
        </div>
      </div>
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

.settings-view__title {
  margin: 0;
  font-size: var(--app-text-display);
  line-height: 1.05;
  font-weight: 600;
  letter-spacing: var(--app-tracking-display);
  color: var(--app-text);
  animation: ledger-rise 520ms var(--app-ease-emphasized) 90ms backwards;
}

.settings-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-6);
  min-width: 0;
}

.settings-gutter {
  display: none;
}

.settings-content {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
  min-width: 0;
}

/* Stacked sections; each settles in turn as the page arrives. */
.settings-section {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  min-width: 0;
  padding-bottom: var(--app-space-6);
  border-bottom: 1px solid var(--app-border);
  scroll-margin-top: calc(var(--app-space-4) + var(--app-navbar-h) + 1px);
  animation: ledger-rise 460ms var(--app-ease-emphasized) backwards;
}

.settings-section:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}

.settings-section__label {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.settings-version {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--app-muted-2);
}

@media (min-width: 64rem) {
  .settings-layout {
    grid-template-columns: 9rem minmax(0, 1fr);
    gap: var(--app-space-7);
    align-items: start;
  }

  /* An outline, not tabs: every section stays visible, the rule tracks the
     one in view. */
  .settings-gutter {
    position: sticky;
    top: calc(var(--app-navbar-h) + 1px + var(--app-space-5));
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .settings-gutter__item {
    position: relative;
    display: block;
    width: 100%;
    min-height: var(--app-touch-h);
    padding: var(--app-space-2) var(--app-space-4);
    border: 0;
    background: transparent;
    text-align: left;
    color: var(--app-muted-2);
    font-family: var(--font-mono);
    font-size: var(--app-text-label);
    font-weight: 500;
    letter-spacing: var(--app-tracking-label);
    text-transform: uppercase;
    cursor: pointer;
    transition: color var(--app-dur-fast) var(--app-ease-standard);
  }

  .settings-gutter__item::after {
    content: "";
    position: absolute;
    left: 0;
    top: 22%;
    bottom: 22%;
    width: 2px;
    border-radius: 1px;
    background-color: var(--app-text);
    transform: scaleY(0);
    transform-origin: center;
    transition: transform var(--app-dur-slow) var(--app-ease-emphasized);
  }

  .settings-gutter__item:hover {
    color: var(--app-text);
  }

  .settings-gutter__item:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
    outline-offset: -2px;
    border-radius: var(--app-radius-sm);
  }

  .settings-gutter__item--active {
    color: var(--app-text);
  }

  .settings-gutter__item--active::after {
    transform: scaleY(1);
  }

  .settings-section__label {
    display: none;
  }
}

@media (max-width: 26rem) {
  .settings-view__main {
    padding: var(--app-space-6) var(--app-space-4) var(--app-space-7);
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings-view,
  .settings-view__title,
  .settings-section {
    animation: none;
  }

  .settings-gutter__item,
  .settings-gutter__item::after {
    transition: none;
  }
}
</style>
