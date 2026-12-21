import { ref } from "vue";

const isOpen = ref(false);
let lastTrigger = null;

function isApplePlatform() {
  if (typeof navigator === "undefined") return false;
  const hint = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || "";
  return /mac|iphone|ipad|ipod/i.test(hint);
}

/** Platform-appropriate shortcut hint ("⌘K" on Apple, "Ctrl K" elsewhere). */
export const COMMAND_SHORTCUT_LABEL = isApplePlatform() ? "⌘K" : "Ctrl K";

export function useCommandPalette() {
  function open(trigger = null) {
    if (isOpen.value) return;
    lastTrigger = trigger ?? (typeof document !== "undefined" ? document.activeElement : null);
    isOpen.value = true;
  }

  function close({ restoreFocus = true } = {}) {
    if (!isOpen.value) return;
    isOpen.value = false;
    const el = lastTrigger;
    lastTrigger = null;
    if (restoreFocus && el && typeof el.focus === "function" && el.isConnected) {
      requestAnimationFrame(() => el.focus());
    }
  }

  function toggle(trigger = null) {
    if (isOpen.value) close();
    else open(trigger);
  }

  return {
    isOpen,
    shortcutLabel: COMMAND_SHORTCUT_LABEL,
    open,
    close,
    toggle,
  };
}
