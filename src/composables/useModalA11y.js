import { nextTick, onBeforeUnmount, watch } from "vue";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Keyboard and focus behaviour for an overlay.
 *
 * - Escape calls `onClose`.
 * - On open, focus moves to `initialFocus()` (or the first focusable item).
 * - While open, Tab is kept inside the container unless `trap` is false.
 * - On close, focus returns to whatever held it before.
 *
 * `isOpen` is a getter (`() => props.open`), and the container must exist while
 * open. Give it `tabindex="-1"` so it can take focus as the fallback.
 */
export function useModalA11y(containerRef, isOpen, { onClose, initialFocus, trap = true } = {}) {
  let restoreTo = null;

  function focusables() {
    const root = containerRef.value;
    if (!root) return [];
    return [...root.querySelectorAll(FOCUSABLE)].filter(
      (el) => el.getClientRects().length > 0,
    );
  }

  function onKeydown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose?.();
      return;
    }
    if (!trap || event.key !== "Tab") return;

    const items = focusables();
    const root = containerRef.value;
    if (!root) return;

    if (!items.length) {
      event.preventDefault();
      root.focus?.();
      return;
    }

    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    const inside = root.contains(active);

    if (event.shiftKey && (active === first || !inside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !inside)) {
      event.preventDefault();
      first.focus();
    }
  }

  watch(
    isOpen,
    async (open) => {
      if (open) {
        if (!restoreTo) restoreTo = document.activeElement;
        document.addEventListener("keydown", onKeydown, true);
        await nextTick();
        const target = initialFocus?.() || focusables()[0] || containerRef.value;
        target?.focus?.();
      } else {
        document.removeEventListener("keydown", onKeydown, true);
        if (restoreTo && document.contains(restoreTo)) restoreTo.focus?.();
        restoreTo = null;
      }
    },
    { immediate: true },
  );

  onBeforeUnmount(() => {
    document.removeEventListener("keydown", onKeydown, true);
  });
}
