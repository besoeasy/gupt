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
  <AppIcon name="dumbbell" :size="size" :color="color" :stroke-width="strokeWidth" :absolute-stroke-width="absoluteStrokeWidth">
    <path d="M7 8v8M17 8v8M3.5 10.5v3M20.5 10.5v3" />
    <path d="M7 12h10" />
  </AppIcon>
</template>
