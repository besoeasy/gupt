<script setup>
import { ref } from "vue";
import { Search, X } from "@/icons";

const searchQuery = defineModel("searchQuery", { type: String, default: "" });
const filter = defineModel("filter", { type: String, default: "all" });

defineProps({
  tab: { type: String, default: "global" },
  globalCount: { type: Number, default: 0 },
  trustedCount: { type: Number, default: 0 },
  mineCount: { type: Number, default: 0 },
});

const emit = defineEmits(["switch-tab"]);

const FILTERS = [
  { id: "all", label: "All" },
  { id: "media", label: "Media only" },
  { id: "expiring", label: "Expiring ≤ 7d" },
];

const searchOpen = ref(false);

function clearSearch() {
  searchQuery.value = "";
}
</script>

<template>
    <div class="feed-toolbar">
      <nav class="feed-tabs" aria-label="Feed scope">
        <button
          type="button"
          class="feed-tabs__tab"
          :class="{ 'is-active': tab === 'global' }"
          :aria-current="tab === 'global' ? 'page' : undefined"
          @click="emit('switch-tab', 'global')"
        >
          Global
          <span class="feed-tabs__count">{{ globalCount }}</span>
        </button>
        <button
          type="button"
          class="feed-tabs__tab"
          :class="{ 'is-active': tab === 'trusted' }"
          :aria-current="tab === 'trusted' ? 'page' : undefined"
          @click="emit('switch-tab', 'trusted')"
        >
          Trusted
          <span class="feed-tabs__count">{{ trustedCount }}</span>
        </button>
        <button
          type="button"
          class="feed-tabs__tab"
          :class="{ 'is-active': tab === 'mine' }"
          :aria-current="tab === 'mine' ? 'page' : undefined"
          @click="emit('switch-tab', 'mine')"
        >
          Mine
          <span class="feed-tabs__count">{{ mineCount }}</span>
        </button>
      </nav>

      <div
        class="feed-searchwrap"
        :class="{
          'feed-searchwrap--open': searchOpen,
          'feed-searchwrap--hasquery': Boolean(searchQuery.trim()),
        }"
      >
        <button
          type="button"
          class="feed-search__toggle"
          :aria-expanded="searchOpen"
          aria-label="Toggle search"
          @click="searchOpen = !searchOpen"
        >
          <Search class="feed-search__toggle-icon" aria-hidden="true" />
        </button>
        <label class="feed-search">
          <Search class="feed-search__icon" aria-hidden="true" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Search posts…"
            class="feed-search__field"
          />
        </label>
        <button
          v-if="searchQuery"
          type="button"
          class="feed-search__clear"
          aria-label="Clear search"
          @click="clearSearch"
        >
          <X class="feed-search__clear-icon" :stroke-width="2" aria-hidden="true" />
        </button>
      </div>
    </div>

    <div class="feed-filters" role="group" aria-label="Filter posts">
      <button
        v-for="f in FILTERS"
        :key="f.id"
        type="button"
        class="feed-filter"
        :class="{ 'feed-filter--on': filter === f.id }"
        :aria-pressed="filter === f.id"
        @click="filter = f.id"
      >
        {{ f.label }}
      </button>
    </div>
</template>

<style scoped>
.feed-toolbar {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding-top: var(--app-space-2);
  border-bottom: 1px solid var(--app-border);
  background: var(--app-bg);
}
.feed-tabs {
  display: flex;
  align-items: stretch;
  gap: var(--app-space-5);
}
.feed-tabs__tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 0;
  border: 0;
  background: none;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  cursor: pointer;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}
.feed-tabs__tab::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 1px;
  background: currentColor;
  transform: scaleX(0);
  transform-origin: left;
  transition: transform var(--app-dur-base) var(--app-ease-emphasized);
}
.feed-tabs__tab.is-active {
  color: var(--app-text);
}
.feed-tabs__tab.is-active::after {
  transform: scaleX(1);
  animation: ledger-draw var(--app-dur-slow) var(--app-ease-emphasized) both;
}
.feed-tabs__count {
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}
.feed-tabs__tab.is-active .feed-tabs__count {
  color: var(--app-muted);
}
.feed-searchwrap {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
}
.feed-search__toggle {
  display: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}
.feed-search__toggle-icon {
  width: 14px;
  height: 14px;
}
.feed-search {
  position: relative;
  display: block;
  width: 190px;
}
.feed-search__icon {
  position: absolute;
  top: 50%;
  left: 12px;
  width: 14px;
  height: 14px;
  transform: translateY(-50%);
  color: var(--app-muted-2);
  pointer-events: none;
}
.feed-search__field {
  width: 100%;
  height: 32px;
  padding: 0 30px 0 34px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: transparent;
  font-size: var(--app-text-body);
  color: var(--app-text);
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}
.feed-search__field::placeholder {
  color: var(--app-muted-2);
}
.feed-search__field:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.feed-search__clear {
  position: absolute;
  top: 50%;
  right: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
  transform: translateY(-50%);
  transition:
    color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}
.feed-search__clear-icon {
  width: 12px;
  height: 12px;
}
.feed-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding-top: var(--app-space-3);
}
.feed-filter {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding-inline: 11px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}
.feed-filter--on {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
.feed-filter:active {
  transform: translateY(1px);
}
.feed-filter:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
@media (max-width: 40rem) {
  .feed-toolbar {
    flex-wrap: wrap;
  }
  .feed-search {
    display: none;
  }
  .feed-searchwrap--open {
    flex-basis: 100%;
  }
  .feed-searchwrap--open .feed-search,
  .feed-searchwrap--hasquery .feed-search {
    display: block;
    flex: 1;
  }
  .feed-search__toggle {
    display: inline-flex;
  }
}
@media (hover: hover) {
  .feed-tabs__tab:hover {
    color: var(--app-text);
  }
  .feed-filter:not(.feed-filter--on):hover,
  .feed-search__toggle:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .feed-filter--on:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
  .feed-search__clear:hover {
    background: var(--app-surface-soft);
    color: var(--app-text);
  }
}
@media (pointer: coarse) {
  .feed-tabs__tab,
  .feed-filter,
  .feed-search__toggle {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .feed-tabs__tab,
  .feed-tabs__tab::after,
  .feed-search__field,
  .feed-search__toggle,
  .feed-search__clear,
  .feed-filter {
    transition: none;
  }
  .feed-tabs__tab.is-active::after {
    animation: none;
  }
}
</style>
