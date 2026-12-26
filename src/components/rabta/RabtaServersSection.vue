<script setup>
import { ref } from "vue";
import { Plus, Server } from "@/icons";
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
  <section class="nodes-card" aria-label="Connected mesh nodes">
    <header class="nodes-card__head">
      <div class="nodes-card__title-group">
        <span class="nodes-card__icon-wrap" aria-hidden="true">
          <Server class="nodes-card__icon" :stroke-width="1.9" />
        </span>
        <div>
          <h2 class="nodes-card__title">Connected mesh nodes</h2>
          <p class="nodes-card__sub">Core relays and any custom Rabta servers you add</p>
        </div>
      </div>

      <span class="nodes-card__pill">
        {{ rabtaSync.onlineServers }} / {{ rabtaSync.totalServers }} online
      </span>
    </header>

    <RabtaServerTable
      :servers="rabtaSync.servers"
      :default-relays="DEFAULT_RELAYS"
      @remove="handleRemoveServer"
    />

    <footer class="nodes-add">
      <div class="nodes-add__row">
        <input
          v-model="newServerUrl"
          type="url"
          placeholder="https://my-rabta-node.example.com"
          class="nodes-add__field"
          aria-label="New relay URL"
          @keydown.enter="handleAddServer"
        />
        <button
          type="button"
          :disabled="!newServerUrl.trim() || isAdding"
          class="nodes-add__btn"
          @click="handleAddServer"
        >
          <Plus class="nodes-add__btn-icon" :stroke-width="2" aria-hidden="true" />
          <span>Add node</span>
        </button>
      </div>
      <p v-if="addError" class="nodes-add__error">{{ addError }}</p>
    </footer>
  </section>
</template>

<style scoped>
.nodes-card {
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  overflow: hidden;
  animation: ledger-rise 420ms var(--app-ease-emphasized) 160ms both;
}

.nodes-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 15px 18px;
  border-bottom: 1px solid var(--app-border);
}

.nodes-card__title-group {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.nodes-card__icon-wrap {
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

.nodes-card__icon {
  width: 15px;
  height: 15px;
}

.nodes-card__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--app-text);
  letter-spacing: -0.01em;
}

.nodes-card__sub {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--app-muted-2);
}

.nodes-card__pill {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 10px;
  border: 1px solid var(--app-border);
  border-radius: 999px;
  background: var(--app-bg-soft);
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted);
  font-variant-numeric: tabular-nums;
}

.nodes-add {
  padding: 13px 18px;
  border-top: 1px solid var(--app-border);
  background: var(--app-bg-soft);
}

.nodes-add__row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.nodes-add__field {
  flex: 1;
  min-width: 12rem;
  height: 36px;
  padding-inline: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--app-text);
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}

.nodes-add__field::placeholder {
  color: var(--app-muted-2);
}

.nodes-add__field:focus-visible {
  outline: none;
  border-color: var(--app-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--app-primary) 16%, transparent);
}

.nodes-add__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px;
  border: 1px solid color-mix(in srgb, var(--app-primary) 35%, transparent);
  border-radius: var(--app-radius-md);
  background: var(--app-primary-soft);
  font-family: var(--font-sans);
  font-size: 12.5px;
  font-weight: 500;
  color: var(--app-primary);
  white-space: nowrap;
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

.nodes-add__btn:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 2px;
}

.nodes-add__btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.nodes-add__btn-icon {
  width: 14px;
  height: 14px;
}

.nodes-add__error {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--app-danger);
}

@media (max-width: 30rem) {
  .nodes-add__btn {
    width: 100%;
  }
}

@media (hover: hover) {
  .nodes-add__btn:not(:disabled):hover {
    border-color: var(--app-primary);
  }
}

@media (pointer: coarse) {
  .nodes-add__field,
  .nodes-add__btn {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .nodes-card {
    animation: none;
  }

  .nodes-add__field,
  .nodes-add__btn {
    transition: none;
  }
}
</style>
