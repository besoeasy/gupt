import { computed, ref } from "vue";

/** Shared sort choices for the vault lists. */
export const VAULT_SORT_OPTIONS = Object.freeze([
  { id: "newest", label: "Newest" },
  { id: "oldest", label: "Oldest" },
  { id: "title", label: "A–Z" },
  { id: "random", label: "Random" },
]);

function rank(id, seed) {
  // FNV-1a: a stable shuffle rank per item, so Random does not jump on
  // every render and only changes when Random is picked again.
  let hash = 2166136261 ^ seed;
  const text = String(id ?? "");
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Sort a list (ref or computed) without touching the source order.
 * Unknown keys keep the incoming order, so a view can keep its own
 * default ordering (see Tasks' "smart").
 */
export function useVaultSort(
  items,
  {
    titleOf = (item) => item?.title || "",
    timeOf = (item) => Number(item?.updatedAt || item?.createdAt || 0),
    defaultKey = "newest",
    options = VAULT_SORT_OPTIONS,
  } = {},
) {
  const sortKey = ref(defaultKey);
  const randomSeed = ref(1);

  function selectSort(key) {
    // Picking Random again reshuffles instead of doing nothing.
    if (key === "random" && sortKey.value === "random") randomSeed.value += 1;
    sortKey.value = key;
  }

  const sortedItems = computed(() => {
    const list = Array.isArray(items.value) ? [...items.value] : [];
    switch (sortKey.value) {
      case "newest":
        return list.sort((a, b) => timeOf(b) - timeOf(a));
      case "oldest":
        return list.sort((a, b) => timeOf(a) - timeOf(b));
      case "title":
        return list.sort(
          (a, b) =>
            titleOf(a).localeCompare(titleOf(b), undefined, { sensitivity: "base" }) ||
            timeOf(b) - timeOf(a),
        );
      case "random": {
        const seed = randomSeed.value;
        return list.sort((a, b) => rank(a.id, seed) - rank(b.id, seed));
      }
      default:
        return list;
    }
  });

  return { sortKey, sortedItems, selectSort, options };
}
