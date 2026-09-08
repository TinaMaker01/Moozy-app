import { useCallback, useRef } from 'react';

const INITIAL_DELAY_MS = 400;
const REPEAT_INTERVAL_MS = 120;

/**
 * Wires a press-and-hold-to-repeat interaction onto a single-step action
 * (e.g. "move this item up one position"). A plain tap still does exactly
 * one step via the element's own `onPress`; holding the element down
 * repeats the step automatically after a short delay — the same
 * convention volume rockers and numeric steppers use — so reordering
 * something across a long list doesn't take one tap per position moved.
 *
 * Deliberately not a full drag-and-drop: that would need a new gesture
 * library (react-native-reanimated + a draggable-list package) neither
 * already in this project nor verifiable from this environment (no
 * device to test the drag physics on). This gets the same practical
 * outcome — stop needing one tap per step — without that risk.
 */
export function useHoldRepeat(action: () => void) {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionRef = useRef(action);
  actionRef.current = action;

  const stop = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const start = useCallback(() => {
    // onPress already fires the first step on a normal tap; this only
    // schedules the repeats that follow if the press is held past the
    // initial delay — a quick tap releases (see stop, via onPressOut)
    // well before this first fires.
    const tick = () => {
      actionRef.current();
      timeoutRef.current = setTimeout(tick, REPEAT_INTERVAL_MS);
    };
    timeoutRef.current = setTimeout(tick, INITIAL_DELAY_MS);
  }, []);

  return { onPressIn: start, onPressOut: stop };
}
