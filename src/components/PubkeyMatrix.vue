<script setup>
import { computed } from "vue";
import { pubkeyMatrixCells } from "@/lib/pubkeyMatrix";

const props = defineProps({
  pubkey: { type: String, default: "" },
  // Larger showcase size (30px cells) for the Home rail identity block.
  lg: { type: Boolean, default: false },
});

// 3x3 showcase of the key: one coloured cell per pubkey pair, the pair
// printed in its cell so the derivation is visible at a glance. The
// whole grid is one labelled image; cells themselves are decorative.
const cells = computed(() => pubkeyMatrixCells(props.pubkey));
const label = computed(
  () => `Your key colours: ${cells.value.map((cell) => cell.pair).join(" ")}`,
);
</script>

<template>
  <div
    class="pubkey-matrix"
    :class="{ 'pubkey-matrix--lg': lg }"
    role="img"
    :aria-label="label"
    :title="pubkey || undefined"
  >
    <span
      v-for="(cell, index) in cells"
      :key="index"
      class="pubkey-matrix__cell"
      aria-hidden="true"
      :style="{
        backgroundColor: cell.color,
        '--app-item-delay': `${index * 45}ms`,
      }"
      >{{ cell.pair }}</span
    >
  </div>
</template>

<style scoped>
/* Square cells on the ledger grid: flat colour, mono pair, no rounding. */
.pubkey-matrix {
  display: grid;
  grid-template-columns: repeat(3, 24px);
  gap: 3px;
  flex-shrink: 0;
}

.pubkey-matrix__cell {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 1;
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: rgb(255 255 255 / 0.94);
  text-shadow: 0 1px 2px rgb(0 0 0 / 0.35);
  animation: pubkey-cell-in 420ms var(--app-ease-emphasized) backwards;
  animation-delay: var(--app-item-delay, 0ms);
  transition: transform var(--app-dur-fast) var(--app-ease-standard);
}

@keyframes pubkey-cell-in {
  from {
    opacity: 0;
    transform: scale(0.6);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

.pubkey-matrix--lg {
  grid-template-columns: repeat(3, 30px);
}

.pubkey-matrix--lg .pubkey-matrix__cell {
  font-size: 10px;
}

@media (max-width: 26rem) {
  .pubkey-matrix {
    grid-template-columns: repeat(3, 20px);
  }

  .pubkey-matrix--lg {
    grid-template-columns: repeat(3, 26px);
  }
}

@media (hover: hover) {
  .pubkey-matrix__cell:hover {
    transform: scale(1.12);
  }
}

@media (prefers-reduced-motion: reduce) {
  .pubkey-matrix__cell {
    animation: none;
    transition: none;
  }
}
</style>
