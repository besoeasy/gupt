<script setup>
import { UserCheck } from "@/icons";

const props = defineProps({
  message: { type: Object, required: true },
  name: { type: String, default: "" },
});

const label = () => {
  if (props.message?.mine) return "Contact request accepted — you're now contacts";
  return props.name
    ? `${props.name} accepted your contact request — you're now contacts`
    : "Contact request accepted — you're now contacts";
};
</script>

<template>
  <div class="contact-line">
    <span class="contact-line__chip">
      <UserCheck class="contact-line__icon" :stroke-width="1.9" aria-hidden="true" />
      <span>{{ label() }}</span>
    </span>
  </div>
</template>

<style scoped>
.contact-line {
  display: flex;
  justify-content: center;
  padding: var(--app-space-2) var(--app-space-4);
}

.contact-line__chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border: 1px solid color-mix(in oklab, var(--app-success) 26%, var(--app-border));
  border-radius: 999px;
  background: var(--app-surface);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  color: var(--app-muted);
  text-align: center;
}

.contact-line__icon {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  color: var(--app-success);
}
</style>
