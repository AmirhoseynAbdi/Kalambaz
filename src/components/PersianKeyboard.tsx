import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Delete, CornerDownLeft } from 'lucide-react';
import { EvaluationResult } from '../types';
import { normalizePersian } from '../game/wordleLogic';
import {
  LONG_PRESS_DELAY_MS,
  SYNTHETIC_CLICK_SUPPRESS_MS,
  LongPressStart,
  hasExceededLongPressMoveTolerance,
  resolvePopoverOnContextMenu,
  shouldSuppressKeyClick,
} from '../utils/keyboardLongPress';

interface PersianKeyboardProps {
  onChar: (char: string) => void;
  onEnter: () => void;
  onDelete: () => void;
  evaluations: EvaluationResult[][];
  targetWord?: string;
  revealedHints?: number[];
  disabled?: boolean;
  darkMode?: boolean;
  highContrast?: boolean;
  wordLength?: 4 | 5 | 6;
  lastPressedKey?: { key: string; seq: number } | null;
}

// Persian keyboard layout rows (standard layout without standalone ژ since ژ is under ز)
const ROW_1 = ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'چ'];
const ROW_2 = ['ش', 'س', 'ی', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ک', 'گ'];
const ROW_3 = ['ظ', 'ط', 'ز', 'ر', 'ذ', 'د', 'پ', 'و'];

// Alternate characters accessible via long-press or right-click on the base key
const ALTERNATES_MAP: { [char: string]: string[] } = {
  ا: ['آ', 'أ', 'إ'],
  ز: ['ژ'],
  ه: ['ة'],
  ی: ['ئ', 'ي'],
  و: ['ؤ'],
  ک: ['ك'],
};

const ALT_TO_BASE: { [alt: string]: string } = Object.entries(ALTERNATES_MAP).reduce(
  (acc, [base, alts]) => {
    alts.forEach((alt) => {
      acc[alt] = base;
    });
    return acc;
  },
  {} as { [alt: string]: string }
);

// Theme color tokens matching each selected game length (4 = Emerald, 5 = Purple, 6 = Amber)
const LENGTH_PULSE_THEMES: Record<
  4 | 5 | 6,
  {
    border: string;
    glow: string;
    ring: string;
    pulseRingClass: string;
  }
> = {
  4: {
    border: '#4ade80',
    glow: 'rgba(34, 197, 94, 0.85)',
    ring: 'rgba(74, 222, 128, 0.42)',
    pulseRingClass: 'ring-2 ring-[#4ade80]',
  },
  5: {
    border: '#c084fc',
    glow: 'rgba(168, 85, 247, 0.85)',
    ring: 'rgba(192, 132, 252, 0.45)',
    pulseRingClass: 'ring-2 ring-[#c084fc]',
  },
  6: {
    border: '#fbbf24',
    glow: 'rgba(245, 158, 11, 0.85)',
    ring: 'rgba(251, 191, 36, 0.45)',
    pulseRingClass: 'ring-2 ring-[#fbbf24]',
  },
};

const PULSE_DURATION_MS = 300;

export const PersianKeyboard: React.FC<PersianKeyboardProps> = ({
  onChar,
  onEnter,
  onDelete,
  evaluations,
  targetWord = '',
  revealedHints = [],
  disabled = false,
  darkMode = true,
  highContrast = false,
  wordLength = 5,
  lastPressedKey = null,
}) => {
  const [activePopoverKey, setActivePopoverKey] = useState<string | null>(null);
  const [hoveredAlt, setHoveredAlt] = useState<string | null>(null);
  // Maps key identifier (Persian char, 'ENTER', or 'BACKSPACE') -> incrementing pulse counter
  const [pulsingKeys, setPulsingKeys] = useState<Record<string, number>>({});
  const pulseTimersRef = useRef<Record<string, number>>({});
  const longPressTimerRef = useRef<number | null>(null);
  const activePressRef = useRef<LongPressStart | null>(null);
  const longPressOpenedAtRef = useRef<number>(0);
  const suppressClickUntilRef = useRef<number>(0);
  const hoveredAltRef = useRef<string | null>(null);
  const keyboardRef = useRef<HTMLDivElement | null>(null);

  const pulseTheme = LENGTH_PULSE_THEMES[wordLength] || LENGTH_PULSE_THEMES[5];

  const triggerKeyPulse = useCallback((rawKey: string) => {
    const normalized =
      rawKey === 'ENTER' || rawKey === 'BACKSPACE'
        ? rawKey
        : ALT_TO_BASE[rawKey] || rawKey;

    if (pulseTimersRef.current[normalized]) {
      window.clearTimeout(pulseTimersRef.current[normalized]);
    }

    setPulsingKeys((prev) => ({
      ...prev,
      [normalized]: (prev[normalized] || 0) + 1,
    }));

    pulseTimersRef.current[normalized] = window.setTimeout(() => {
      delete pulseTimersRef.current[normalized];
      setPulsingKeys((prev) => {
        if (!(normalized in prev)) return prev;
        const next = { ...prev };
        delete next[normalized];
        return next;
      });
    }, PULSE_DURATION_MS);
  }, []);

  // Trigger visual pulse when physical keyboard keys are pressed from App.tsx
  useEffect(() => {
    if (!lastPressedKey || !lastPressedKey.key) return;
    triggerKeyPulse(lastPressedKey.key);
  }, [lastPressedKey, triggerKeyPulse]);

  // Clean up any active key pulse or long-press timers on unmount
  useEffect(() => {
    return () => {
      Object.values(pulseTimersRef.current).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
      pulseTimersRef.current = {};
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    };
  }, []);

  const updateHoveredAlt = useCallback((alt: string | null) => {
    hoveredAltRef.current = alt;
    setHoveredAlt((prev) => (prev === alt ? prev : alt));
  }, []);

  useEffect(() => {
    if (!activePopoverKey) {
      updateHoveredAlt(null);
      return;
    }
    const handleOutsidePointer = (e: PointerEvent) => {
      if (keyboardRef.current && !keyboardRef.current.contains(e.target as Node)) {
        setActivePopoverKey(null);
      }
    };
    window.addEventListener('pointerdown', handleOutsidePointer);
    return () => window.removeEventListener('pointerdown', handleOutsidePointer);
  }, [activePopoverKey, updateHoveredAlt]);

  // Global pointermove/pointerup listeners while holding a key so thumb slides onto the popover work smoothly
  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      const press = activePressRef.current;
      if (!press || press.pointerId !== e.pointerId) return;

      if (!press.openedByLongPress) {
        if (hasExceededLongPressMoveTolerance(press.startX, press.startY, e.clientX, e.clientY)) {
          if (longPressTimerRef.current !== null) {
            window.clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
          }
          activePressRef.current = null;
        }
        return;
      }

      // Popover is open and finger is still down: detect if thumb slid onto an alternate letter
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const altBtn = el?.closest<HTMLElement>('[data-alt-char]');
      const altChar = altBtn?.getAttribute('data-alt-char') || null;
      updateHoveredAlt(altChar);
    };

    const handleWindowPointerUp = (e: PointerEvent) => {
      const press = activePressRef.current;
      if (!press || press.pointerId !== e.pointerId) return;

      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }

      const wasOpened = press.openedByLongPress;
      const baseChar = press.char;
      activePressRef.current = null;

      if (wasOpened) {
        // Suppress the trailing synthetic click on the base key for a short window
        suppressClickUntilRef.current = Date.now() + SYNTHETIC_CLICK_SUPPRESS_MS;
        const selectedAlt = hoveredAltRef.current;
        updateHoveredAlt(null);
        if (selectedAlt) {
          // User slid their finger onto an alternate letter and released -> type it immediately!
          setActivePopoverKey(null);
          triggerKeyPulse(baseChar);
          onChar(selectedAlt);
        }
        // Otherwise: keep the popover open so the user can tap any alternate letter comfortably!
      }
    };

    const handleWindowPointerCancel = (e: PointerEvent) => {
      const press = activePressRef.current;
      if (!press || press.pointerId !== e.pointerId) return;
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      if (press.openedByLongPress) {
        // Never close an already-open popover if the mobile OS fires pointercancel after long-press
        suppressClickUntilRef.current = Date.now() + SYNTHETIC_CLICK_SUPPRESS_MS;
      }
      activePressRef.current = null;
      updateHoveredAlt(null);
    };

    window.addEventListener('pointermove', handleWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerCancel);
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerCancel);
    };
  }, [onChar, triggerKeyPulse, updateHoveredAlt]);

  // Compute key letter statuses from all previous guess evaluations + revealed green hints
  const letterStatuses: { [letter: string]: 'correct' | 'present' | 'absent' } = {};

  evaluations.forEach((row) => {
    row.forEach(({ letter, status }) => {
      const targetKey = ALT_TO_BASE[letter] || letter;
      const current = letterStatuses[targetKey];
      if (status === 'correct') {
        letterStatuses[targetKey] = 'correct';
      } else if (status === 'present' && current !== 'correct') {
        letterStatuses[targetKey] = 'present';
      } else if (status === 'absent' && !current) {
        letterStatuses[targetKey] = 'absent';
      }
    });
  });

  if (targetWord && revealedHints.length > 0) {
    const targetChars = Array.from(normalizePersian(targetWord));
    revealedHints.forEach((hintIdx) => {
      const hintChar = targetChars[hintIdx];
      if (hintChar) {
        const baseKey = ALT_TO_BASE[hintChar] || hintChar;
        letterStatuses[baseKey] = 'correct';
      }
    });
  }

  const defaultKeyStyle = darkMode
    ? 'bg-[#322552] text-[#f5f3ff] hover:bg-[#403069] active:bg-[#4d3a7d] shadow-[0_2px_0_rgba(0,0,0,0.35)]'
    : 'bg-[#d0f1dc] text-[#14532d] hover:bg-[#b5e7c8] active:bg-[#99dcb3] font-extrabold shadow-[0_2px_0_rgba(20,83,45,0.14)]';

  const getKeyColor = (char: string) => {
    const status = letterStatuses[char];
    if (status === 'correct') {
      return highContrast
        ? 'bg-[#16a34a] text-white font-extrabold shadow-[0_2px_0_rgba(0,0,0,0.22)]'
        : 'bg-[#15803d] text-white font-extrabold shadow-[0_2px_0_rgba(0,0,0,0.22)]';
    }
    if (status === 'present') {
      return highContrast
        ? 'bg-[#f97316] text-white font-extrabold shadow-[0_2px_0_rgba(0,0,0,0.22)]'
        : 'bg-[#ca8a04] text-white font-extrabold shadow-[0_2px_0_rgba(0,0,0,0.22)]';
    }
    if (status === 'absent') {
      return darkMode
        ? 'bg-[#1c152e] text-[#6d5f8a]'
        : 'bg-[#566d60] text-white/95';
    }
    return defaultKeyStyle;
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    char: string,
    hasAlts: boolean
  ) => {
    if (disabled || !hasAlts) return;
    // Ignore secondary mouse button here; desktop right-click is handled in onContextMenu
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    clearLongPressTimer();
    updateHoveredAlt(null);
    const press: LongPressStart = {
      char,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      openedByLongPress: false,
    };
    activePressRef.current = press;

    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      if (activePressRef.current !== press) return;
      press.openedByLongPress = true;
      longPressOpenedAtRef.current = Date.now();
      suppressClickUntilRef.current = Date.now() + SYNTHETIC_CLICK_SUPPRESS_MS;
      setActivePopoverKey(char);
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(12);
        }
      } catch {}
    }, LONG_PRESS_DELAY_MS);
  };

  const handleKeyClick = (char: string) => {
    if (disabled) return;
    if (shouldSuppressKeyClick(suppressClickUntilRef.current, Date.now())) {
      suppressClickUntilRef.current = 0;
      return;
    }
    setActivePopoverKey(null);
    triggerKeyPulse(char);
    onChar(char);
  };

  const handleEnterClick = () => {
    if (disabled) return;
    triggerKeyPulse('ENTER');
    onEnter();
  };

  const handleDeleteClick = () => {
    if (disabled) return;
    triggerKeyPulse('BACKSPACE');
    onDelete();
  };

  const pulseCssVars = {
    '--key-pulse-border': pulseTheme.border,
    '--key-pulse-glow': pulseTheme.glow,
    '--key-pulse-ring': pulseTheme.ring,
  } as React.CSSProperties;

  const renderKey = (char: string, maxWidthClass: string) => {
    const alts = ALTERNATES_MAP[char];
    const hasAlts = !!alts;
    const isPulsing = Boolean(pulsingKeys[char]);

    return (
      <div key={char} className={`relative flex-1 min-w-0 ${maxWidthClass}`}>
        <button
          type="button"
          disabled={disabled}
          data-key={char}
          data-pulsing={isPulsing ? 'true' : undefined}
          onPointerDown={(e) => handlePointerDown(e, char, hasAlts)}
          onClick={() => handleKeyClick(char)}
          onContextMenu={(e) => {
            if (hasAlts) {
              e.preventDefault();
              e.stopPropagation();
              const isTouchActive = Boolean(
                activePressRef.current && activePressRef.current.char === char
              );
              const nextKey = resolvePopoverOnContextMenu({
                char,
                activePopoverKey,
                longPressOpenedAt: longPressOpenedAtRef.current,
                now: Date.now(),
                isTouchPressActive: isTouchActive,
              });
              if (nextKey === char) {
                longPressOpenedAtRef.current = Date.now();
                suppressClickUntilRef.current = Date.now() + SYNTHETIC_CLICK_SUPPRESS_MS;
              }
              setActivePopoverKey(nextKey);
            }
          }}
          aria-label={hasAlts ? `حرف ${char} (${alts.join('، ')})` : `حرف ${char}`}
          aria-expanded={hasAlts ? activePopoverKey === char : undefined}
          title={hasAlts ? `نگه دارید یا کلیک راست برای: ${alts.join(' ، ')}` : undefined}
          className={`kalambaz-key w-full h-11 sm:h-12 mobile-landscape:h-10 rounded-lg sm:rounded-xl mobile-landscape:rounded-lg text-sm sm:text-base mobile-landscape:text-xs font-bold flex flex-col items-center justify-center transition-colors active:scale-95 relative select-none ${
            hasAlts ? 'touch-none' : 'touch-manipulation'
          } ${getKeyColor(char)} ${
            isPulsing ? `animate-key-pulse ${pulseTheme.pulseRingClass}` : ''
          }`}
        >
          <span className="leading-none pointer-events-none">{char}</span>
          {hasAlts && (
            <span
              className={`text-[9px] sm:text-[10px] leading-none mt-0.5 font-bold pointer-events-none ${
                letterStatuses[char]
                  ? 'text-white/90'
                  : darkMode
                  ? 'text-[#b79cff]'
                  : 'text-[#15803d]'
              }`}
            >
              {alts[0]}
            </span>
          )}
        </button>

        {/* Long-press / right-click alternates popover */}
        {activePopoverKey === char && hasAlts && (
          <div
            role="group"
            aria-label={`حروف جایگزین ${char}`}
            data-testid={`alt-popover-${char}`}
            onContextMenu={(e) => e.preventDefault()}
            className={`kalambaz-key absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 p-1.5 rounded-xl shadow-2xl border ${
              darkMode
                ? 'bg-[#211836] border-[#c084fc]/35 shadow-black/70'
                : 'bg-white border-emerald-700/20 shadow-emerald-950/20'
            }`}
          >
            {alts.map((alt) => {
              const isSlideHovered = hoveredAlt === alt;
              return (
                <button
                  key={alt}
                  type="button"
                  data-alt-char={alt}
                  aria-label={`حرف ${alt}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    suppressClickUntilRef.current = 0;
                    setActivePopoverKey(null);
                    updateHoveredAlt(null);
                    triggerKeyPulse(char);
                    onChar(alt);
                  }}
                  className={`kalambaz-key w-10 h-10 rounded-lg font-extrabold text-base flex items-center justify-center transition-transform text-white touch-manipulation ${
                    darkMode
                      ? isSlideHovered
                        ? 'bg-[#22c55e] scale-110 ring-2 ring-white'
                        : 'bg-[#15803d] hover:bg-[#16a34a] active:scale-95'
                      : isSlideHovered
                      ? 'bg-[#9333ea] scale-110 ring-2 ring-[#14532d]'
                      : 'bg-[#7e22ce] hover:bg-[#6b21a8] active:scale-95'
                  }`}
                >
                  {alt}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const isEnterPulsing = Boolean(pulsingKeys['ENTER']);
  const isDeletePulsing = Boolean(pulsingKeys['BACKSPACE']);

  return (
    <div
      ref={keyboardRef}
      dir="ltr"
      role="region"
      aria-label="صفحه‌کلید فارسی کلمباز"
      data-theme-length={wordLength}
      style={pulseCssVars}
      className="w-full max-w-xl mx-auto px-1 sm:px-2 mobile-landscape:px-0 pt-0.5 pb-1.5 sm:pb-2 mobile-landscape:pb-0 flex flex-col gap-1.5 mobile-landscape:gap-1 select-none shrink-0"
    >
      {/* Row 1 (12 keys) */}
      <div className="flex items-center justify-center gap-[4px] sm:gap-1.5 mobile-landscape:gap-[3px]">
        {ROW_1.map((char) => renderKey(char, 'max-w-[44px]'))}
      </div>

      {/* Row 2 (11 keys) */}
      <div className="flex items-center justify-center gap-[4px] sm:gap-1.5 mobile-landscape:gap-[3px] px-1.5 sm:px-3 mobile-landscape:px-1">
        {ROW_2.map((char) => renderKey(char, 'max-w-[46px]'))}
      </div>

      {/* Row 3 with Enter and Backspace */}
      <div className="flex items-center justify-center gap-[4px] sm:gap-1.5 mobile-landscape:gap-[3px]">
        {/* Enter key (Green in Night Mode, Purple in Day Mode) */}
        <button
          type="button"
          disabled={disabled}
          data-key="ENTER"
          data-pulsing={isEnterPulsing ? 'true' : undefined}
          onClick={handleEnterClick}
          aria-label="ثبت حدس کلمه"
          className={`flex-[1.5] max-w-[74px] h-11 sm:h-12 mobile-landscape:h-10 rounded-lg sm:rounded-xl mobile-landscape:rounded-lg font-extrabold text-xs sm:text-sm mobile-landscape:text-xs flex items-center justify-center gap-1 transition-colors active:scale-95 touch-manipulation shrink-0 text-white relative shadow-[0_2px_0_rgba(0,0,0,0.28)] ${
            darkMode
              ? 'bg-[#15803d] hover:bg-[#16a34a]'
              : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
          } ${isEnterPulsing ? `animate-key-pulse ${pulseTheme.pulseRingClass}` : ''}`}
        >
          <span>ثبت</span>
          <CornerDownLeft className="w-3.5 h-3.5 shrink-0" />
        </button>

        {ROW_3.map((char) => renderKey(char, 'max-w-[46px]'))}

        {/* Delete key (Purple in Night Mode, Green in Day Mode) */}
        <button
          type="button"
          disabled={disabled}
          data-key="BACKSPACE"
          data-pulsing={isDeletePulsing ? 'true' : undefined}
          onClick={handleDeleteClick}
          aria-label="حذف حرف آخر"
          className={`flex-[1.5] max-w-[74px] h-11 sm:h-12 mobile-landscape:h-10 rounded-lg sm:rounded-xl mobile-landscape:rounded-lg font-extrabold text-xs sm:text-sm mobile-landscape:text-xs flex items-center justify-center gap-1 transition-colors active:scale-95 touch-manipulation shrink-0 text-white relative shadow-[0_2px_0_rgba(0,0,0,0.28)] ${
            darkMode
              ? 'bg-[#7e22ce] hover:bg-[#9333ea]'
              : 'bg-[#15803d] hover:bg-[#166534]'
          } ${isDeletePulsing ? `animate-key-pulse ${pulseTheme.pulseRingClass}` : ''}`}
        >
          <Delete className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline mobile-landscape:hidden">حذف</span>
        </button>
      </div>
    </div>
  );
};
