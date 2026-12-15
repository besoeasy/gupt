<script setup>
import { computed, ref, watch } from "vue";
import { ChevronLeft, ChevronRight, Download, X } from "@/icons";
import { getFileLabel } from "@/lib/chatUtils";
import AppDialog from "@/components/AppDialog.vue";

const props = defineProps({
  open: { type: Boolean, default: false },
  src: { type: String, default: null },
  /** Message whose attachment is shown; used for the image alt text. */
  message: { type: Object, default: null },
  /**
   * Optional gallery: [{ src, message }] shown one at a time with prev/next.
   * When empty, the single `src`/`message` pair above is the only image.
   */
  images: { type: Array, default: () => [] },
});

const emit = defineEmits(["close", "download"]);

const index = defineModel("index", { type: Number, default: 0 });

const list = computed(() =>
  props.images?.length ? props.images : [{ src: props.src, message: props.message }],
);
const clampedIndex = computed(() =>
  Math.min(Math.max(index.value || 0, 0), Math.max(list.value.length - 1, 0)),
);
const current = computed(() => list.value[clampedIndex.value] || {});
const hasMany = computed(() => list.value.length > 1);
const altText = computed(() =>
  current.value.message ? getFileLabel(current.value.message) : current.value.alt || "Attachment",
);

const scale = ref(1);
const offsetX = ref(0);
const offsetY = ref(0);
const isPinching = ref(false);
let pinchStartDist = 0;
let pinchStartScale = 1;
let panStartX = 0;
let panStartY = 0;
let panStartOffsetX = 0;
let panStartOffsetY = 0;
let lastTap = 0;

function reset() {
  scale.value = 1;
  offsetX.value = 0;
  offsetY.value = 0;
  isPinching.value = false;
}

// Opening always starts from a fit-to-screen view, matching the previous
// in-parent `openLightbox()` behaviour.
watch(
  () => props.open,
  (open) => {
    if (open) {
      index.value = clampedIndex.value;
      reset();
    }
  },
);

watch(index, () => reset());

function step(delta) {
  const count = list.value.length;
  if (count < 2) return;
  index.value = ((clampedIndex.value + delta) % count + count) % count;
}

function onKeydown(e) {
  if (e.key === "ArrowLeft") step(-1);
  else if (e.key === "ArrowRight") step(1);
}

function onTouchStart(e) {
  if (e.touches.length === 2) {
    isPinching.value = true;
    const dx = e.touches[1].clientX - e.touches[0].clientX;
    const dy = e.touches[1].clientY - e.touches[0].clientY;
    pinchStartDist = Math.hypot(dx, dy);
    pinchStartScale = scale.value;
  } else if (e.touches.length === 1) {
    isPinching.value = false;
    panStartX = e.touches[0].clientX;
    panStartY = e.touches[0].clientY;
    panStartOffsetX = offsetX.value;
    panStartOffsetY = offsetY.value;
  }
}

function onTouchMove(e) {
  e.preventDefault();
  if (e.touches.length === 2 && isPinching.value) {
    const dx = e.touches[1].clientX - e.touches[0].clientX;
    const dy = e.touches[1].clientY - e.touches[0].clientY;
    const dist = Math.hypot(dx, dy);
    scale.value = Math.min(5, Math.max(0.5, pinchStartScale * (dist / pinchStartDist)));
  } else if (e.touches.length === 1 && !isPinching.value && scale.value > 1) {
    offsetX.value = panStartOffsetX + (e.touches[0].clientX - panStartX);
    offsetY.value = panStartOffsetY + (e.touches[0].clientY - panStartY);
  }
}

function onTouchEnd(e) {
  if (e.touches.length < 2) isPinching.value = false;
}

function onTap() {
  const n = Date.now();
  if (n - lastTap < 300) {
    scale.value = scale.value > 1 ? 1 : 2.5;
    offsetX.value = 0;
    offsetY.value = 0;
  }
  lastTap = n;
}

function close() {
  emit("close");
}

function download() {
  emit("download", current.value.message || null);
}

</script>

<template>
  <AppDialog :open="open" aria-label="Image preview" @close="close">
    <div class="chat-message-bubble__lightbox" @click.self="close" @keydown="onKeydown">
        <div class="chat-message-bubble__lightbox-actions">
          <button
            type="button"
            @click="download"
            class="chat-message-bubble__button-save-image"
            aria-label="Save image to device"
          >
            <Download class="chat-message-bubble__download-4" :stroke-width="2" />
          </button>
          <button
            type="button"
            @click="close"
            class="chat-message-bubble__button-close"
            aria-label="Close"
            autofocus
          >
            <X class="chat-message-bubble__x-2" :stroke-width="2" />
          </button>
        </div>

        <div
          class="chat-message-bubble__lightbox-stage"
          @touchstart="onTouchStart"
          @touchmove.prevent="onTouchMove"
          @touchend="onTouchEnd"
          @click="onTap"
        >
          <img
            :src="current.src"
            :alt="altText"
            class="chat-message-bubble__image-4"
            :style="{
              transform: `translate(${offsetX}px, ${offsetY}px) scale(${scale})`,
              transition: isPinching ? 'none' : 'transform 0.15s ease-out',
            }"
            draggable="false"
          />
        </div>

        <button
          v-if="hasMany"
          type="button"
          class="chat-message-bubble__lightbox-nav chat-message-bubble__lightbox-nav--prev"
          aria-label="Previous image"
          @click="step(-1)"
        >
          <ChevronLeft class="chat-message-bubble__lightbox-nav-icon" :stroke-width="2" />
        </button>
        <button
          v-if="hasMany"
          type="button"
          class="chat-message-bubble__lightbox-nav chat-message-bubble__lightbox-nav--next"
          aria-label="Next image"
          @click="step(1)"
        >
          <ChevronRight class="chat-message-bubble__lightbox-nav-icon" :stroke-width="2" />
        </button>
        <span v-if="hasMany" class="chat-message-bubble__lightbox-counter">
          {{ clampedIndex + 1 }} / {{ list.length }}
        </span>
    </div>
  </AppDialog>
</template>

<style scoped>
.chat-message-bubble__lightbox {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: color-mix(in oklab,var(--app-bg) 95%,transparent);
}

.chat-message-bubble__lightbox-actions {
  position: absolute;
  top: calc(var(--app-space-4) + env(safe-area-inset-top, 0px));
  right: var(--app-gutter);
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.chat-message-bubble__lightbox-stage {
  display: flex;
  height: 100%;
  width: 100%;
  touch-action: none;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  -webkit-user-select: none;
  user-select: none;
}

.chat-message-bubble__image-4 {
  pointer-events: none;
  max-height: 100%;
  max-width: 100dvw;
  object-fit: contain;
}

@media (min-width: 40rem) {
  .chat-message-bubble__image-4 {
    max-width: 100%;
  }
}

.chat-message-bubble__lightbox-nav {
  position: absolute;
  top: 50%;
  z-index: 10;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 9999px;
  color: var(--color-white);
  background-color: color-mix(in oklab, var(--color-white) 10%, transparent);
  cursor: pointer;
  transform: translateY(-50%);
  transition-property: color, background-color, transform;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-message-bubble__lightbox-nav--prev {
  left: 1rem;
}
.chat-message-bubble__lightbox-nav--next {
  right: 1rem;
}
.chat-message-bubble__lightbox-nav-icon {
  width: 1.25rem;
  height: 1.25rem;
}
.chat-message-bubble__lightbox-counter {
  position: absolute;
  bottom: 1rem;
  left: 50%;
  z-index: 10;
  padding: 0.3rem 0.7rem;
  border-radius: 9999px;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  color: var(--color-white);
  background-color: color-mix(in oklab, var(--color-white) 10%, transparent);
  transform: translateX(-50%);
}

.chat-message-bubble__button-save-image {
  cursor: pointer;
  border-radius: 9999px;
  padding: 0.5rem;
  color: var(--color-white);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,opacity,box-shadow,transform,translate,scale,rotate,filter,-webkit-backdrop-filter,backdrop-filter,display,content-visibility,overlay,pointer-events;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
  background-color: color-mix(in oklab,var(--color-white) 10%,transparent);
}

.chat-message-bubble__button-close {
  cursor: pointer;
  border-radius: 9999px;
  padding: 0.5rem;
  color: var(--color-white);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,opacity,box-shadow,transform,translate,scale,rotate,filter,-webkit-backdrop-filter,backdrop-filter,display,content-visibility,overlay,pointer-events;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
  background-color: color-mix(in oklab,var(--color-white) 10%,transparent);
}

.chat-message-bubble__download-4 {
  height: 1.25rem;
  width: 1.25rem;
}

.chat-message-bubble__x-2 {
  height: 1.25rem;
  width: 1.25rem;
}

.chat-message-bubble__enter-active-class-2 {
  transition-property: opacity;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .15s;
}

.chat-message-bubble__leave-active-class-2 {
  transition-property: opacity;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .15s;
}

.chat-message-bubble__enter-from-class-2 {
  opacity: 0;
}

.chat-message-bubble__leave-to-class-2 {
  opacity: 0;
}

.chat-message-bubble__enter-to-class-2 {
  opacity: 1;
}

.chat-message-bubble__leave-from-class-2 {
  opacity: 1;
}

@media (hover: hover) {
  .chat-message-bubble__button-save-image:hover {
    background-color: color-mix(in oklab,var(--color-white) 20%,transparent);
  }
  .chat-message-bubble__button-close:hover {
    background-color: color-mix(in oklab,var(--color-white) 20%,transparent);
  }
  .chat-message-bubble__lightbox-nav:hover {
    background-color: color-mix(in oklab,var(--color-white) 20%,transparent);
  }
}

[data-theme="light"] .chat-message-bubble__button-save-image {
  background-color: var(--app-surface-soft);
}
[data-theme="light"] .chat-message-bubble__button-close {
  background-color: var(--app-surface-soft);
}
[data-theme="light"] .chat-message-bubble__lightbox-nav,
[data-theme="light"] .chat-message-bubble__lightbox-counter {
  background-color: var(--app-surface-soft);
  color: var(--app-text);
}
[data-theme="light"] .chat-message-bubble__button-save-image:hover {
  background-color: var(--app-surface-hover);
}
[data-theme="light"] .chat-message-bubble__button-close:hover {
  background-color: var(--app-surface-hover);
}
[data-theme="light"] .chat-message-bubble__lightbox-nav:hover {
  background-color: var(--app-surface-hover);
}

@media (prefers-reduced-motion: reduce) {
  .chat-message-bubble__button-save-image,
  .chat-message-bubble__button-close,
  .chat-message-bubble__lightbox-nav {
    transition: none;
  }
  .chat-message-bubble__enter-active-class-2,
  .chat-message-bubble__leave-active-class-2 {
    transition: none;
  }
  .chat-message-bubble__image-4 {
    transition: none !important;
  }
}
</style>
