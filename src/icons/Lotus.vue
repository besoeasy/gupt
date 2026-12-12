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
  <AppIcon name="lotus" :size="size" :color="color" :stroke-width="strokeWidth" :absolute-stroke-width="absoluteStrokeWidth">
    <path d="M12 4.2c1.2 1.6 1.9 3.3 1.9 5.1a1.9 1.9 0 0 1-3.8 0c0-1.8.7-3.5 1.9-5.1Z" />
    <path d="M5.4 7.6c1.9.4 3.5 1.3 4.8 2.7a1.9 1.9 0 0 1-2.7 2.6c-1.4-1.3-2.3-3-2.1-5.3Z" />
    <path d="M18.6 7.6c.2 2.3-.7 4-2.1 5.3a1.9 1.9 0 0 1-2.7-2.6c1.3-1.4 2.9-2.3 4.8-2.7Z" />
    <path d="M4 16.5c2.4 1.8 5.1 2.8 8 2.8s5.6-1 8-2.8" />
  </AppIcon>
</template>
