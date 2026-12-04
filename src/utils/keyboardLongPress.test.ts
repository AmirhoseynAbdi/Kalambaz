import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTEXT_MENU_IGNORE_WINDOW_MS,
  LONG_PRESS_MOVE_TOLERANCE_PX,
  hasExceededLongPressMoveTolerance,
  resolvePopoverOnContextMenu,
  shouldSuppressKeyClick,
} from './keyboardLongPress';

test('hasExceededLongPressMoveTolerance allows thumb micro-jitter and cancels real swipes', () => {
  assert.equal(hasExceededLongPressMoveTolerance(100, 100, 106, 104), false);
  assert.equal(
    hasExceededLongPressMoveTolerance(100, 100, 100 + LONG_PRESS_MOVE_TOLERANCE_PX, 100),
    false
  );
  assert.equal(
    hasExceededLongPressMoveTolerance(100, 100, 100 + LONG_PRESS_MOVE_TOLERANCE_PX + 1, 100),
    true
  );
  assert.equal(hasExceededLongPressMoveTolerance(100, 100, 100, 140), true);
});

test('resolvePopoverOnContextMenu keeps popover OPEN when mobile contextmenu fires right after long-press timer', () => {
  const openedAt = 10_000;

  // Scenario 1: Finger is still down (isTouchPressActive = true) when Android Chrome fires contextmenu at 450ms
  assert.equal(
    resolvePopoverOnContextMenu({
      char: 'ا',
      activePopoverKey: 'ا',
      longPressOpenedAt: openedAt,
      now: openedAt + 120,
      isTouchPressActive: true,
    }),
    'ا'
  );

  // Scenario 2: Finger lifted slightly earlier, trailing contextmenu fires within ignore window
  assert.equal(
    resolvePopoverOnContextMenu({
      char: 'ا',
      activePopoverKey: 'ا',
      longPressOpenedAt: openedAt,
      now: openedAt + CONTEXT_MENU_IGNORE_WINDOW_MS - 50,
      isTouchPressActive: false,
    }),
    'ا'
  );

  // Scenario 3: Desktop right-click opens popover when closed
  assert.equal(
    resolvePopoverOnContextMenu({
      char: 'ا',
      activePopoverKey: null,
      longPressOpenedAt: 0,
      now: 20_000,
      isTouchPressActive: false,
    }),
    'ا'
  );

  // Scenario 4: Desktop second right-click well after opening toggles closed cleanly
  assert.equal(
    resolvePopoverOnContextMenu({
      char: 'ا',
      activePopoverKey: 'ا',
      longPressOpenedAt: openedAt,
      now: openedAt + CONTEXT_MENU_IGNORE_WINDOW_MS + 500,
      isTouchPressActive: false,
    }),
    null
  );
});

test('shouldSuppressKeyClick suppresses synthetic post-long-press click and auto-expires', () => {
  assert.equal(shouldSuppressKeyClick(5450, 5200), true);
  assert.equal(shouldSuppressKeyClick(5450, 5450), true);
  assert.equal(shouldSuppressKeyClick(5450, 5451), false);
  assert.equal(shouldSuppressKeyClick(0, 5000), false);
});
