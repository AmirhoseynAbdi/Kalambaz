import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { DailyGameState } from '../types';
import { calculateGuessPoints } from '../game/wordleLogic';
import { GreenSeedIcon } from './GreenSeedIcon';

const LENGTH_TAB_THEME: Record<4 | 5 | 6, { active: string; dot: string }> = {
  4: {
    active: 'bg-[#15803d] text-white shadow-sm',
    dot: 'bg-[#4ade80]',
  },
  5: {
    active: 'bg-[#7e22ce] text-white shadow-sm',
    dot: 'bg-[#c084fc]',
  },
  6: {
    active: 'bg-[#d97706] text-white shadow-sm',
    dot: 'bg-[#fbbf24]',
  },
};

interface LeftHintRailProps {
  points: number;
  hintCost: number;
  canUseHint: boolean;
  onUseHint: () => void;
  username?: string;
  darkMode: boolean;
}

/**
 * Left-side vertical rail housing the Hint + Seeds button tilted 90° counter-clockwise.
 */
export const LeftHintRail: React.FC<LeftHintRailProps> = ({
  points,
  hintCost,
  canUseHint,
  onUseHint,
  username,
  darkMode,
}) => {
  return (
    <div className="w-9 sm:w-11 mobile-landscape:w-8 shrink-0 self-stretch flex items-center justify-center relative z-20">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-90 origin-center">
        <button
          type="button"
          dir="rtl"
          onClick={onUseHint}
          aria-label={
            username
              ? `راهنمای حرف سبز — موجودی شما: ${points} بذر (هزینه هر راهنما: ${hintCost} بذر)`
              : `راهنمای حرف سبز (نیاز به ورود) — موجودی شما: ${points} بذر`
          }
          title={
            username
              ? `دریافت راهنمای یک حرف سبز (هزینه: ${hintCost.toLocaleString('fa-IR')} بذر • موجودی شما: ${points.toLocaleString('fa-IR')} بذر • هر برد بین ${calculateGuessPoints(6, true).toLocaleString('fa-IR')} تا ${calculateGuessPoints(1, true).toLocaleString('fa-IR')} بذر جایزه دارد)`
              : `موجودی شما: ${points.toLocaleString('fa-IR')} بذر — برای استفاده از راهنمای حرف سبز ابتدا وارد حساب کاربری شوید`
          }
          className={`h-9 sm:h-10 mobile-landscape:h-8 flex items-center gap-2 mobile-landscape:gap-1.5 pr-3.5 pl-2.5 sm:pr-4 sm:pl-3 mobile-landscape:pr-2.5 mobile-landscape:pl-2 rounded-xl transition-all active:scale-95 text-xs mobile-landscape:text-[11px] font-extrabold whitespace-nowrap ${
            canUseHint
              ? darkMode
                ? 'bg-[#15803d] hover:bg-[#16a34a] text-white shadow-md shadow-black/30'
                : 'bg-[#7e22ce] hover:bg-[#6b21a8] text-white shadow-md shadow-purple-950/15'
              : darkMode
              ? 'bg-[#211836] text-[#d8c8ff] hover:bg-[#2e224b] hover:text-white shadow-md shadow-black/25'
              : 'bg-white text-[#581c87] hover:bg-[#ede9fe] shadow-md shadow-emerald-950/8'
          }`}
        >
          <span>راهنما</span>
          <span
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg text-[10px] sm:text-[11px] font-black tabular-nums ${
              canUseHint
                ? 'bg-black/22 text-white'
                : darkMode
                ? 'bg-[#140e21] text-[#86efac]'
                : 'bg-[#eefaf2] text-[#14532d]'
            }`}
          >
            <GreenSeedIcon className="w-3 h-3 shrink-0" />
            <span>{points.toLocaleString('fa-IR')}</span>
          </span>
        </button>
      </div>
    </div>
  );
};

interface RightLengthRailProps {
  currentLength: 4 | 5 | 6;
  onSelectLength: (len: 4 | 5 | 6) => void;
  darkMode: boolean;
  gameStates?: { [len: number]: DailyGameState };
}

/**
 * Right-side vertical rail housing the 4 / 5 / 6 letter puzzle selector tilted 90° clockwise.
 * Uses dir="ltr" on the strip container so after 90° clockwise rotation, 4 sits at the top, 5 in the middle, and 6 at the bottom.
 */
export const RightLengthRail: React.FC<RightLengthRailProps> = ({
  currentLength,
  onSelectLength,
  darkMode,
  gameStates,
}) => {
  return (
    <div className="w-9 sm:w-11 mobile-landscape:w-8 shrink-0 self-stretch flex items-center justify-center relative z-20">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90 origin-center">
        <div
          dir="ltr"
          role="tablist"
          aria-label="انتخاب تعداد حروف معما"
          className={`inline-flex items-center gap-0.5 p-1 mobile-landscape:p-0.5 rounded-xl whitespace-nowrap ${
            darkMode
              ? 'bg-[#211836] shadow-md shadow-black/25'
              : 'bg-white shadow-md shadow-emerald-950/8'
          }`}
        >
          {([4, 5, 6] as const).map((len) => {
            const isSelected = currentLength === len;
            const faNum = len.toLocaleString('fa-IR');
            const st = gameStates?.[len];
            const isWon = st?.status === 'won';
            const isLost = st?.status === 'lost';
            const guessCount = st?.guesses?.length || 0;
            const theme = LENGTH_TAB_THEME[len];

            return (
              <button
                key={len}
                type="button"
                role="tab"
                dir="rtl"
                aria-selected={isSelected}
                onClick={() => onSelectLength(len)}
                aria-label={`بازی با کلمات ${faNum} حرفی`}
                className={`h-7 sm:h-8 mobile-landscape:h-6.5 px-2 sm:px-2.5 mobile-landscape:px-1.5 rounded-lg text-[11px] sm:text-xs mobile-landscape:text-[10px] font-extrabold transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                  isSelected
                    ? theme.active
                    : darkMode
                    ? 'text-[#c4b5fd] hover:text-white hover:bg-[#2c2048]'
                    : 'text-[#166534] hover:bg-[#e3f6ea]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isSelected ? 'bg-white' : theme.dot
                  }`}
                />
                <span>{faNum} حرفی</span>
                {isWon ? (
                  <CheckCircle2 className="w-3 h-3 shrink-0 text-[#bbf7d0]" />
                ) : isLost ? (
                  <span className="text-[10px] opacity-80">✗</span>
                ) : guessCount > 0 ? (
                  <span
                    className={`text-[9px] px-1 rounded font-mono tabular-nums ${
                      isSelected
                        ? 'bg-black/20 text-white'
                        : darkMode
                        ? 'bg-[#2e224b] text-[#86efac]'
                        : 'bg-[#dff5e7] text-[#6b21a8]'
                    }`}
                  >
                    {guessCount.toLocaleString('fa-IR')}/۶
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
