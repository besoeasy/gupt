<script setup>
import { computed } from "vue";
import RoboAvatar from "@/components/RoboAvatar.vue";
import { normalizePubkey } from "@/lib/crypto";

/**
 * A contact face: the deterministic avatar when the record carries a GUPT key,
 * otherwise a quiet monogram plate. Keeps the "avatar from the key itself"
 * promise while still giving unlinked address-book entries a stable mark.
 */
const props = defineProps({
  name: { type: String, default: "" },
  pubkey: { type: String, default: "" },
  size: { type: String, default: "md" },
});

const linkedKey = computed(() => normalizePubkey(props.pubkey));
const initial = computed(() => (String(props.name || "").trim().slice(0, 1) || "?").toUpperCase());
const sizeClass = computed(() => `contact-avatar__plate--${props.size}`);
</script>

<template>
  <RoboAvatar v-if="linkedKey" :pubkey="linkedKey" :alt="name" :size="size" rounded="md" />
  <span v-else :class="['contact-avatar__plate', sizeClass]" aria-hidden="true">{{ initial }}</span>
</template>

<style scoped>
.contact-avatar__plate {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-soft);
  font-family: var(--font-mono);
  font-weight: 600;
  line-height: 1;
  color: var(--app-primary);
  user-select: none;
}

.contact-avatar__plate--sm {
  width: 28px;
  height: 28px;
  font-size: var(--app-text-label);
}

.contact-avatar__plate--md {
  width: 40px;
  height: 40px;
  font-size: 14px;
}

.contact-avatar__plate--lg {
  width: 48px;
  height: 48px;
  font-size: 16px;
}

.contact-avatar__plate--xl {
  width: 64px;
  height: 64px;
  font-size: 20px;
}

.contact-avatar__plate--xxl {
  width: 80px;
  height: 80px;
  font-size: 24px;
}

.contact-avatar__plate--hero {
  width: 96px;
  height: 96px;
  font-size: 30px;
}

@media (max-width: 26rem) {
  .contact-avatar__plate--hero {
    width: 72px;
    height: 72px;
    font-size: 24px;
  }
}
</style>
