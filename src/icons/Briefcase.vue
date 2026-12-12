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
  <AppIcon name="briefcase" :size="size" :color="color" :stroke-width="strokeWidth" :absolute-stroke-width="absoluteStrokeWidth">
    <rect x="3" y="7.5" width="18" height="12.5" rx="2.5" />
    <path d="M8.5 7.5V6.2A2.2 2.2 0 0 1 10.7 4h2.6a2.2 2.2 0 0 1 2.2 2.2v1.3" />
    <path d="M3 13h18" />
    <path d="M10.2 13h3.6v2.4a.9.9 0 0 1-.9.9h-1.8a.9.9 0 0 1-.9-.9V13Z" />
  </AppIcon>
</template>
