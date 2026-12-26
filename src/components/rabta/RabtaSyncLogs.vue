<script setup>
import { computed, ref } from "vue";
import { Terminal, Trash2 } from "@/icons";

const props = defineProps({
  logs: {
    type: Array,
    default: () => [],
  },
});

const emit = defineEmits(["clear"]);

const activeFilter = ref("all");

const counts = computed(() => {
  const c = { all: props.logs.length, info: 0, warn: 0, error: 0 };
  for (const log of props.logs) {
    if (log.level === "error") c.error++;
    else if (log.level === "warn") c.warn++;
    else c.info++;
  }
  return c;
});

const filteredLogs = computed(() => {
  if (activeFilter.value === "all") return props.logs;
  return props.logs.filter((l) =>
    activeFilter.value === "info" ? l.level !== "warn" && l.level !== "error" : l.level === activeFilter.value,
  );
});

const filters = [
  { key: "all", label: "All" },
  { key: "info", label: "Info" },
  { key: "warn", label: "Warn" },
  { key: "error", label: "Error" },
];

function formatTime(ts) {
  if (!ts) return "";
  return new Date(ts).toTimeString().split(" ")[0];
}

function levelTone(level) {
  if (level === "error") return "error";
  if (level === "warn") return "warn";
  return "info";
}
</script>

<template>
  <section class="logs-card" aria-label="Live sync worker logs">
    <header class="logs-card__head">
      <div class="logs-card__title-group">
        <span class="logs-card__icon-wrap" aria-hidden="true">
          <Terminal class="logs-card__icon" :stroke-width="1.9" />
        </span>
        <div>
          <h2 class="logs-card__title">Activity log</h2>
          <p class="logs-card__sub">Real-time output from the background worker</p>
        </div>
      </div>

      <div class="logs-card__controls">
        <div v-if="logs.length" class="logs-filters" role="tablist" aria-label="Filter log level">
          <button
            v-for="f in filters"
            :key="f.key"
            type="button"
            role="tab"
            :aria-selected="activeFilter === f.key"
            class="logs-filter"
            :class="{
              'is-active': activeFilter === f.key,
              [`logs-filter--${f.key}`]: f.key !== 'all',
            }"
            @click="activeFilter = f.key"
          >
            <span>{{ f.label }}</span>
            <span class="logs-filter__count">{{ counts[f.key] }}</span>
          </button>
        </div>

        <button v-if="logs.length" type="button" class="logs-clear" @click="emit('clear')">
          <Trash2 class="logs-clear__icon" :stroke-width="1.9" aria-hidden="true" />
          <span>Clear</span>
        </button>
      </div>
    </header>

    <div v-if="filteredLogs.length" class="logs-list">
      <div v-for="log in filteredLogs" :key="log.id" class="logs-row">
        <span class="logs-row__time">{{ formatTime(log.timestamp) }}</span>
        <span class="logs-row__badge" :class="`logs-row__badge--${levelTone(log.level)}`">
          {{ log.level === "error" ? "ERR" : log.level === "warn" ? "WARN" : "INFO" }}
        </span>
        <span class="logs-row__msg">{{ log.message }}</span>
      </div>
    </div>

    <div v-else class="logs-empty">
      <p class="logs-empty__text">
        {{
          logs.length
            ? `No ${activeFilter} entries in this session.`
            : "Worker idle. Cross-server replication logs will stream here in real time."
        }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.logs-card {
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  overflow: hidden;
  animation: ledger-rise 420ms var(--app-ease-emphasized) 190ms both;
}

.logs-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  padding: 15px 18px;
  border-bottom: 1px solid var(--app-border);
}

.logs-card__title-group {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.logs-card__icon-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: var(--app-radius-sm);
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

.logs-card__icon {
  width: 15px;
  height: 15px;
}

.logs-card__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--app-text);
  letter-spacing: -0.01em;
}

.logs-card__sub {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--app-muted-2);
}

.logs-card__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.logs-filters {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg-soft);
  gap: 2px;
}

.logs-filter {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border: 0;
  border-radius: calc(var(--app-radius-md) - 3px);
  background: transparent;
  font-family: var(--font-sans);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.logs-filter.is-active {
  background: var(--app-surface);
  color: var(--app-text);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}

.logs-filter__count {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}

.logs-filter.is-active .logs-filter__count {
  color: var(--app-primary);
}

.logs-filter--warn.is-active .logs-filter__count {
  color: var(--app-warning);
}

.logs-filter--error.is-active .logs-filter__count {
  color: var(--app-danger);
}

.logs-clear {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: transparent;
  font-family: var(--font-sans);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.logs-clear:focus-visible,
.logs-filter:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.logs-clear__icon {
  width: 13px;
  height: 13px;
}

.logs-list {
  max-height: 300px;
  overflow-y: auto;
  background: var(--app-bg-soft);
}

.logs-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 8px 18px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.5;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.logs-row + .logs-row {
  border-top: 1px solid color-mix(in srgb, var(--app-border) 60%, transparent);
}

.logs-row__time {
  flex-shrink: 0;
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}

.logs-row__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 40px;
  padding: 1px 0;
  border-radius: 4px;
  font-size: var(--app-text-label);
  font-weight: 600;
  letter-spacing: 0.04em;
}

.logs-row__badge--info {
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

.logs-row__badge--warn {
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

.logs-row__badge--error {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.logs-row__msg {
  min-width: 0;
  color: var(--app-text-soft);
  overflow-wrap: anywhere;
}

.logs-empty {
  padding: 28px 18px;
  text-align: center;
  background: var(--app-bg-soft);
}

.logs-empty__text {
  margin: 0;
  font-size: 12.5px;
  color: var(--app-muted-2);
}

@media (hover: hover) {
  .logs-row:hover {
    background: var(--app-surface-raised);
  }

  .logs-filter:hover {
    color: var(--app-text);
  }

  .logs-clear:hover {
    border-color: var(--app-border-strong);
    background: var(--app-bg-soft);
    color: var(--app-text);
  }
}

@media (pointer: coarse) {
  .logs-filter,
  .logs-clear {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .logs-card {
    animation: none;
  }

  .logs-filter,
  .logs-clear,
  .logs-row {
    transition: none;
  }
}
</style>
