<script setup>
defineProps({
  modelValue: { type: String, default: "newest" },
  options: { type: Array, required: true },
});

defineEmits(["update:modelValue"]);
</script>

<template>
  <div class="vault-sort" role="group" aria-label="Sort">
    <span class="vault-sort__label" aria-hidden="true">Sort</span>
    <div class="vault-sort__chips">
      <button
        v-for="option in options"
        :key="option.id"
        type="button"
        class="vault-sort__chip"
        :class="{ 'vault-sort__chip--on': modelValue === option.id }"
        :aria-pressed="modelValue === option.id"
        @click="$emit('update:modelValue', option.id)"
      >
        {{ option.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.vault-sort {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
}

.vault-sort__label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.vault-sort__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.vault-sort__chip {
  min-height: 26px;
  padding-inline: 8px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.03em;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.vault-sort__chip--on {
  border-color: var(--app-border-strong);
  background: var(--app-surface-soft);
  color: var(--app-text);
}

@media (hover: hover) {
  .vault-sort__chip:not(.vault-sort__chip--on):hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
}

@media (pointer: coarse) {
  .vault-sort__chip {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .vault-sort__chip {
    transition: none;
  }
}
</style>
