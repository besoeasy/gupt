<script setup>
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import {
  ArrowUpRight,
  ChevronRight,
  CircleCheckBig,
  FileText,
  MessageCircle,
} from "@/icons";
import DonationOptions from "@/components/DonationOptions.vue";

// Right rail of Home: recent items to pick up where you left off, one
// random integration spotlight, the GitHub panel and support. Flat and
// quiet by design — hairline-separated sections, mono labels, no cards
// or boxes competing with the main destination list. Stacks below the
// list on narrow screens (the parent grid handles that). The full
// integrations list lives on its own page (/integrations); the rail
// shows one at random so the column stays slim. Sync status lives in
// the page header, not here.
defineProps({
  recent: { type: Array, default: () => [] },
});

const recentIcons = {
  chat: MessageCircle,
  note: FileText,
  task: CircleCheckBig,
};

// Text-only spotlight entries: no icons or accents here — the rail
// theme is flat monochrome rows (colour lives on the detail pages).
const integrations = [
  {
    name: "gupt-mark",
    tagline: "Browser bookmarklet",
    description:
      "Save the page you're on straight from your bookmarks bar.",
    to: "/integrations/gupt-mark",
  },
  {
    name: "Ntfy",
    tagline: "Offline notifications",
    description:
      "Push pings when someone pings you while you're away.",
    to: "/integrations/ntfy",
  },
  {
    name: "DM notifier",
    tagline: "For AI agents",
    description:
      "A prompt that builds an encrypted DM notifier for your agent.",
    to: "/integrations/dm-notifier",
  },
  {
    name: "Bot template",
    tagline: "Build your own bot",
    description:
      "Working bots — media, prices, music — to copy and extend.",
    to: "/integrations/bots",
  },
  {
    name: "Backup node",
    tagline: "Local backup server",
    description: "Run your own off-device backup, made for your key.",
    to: "/integrations/backup-node",
  },
];

// One random spotlight per mount — the full list is on /integrations.
const featuredIndex = ref(
  Math.floor(Math.random() * integrations.length),
);
const featured = computed(() => integrations[featuredIndex.value]);

</script>

<template>
  <aside class="home-rail" aria-label="Recent, integrations and support">
    <div v-if="recent.length" class="home-rail__section">
      <h2 class="home-rail__label">Recent</h2>
      <RouterLink
        v-for="(item, index) in recent"
        :key="item.key"
        :to="item.to"
        class="home-rail__recent app-list-item"
        :style="{ '--app-item-delay': `${Math.min(index, 6) * 32}ms` }"
      >
        <component
          :is="recentIcons[item.type]"
          class="home-rail__recent-icon"
          :stroke-width="2"
          aria-hidden="true"
        />
        <span class="home-rail__recent-title">{{ item.title }}</span>
        <span class="home-rail__recent-age">{{ item.age }}</span>
      </RouterLink>
    </div>

    <div class="home-rail__section">
      <h2 class="home-rail__label">Integrations</h2>
      <RouterLink :to="featured.to" class="home-rail__spotlight">
        <span class="home-rail__spotlight-text">
          <span class="home-rail__spotlight-name">{{ featured.name }}</span>
          <span class="home-rail__spotlight-tag">{{ featured.tagline }}</span>
          <span class="home-rail__spotlight-desc">{{
            featured.description
          }}</span>
        </span>
        <ChevronRight
          class="home-rail__chevron home-rail__spotlight-chev"
          :stroke-width="2"
          aria-hidden="true"
        />
      </RouterLink>
    </div>

    <div class="home-rail__section">
      <h2 class="home-rail__label">Project</h2>
      <a
        class="home-rail__row"
        href="https://github.com/besoeasy/gupt"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="GitHub — besoeasy/gupt (opens in a new tab)"
      >
        <span>GitHub</span>
        <span class="home-rail__repo">besoeasy/gupt</span>
        <ArrowUpRight
          class="home-rail__ext"
          :stroke-width="2"
          aria-hidden="true"
        />
      </a>
    </div>

    <div class="home-rail__section">
      <h2 class="home-rail__label">Support</h2>
      <DonationOptions />
    </div>
  </aside>
</template>

<style scoped>
.home-rail {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  min-width: 0;
}

.home-rail__section {
  border-top: 1px solid var(--app-border);
  padding-top: var(--app-space-4);
}

/* Sync is the rail's first section now — no divider above it. */
/* First rail section starts flush with the list — no divider above it. */
.home-rail__section:first-child {
  border-top: none;
  padding-top: 0;
}

.home-rail__label {
  margin: 0 0 var(--app-space-2);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

/* Recent rows: quiet links back into the last chat, note or task. */
.home-rail__recent {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 4px;
  border-radius: var(--app-radius-sm);
  color: var(--app-text);
  text-decoration: none;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-rail__recent:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.home-rail__recent-icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  color: var(--app-muted-2);
  transition:
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-base) var(--app-ease-spring);
}

.home-rail__recent-title {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.home-rail__recent-age {
  flex-shrink: 0;
  font-family: var(--font-mono);
  font-size: 9.5px;
  color: var(--app-muted-2);
}

/* Random-integration spotlight: flat like the other rail rows (no
   box), one compact block instead of the full list, which lives on
   /integrations. */
.home-rail__spotlight {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 6px 2px;
  border-radius: 6px;
  color: var(--app-text);
  text-decoration: none;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-rail__spotlight:hover {
  background: var(--app-surface-raised);
}

.home-rail__spotlight:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.home-rail__spotlight-text {
  flex: 1;
  min-width: 0;
}

.home-rail__spotlight-name {
  display: block;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.home-rail__spotlight-tag {
  display: block;
  margin-top: 2px;
  font-family: var(--font-sans);
  font-size: 9.5px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.home-rail__spotlight-desc {
  display: block;
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--app-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.home-rail__spotlight-chev {
  margin-top: 3px;
}

.home-rail__chevron,
.home-rail__ext {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  color: var(--app-muted-2);
  transition:
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-base) var(--app-ease-swift);
}

/* Project row (GitHub): flat text row under its own section title,
   repo path in muted mono before the outbound arrow. */
.home-rail__row {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding: 6px 2px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--app-text);
  text-decoration: none;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.home-rail__row:hover {
  background: var(--app-surface-raised);
}

.home-rail__row:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.home-rail__repo {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--app-muted-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (hover: hover) {
  .home-rail__spotlight:hover,
  .home-rail__recent:hover {
    background: var(--app-surface-raised);
  }

  .home-rail__recent:hover .home-rail__recent-icon {
    color: var(--app-text);
    transform: scale(1.1);
  }

  .home-rail__spotlight:hover .home-rail__spotlight-chev {
    color: var(--app-text);
    transform: translateX(2px);
  }

  .home-rail__row:hover .home-rail__ext {
    color: var(--app-text);
    transform: translate(2px, -2px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-rail__spotlight,
  .home-rail__recent,
  .home-rail__row {
    transition: none;
  }
}
</style>
