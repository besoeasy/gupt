import { computed, ref } from "vue";

/**
 * Collects the tags used across one vault collection and offers the ones
 * not yet picked, most-used first. Load failures are ignored because
 * suggestions are only a convenience.
 */
export function useTagSuggestions({ getCached, fetchLive, selected }) {
  const availableTags = ref([]);

  const suggestedTags = computed(() => {
    const chosen = new Set(selected.value || []);
    return availableTags.value.filter((tag) => !chosen.has(tag));
  });

  async function loadTagSuggestions() {
    try {
      const cached = await getCached();
      let items = cached?.items || [];
      if (!items.length) items = (await fetchLive()) || [];
      const counts = new Map();
      for (const item of items) {
        for (const tag of item.tags || []) {
          counts.set(tag, (counts.get(tag) || 0) + 1);
        }
      }
      availableTags.value = [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([tag]) => tag);
    } catch {
      availableTags.value = [];
    }
  }

  return { suggestedTags, loadTagSuggestions };
}
