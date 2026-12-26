<script setup>
import { computed } from "vue";
import { Trash2 } from "@/icons";
import { DEFAULT_RELAYS } from "@/config/servers";

const props = defineProps({
  servers: {
    type: Array,
    default: () => [],
  },
  defaultRelays: {
    type: Array,
    default: () => [...DEFAULT_RELAYS],
  },
});

const emit = defineEmits(["remove"]);

const displayServers = computed(() => {
  if (props.servers && props.servers.length > 0) {
    return props.servers;
  }
  const fallback =
    props.defaultRelays && props.defaultRelays.length
      ? props.defaultRelays
      : DEFAULT_RELAYS;
  return fallback.map((url) => ({
    url,
    online: null,
    latencyMs: null,
    userEvents: null,
    storage: null,
  }));
});

function cleanUrl(url) {
  return String(url || "").replace(/^https?:\/\//i, "");
}

function formatBytes(bytes) {
  if (bytes == null || !Number.isFinite(bytes)) return "Unlimited";
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = (bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1);
  return `${val} ${units[i]}`;
}

function latencyTone(server) {
  if (server.online === null) return "muted";
  if (!server.online) return "danger";
  const ms = server.latencyMs;
  if (ms == null) return "muted";
  if (ms < 120) return "success";
  if (ms < 300) return "warning";
  return "danger";
}

function isDefaultServer(url) {
  return props.defaultRelays.includes(url) || DEFAULT_RELAYS.includes(url);
}
</script>

<template>
  <div class="node-table-wrap">
    <table class="node-table">
      <thead>
        <tr>
          <th scope="col">Node</th>
          <th scope="col">Latency</th>
          <th scope="col">Events</th>
          <th scope="col" class="col-headroom">Headroom</th>
          <th scope="col" class="col-actions"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="server in displayServers" :key="server.url" class="node-row">
          <td class="cell-node">
            <div class="node-id">
              <span
                class="node-dot"
                :class="{
                  'node-dot--online': server.online === true,
                  'node-dot--offline': server.online === false,
                  'node-dot--probing': server.online === null,
                }"
                aria-hidden="true"
              />
              <div class="node-info">
                <div class="node-info__top">
                  <span class="node-url" :title="server.url">{{ cleanUrl(server.url) }}</span>
                  <span
                    v-if="server.battery?.backedOff"
                    class="node-badge node-badge--warn"
                    :title="`Sync cadence backed off (${server.battery.multiplier}x) for ${server.battery.label}`"
                  >
                    {{ server.battery.label }}
                  </span>
                </div>
                <p v-if="server.online === false && server.error" class="node-err" :title="server.error">
                  {{ server.error }}
                </p>
                <p v-else-if="server.nodeId" class="node-sub" :title="server.nodeId">
                  {{ String(server.nodeId).slice(0, 12) }}…
                </p>
              </div>
            </div>
          </td>

          <td class="cell-latency">
            <span class="latency-pill" :class="`latency-pill--${latencyTone(server)}`">
              <template v-if="server.online === null">Probing…</template>
              <template v-else-if="!server.online">Offline</template>
              <template v-else>{{ server.latencyMs != null ? `${server.latencyMs}ms` : "—" }}</template>
            </span>
          </td>

          <td class="cell-events">
            <span class="events-total">
              {{ server.userEvents != null ? server.userEvents.toLocaleString() : "0" }}
            </span>
            <span
              v-if="server.userOurs != null || server.userInbound != null"
              class="events-split"
              :title="`${server.userOurs || 0} sent · ${server.userInbound || 0} received (Relay total: ${server.liveEvents || 0})`"
            >
              {{ server.userOurs || 0 }}s · {{ server.userInbound || 0 }}r
            </span>
          </td>

          <td class="cell-headroom col-headroom">
            <span v-if="server.storage?.writable === false" class="node-badge node-badge--warn">
              Read-only
            </span>
            <span v-else-if="server.storage" class="headroom-text">
              {{ formatBytes(server.storage.remainingBytes) }}
            </span>
            <span v-else class="headroom-text">—</span>
          </td>

          <td class="cell-actions col-actions">
            <button
              v-if="!isDefaultServer(server.url)"
              type="button"
              class="remove-btn"
              title="Remove server node"
              aria-label="Remove server node"
              @click="emit('remove', server.url)"
            >
              <Trash2 class="remove-btn__icon" :stroke-width="1.9" aria-hidden="true" />
            </button>
            <span v-else class="core-badge" title="Default core mesh node">Core</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.node-table-wrap {
  overflow-x: auto;
}

.node-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.node-table th {
  padding: 10px 18px;
  border-bottom: 1px solid var(--app-border);
  background: var(--app-bg-soft);
  font-size: var(--app-text-label);
  font-weight: 500;
  color: var(--app-muted-2);
  white-space: nowrap;
}

.node-table td {
  padding: 13px 18px;
  vertical-align: middle;
}

.node-row {
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.node-row + .node-row td {
  border-top: 1px solid var(--app-border);
}

.col-actions {
  width: 1%;
  text-align: right;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.node-id {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.node-dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--app-border-strong);
}

.node-dot--online {
  background: var(--app-success);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--app-success) 20%, transparent);
}

.node-dot--offline {
  background: var(--app-danger);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--app-danger) 18%, transparent);
}

.node-dot--probing {
  background: var(--app-warning);
  animation: ledger-dot-pulse 1.4s ease-out infinite;
}

.node-info {
  min-width: 0;
}

.node-info__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.node-url {
  font-size: 13px;
  font-weight: 500;
  color: var(--app-text);
  overflow-wrap: anywhere;
}

.node-sub {
  margin: 2px 0 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
}

.node-err {
  margin: 2px 0 0;
  font-size: var(--app-text-label);
  color: var(--app-danger);
  overflow-wrap: anywhere;
}

.node-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: var(--app-text-label);
  font-weight: 500;
  white-space: nowrap;
}

.node-badge--warn {
  border: 1px solid color-mix(in srgb, var(--app-warning) 35%, transparent);
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

.latency-pill {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.latency-pill--success {
  background: var(--app-success-soft);
  color: var(--app-success);
}

.latency-pill--warning {
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

.latency-pill--danger {
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

.latency-pill--muted {
  background: var(--app-bg-soft);
  color: var(--app-muted-2);
}

.cell-events {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.events-total {
  font-family: var(--font-mono);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--app-text);
}

.events-split {
  margin-left: 6px;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
}

.headroom-text {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--app-muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.core-badge {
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
}

.remove-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 1px solid transparent;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.remove-btn:focus-visible {
  outline: 2px solid var(--app-danger);
  outline-offset: 2px;
}

.remove-btn__icon {
  width: 14px;
  height: 14px;
}

@media (max-width: 38rem) {
  .col-headroom {
    display: none;
  }

  .node-table th,
  .node-table td {
    padding-inline: 12px;
  }
}

@media (hover: hover) {
  .node-row:hover {
    background: var(--app-bg-soft);
  }

  .remove-btn:hover {
    border-color: color-mix(in srgb, var(--app-danger) 35%, transparent);
    background: var(--app-danger-soft);
    color: var(--app-danger);
  }
}

@media (pointer: coarse) {
  .remove-btn {
    width: var(--app-touch-h);
    height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .node-dot--probing {
    animation: none;
  }

  .node-row,
  .remove-btn {
    transition: none;
  }
}
</style>
