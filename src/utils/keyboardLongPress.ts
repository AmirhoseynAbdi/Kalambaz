/**
 * Pure state/decision helpers for mobile-reliable long-press alternate character popovers.
 *
 * Fixes the common mobile browser bug where a long-press timer opens the alternates popover
 * at ~300ms and the browser's native `contextmenu` event fires 100-200ms later and toggles it closed.
 */

export const LONG_PRESS_DELAY_MS = 300;
export const LONG_PRESS_MOVE_TOLERANCE_PX = 18;
export const CONTEXT_MENU_IGNORE_WINDOW_MS = 1000;
export const SYNTHETIC_CLICK_SUPPRESS_MS = 450;

export interface LongPressStart {
  char: string;
  pointerId: number;
  startX: number;
  startY: number;
  openedByLongPress: boolean;
}

/**
 * Returns true if the pointer moved far enough before the long-press timer fired
 * that the user is scrolling/swiping away rather than holding the key.
 */
export function hasExceededLongPressMoveTolerance(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  tolerancePx = LONG_PRESS_MOVE_TOLERANCE_PX
): boolean {
  const dx = currentX - startX;
  const dy = currentY - startY;
  return Math.hypot(dx, dy) > tolerancePx;
}

/**
 * Determines the next active popover key when a `contextmenu` event fires on a key.
 *
 * Crucial mobile fix:
 * - If the popover was just opened by a touch long-press (or is already open for this key
 *   within the mobile contextmenu window), NEVER close/toggle it off!
 * - On desktop right-click (when no recent touch long-press happened), open the popover for `char`
 *   or toggle closed only if it was already open long before the click.
 */
export function resolvePopoverOnContextMenu(params: {
  char: string;
  activePopoverKey: string | null;
  longPressOpenedAt: number;
  now: number;
  isTouchPressActive: boolean;
}): string | null {
  const { char, activePopoverKey, longPressOpenedAt, now, isTouchPressActive } = params;

  // Ignore the trailing native mobile contextmenu that fires right after our 300ms timer opens the popover
  if (isTouchPressActive) {
    return char;
  }
  if (activePopoverKey === char && now - longPressOpenedAt < CONTEXT_MENU_IGNORE_WINDOW_MS) {
    return char;
  }

  return activePopoverKey === char ? null : char;
}

/**
 * Determines whether a synthetic `click` event on the base key should be suppressed
 * because a long-press just completed on that same key.
 */
export function shouldSuppressKeyClick(suppressUntil: number, now: number): boolean {
  return now <= suppressUntil;
}
