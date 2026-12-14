<script setup>
import { ref } from "vue";
import { Plus } from "@/icons";
import { DEFAULT_RELAYS } from "@/config/servers";
import RabtaServerTable from "@/components/rabta/RabtaServerTable.vue";
import { useRabtaSyncStore } from "@/stores/rabtaSync";
const rabtaSync = useRabtaSyncStore();

const newServerUrl = ref("");
const addError = ref("");
const isAdding = ref(false);

function handleAddServer() {
  const url = newServerUrl.value.trim().replace(/\/+$/, "");
  addError.value = "";
  if (!url) return;

  if (!/^https?:\/\//i.test(url)) {
    addError.value = "Server URL must start with https:// or http://";
    return;
  }

  isAdding.value = true;
  try {
    // addServer posts the new relay list; the worker audits a changed
    // mesh immediately on config, so no second manual sync is queued.
    rabtaSync.addServer(url);
    newServerUrl.value = "";
  } catch (err) {
    addError.value = err?.message || "Failed to add server";
  } finally {
    isAdding.value = false;
  }
}

function handleRemoveServer(url) {
  rabtaSync.removeServer(url);
}
</script>

<template>
  <section class="mesh-servers">
    <div class="mesh-section-head">
      <h2 class="mesh-section-title">Connected mesh nodes</h2>
      <span class="mesh-section-meta"
        >{{ rabtaSync.onlineServers }} / {{ rabtaSync.totalServers }} online</span
      >
    </div>

    <RabtaServerTable
      :servers="rabtaSync.servers"
      :default-relays="DEFAULT_RELAYS"
      @remove="handleRemoveServer"
    />

    <div class="mesh-add">
      <div class="mesh-add__row">
        <input
          v-model="newServerUrl"
          type="url"
          placeholder="https://my-rabta-node.example.com"
          class="mesh-add__field"
          aria-label="New relay URL"
          @keydown.enter="handleAddServer"
        />
        <button
          type="button"
          :disabled="!newServerUrl.trim() || isAdding"
          class="mesh-action mesh-action--ink"
          @click="handleAddServer"
        >
          <Plus class="mesh-action__icon" :stroke-width="2" aria-hidden="true" />
          Add node
        </button>
      </div>
      <p v-if="addError" class="mesh-add__error">{{ addError }}</p>
    </div>
  </section>
</template>

<style scoped>
.mesh-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 32px;
  padding-inline: 11px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}
.mesh-action__icon {
  width: 12px;
  height: 12px;
}
.mesh-action:disabled {
  opacity: 0.45;
  cursor: default;
}
.mesh-action--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
.mesh-servers {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}
.mesh-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--app-space-2);
}
.mesh-section-title {
  margin: 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
  letter-spacing: var(--app-tracking-heading);
  color: var(--app-text);
}
.mesh-section-meta {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}
.mesh-add {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mesh-add__row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.mesh-add__field {
  flex: 1;
  min-width: 0;
  height: 40px;
  padding-inline: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--app-text);
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}
.mesh-add__field::placeholder {
  color: var(--app-muted-2);
}
.mesh-add__field:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.mesh-add__error {
  margin: 0;
  font-size: 11px;
  color: var(--app-danger);
}
@media (max-width: 30rem) {
  .mesh-add__row .mesh-action {
    width: 100%;
  }
}
@media (hover: hover) {
  .mesh-action:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .mesh-action--ink:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
}
@media (pointer: coarse) {
  .mesh-action {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .mesh-action {
    transition: none;
  }
  .mesh-add__field {
    transition: none;
  }
}
</style>
