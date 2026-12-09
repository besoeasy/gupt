<script setup>
import { onMounted, ref, watch } from "vue";

/**
 * Native modal dialog shell.
 *
 * `showModal()` supplies the accessibility semantics (dialog role, aria-modal),
 * inert background, focus containment and return, Esc / back-gesture dismissal
 * and top-layer stacking that overlays used to rebuild by hand. This component
 * owns only the open/close bridge to Vue state and the exit transition.
 */
defineOptions({ inheritAttrs: false });

const props = defineProps({
  open: { type: Boolean, default: false },
});

const emit = defineEmits(["close"]);

const dialogRef = ref(null);
// The browser closes the dialog itself for Esc and form submissions; when we
// close it (backdrop click, or the parent flipping `open`) that same `close`
// event fires and would report the dismissal twice.
let suppressCloseEvent = false;

function show() {
  const dialog = dialogRef.value;
  if (!dialog || dialog.open) return;
  dialog.showModal();
}

function hide() {
  const dialog = dialogRef.value;
  if (!dialog?.open) return;
  suppressCloseEvent = true;
  dialog.close();
}

function requestClose() {
  const dialog = dialogRef.value;
  if (!dialog?.open) return;
  suppressCloseEvent = true;
  dialog.close();
  emit("close");
}

function onClose() {
  if (suppressCloseEvent) {
    suppressCloseEvent = false;
    return;
  }
  emit("close");
}

function onClick(event) {
  // The dialog fills the viewport, so "outside the panel" is a click whose
  // target is the dialog itself, not one of its children.
  if (event.target === dialogRef.value) requestClose();
}

onMounted(() => {
  if (props.open) show();
});

watch(
  () => props.open,
  (open) => (open ? show() : hide()),
);
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialogRef" v-bind="$attrs" class="app-dialog" @close="onClose" @click="onClick">
      <slot />
    </dialog>
  </Teleport>
</template>

<style scoped>
/* A transparent, full-viewport dialog: each caller keeps its own overlay and
   panel styling, while the platform owns the modal behaviour. */
.app-dialog {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--app-text);
  overscroll-behavior: contain;
  opacity: 0;
  transition:
    opacity var(--app-dur-base) var(--app-ease-standard),
    display var(--app-dur-base) allow-discrete,
    overlay var(--app-dur-base) allow-discrete;
}

.app-dialog[open] {
  opacity: 1;
}

@starting-style {
  .app-dialog[open] {
    opacity: 0;
  }
}

/* The backdrop is its own box outside the dialog; callers can recolour it
   through the two custom properties. */
.app-dialog::backdrop {
  background: var(--app-dialog-backdrop, color-mix(in oklab, #000 58%, transparent));
  -webkit-backdrop-filter: var(--app-dialog-backdrop-filter, none);
  backdrop-filter: var(--app-dialog-backdrop-filter, none);
  overflow: hidden;
  overscroll-behavior: contain;
  opacity: 0;
  transition:
    opacity var(--app-dur-base) var(--app-ease-standard),
    display var(--app-dur-base) allow-discrete,
    overlay var(--app-dur-base) allow-discrete;
}

.app-dialog[open]::backdrop {
  opacity: 1;
}

@starting-style {
  .app-dialog[open]::backdrop {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-dialog,
  .app-dialog::backdrop {
    transition: none;
  }
}
</style>
