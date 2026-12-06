import React from 'react';
import {
  HelpCircle,
  Settings,
  Flame,
  User,
  Mail,
} from 'lucide-react';
import { getStreakTier, getStreakTierLabelFa, StreakTier } from '../utils/streakCalendar';
import type { VeggieAvatarConfig } from '../types';
import { VeggieAvatar } from './VeggieAvatar';

interface HeaderProps {
  streak: number;
  username?: string;
  avatar?: VeggieAvatarConfig;
  onOpenHelp: () => void;
  onOpenStats: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onOpenContact: () => void;
  darkMode: boolean;
  hardMode: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  streak,
  username,
  avatar,
  onOpenHelp,
  onOpenStats,
  onOpenSettings,
  onOpenProfile,
  onOpenContact,
  darkMode,
  hardMode,
}) => {
  const iconBtnClass = `w-7 h-7 sm:w-9 sm:h-9 mobile-landscape:w-7 mobile-landscape:h-7 rounded-lg sm:rounded-xl mobile-landscape:rounded-lg flex items-center justify-center transition-colors active:scale-95 shrink-0 ${
    darkMode
      ? 'bg-[#2e224b] text-[#d8c8ff] hover:bg-[#3c2d62] hover:text-white'
      : 'bg-[#dff5e7] text-[#14532d] hover:bg-[#c5ecd4]'
  }`;

  return (
    <header className="relative z-10 w-full max-w-7xl mx-auto px-1.5 sm:px-4 lg:px-6 mobile-landscape:px-2 pt-1.5 sm:pt-2 mobile-landscape:pt-1 pb-1 mobile-landscape:pb-0.5 shrink-0">
      {/* Main Top Bar */}
      <div
        className={`flex items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-3 mobile-landscape:px-2.5 py-1.5 sm:py-2 mobile-landscape:py-1 rounded-2xl mobile-landscape:rounded-xl transition-colors ${
          darkMode
            ? 'bg-[#211836] text-[#f5f3ff] shadow-md shadow-black/25'
            : 'bg-white text-[#14532d] shadow-md shadow-emerald-950/6'
        }`}
      >
        {/* Right Zone (RTL Start): Brand Identity */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <span className="text-lg sm:text-2xl mobile-landscape:text-lg select-none">🥦</span>
            <h1
              className={`text-base sm:text-2xl mobile-landscape:text-lg font-black tracking-tight font-['Lalezar',sans-serif] leading-none whitespace-nowrap ${
                darkMode ? 'text-[#4ade80]' : 'text-[#6b21a8]'
              }`}
            >
              کلمباز
            </h1>
          </div>

          {hardMode && (
            <span
              className={`inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-lg whitespace-nowrap ${
                darkMode
                  ? 'text-[#bbf7d0] bg-[#164a2d]'
                  : 'text-[#581c87] bg-[#ede9fe]'
              }`}
            >
              حالت سخت
            </span>
          )}
        </div>

        {/* Left Zone (RTL End): Streak, Help, Contact Us, Settings, Profile */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Daily Streak Viewing Button (Tiered: Green, Silver, Gold, Diamond, Plasma) */}
          {(() => {
            const streakTier: StreakTier = getStreakTier(streak);
            const tierLabel = getStreakTierLabelFa(streakTier);
            const streakBtnStyle =
              streakTier === 'plasma'
                ? 'animate-streak-plasma text-white shadow-sm'
                : streakTier === 'diamond'
                ? 'bg-gradient-to-br from-[#67e8f9] to-[#0284c7] text-[#082f49] shadow-sm'
                : streakTier === 'gold'
                ? 'bg-gradient-to-br from-[#fde047] to-[#d97706] text-[#1c1003] shadow-sm'
                : streakTier === 'silver'
                ? 'bg-gradient-to-br from-[#f1f5f9] to-[#94a3b8] text-[#0f172a] shadow-sm'
                : streakTier === 'green'
                ? darkMode
                  ? 'bg-[#164a2d] text-[#bbf7d0] hover:bg-[#1c5e3a]'
                  : 'bg-[#bbf7d0] text-[#14532d] hover:bg-[#86efac]'
                : darkMode
                ? 'bg-[#2e224b] text-[#e9d5ff] hover:bg-[#3c2d62]'
                : 'bg-[#dff5e7] text-[#14532d] hover:bg-[#c5ecd4]';

            const flameClass =
              streakTier === 'plasma'
                ? 'text-white fill-white'
                : streakTier === 'diamond'
                ? 'text-[#082f49] fill-[#ecfeff]'
                : streakTier === 'gold'
                ? 'text-[#78350f] fill-[#fef08a]'
                : streakTier === 'silver'
                ? 'text-[#334155] fill-[#f8fafc]'
                : streakTier === 'green'
                ? 'text-[#22c55e] fill-[#4ade80]'
                : darkMode
                ? 'text-[#a855f7] fill-[#a855f7]'
                : 'text-[#16a34a] fill-[#22c55e]';

            return (
              <button
                type="button"
                onClick={onOpenStats}
                aria-label={`مشاهده استریک و آمار: ${streak} روز${tierLabel ? ` (${tierLabel})` : ''}`}
                className={`h-7 sm:h-9 flex items-center gap-0.5 px-1.5 sm:px-2 rounded-lg sm:rounded-xl transition-all active:scale-95 text-[10px] sm:text-xs font-extrabold shrink-0 tabular-nums ${streakBtnStyle}`}
                title={
                  tierLabel
                    ? `استریک ${tierLabel}: ${streak.toLocaleString('fa-IR')} روز (مشاهده تقویم و آمار)`
                    : 'مشاهده استریک روزانه و آمار'
                }
              >
                <Flame className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${flameClass}`} />
                <span>{streak.toLocaleString('fa-IR')}</span>
              </button>
            );
          })()}

          {/* Help / Tutorial Button */}
          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="راهنمای بازی"
            className={iconBtnClass}
            title="راهنمای کلمباز"
          >
            <HelpCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          {/* Contact Us Button */}
          <button
            type="button"
            onClick={onOpenContact}
            aria-label="تماس با ما"
            className={`h-7 sm:h-9 w-7 sm:w-auto flex items-center justify-center gap-1 sm:px-2 rounded-lg sm:rounded-xl transition-colors active:scale-95 text-xs font-extrabold shrink-0 ${
              darkMode
                ? 'bg-[#2e224b] text-[#d8c8ff] hover:bg-[#3c2d62] hover:text-white'
                : 'bg-[#dff5e7] text-[#14532d] hover:bg-[#c5ecd4]'
            }`}
            title="تماس با ما و سفارش تبلیغات"
          >
            <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden lg:inline">تماس با ما</span>
          </button>

          {/* Settings Button */}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات"
            className={iconBtnClass}
            title="تنظیمات"
          >
            <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          {/* User Account / Profile */}
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label={username ? `حساب کاربری ${username}` : 'ورود به حساب کاربری'}
            className={`h-7 sm:h-9 ${
              username ? 'px-1 sm:px-2' : 'w-7 sm:w-auto sm:px-2.5'
            } flex items-center justify-center gap-1.5 rounded-lg sm:rounded-xl active:scale-95 transition-colors text-xs font-extrabold shrink-0 shadow-sm ${
              darkMode
                ? 'bg-[#7e22ce] hover:bg-[#9333ea] text-white'
                : 'bg-[#15803d] hover:bg-[#166534] text-white'
            }`}
            title={username ? `حساب: ${username}` : 'ورود / ثبت‌نام'}
          >
            {username ? (
              <VeggieAvatar
                config={avatar}
                username={username}
                size={22}
                roundedClass="rounded-md ring-1 ring-white/30"
              />
            ) : (
              <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            )}
            <span className="hidden sm:inline max-w-[72px] truncate">
              {username || 'ورود'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
