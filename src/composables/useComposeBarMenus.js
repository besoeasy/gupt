import { ref, watch, onMounted, onUnmounted } from "vue";

// The compose bar's popover menus: formatting, message timer and attach.
// With Popover + anchor positioning the browser handles dismissal and
// placement; without it the old absolute menus and document listeners remain.
// A menu is dismissed by the same gestures that dismiss a native popover:
// a pointer anywhere outside it (trigger included in the safe zone, so its
// own toggle still fires), or Escape.
export function useComposeBarMenus({ textareaRef, isRecording }) {
  // Menu panels and their triggers: a pointer outside both closes them, but a
  // click on the trigger must fall through to its own toggle.
  const formatMenuRef = ref(null);
  const timerMenuRef = ref(null);
  const attachMenuRef = ref(null);
  const formatButtonRef = ref(null);
  const timerButtonRef = ref(null);
  const attachButtonRef = ref(null);

  const showFormatMenu = ref(false);
  const showPreview = ref(false);
  const showTimerMenu = ref(false);
  const showAttachMenu = ref(false);

  const canAnchor = typeof CSS !== "undefined" && CSS.supports("anchor-name: --a");

  function hidePopover(el) {
    if (el?.matches(":popover-open")) el.hidePopover();
  }

  function onFormatToggle(event) {
    showFormatMenu.value = event.newState === "open";
    if (showFormatMenu.value) showPreview.value = false;
  }

  function onTimerToggle(event) {
    showTimerMenu.value = event.newState === "open";
    if (showTimerMenu.value) showPreview.value = false;
  }

  function onAttachToggle(event) {
    showAttachMenu.value = event.newState === "open";
  }

  function closeTimerMenu() {
    if (canAnchor) hidePopover(timerMenuRef.value);
    showTimerMenu.value = false;
  }

  function toggleTimerMenu() {
    if (canAnchor) return; // popovertarget already toggled it
    showTimerMenu.value = !showTimerMenu.value;
    if (showTimerMenu.value) {
      closeAttachMenu();
      closeFormatMenu();
      showPreview.value = false;
    }
  }

  function closeFormatMenu() {
    if (canAnchor) hidePopover(formatMenuRef.value);
    showFormatMenu.value = false;
  }

  function toggleFormatMenu() {
    if (canAnchor) return; // popovertarget already toggled it
    showFormatMenu.value = !showFormatMenu.value;
    if (showFormatMenu.value) closeAttachMenu();
    closeTimerMenu();
  }

  function togglePreview() {
    showPreview.value = !showPreview.value;
  }

  // Attach menu: single toggle button revealing Image / File options, and it
  // still times out on its own, whichever way it was opened.
  const ATTACH_MENU_TIMEOUT_MS = 10_000;
  let attachMenuTimer = null;

  function closeAttachMenu() {
    if (canAnchor) hidePopover(attachMenuRef.value);
    showAttachMenu.value = false;
    if (attachMenuTimer) {
      clearTimeout(attachMenuTimer);
      attachMenuTimer = null;
    }
  }

  function toggleAttachMenu() {
    if (canAnchor) return; // popovertarget already toggled it
    showAttachMenu.value = !showAttachMenu.value;
    if (showAttachMenu.value) {
      closeFormatMenu();
      closeTimerMenu();
    }
  }

  watch(showAttachMenu, (open) => {
    if (attachMenuTimer) clearTimeout(attachMenuTimer);
    attachMenuTimer = open
      ? setTimeout(() => {
          closeAttachMenu();
        }, ATTACH_MENU_TIMEOUT_MS)
      : null;
  });

  // Recording replaces the input card, so no menu may survive into it.
  watch(isRecording, (rec) => {
    if (rec) {
      closeAttachMenu();
      closeFormatMenu();
      closeTimerMenu();
    }
  });

  let menusBound = false;

  function anyComposeMenuOpen() {
    return showFormatMenu.value || showTimerMenu.value || showAttachMenu.value;
  }

  function isWithinMenuOrTrigger(target) {
    if (!target) return false;
    return [
      formatMenuRef.value,
      timerMenuRef.value,
      attachMenuRef.value,
      formatButtonRef.value,
      timerButtonRef.value,
      attachButtonRef.value,
    ].some((el) => el && typeof el.contains === "function" && el.contains(target));
  }

  function onComposePointerDown(e) {
    if (!anyComposeMenuOpen()) return;
    if (isWithinMenuOrTrigger(e.target)) return;
    closeAttachMenu();
    closeFormatMenu();
    closeTimerMenu();
  }

  function onComposeEscape(e) {
    if (e.key !== "Escape" || !anyComposeMenuOpen()) return;
    e.preventDefault();
    closeAttachMenu();
    closeFormatMenu();
    closeTimerMenu();
    textareaRef.value?.focus?.();
  }

  // Both listeners live on the document: once a trigger has focus the
  // textarea no longer sees the key.
  onMounted(() => {
    if (menusBound || canAnchor) return;
    menusBound = true;
    document.addEventListener("pointerdown", onComposePointerDown, true);
    document.addEventListener("keydown", onComposeEscape);
  });

  onUnmounted(() => {
    if (menusBound) {
      menusBound = false;
      document.removeEventListener("pointerdown", onComposePointerDown, true);
      document.removeEventListener("keydown", onComposeEscape);
    }
    closeAttachMenu();
    closeFormatMenu();
    closeTimerMenu();
  });

  return {
    canAnchor,
    formatMenuRef,
    timerMenuRef,
    attachMenuRef,
    formatButtonRef,
    timerButtonRef,
    attachButtonRef,
    showFormatMenu,
    showTimerMenu,
    showAttachMenu,
    showPreview,
    onFormatToggle,
    onTimerToggle,
    onAttachToggle,
    closeFormatMenu,
    closeTimerMenu,
    closeAttachMenu,
    toggleFormatMenu,
    toggleTimerMenu,
    toggleAttachMenu,
    togglePreview,
  };
}
