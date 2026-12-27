<script setup>
import { computed } from "vue";

const props = defineProps({
  form: { type: Object, default: () => ({}) },
  bodyText: { type: String, default: "" },
});

const displayTitle = computed(() => String(props.form.title || "").trim() || "Untitled note");
</script>

<template>
  <article class="note-sheet">
    <header class="note-sheet__head">
      <h1 class="note-sheet__title">{{ displayTitle }}</h1>
      <div v-if="form.tags?.length" class="note-sheet__tags">
        <span v-for="tag in form.tags" :key="tag" class="note-sheet__tag">#{{ tag }}</span>
      </div>
    </header>

    <div v-if="bodyText" class="note-sheet__body">{{ bodyText }}</div>
    <p v-else class="note-sheet__body note-sheet__body--empty">Empty note content.</p>
  </article>
</template>

<style scoped>
.note-sheet {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}

.note-sheet__head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: var(--app-space-3);
  border-bottom: 1px solid var(--app-border);
}

.note-sheet__title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 500;
  line-height: 1.35;
  letter-spacing: -0.01em;
  color: var(--app-text);
  overflow-wrap: anywhere;
}

.note-sheet__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.note-sheet__tag {
  padding: 2px 6px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  background: var(--app-surface-soft);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  color: var(--app-muted);
}

.note-sheet__body {
  font-size: var(--app-text-body);
  line-height: 1.8;
  color: var(--app-text-soft);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.note-sheet__body--empty {
  font-style: italic;
  color: var(--app-muted-2);
}

@media (min-width: 40rem) {
  .note-sheet {
    padding: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .note-sheet {
    animation: none;
  }
}
</style>
