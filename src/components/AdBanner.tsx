import React, { useState, useEffect, useRef } from 'react';
import { Mail } from 'lucide-react';
import { BANNER_ADS, AdItem } from '../config/advertisements';
import { KALAMBAZ_SOCIALS, TelegramIcon, XSocialIcon } from './SocialIcons';

interface AdBannerProps {
  position?: 'top' | 'bottom' | 'sidebar';
  adIndex?: number;
  darkMode?: boolean;
  onNotify?: (message: string) => void;
  onOpenContact?: () => void;
}

export const AdBanner: React.FC<AdBannerProps> = ({
  position = 'top',
  adIndex,
  darkMode = true,
  onNotify,
  onOpenContact,
}) => {
  const [activeSlide, setActiveSlide] = useState<number>(() => {
    if (typeof adIndex === 'number' && BANNER_ADS[adIndex]) {
      return adIndex;
    }
    return 0;
  });
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const isSlider = position !== 'sidebar' && BANNER_ADS.length > 1;

  // Auto-advance the small horizontal banner slider every 3.5 seconds
  useEffect(() => {
    if (!isSlider || isPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % BANNER_ADS.length);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [isSlider, isPaused]);

  if (BANNER_ADS.length === 0) return null;

  const currentIndex =
    position === 'sidebar' && typeof adIndex === 'number'
      ? adIndex % BANNER_ADS.length
      : activeSlide % BANNER_ADS.length;

  const ad: AdItem = BANNER_ADS[currentIndex] || BANNER_ADS[0];
  const email = ad.contactEmail || 'justhawkstuff@gmail.com';

  const handleClickAd = () => {
    if (onOpenContact) {
      onOpenContact();
      return;
    }
    try {
      navigator.clipboard?.writeText(email);
    } catch {}
    if (onNotify) {
      onNotify(`ایمیل سفارش تبلیغات کپی شد: ${email}`);
    }
  };

  const bgClasses = darkMode
    ? `${ad.bgGradientDark || 'bg-[#211836]'} text-[#f5f3ff] shadow-md shadow-black/20`
    : `${ad.bgGradientLight || 'bg-[#f0eaf8]'} text-[#1e1033] shadow-sm shadow-emerald-950/6`;

  const btnClasses = darkMode
    ? `${ad.btnGradientDark || 'bg-[#16a34a] hover:bg-[#15803d]'}`
    : `${ad.btnGradientLight || 'bg-[#15803d] hover:bg-[#166534]'}`;

  const emailClasses = darkMode
    ? ad.emailTextDark || 'text-[#86efac]'
    : ad.emailTextLight || 'text-[#15803d]';

  const boxClasses = darkMode
    ? ad.boxBgDark || 'bg-[#161024]'
    : ad.boxBgLight || 'bg-white/90';

  // Sidebar layout on laptop/desktop
  if (position === 'sidebar') {
    if (ad.variant === 'social') {
      return (
        <div
          role="region"
          aria-label="شبکه‌های اجتماعی کلمباز"
          className={`w-full rounded-2xl p-3.5 transition-colors duration-200 relative overflow-hidden ${bgClasses}`}
        >
          <div className="flex items-center gap-1.5 mb-2">
            <span
              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md leading-none text-white ${btnClasses}`}
            >
              {ad.badgeText || 'شبکه‌های اجتماعی'}
            </span>
            <span className="text-[10px] font-bold opacity-80">
              صفحات رسمی
            </span>
          </div>

          <div className="text-center my-1.5">
            <div
              className={`w-10 h-10 mx-auto mb-1.5 rounded-xl flex items-center justify-center text-xl ${boxClasses}`}
            >
              {ad.icon}
            </div>
            <h4
              className={`text-xs xl:text-sm font-extrabold mb-0.5 ${
                darkMode ? 'text-white' : 'text-[#0c4a6e]'
              }`}
            >
              {ad.title}
            </h4>
            <p className="text-[11px] font-medium leading-snug px-1 opacity-90">
              {ad.tagline}
            </p>
          </div>

          <div className="mt-2.5 flex flex-col gap-1.5">
            <a
              href={KALAMBAZ_SOCIALS.telegram.url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2 px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-extrabold transition-colors active:scale-98 bg-[#0284c7] hover:bg-[#0369a1] text-white shadow-xs"
            >
              <span className="flex items-center gap-1.5">
                <TelegramIcon className="w-3.5 h-3.5 shrink-0" />
                <span>تلگرام</span>
              </span>
              <span dir="ltr" className="font-mono text-[11px] opacity-95">
                {KALAMBAZ_SOCIALS.telegram.handle}
              </span>
            </a>

            <a
              href={KALAMBAZ_SOCIALS.x.url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2 px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-extrabold transition-colors active:scale-98 bg-[#0f172a] hover:bg-[#1e293b] text-white shadow-xs"
            >
              <span className="flex items-center gap-1.5">
                <XSocialIcon className="w-3.5 h-3.5 shrink-0" />
                <span>ایکس (X)</span>
              </span>
              <span dir="ltr" className="font-mono text-[11px] opacity-95">
                {KALAMBAZ_SOCIALS.x.handle}
              </span>
            </a>
          </div>
        </div>
      );
    }

    return (
      <div
        role="region"
        aria-label="جایگاه تبلیغات کلمباز"
        className={`w-full rounded-2xl p-3.5 transition-colors duration-200 relative overflow-hidden ${bgClasses}`}
      >
        <div className="flex items-center gap-1.5 mb-2">
          <span
            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md leading-none text-white ${btnClasses}`}
          >
            {ad.badgeText || 'پذیرش تبلیغات'}
          </span>
          <span className="text-[10px] font-bold opacity-80">
            جایگاه آگهی
          </span>
        </div>

        <div className="text-center my-1.5">
          <div
            className={`w-10 h-10 mx-auto mb-1.5 rounded-xl flex items-center justify-center text-xl ${boxClasses}`}
          >
            {ad.icon}
          </div>
          <h4
            className={`text-xs xl:text-sm font-extrabold mb-0.5 ${
              darkMode ? 'text-white' : 'text-[#17382b]'
            }`}
          >
            {ad.title}
          </h4>
          <p className="text-[11px] font-medium leading-snug px-1 opacity-90">
            {ad.tagline}
          </p>
        </div>

        <div
          dir="ltr"
          className={`my-2 p-2 rounded-xl text-center ${boxClasses}`}
        >
          <span dir="rtl" className="text-[10px] font-bold block opacity-80">
            ایمیل ارتباطی:
          </span>
          <a
            href={`mailto:${email}`}
            className={`text-[11px] font-mono font-extrabold tracking-wide underline underline-offset-2 ${emailClasses}`}
          >
            {email}
          </a>
        </div>

        <button
          type="button"
          onClick={handleClickAd}
          className={`w-full mt-1.5 py-2 px-3 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm active:scale-98 transition-colors ${btnClasses}`}
        >
          <Mail className="w-3.5 h-3.5" />
          <span>{ad.ctaText}</span>
        </button>
      </div>
    );
  }

  // Stretched horizontal ad banner slider filling full width & freed vertical distance cleanly
  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="اسلایدر جایگاه تبلیغات کلمباز"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={(e) => {
        setIsPaused(true);
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        setIsPaused(false);
        if (touchStartX.current === null) return;
        const deltaX = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
        if (Math.abs(deltaX) > 30) {
          if (deltaX > 0) {
            setActiveSlide((prev) => (prev + 1) % BANNER_ADS.length);
          } else {
            setActiveSlide((prev) => (prev - 1 + BANNER_ADS.length) % BANNER_ADS.length);
          }
        }
        touchStartX.current = null;
      }}
      className={`w-full shrink-0 ${position === 'top' ? 'mt-0.5 mb-1.5 mobile-landscape:mt-0 mobile-landscape:mb-1' : 'mt-1.5'}`}
    >
      <div
        className={`relative overflow-hidden rounded-2xl mobile-landscape:rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 mobile-landscape:px-2.5 mobile-landscape:py-1.5 flex flex-col gap-2 mobile-landscape:gap-0 transition-colors duration-500 ${bgClasses}`}
      >
        {/* Top Row: Icon + Title/Tagline + CTA */}
        <div className="flex items-center justify-between gap-2.5 mobile-landscape:gap-2">
          <div className="flex items-center gap-2.5 mobile-landscape:gap-2 min-w-0 flex-1">
            <div
              className={`w-9 h-9 sm:w-10 sm:h-10 mobile-landscape:w-8 mobile-landscape:h-8 rounded-xl mobile-landscape:rounded-lg flex items-center justify-center text-lg sm:text-xl mobile-landscape:text-base shrink-0 select-none ${boxClasses}`}
            >
              {ad.icon}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-xs sm:text-sm mobile-landscape:text-xs font-extrabold leading-snug truncate">
                {ad.title}
              </h4>
              <p className="text-[11px] sm:text-xs mobile-landscape:text-[10px] font-medium opacity-85 leading-snug line-clamp-1">
                {ad.tagline}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {ad.variant === 'social' ? (
              <>
                <a
                  href={KALAMBAZ_SOCIALS.telegram.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`کانال تلگرام ${KALAMBAZ_SOCIALS.telegram.handle}`}
                  className="flex items-center gap-1 text-[11px] sm:text-xs font-extrabold px-2.5 py-2 mobile-landscape:py-1.5 rounded-xl mobile-landscape:rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white transition-colors whitespace-nowrap"
                >
                  <TelegramIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>تلگرام</span>
                </a>
                <a
                  href={KALAMBAZ_SOCIALS.x.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`صفحه ایکس ${KALAMBAZ_SOCIALS.x.handle}`}
                  className="flex items-center gap-1 text-[11px] sm:text-xs font-extrabold px-2.5 py-2 mobile-landscape:py-1.5 rounded-xl mobile-landscape:rounded-lg bg-[#0f172a] hover:bg-[#1e293b] text-white transition-colors whitespace-nowrap"
                >
                  <XSocialIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>X</span>
                </a>
              </>
            ) : (
              <button
                type="button"
                onClick={handleClickAd}
                className={`flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold px-3 py-2 mobile-landscape:px-2.5 mobile-landscape:py-1.5 rounded-xl mobile-landscape:rounded-lg text-white transition-colors duration-300 whitespace-nowrap shadow-xs ${btnClasses}`}
              >
                <Mail className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span>{ad.ctaText}</span>
              </button>
            )}
          </div>
        </div>

        {/* Bottom Strip: Full Contact Email / Social Handle + Slide Indicator Dots */}
        <div
          className={`flex mobile-landscape:hidden items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl ${boxClasses}`}
        >
          <span
            dir="ltr"
            className={`text-[11px] sm:text-xs font-mono font-extrabold tracking-wide leading-none ${emailClasses}`}
          >
            {ad.variant === 'social'
              ? `${KALAMBAZ_SOCIALS.telegram.handle}  •  ${KALAMBAZ_SOCIALS.x.handle}`
              : email}
          </span>

          {/* 4 Slide Indicator Dots */}
          <div
            className="flex items-center gap-1.5 shrink-0"
            role="tablist"
            aria-label="انتخاب اسلاید تبلیغ"
          >
            {BANNER_ADS.map((item, idx) => {
              const isActive = idx === currentIndex;
              const dotColors = [
                'bg-emerald-400',
                'bg-purple-400',
                'bg-sky-400',
                'bg-amber-400',
              ];
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`بنر ${idx + 1}`}
                  onClick={() => setActiveSlide(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    isActive
                      ? `w-4 ${dotColors[idx % dotColors.length]} opacity-100`
                      : 'w-1.5 bg-current opacity-35 hover:opacity-70'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
