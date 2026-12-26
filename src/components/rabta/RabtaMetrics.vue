<script setup>
import { computed } from "vue";
import { Clock, Database, HardDrive, ShieldCheck } from "@/icons";
import { DEFAULT_RELAYS } from "@/config/servers";
import { useRabtaSyncStore } from "@/stores/rabtaSync";

const rabtaSync = useRabtaSyncStore();

defineProps({
  localEventsCount: { type: Number, default: null },
});

const consistencyTone = computed(() => {
  if (rabtaSync.repair?.singleRelay) return "neutral";
  if (!rabtaSync.repair?.hasCompletedAudit) return "info";
  const pct = rabtaSync.consistencyPct;
  if (pct >= 95) return "success";
  if (pct >= 70) return "warning";
  return "danger";
});

const consistencyLabel = computed(() => {
  if (rabtaSync.repair?.singleRelay) return "Single server";
  if ((rabtaSync.repair?.inventoryPct ?? 0) >= 100) {
    return `${rabtaSync.consistencyPct}% matched`;
  }
  if (rabtaSync.repair?.hasCompletedAudit) {
    return `${rabtaSync.repair?.inventoryPct ?? 0}% audited`;
  }
  return "Auditing history…";
});

// Hand-drawn SVG mesh topology positions: central hub + evenly placed server nodes
const topologyNodes = computed(() => {
  const list = rabtaSync.servers?.length
    ? rabtaSync.servers
    : DEFAULT_RELAYS.map((url) => ({ url, online: null }));
  const count = Math.max(1, list.length);
  const cx = 136;
  const cy = 62;
  const rx = count === 1 ? 0 : 88;
  const ry = count <= 2 ? 0 : 40;

  return list.slice(0, 6).map((s, i) => {
    const angle =
      count === 1
        ? -Math.PI / 2
        : count === 2
          ? i === 0
            ? Math.PI
            : 0
          : -Math.PI / 2 + (i * 2 * Math.PI) / count;
    const x = cx + Math.cos(angle) * rx;
    const y = cy + Math.sin(angle) * ry;
    const host = String(s.url || "")
      .replace(/^https?:\/\//i, "")
      .split("/")[0]
      .split(":")[0];
    const shortLabel = host.length > 14 ? `${host.slice(0, 12)}…` : host;
    const state =
      s.online === true ? "online" : s.online === false ? "offline" : "probing";
    return {
      key: s.url || i,
      x: x.toFixed(1),
      y: y.toFixed(1),
      label: shortLabel || `node-${i + 1}`,
      state,
      delay: `${i * 0.25}s`,
    };
  });
});

// Mesh chords between adjacent nodes so it reads as a true peer-to-peer mesh
const topologyEdges = computed(() => {
  const nodes = topologyNodes.value;
  if (nodes.length < 2) return [];
  const edges = [];
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    if (nodes.length === 2 && i === 1) break;
    const active = a.state === "online" && b.state === "online";
    edges.push({
      key: `${a.key}-${b.key}`,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      active,
      delay: `${i * 0.3}s`,
    });
  }
  return edges;
});

function formatAgo(ts) {
  if (!ts) return "—";
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}
</script>

<template>
  <section class="sync-overview" aria-label="Replication overview">
    <div class="sync-hero" :class="{ 'sync-hero--live': rabtaSync.isSyncing }">
      <div class="sync-hero__copy">
        <div class="sync-hero__eyebrow">
          <span
            class="sync-hero__dot"
            :class="{
              'sync-hero__dot--live': rabtaSync.isSyncing,
              'sync-hero__dot--paused': !rabtaSync.isAutoSync,
              'sync-hero__dot--error': rabtaSync.status === 'error',
            }"
            aria-hidden="true"
          />
          <span>
            {{
              rabtaSync.isSyncing
                ? "Replicating across mesh"
                : !rabtaSync.isAutoSync
                  ? "Auto-sync paused"
                  : `${rabtaSync.onlineServers} of ${rabtaSync.totalServers} servers online`
            }}
          </span>
        </div>

        <div class="sync-hero__metric">
          <span
            class="sync-hero__value"
            title="Distinct encrypted items discovered across your servers"
          >
            {{ rabtaSync.ourTotalEvents.toLocaleString() }}
          </span>
          <span class="sync-hero__unit">items across mesh</span>
          <span class="sync-pill" :class="`sync-pill--${consistencyTone}`">
            {{ consistencyLabel }}
          </span>
        </div>

        <div class="sync-hero__meta">
          <span class="sync-chip">{{ rabtaSync.ourOutboundEvents.toLocaleString() }} sent</span>
          <span class="sync-chip">{{ rabtaSync.ourInboundEvents.toLocaleString() }} received</span>
          <span v-if="localEventsCount != null" class="sync-chip">
            {{ localEventsCount.toLocaleString() }} on this device
          </span>
        </div>
      </div>

      <!-- Hand-drawn SVG live mesh topology -->
      <div class="sync-mesh" aria-hidden="true">
        <svg class="sync-mesh__svg" viewBox="0 0 272 124">
          <!-- Peer-to-peer mesh ring edges -->
          <line
            v-for="edge in topologyEdges"
            :key="edge.key"
            class="sync-mesh__edge"
            :class="{
              'sync-mesh__edge--active': edge.active,
              'sync-mesh__edge--flowing': edge.active && rabtaSync.isSyncing,
            }"
            :style="{ animationDelay: edge.delay }"
            :x1="edge.x1"
            :y1="edge.y1"
            :x2="edge.x2"
            :y2="edge.y2"
          />

          <!-- Hub spokes -->
          <line
            v-for="node in topologyNodes"
            :key="`spoke-${node.key}`"
            class="sync-mesh__spoke"
            :class="{
              'sync-mesh__spoke--online': node.state === 'online',
              'sync-mesh__spoke--flowing': node.state === 'online' && rabtaSync.isSyncing,
            }"
            :style="{ animationDelay: node.delay }"
            x1="136"
            y1="62"
            :x2="node.x"
            :y2="node.y"
          />

          <!-- Central hub (this device) -->
          <g class="sync-mesh__hub">
            <circle class="sync-mesh__hub-ring" cx="136" cy="62" r="16" />
            <circle
              v-if="rabtaSync.isSyncing"
              class="sync-mesh__hub-pulse"
              cx="136"
              cy="62"
              r="16"
            />
            <circle class="sync-mesh__hub-core" cx="136" cy="62" r="7" />
          </g>

          <!-- Server nodes -->
          <g
            v-for="node in topologyNodes"
            :key="`node-${node.key}`"
            class="sync-mesh__node"
            :class="`sync-mesh__node--${node.state}`"
          >
            <circle class="sync-mesh__node-halo" :cx="node.x" :cy="node.y" r="12" />
            <circle class="sync-mesh__node-dot" :cx="node.x" :cy="node.y" r="5.5" />
          </g>
        </svg>
        <span class="sync-mesh__caption">
          {{ rabtaSync.onlineServers }}/{{ rabtaSync.totalServers }} nodes active
        </span>
      </div>
    </div>

    <!-- 4 KPI tiles -->
    <div class="sync-kpis">
      <div class="sync-kpi">
        <div class="sync-kpi__head">
          <ShieldCheck class="sync-kpi__icon" :stroke-width="1.9" aria-hidden="true" />
          <span class="sync-kpi__label">Match rate</span>
        </div>
        <div class="sync-kpi__value">
          {{
            rabtaSync.repair?.singleRelay
              ? "—"
              : rabtaSync.repair?.hasCompletedAudit
                ? `${rabtaSync.consistencyPct}%`
                : "—"
          }}
        </div>
        <p class="sync-kpi__note">
          {{
            rabtaSync.repair?.singleRelay
              ? "Add a second node to compare"
              : !rabtaSync.repair?.hasCompletedAudit
                ? "Inventory audit running"
                : rabtaSync.consistencyPct === 100
                  ? "Zero gaps in checked range"
                  : "Repairing missing copies"
          }}
        </p>
      </div>

      <div class="sync-kpi">
        <div class="sync-kpi__head">
          <Database class="sync-kpi__icon" :stroke-width="1.9" aria-hidden="true" />
          <span class="sync-kpi__label">Events synced</span>
        </div>
        <div class="sync-kpi__value">
          <span>{{ rabtaSync.totalEventsSynced.toLocaleString() }}</span>
          <span v-if="rabtaSync.eventsSynced > 0" class="sync-kpi__delta">
            +{{ rabtaSync.eventsSynced }}
          </span>
        </div>
        <p class="sync-kpi__note">Missing events replicated</p>
      </div>

      <div class="sync-kpi">
        <div class="sync-kpi__head">
          <HardDrive class="sync-kpi__icon" :stroke-width="1.9" aria-hidden="true" />
          <span class="sync-kpi__label">Blobs synced</span>
        </div>
        <div class="sync-kpi__value">
          <span>{{ rabtaSync.totalBlobsSynced.toLocaleString() }}</span>
          <span v-if="rabtaSync.blobsSynced > 0" class="sync-kpi__delta">
            +{{ rabtaSync.blobsSynced }}
          </span>
        </div>
        <p
          v-if="rabtaSync.totalBlobsSkippedQuota > 0"
          class="sync-kpi__note sync-kpi__note--warning"
          :title="`${rabtaSync.totalBlobsSkippedQuota} blobs skipped due to server storage limit`"
        >
          {{ rabtaSync.totalBlobsSkippedQuota }} quota-safe skipped
        </p>
        <p v-else class="sync-kpi__note">
          {{ rabtaSync.totalBlobsResumed }} resumed downloads
        </p>
      </div>

      <div class="sync-kpi">
        <div class="sync-kpi__head">
          <Clock class="sync-kpi__icon" :stroke-width="1.9" aria-hidden="true" />
          <span class="sync-kpi__label">Round #{{ rabtaSync.round || 0 }}</span>
        </div>
        <div class="sync-kpi__value">{{ formatAgo(rabtaSync.lastSyncAt) }}</div>
        <p class="sync-kpi__note">
          {{ rabtaSync.durationMs ? `Completed in ${rabtaSync.durationMs}ms` : "Waiting for first cycle" }}
        </p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sync-overview {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
}

.sync-hero {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background:
    radial-gradient(
      360px 180px at 88% 50%,
      color-mix(in srgb, var(--app-primary) 9%, transparent),
      transparent 72%
    ),
    var(--app-surface);
  overflow: hidden;
  animation: ledger-rise 380ms var(--app-ease-emphasized) both;
}

.sync-hero--live {
  border-color: color-mix(in srgb, var(--app-primary) 36%, var(--app-border));
}

@media (min-width: 48rem) {
  .sync-hero {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: var(--app-space-5);
    padding: var(--app-space-5) var(--app-space-6);
  }
}

.sync-hero__copy {
  flex: 1;
  min-width: 0;
}

.sync-hero__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--app-primary);
}

.sync-hero__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--app-success);
  flex-shrink: 0;
}

.sync-hero__dot--live {
  background: var(--app-warning);
  animation: ledger-dot-pulse 1.3s ease-out infinite;
}

.sync-hero__dot--paused {
  background: var(--app-muted-2);
}

.sync-hero__dot--error {
  background: var(--app-danger);
}

.sync-hero__metric {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 12px;
  margin-top: 10px;
}

.sync-hero__value {
  font-size: clamp(2rem, 4.5vw, 2.75rem);
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.035em;
  color: var(--app-text);
  font-variant-numeric: tabular-nums;
}

.sync-hero__unit {
  font-size: 14px;
  color: var(--app-muted);
}

.sync-pill {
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

.sync-pill--success {
  border-color: color-mix(in srgb, var(--app-success) 32%, transparent);
  background: var(--app-success-soft);
  color: var(--app-success);
}

.sync-pill--warning {
  border-color: color-mix(in srgb, var(--app-warning) 36%, transparent);
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

.sync-pill--danger {
  border-color: color-mix(in srgb, var(--app-danger) 36%, transparent);
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.sync-pill--info {
  border-color: color-mix(in srgb, var(--app-primary) 30%, transparent);
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

.sync-hero__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: var(--app-space-4);
}

.sync-chip {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: var(--app-bg-soft);
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted);
  font-variant-numeric: tabular-nums;
}

/* Custom hand-drawn SVG live mesh topology */
.sync-mesh {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  padding: 6px 10px 4px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg-soft);
}

@media (min-width: 48rem) {
  .sync-mesh {
    width: 264px;
    border-color: color-mix(in srgb, var(--app-border) 80%, transparent);
    background: color-mix(in srgb, var(--app-bg-soft) 72%, transparent);
  }
}

.sync-mesh__svg {
  width: 100%;
  max-width: 272px;
  height: auto;
  display: block;
}

.sync-mesh__edge,
.sync-mesh__spoke {
  stroke: var(--app-border-strong);
  stroke-width: 1.25;
  stroke-dasharray: 3 4;
  opacity: 0.5;
}

.sync-mesh__edge--active,
.sync-mesh__spoke--online {
  stroke: var(--app-primary);
  opacity: 0.45;
}

.sync-mesh__edge--flowing,
.sync-mesh__spoke--flowing {
  stroke-dasharray: 4 5;
  opacity: 0.9;
  animation: mesh-flow 1.1s linear infinite;
}

.sync-mesh__hub-ring {
  fill: var(--app-primary-soft);
  stroke: color-mix(in srgb, var(--app-primary) 42%, transparent);
  stroke-width: 1.4;
}

.sync-mesh__hub-pulse {
  fill: none;
  stroke: var(--app-primary);
  stroke-width: 1.5;
  transform-origin: 136px 62px;
  animation: mesh-pulse 1.8s ease-out infinite;
}

.sync-mesh__hub-core {
  fill: var(--app-primary);
}

.sync-mesh__node-halo {
  fill: var(--app-surface);
  stroke: var(--app-border-strong);
  stroke-width: 1.2;
}

.sync-mesh__node--online .sync-mesh__node-halo {
  stroke: color-mix(in srgb, var(--app-success) 50%, transparent);
}

.sync-mesh__node--offline .sync-mesh__node-halo {
  stroke: color-mix(in srgb, var(--app-danger) 50%, transparent);
}

.sync-mesh__node--probing .sync-mesh__node-halo {
  stroke: color-mix(in srgb, var(--app-warning) 50%, transparent);
}

.sync-mesh__node-dot {
  fill: var(--app-muted-2);
}

.sync-mesh__node--online .sync-mesh__node-dot {
  fill: var(--app-success);
}

.sync-mesh__node--offline .sync-mesh__node-dot {
  fill: var(--app-danger);
}

.sync-mesh__node--probing .sync-mesh__node-dot {
  fill: var(--app-warning);
  animation: ledger-dot-pulse 1.4s ease-out infinite;
}

.sync-mesh__caption {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}

/* 4 KPI tiles */
.sync-kpis {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--app-space-3);
  animation: ledger-rise 420ms var(--app-ease-emphasized) 60ms both;
}

@media (min-width: 48rem) {
  .sync-kpis {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.sync-kpi {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}

.sync-kpi__head {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--app-muted);
}

.sync-kpi__icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  color: var(--app-primary);
}

.sync-kpi__label {
  font-size: 12px;
  font-weight: 500;
  color: var(--app-muted);
}

.sync-kpi__value {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  font-size: 22px;
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.025em;
  color: var(--app-text);
  font-variant-numeric: tabular-nums;
}

.sync-kpi__delta {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--app-success-soft);
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  color: var(--app-success);
}

.sync-kpi__note {
  margin: 0;
  font-size: 11.5px;
  color: var(--app-muted-2);
}

.sync-kpi__note--warning {
  color: var(--app-warning);
}

@keyframes mesh-flow {
  from {
    stroke-dashoffset: 18;
  }
  to {
    stroke-dashoffset: 0;
  }
}

@keyframes mesh-pulse {
  0% {
    opacity: 0.7;
    transform: scale(1);
  }
  100% {
    opacity: 0;
    transform: scale(1.8);
  }
}

@media (hover: hover) {
  .sync-kpi:hover {
    border-color: var(--app-border-strong);
  }
}

@media (prefers-reduced-motion: reduce) {
  .sync-hero,
  .sync-kpis,
  .sync-hero__dot--live,
  .sync-mesh__edge--flowing,
  .sync-mesh__spoke--flowing,
  .sync-mesh__hub-pulse,
  .sync-mesh__node--probing .sync-mesh__node-dot {
    animation: none;
  }

  .sync-kpi {
    transition: none;
  }
}
</style>
