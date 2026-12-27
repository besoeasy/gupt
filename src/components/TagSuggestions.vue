<script setup>
import { computed } from "vue";

const props = defineProps({
  tags: { type: Array, default: () => [] },
  query: { type: String, default: "" },
});

const emit = defineEmits(["add"]);

const filteredTags = computed(() => {
  const q = props.query.trim().toLowerCase();
  if (!q) return props.tags;
  return props.tags
    .filter((tag) => tag.toLowerCase().includes(q))
    .map((tag, index) => ({ tag, index, prefix: tag.toLowerCase().startsWith(q) }))
    .sort((a, b) => Number(b.prefix) - Number(a.prefix) || a.index - b.index)
    .map((entry) => entry.tag);
});
</script>

<template>
  <div v-if="filteredTags.length" class="tag-suggest">
    <span class="tag-suggest__label">Existing tags</span>
    <div class="tag-suggest__list">
      <button
        v-for="tag in filteredTags"
        :key="tag"
        type="button"
        class="tag-suggest__chip"
        :aria-label="`Add tag ${tag}`"
        @click="emit('add', tag)"
      >
        <span aria-hidden="true">+</span>#{{ tag }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.tag-suggest {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: 2px;
}

.tag-suggest__label {
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.tag-suggest__list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.tag-suggest__chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 7px;
  border: 1px dashed var(--app-border);
  border-radius: 4px;
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.tag-suggest__chip span {
  color: var(--app-primary);
}

.tag-suggest__chip:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 1px;
}

@media (hover: hover) {
  .tag-suggest__chip:hover {
    border-color: var(--app-primary);
    background: var(--app-primary-soft);
    color: var(--app-text);
  }
}

@media (pointer: coarse) {
  .tag-suggest__chip {
    min-height: 34px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tag-suggest__chip {
    transition: none;
  }
}
</style>
