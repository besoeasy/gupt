import { computed, onBeforeUnmount, onMounted, ref, toValue, watch } from "vue";

/**
 * One pending navigation for the whole app: a view with unsaved changes
 * registers a guard, the router asks before leaving, and App.vue renders the
 * confirm dialog that resolves it.
 */
const guards = [];
let guardSeq = 0;
const pending = ref(null);
let pendingResolve = null;

/** The navigation waiting on the user, or null. */
export const pendingLeave = computed(() => pending.value);

/**
 * Router hook: resolves true to navigate, false to stay. A forced sign-out
 * (/welcome) never asks, so a lapsed vault cannot be held hostage by a draft.
 */
export function confirmNavigation(to) {
  if (to?.path === "/welcome") return true;
  const guard = guards.find((entry) => entry.check());
  if (!guard) return true;
  return new Promise((resolve) => {
    pending.value = { message: guard.message };
    pendingResolve = resolve;
  });
}

/** Called by the dialog: true discards and leaves, false stays. */
export function resolvePendingLeave(leave) {
  const resolve = pendingResolve;
  pendingResolve = null;
  pending.value = null;
  resolve?.(leave);
}

/**
 * Warn before a route change or tab close loses unsaved edits.
 *
 * `getSnapshot` returns everything a draft changes, as one serializable value.
 * The baseline is taken on mount, again whenever `enabled` turns true, and
 * whenever the view calls `markClean()` (after a load or a save).
 */
export function useDirtyGuard(
  getSnapshot,
  {
    enabled = () => true,
    message = "You have unsaved changes. Leave and lose them?",
  } = {},
) {
  let baseline = null;

  function current() {
    return JSON.stringify(toValue(getSnapshot));
  }

  function markClean() {
    baseline = toValue(enabled) ? current() : null;
  }

  const entry = {
    id: ++guardSeq,
    message,
    check: () => Boolean(toValue(enabled)) && baseline !== null && current() !== baseline,
  };
  guards.push(entry);
  markClean();

  // Entering edit mode is a fresh start, not a dirty form.
  const stopEnabled = watch(
    () => Boolean(toValue(enabled)),
    (on) => {
      if (on) markClean();
    },
  );

  function onBeforeUnload(event) {
    if (!entry.check()) return;
    event.preventDefault();
    event.returnValue = "";
  }

  onMounted(() => window.addEventListener("beforeunload", onBeforeUnload));
  onBeforeUnmount(() => {
    stopEnabled();
    window.removeEventListener("beforeunload", onBeforeUnload);
    const index = guards.indexOf(entry);
    if (index >= 0) guards.splice(index, 1);
  });

  return { markClean };
}
