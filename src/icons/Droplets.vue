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
  <AppIcon name="droplets" :size="size" :color="color" :stroke-width="strokeWidth" :absolute-stroke-width="absoluteStrokeWidth">
    <path d="M7.5 12.5c-1.8 2.1-2.9 3.7-2.9 5.2a2.9 2.9 0 0 0 5.8 0c0-1.5-1.1-3.1-2.9-5.2Z" />
    <path d="M15.5 3.8c-2.5 2.9-4 5.1-4 7.2a4 4 0 0 0 8 0c0-2.1-1.5-4.3-4-7.2Z" />
  </AppIcon>
</template>
