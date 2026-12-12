<script setup>
import { computed } from "vue";
import { RouterLink } from "vue-router";
import {
  Activity,
  Bookmark,
  Bot,
  ChevronRight,
  CircleCheckBig,
  FileText,
  KeyRound,
  MessageCircle,
  Newspaper,
  Plug,
  RefreshCw,
  Settings,
  UserRound,
  Users,
} from "@/icons";
import PageHeader from "@/components/PageHeader.vue";
import { pubkeyName } from "@/lib/crypto";
import { useIdentityStore } from "@/stores/identity";

const identity = useIdentityStore();

const displayName = computed(
  () => identity.profileName?.trim() || pubkeyName(identity.pubkeyHex),
);

const greeting = computed(() => {
  const hour = new Date().getHours();
  const part = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return `${part}, ${displayName.value}`;
});

// The signed-in surfaces, in navbar order, as shortcuts onto the home page,
// grouped by kind: app surfaces first, then profile/automation/connections,
// then setup destinations (Settings, server sync) in their own section.
const sections = [
  { label: "Your space", items: [] },
  { label: "Profile & automation", items: [] },
  { label: "Setup", items: [] },
];
sections[0].items.push(
  {
    name: "Chat",
    description: "Your encrypted conversations.",
    to: "/chat",
    icon: MessageCircle,
    accent: "var(--app-primary)",
    cta: "Open chat",
  },
  {
    name: "Contacts",
    description: "People you chat and share with.",
    to: "/contacts",
    icon: Users,
    accent: "var(--app-primary)",
    cta: "View contacts",
  },
  {
    name: "Feed",
    description: "Posts from your people.",
    to: "/feed",
    icon: Newspaper,
    accent: "var(--app-primary)",
    cta: "Read feed",
  },
  {
    name: "Notes",
    description: "Private notes, kept on your devices.",
    to: "/notes",
    icon: FileText,
    accent: "var(--app-warning)",
    cta: "Open notes",
  },
  {
    name: "Passwords",
    description: "Your vault, unlocked by your secret.",
    to: "/passwords",
    icon: KeyRound,
    accent: "var(--app-warning)",
    cta: "Open vault",
  },
  {
    name: "Bookmarks",
    description: "Pages you saved to come back to.",
    to: "/bookmarks",
    icon: Bookmark,
    accent: "var(--app-warning)",
    cta: "View bookmarks",
  },
  {
    name: "Tasks",
    description: "Things to get done.",
    to: "/tasks",
    icon: CircleCheckBig,
    accent: "var(--app-success)",
    cta: "See tasks",
  },
  {
    name: "Routine",
    description: "Your day, on a rhythm.",
    to: "/routine",
    icon: Activity,
    accent: "var(--app-success)",
    cta: "See routine",
  },
);

sections[1].items.push(
  {
    name: "Me",
    description: "Your profile and public key.",
    to: "/me",
    icon: UserRound,
    accent: "var(--app-muted)",
    cta: "View profile",
  },
  {
    name: "Bots",
    description: "Helpers that act for you.",
    to: "/bots",
    icon: Bot,
    accent: "var(--app-success)",
    cta: "Open bots",
  },
  {
    name: "Integrations",
    description: "Connect gupt to other tools.",
    to: "/integrations",
    icon: Plug,
    accent: "var(--app-muted)",
    cta: "Browse connections",
  },
);

sections[2].items.push(
  {
    name: "Settings",
    description: "Relays, profile, and app preferences.",
    to: "/settings",
    icon: Settings,
    accent: "var(--app-muted)",
    cta: "Open settings",
  },
  {
    name: "Rabta Server Sync",
    description: "Copy data between your servers.",
    to: "/rabta-sync",
    icon: RefreshCw,
    accent: "var(--app-success)",
    cta: "Open sync",
  },
);
</script>

<template>
  <main class="home-view">
    <div class="home-view__main">
      <PageHeader eyebrow="Home" :title="greeting">
        <p class="home-view__lede">
          Signed in on this device. Everything below is yours — jump back into
          a conversation or pick up where you left off.
        </p>
      </PageHeader>

      <section
        v-for="(section, sectionIndex) in sections"
        :key="section.label"
        class="home-section"
      >
        <h2 class="home-section__label">{{ section.label }}</h2>
        <div class="home-grid">
          <RouterLink
            v-for="(shortcut, index) in section.items"
            :key="shortcut.name"
            :to="shortcut.to"
            :style="{
              '--accent': shortcut.accent,
              '--app-item-delay': `${sections.slice(0, sectionIndex).reduce((sum, s) => sum + s.items.length, 0) * 40 + index * 40 + 80}ms`,
            }"
            class="home-card"
          >
            <span class="home-row__mark" aria-hidden="true">
              <component
                :is="shortcut.icon"
                class="home-row__mark-icon"
                :stroke-width="1.8"
              />
            </span>

            <div class="home-row__body">
              <h3 class="home-row__name">{{ shortcut.name }}</h3>
              <p class="home-row__description">{{ shortcut.description }}</p>
            </div>

            <span class="home-row__cta">
              {{ shortcut.cta }}
              <ChevronRight class="home-row__chevron" :stroke-width="2" aria-hidden="true" />
            </span>
          </RouterLink>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.home-view {
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.home-view__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
}

.home-view__lede {
  max-width: 60ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.65;
  color: var(--app-muted);
}

.home-section {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.home-section__label {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--app-space-3);
}

.home-card {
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

.home-card .home-row__mark {
  align-self: flex-start;
}

.home-card .home-row__cta {
  align-self: flex-start;
}

.home-card:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}

.home-row__mark {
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

.home-row__mark-icon {
  width: 14px;
  height: 14px;
}

.home-row__body {
  flex: 1;
  min-width: 0;
}

.home-row__name {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.005em;
  color: var(--app-text);
}

.home-row__description {
  margin: 6px 0 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}

.home-row__cta {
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

.home-row__chevron {
  width: 11px;
  height: 11px;
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}

@media (min-width: 40rem) {
  .home-view__main {
    padding-inline: var(--app-space-6);
  }

  .home-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .home-card {
    padding: 20px;
  }
}

@media (min-width: 64rem) {
  .home-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 30rem) {
  .home-row__cta {
    align-self: center;
  }

  .home-row__cta span {
    display: none;
  }
}

@media (hover: hover) {
  .home-card:hover {
    background: var(--app-surface-soft);
    border-color: var(--app-border-strong);
    transform: translateY(-2px);
  }

  .home-card:hover .home-row__chevron {
    transform: translateX(2px);
  }

  .home-card:hover .home-row__name {
    color: var(--app-primary);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-view,
  .home-card {
    animation: none;
  }

  .home-card,
  .home-row__chevron {
    transition: none;
  }
}
</style>
