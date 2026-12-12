<script setup>
import AppIcon from "./AppIcon.vue";

defineProps({
  size: { type: [Number, String], default: 24 },
  color: { type: String, default: "currentColor" },
  strokeWidth: { type: [Number, String], default: 2 },
  absoluteStrokeWidth: { type: [Boolean, String], default: false },
});
</script>

<!-- Hand-drawn for gupt routine trackers. -->
<template>
  <AppIcon name="utensils" :size="size" :color="color" :stroke-width="strokeWidth" :absolute-stroke-width="absoluteStrokeWidth">
    <path d="M7 3v6M4.8 3v3.4a2.2 2.2 0 0 0 4.4 0V3M7 9v11" />
    <path d="M17 3c-1.4 1.8-2.1 4-2.1 6.2 0 2 .8 3 2.1 3.3V21" />
  </AppIcon>
</template>
