<script setup>
import { computed } from "vue";
import { Layers } from "@/icons";
import { useRabtaSyncStore } from "@/stores/rabtaSync";

const rabtaSync = useRabtaSyncStore();

const auditPct = computed(() => {
  const val = Number(rabtaSync.repair?.inventoryPct ?? 0);
  return Math.min(100, Math.max(0, Math.round(val)));
});

const statusMeta = computed(() => {
  const r = rabtaSync.repair || {};
  if (r.singleRelay) return { label: "Single server", tone: "neutral" };
  if (r.auditInProgress) return { label: "Auditing…", tone: "info" };
  if ((r.pendingRepairs || 0) > 0 || (r.missingEvents || 0) > 0) {
    return { label: "Repairing", tone: "warning" };
  }
  if (r.hasCompletedAudit) return { label: "Healthy", tone: "success" };
  return { label: "Standby", tone: "neutral" };
});

const facts = computed(() => {
  const r = rabtaSync.repair || {};
  const list = [
    {
      key: "ranges",
      label: "Periods checked",
      value: r.rangesCompleted || 0,
      hint: "Time ranges fully audited",
      warn: false,
    },
    {
      key: "pages",
      label: "Batches read",
      value: r.inventoryPages || 0,
      hint: "Inventory pages scanned",
      warn: false,
    },
    {
      key: "missing",
      label: "Missing found",
      value: r.missingEvents || 0,
      hint: "Missing copies detected",
      warn: (r.missingEvents || 0) > 0,
    },
    {
      key: "tries",
      label: "Repair tries",
      value: r.repairsAttempted || 0,
      hint: "Repair attempts this round",
      warn: false,
    },
    {
      key: "pending",
      label: "Waiting to repair",
      value: r.pendingRepairs || 0,
      hint: "Queued missing copies",
      warn: (r.pendingRepairs || 0) > 0,
    },
    {
      key: "quota",
      label: "Quota-safe blobs",
      value: r.blobsSkippedQuota || 0,
      hint: "Skipped because target node was full",
      warn: false,
    },
    {
      key: "resumed",
      label: "Downloads resumed",
      value: r.blobsResumed || 0,
      hint: "Partial blob downloads continued",
      warn: false,
    },
  ];
  if ((r.incompleteRelays || 0) > 0) {
    list.push({
      key: "incomplete",
      label: "Incomplete nodes",
      value: r.incompleteRelays,
      hint: "Servers queued for another check",
      warn: true,
    });
  }
  if ((r.batteryBackoffs || 0) > 0) {
    list.push({
      key: "battery",
      label: "Battery backoffs",
      value: r.batteryBackoffs,
      hint: "Checks paused to save battery",
      warn: true,
    });
  }
  return list;
});
</script>

<template>
  <section class="audit-card" aria-label="Audit and repair telemetry">
    <header class="audit-card__head">
      <div class="audit-card__title-group">
        <span class="audit-card__icon-wrap" aria-hidden="true">
          <Layers class="audit-card__icon" :stroke-width="1.9" />
        </span>
        <div>
          <h2 class="audit-card__title">Audit &amp; repair</h2>
          <p class="audit-card__sub">Range bisection &amp; missing-copy queue</p>
        </div>
      </div>

      <span class="audit-pill" :class="`audit-pill--${statusMeta.tone}`">
        {{ statusMeta.label }}
      </span>
    </header>

    <div class="audit-progress">
      <div class="audit-progress__top">
        <span class="audit-progress__label">History audited</span>
        <span class="audit-progress__pct">{{ auditPct }}%</span>
      </div>
      <div
        class="audit-progress__track"
        role="progressbar"
        aria-label="History audit progress"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="auditPct"
      >
        <span
          class="audit-progress__fill"
          :class="{ 'is-active': rabtaSync.repair?.auditInProgress }"
          :style="{ width: `${auditPct}%` }"
        />
      </div>
    </div>

    <dl class="audit-grid">
      <div
        v-for="fact in facts"
        :key="fact.key"
        class="audit-cell"
        :class="{ 'audit-cell--warn': fact.warn }"
        :title="fact.hint"
      >
        <dt class="audit-cell__label">{{ fact.label }}</dt>
        <dd class="audit-cell__value">{{ fact.value.toLocaleString() }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.audit-card {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  overflow: hidden;
  animation: ledger-rise 420ms var(--app-ease-emphasized) 130ms both;
}

.audit-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 15px 18px;
  border-bottom: 1px solid var(--app-border);
}

.audit-card__title-group {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.audit-card__icon-wrap {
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

.audit-card__icon {
  width: 15px;
  height: 15px;
}

.audit-card__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--app-text);
  letter-spacing: -0.01em;
}

.audit-card__sub {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--app-muted-2);
}

.audit-pill {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 9px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: var(--app-bg-soft);
  font-size: var(--app-text-label);
  font-weight: 500;
  color: var(--app-muted);
  white-space: nowrap;
}

.audit-pill--success {
  border-color: color-mix(in srgb, var(--app-success) 32%, transparent);
  background: var(--app-success-soft);
  color: var(--app-success);
}

.audit-pill--warning {
  border-color: color-mix(in srgb, var(--app-warning) 36%, transparent);
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

.audit-pill--info {
  border-color: color-mix(in srgb, var(--app-primary) 32%, transparent);
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

.audit-progress {
  padding: 13px 18px;
  border-bottom: 1px solid var(--app-border);
  background: var(--app-bg-soft);
}

.audit-progress__top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 7px;
}

.audit-progress__label {
  font-size: 12px;
  color: var(--app-muted);
}

.audit-progress__pct {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
  color: var(--app-text);
  font-variant-numeric: tabular-nums;
}

.audit-progress__track {
  height: 6px;
  border-radius: 999px;
  background: var(--app-border);
  overflow: hidden;
}

.audit-progress__fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--app-primary);
  transition: width 500ms var(--app-ease-emphasized);
}

.audit-progress__fill.is-active {
  background: linear-gradient(
    90deg,
    var(--app-primary),
    color-mix(in srgb, var(--app-primary) 65%, #fff),
    var(--app-primary)
  );
  background-size: 200% 100%;
  animation: audit-shimmer 1.8s linear infinite;
}

.audit-grid {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
  padding: 14px 18px 18px;
}

.audit-cell {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-bg-soft);
}

.audit-cell--warn {
  border-color: color-mix(in srgb, var(--app-warning) 35%, var(--app-border));
  background: var(--app-warning-soft);
}

.audit-cell__label {
  font-size: 11.5px;
  color: var(--app-muted);
}

.audit-cell__value {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 600;
  color: var(--app-text);
  font-variant-numeric: tabular-nums;
}

.audit-cell--warn .audit-cell__value {
  color: var(--app-warning);
}

@keyframes audit-shimmer {
  from {
    background-position: 200% 0;
  }
  to {
    background-position: -200% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .audit-card,
  .audit-progress__fill.is-active {
    animation: none;
  }

  .audit-progress__fill {
    transition: none;
  }
}
</style>
