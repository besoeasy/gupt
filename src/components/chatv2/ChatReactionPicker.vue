<script setup>
import { onBeforeUnmount, ref, useId, watch } from "vue";
import { Smile } from "@/icons";

const REACT_EMOJIS = ["❤️", "👍", "😂", "😮", "😢", "🔥"];

const props = defineProps({
  /** Bubble side, to anchor the picker. */
  mine: { type: Boolean, default: false },
});

const emit = defineEmits(["react"]);

const open = ref(false);
const rootEl = ref(null);
const pickerRef = ref(null);
const pickerId = useId();
// Popover + anchor positioning where available; the absolute panel and the
// outside-press/Escape listeners remain the fallback.
const canAnchor = typeof CSS !== "undefined" && CSS.supports("anchor-name: --a");

function toggle() {
  if (canAnchor) return; // popovertarget already toggled it
  open.value = !open.value;
}

function onToggle(event) {
  open.value = event.newState === "open";
}

function react(emoji) {
  if (canAnchor && pickerRef.value?.matches(":popover-open")) pickerRef.value.hidePopover();
  open.value = false;
  emit("react", emoji);
}

// A picker left open covers the message list: dismiss it on any outside press
// or Escape, the same way the composer menus close.
function onPointerDown(event) {
  if (canAnchor) return;
  if (rootEl.value?.contains(event.target)) return;
  open.value = false;
}

function onKeydown(event) {
  if (canAnchor) return;
  if (event.key === "Escape") open.value = false;
}

watch(open, (isOpen) => {
  if (canAnchor) return;
  if (isOpen) {
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeydown);
  } else {
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("keydown", onKeydown);
  }
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onPointerDown, true);
  document.removeEventListener("keydown", onKeydown);
});
</script>

<template>
  <div ref="rootEl" class="chat-message-bubble__reaction-trigger">
    <button
      type="button"
      @click="toggle"
      class="chat-message-bubble__button-react"
      title="React"
      aria-label="React"
      :popovertarget="canAnchor ? pickerId : undefined"
      :aria-expanded="open"
    >
      <Smile class="chat-message-bubble__smile" :stroke-width="1.8" />
    </button>
    <div
      ref="pickerRef"
      v-show="canAnchor || open"
      :id="pickerId"
      :popover="canAnchor ? 'auto' : undefined"
      class="chat-message-bubble__reaction-picker"
      :class="[
        mine ? 'chat-message-bubble__reaction-picker--mine' : 'chat-message-bubble__reaction-picker--peer',
        { 'chat-message-bubble__reaction-picker--in': open },
      ]"
      @toggle="onToggle"
    >
      <button
        v-for="e in REACT_EMOJIS"
        :key="e"
        type="button"
        @click="react(e)"
        class="chat-message-bubble__emoji"
        :title="e"
      >
        {{ e }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.chat-message-bubble__reaction-trigger {
  position: relative;
}

.chat-message-bubble__button-react {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: var(--app-radius-md);
  padding: 0.25rem;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}

.chat-message-bubble__smile {
  height: 0.875rem;
  width: 0.875rem;
}

.chat-message-bubble__reaction-picker {
  position: absolute;
  bottom: 100%;
  z-index: 20;
  margin-bottom: 0.375rem;
  gap: 0.25rem;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  padding-inline: 0.5rem;
  padding-block: 0.375rem;
  box-shadow: var(--app-shadow);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  background-color: color-mix(in oklab,var(--app-bg-soft) 95%,transparent);
  color: var(--app-text);
  overflow: visible;
}

/* Never set display on a closed popover: the UA hides it with display:none,
   and an author rule would win. Fallback mode has no popover attribute. */
.chat-message-bubble__reaction-picker:not([popover]),
.chat-message-bubble__reaction-picker:popover-open {
  display: flex;
}

.chat-message-bubble__reaction-picker--mine {
  right: 0;
}
.chat-message-bubble__reaction-picker--peer {
  left: 0;
}

/* Popover mode: the panel is in the top layer, tethered to the trigger (the
   popovertarget gives the implicit anchor). */
@supports (position-area: block-start) {
  .chat-message-bubble__reaction-picker {
    position: fixed;
    inset: auto;
    margin: 0 0 0.375rem;
    position-area: block-start span-inline-end;
    position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
  }

  .chat-message-bubble__reaction-picker--mine {
    position-area: block-start span-inline-start;
  }

  .chat-message-bubble__reaction-picker--peer {
    position-area: block-start span-inline-end;
  }
}

.chat-message-bubble__emoji {
  cursor: pointer;
  padding-inline: 0.125rem;
  font-size: 0.8125rem;
  line-height: 1.5;
  transition-property: transform,translate,scale,rotate;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .1s;
}

.chat-message-bubble__reaction-picker--in {
  animation: reaction-picker-in 150ms cubic-bezier(0, 0, 0.2, 1) both;
}

@keyframes reaction-picker-in {
  from {
    opacity: 0;
    translate: 0 0.25rem;
    scale: 90% 90%;
  }
  to {
    opacity: 1;
    translate: 0 0;
    scale: 100% 100%;
  }
}

@media (hover: hover) {
  .chat-message-bubble__button-react:hover {
    background-color: var(--app-surface-raised);
    color: var(--app-warning);
  }
  .chat-message-bubble__emoji:hover {
    scale: 125% 125%;
  }
}
.chat-message-bubble__button-react:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 1px;
}

[data-theme="light"] .chat-message-bubble__button-react {
  color: var(--app-muted);
}

@media (prefers-reduced-motion: reduce) {
  .chat-message-bubble__button-react,
  .chat-message-bubble__emoji {
    transition: none;
  }
  .chat-message-bubble__reaction-picker--in {
    animation: none;
  }
}
</style>
