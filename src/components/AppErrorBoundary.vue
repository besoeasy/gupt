<script setup>
import { onErrorCaptured, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { CircleX } from "@/icons";

// Contains render/setup failures from a route subtree (e.g. a malformed
// relay payload reaching the Rabta sync table) so one bad page cannot
// blank the whole app. Navigating away clears the error; Retry remounts
// the subtree in place.
const error = ref(null);

onErrorCaptured((err) => {
  error.value = err;
  return false;
});

const route = useRoute();
watch(
  () => route.fullPath,
  () => {
    error.value = null;
  },
);

function retry() {
  error.value = null;
}

function reload() {
  window.location.reload();
}
</script>

<template>
  <slot v-if="!error" />
  <div v-else class="error-boundary" role="alert">
    <CircleX class="error-boundary__icon" :stroke-width="1.8" aria-hidden="true" />
    <div class="error-boundary__body">
      <h2 class="error-boundary__title">This page hit an error</h2>
      <p class="error-boundary__message">
        {{ error?.message || "Something went wrong while loading this page." }}
      </p>
      <div class="error-boundary__actions">
        <button type="button" class="error-boundary__button" @click="retry">Try again</button>
        <button type="button" class="error-boundary__button" @click="reload">Reload page</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.error-boundary {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  margin: var(--app-space-4);
  padding: var(--app-space-4);
  border: 1px solid color-mix(in oklab, var(--app-danger) 34%, transparent);
  border-radius: var(--app-radius-sm);
  background-color: var(--app-danger-soft);
  color: var(--app-text);
}

.error-boundary__icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--app-danger);
}

.error-boundary__body {
  min-width: 0;
}

.error-boundary__title {
  margin: 0;
  font-size: var(--app-text-body);
}

.error-boundary__message {
  margin: var(--app-space-2) 0 0;
  font-size: var(--app-text-meta);
  line-height: var(--app-leading-body);
  overflow-wrap: anywhere;
}

.error-boundary__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--app-space-2);
  margin-top: var(--app-space-3);
}

.error-boundary__button {
  min-height: 36px;
  padding-inline: var(--app-space-4);
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-sm);
  background-color: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-text);
  cursor: pointer;
  transition:
    color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard);
}

@media (hover: hover) {
  .error-boundary__button:hover {
    border-color: var(--app-text);
    background-color: var(--app-text);
    color: var(--app-bg);
  }
}

@media (pointer: coarse) {
  .error-boundary__button {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .error-boundary__button {
    transition: none;
  }
}
</style>
