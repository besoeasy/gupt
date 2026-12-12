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
  <AppIcon name="bath" :size="size" :color="color" :stroke-width="strokeWidth" :absolute-stroke-width="absoluteStrokeWidth">
    <path d="M3.5 12.5h17" />
    <path d="M5 12.5v1.8a4.5 4.5 0 0 0 4.5 4.5h5A4.5 4.5 0 0 0 19 14.3v-1.8" />
    <path d="M6.8 12.5V7.8a2.3 2.3 0 0 1 4.6 0" />
    <path d="M7.5 8.2 5.6 6.4" />
    <path d="M7 18.8v1.7M17 18.8v1.7" />
  </AppIcon>
</template>
