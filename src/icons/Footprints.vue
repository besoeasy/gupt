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
  <AppIcon name="footprints" :size="size" :color="color" :stroke-width="strokeWidth" :absolute-stroke-width="absoluteStrokeWidth">
    <path d="M8.2 3.4c1.9.3 2.9 2.3 2.5 4.6-.4 2.1-1.7 3.6-3.6 3.3-1.8-.3-2.9-2.2-2.5-4.4.4-2.1 1.8-3.8 3.6-3.5Z" />
    <path d="M6.2 13.5c1 .2 1.8 1.1 1.6 2-.2.9-1.4 1.4-2.4 1.2-1.1-.2-1.9-1.2-1.7-2.1.2-.9 1.4-1.3 2.5-1.1Z" />
    <path d="M15.8 20.6c-1.9-.3-2.9-2.3-2.5-4.6.4-2.1 1.7-3.6 3.6-3.3 1.8.3 2.9 2.2 2.5 4.4-.4 2.1-1.8 3.8-3.6 3.5Z" />
    <path d="M17.8 10.5c-1-.2-1.8-1.1-1.6-2 .2-.9 1.4-1.4 2.4-1.2 1.1.2 1.9 1.2 1.7 2.1-.2.9-1.4 1.3-2.5 1.1Z" />
  </AppIcon>
</template>
