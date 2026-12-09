import { ref, computed } from "vue";
import { triggerHaptic, HAPTIC } from "@/lib/haptics";

// Touch gestures on a message bubble: horizontal swipe-to-reply and
// long-press to open the message info sheet. The callbacks keep the owning
// bubble in charge of what those gestures mean.
const LONG_PRESS_MS = 500;
const LONG_PRESS_MOVE_TOLERANCE = 12;

export function useChatBubbleGestures({ onLongPress, onSwipeReply }) {
  const swipeX = ref(0);
  let touchStartX = 0;
  let touchStartY = 0;
  let swipeTracking = false;
  let longPressTimer = null;
  let longPressTriggered = false;

  function clearLongPressTimer() {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }

  function handleTouchStart(e) {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    swipeTracking = false;
    swipeX.value = 0;
    longPressTriggered = false;
    clearLongPressTimer();
    longPressTimer = setTimeout(() => {
      longPressTriggered = true;
      swipeX.value = 0;
      swipeTracking = false;
      onLongPress();
      triggerHaptic(HAPTIC.tap);
    }, LONG_PRESS_MS);
  }

  function handleTouchMove(e) {
    const dx = e.touches[0].clientX - touchStartX;
    const dy = e.touches[0].clientY - touchStartY;
    if (Math.abs(dx) > LONG_PRESS_MOVE_TOLERANCE || Math.abs(dy) > LONG_PRESS_MOVE_TOLERANCE) {
      clearLongPressTimer();
    }
    if (!swipeTracking) {
      if (Math.abs(dy) > Math.abs(dx)) return;
      if (Math.abs(dx) < 8) return;
      swipeTracking = true;
    }
    const clamped = Math.max(0, Math.min(80, dx));
    swipeX.value = clamped;
    if (clamped > 0) e.preventDefault();
  }

  function handleTouchEnd() {
    clearLongPressTimer();
    if (longPressTriggered) {
      swipeX.value = 0;
      swipeTracking = false;
      return;
    }
    if (swipeX.value >= 60) {
      triggerHaptic(HAPTIC.swipe);
      onSwipeReply();
    }
    swipeX.value = 0;
    swipeTracking = false;
  }

  const bubbleTransform = computed(() => (swipeX.value ? `translateX(${swipeX.value}px)` : ""));
  const bubbleTransition = computed(() => (swipeX.value ? "none" : "transform 0.2s ease-out"));

  return {
    swipeX,
    bubbleTransform,
    bubbleTransition,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    clearLongPressTimer,
  };
}
