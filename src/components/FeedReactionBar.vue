<script setup>
import { computed, ref } from "vue";
import { Smile } from "@/icons";
import { FEED_REACTIONS } from "@/lib/feed";

const props = defineProps({
  counts: { type: Object, default: () => ({}) },
  myReaction: { type: String, default: "" },
  disabled: { type: Boolean, default: false },
});

const emit = defineEmits(["react"]);

const open = ref(false);
const reacted = computed(() => FEED_REACTIONS.filter((emoji) => props.counts?.[emoji]));

function pick(emoji) {
  emit("react", emoji);
  open.value = false;
}
</script>

<template>
  <div class="reaction-bar" @click.stop>
    <button
      v-for="emoji in reacted"
      :key="emoji"
      type="button"
      :disabled="disabled"
      class="reaction-bar__chip"
      :class="{ 'reaction-bar__chip--active': myReaction === emoji }"
      :title="myReaction === emoji ? 'Tap to remove' : 'React'"
      :aria-pressed="myReaction === emoji"
      @click="emit('react', emoji)"
    >
      <span class="reaction-bar__glyph">{{ emoji }}</span>
      <span class="reaction-bar__count">{{ counts[emoji] }}</span>
    </button>

    <button
      type="button"
      :disabled="disabled"
      class="reaction-bar__chip reaction-bar__toggle"
      :aria-expanded="open"
      :aria-haspopup="true"
      title="React"
      @click="open = !open"
    >
      <Smile class="reaction-bar__toggle-icon" :stroke-width="1.9" aria-hidden="true" />
      <span>React</span>
    </button>

    <Transition name="reaction-picker">
      <div
        v-if="open"
        class="reaction-bar__picker"
        role="group"
        aria-label="Choose a reaction"
      >
        <button
          v-for="emoji in FEED_REACTIONS"
          :key="emoji"
          type="button"
          :disabled="disabled"
          class="reaction-bar__pick"
          :class="{ 'reaction-bar__pick--active': myReaction === emoji }"
          :aria-pressed="myReaction === emoji"
          :aria-label="`React with ${emoji}`"
          @click="pick(emoji)"
        >
          {{ emoji }}
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
/* Ledger reactions: quiet hairline chips; the one you chose is filled ink. */
.reaction-bar {
  position: relative;
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.reaction-bar__chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 28px;
  padding: 0 8px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background-color: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    color var(--app-dur-fast) var(--app-ease-standard),
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-swift);
}
.reaction-bar__chip:active {
  transform: scale(0.94);
}
.reaction-bar__chip:disabled {
  opacity: 0.45;
  cursor: default;
}
.reaction-bar__chip--active {
  border-color: var(--app-text);
  background-color: var(--app-text);
  color: var(--app-bg);
}
.reaction-bar__chip:focus-visible,
.reaction-bar__pick:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.reaction-bar__glyph {
  font-size: 13px;
  line-height: 1;
}
.reaction-bar__count {
  font-size: var(--app-text-label);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  color: inherit;
}
.reaction-bar__toggle-icon {
  width: 12px;
  height: 12px;
}
.reaction-bar__picker {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 0;
  z-index: 20;
  display: flex;
  gap: 4px;
  padding: 6px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  transform-origin: bottom left;
}

.reaction-picker-enter-active {
  transition:
    opacity 140ms var(--app-ease-standard),
    transform 220ms var(--app-ease-spring);
}

.reaction-picker-leave-active {
  transition:
    opacity 100ms var(--app-ease-in),
    transform 110ms var(--app-ease-in);
}

.reaction-picker-enter-from,
.reaction-picker-leave-to {
  opacity: 0;
  transform: translateY(4px) scale(0.92);
}
.reaction-bar__pick {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-swift);
}
.reaction-bar__pick:active {
  transform: scale(0.94);
}
.reaction-bar__pick:disabled {
  opacity: 0.45;
  cursor: default;
}
.reaction-bar__pick--active {
  border-color: var(--app-text);
  background: var(--app-text);
}
@media (hover: hover) {
  .reaction-bar__chip:not(.reaction-bar__chip--active, :disabled):hover {
    border-color: var(--app-border-strong);
    background-color: var(--app-surface-soft);
    color: var(--app-text);
    transform: translateY(-1px);
  }
  .reaction-bar__pick:not(.reaction-bar__pick--active, :disabled):hover {
    border-color: var(--app-border);
    background-color: var(--app-surface-soft);
  }
}
@media (pointer: coarse) {
  .reaction-bar__chip,
  .reaction-bar__pick {
    min-height: var(--app-touch-h);
    min-width: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .reaction-bar__chip,
  .reaction-bar__pick {
    transition: none;
  }
  .reaction-picker-enter-active,
  .reaction-picker-leave-active {
    transition: none;
  }
  .reaction-bar__chip:active,
  .reaction-bar__pick:active {
    transform: none;
  }
}
</style>
