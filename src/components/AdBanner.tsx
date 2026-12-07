import React, { useState, useEffect, useRef } from 'react';
import { ExternalLink, Mail } from 'lucide-react';
import {
  DEFAULT_AD_SLOTS,
  EditableAdSlot,
  isSafeAdImageUrl,
  isSafeAdLinkUrl,
  resolveAdThemeClasses,
} from '../utils/adSlots';
import { KALAMBAZ_SOCIALS, TelegramIcon, XSocialIcon } from './SocialIcons';

interface AdBannerProps {
  position?: 'top' | 'bottom' | 'sidebar';
  adIndex?: number;
  ads?: EditableAdSlot[];
  darkMode?: boolean;
  onNotify?: (message: string) => void;
  onOpenContact?: () => void;
}

function extractSafeHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export const AdBanner: React.FC<AdBannerProps> = ({
  position = 'top',
  adIndex,
  ads,
  darkMode = true,
  onNotify,
  onOpenContact,
}) => {
  const activeAds = ads && ads.length > 0 ? ads : DEFAULT_AD_SLOTS;

  const [activeSlide, setActiveSlide] = useState<number>(() => {
    if (typeof adIndex === 'number' && activeAds[adIndex]) {
      return adIndex;
    }
    return 0;
  });
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const isSlider = position !== 'sidebar' && activeAds.length > 1;

  // Auto-advance the small horizontal banner slider every 3.5 seconds
  useEffect(() => {
    if (!isSlider || isPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % activeAds.length);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [isSlider, isPaused, activeAds.length]);

  if (activeAds.length === 0) return null;

  const currentIndex =
    position === 'sidebar' && typeof adIndex === 'number'
      ? adIndex % activeAds.length
      : activeSlide % activeAds.length;

  const ad: EditableAdSlot = activeAds[currentIndex] || activeAds[0];
  const themeCls = resolveAdThemeClasses(ad.theme);
  const email = (ad.contactEmail || '').trim();
  const safeLinkUrl =
    ad.linkUrl && isSafeAdLinkUrl(ad.linkUrl) ? ad.linkUrl.trim() : '';
  const safeImageUrl =
    ad.imageUrl && isSafeAdImageUrl(ad.imageUrl) ? ad.imageUrl.trim() : '';

  const handleClickAd = () => {
    if (onOpenContact) {
      onOpenContact();
      return;
    }
    const copyTarget = email || 'justhawkstuff@gmail.com';
    try {
      navigator.clipboard?.writeText(copyTarget);
    } catch {}
    if (onNotify) {
      onNotify(`ایمیل سفارش تبلیغات کپی شد: ${copyTarget}`);
    }
  };

  const bgClasses = darkMode
    ? `${themeCls.bgDark} text-[#f5f3ff] shadow-md shadow-black/20`
    : `${themeCls.bgLight} text-[#1e1033] shadow-sm shadow-emerald-950/6`;

  const btnClasses = darkMode ? themeCls.btnDark : themeCls.btnLight;
  const emailClasses = darkMode ? themeCls.emailDark : themeCls.emailLight;
  const boxClasses = darkMode ? themeCls.boxDark : themeCls.boxLight;
  const titleClasses = darkMode ? 'text-white' : themeCls.titleLight;

  // Sidebar layout on laptop/desktop
  if (position === 'sidebar') {
    if (ad.variant === 'social') {
      return (
        <div
          role="region"
          data-testid={`ad-slot-card-${currentIndex + 1}`}
          aria-label={ad.title || 'شبکه‌های اجتماعی کلمباز'}
          className={`w-full rounded-2xl p-3.5 transition-colors duration-200 relative overflow-hidden ${bgClasses}`}
        >
          <div className="flex items-center gap-1.5 mb-2">
            <span
              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md leading-none text-white ${btnClasses}`}
            >
              {ad.badgeText || 'شبکه‌های اجتماعی'}
            </span>
            {ad.subLabel && (
              <span className="text-[10px] font-bold opacity-80">
                {ad.subLabel}
              </span>
            )}
          </div>

          <div className="text-center my-1.5">
            {safeImageUrl ? (
              <img
                src={safeImageUrl}
                alt={ad.title}
                loading="lazy"
                className="w-full h-24 object-cover rounded-xl mb-2"
              />
            ) : (
              <div
                className={`w-10 h-10 mx-auto mb-1.5 rounded-xl flex items-center justify-center text-xl ${boxClasses}`}
              >
                {ad.icon}
              </div>
            )}
            <h4 className={`text-xs xl:text-sm font-extrabold mb-0.5 ${titleClasses}`}>
              {ad.title}
            </h4>
            {ad.tagline && (
              <p className="text-[11px] font-medium leading-snug px-1 opacity-90">
                {ad.tagline}
              </p>
            )}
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
        data-testid={`ad-slot-card-${currentIndex + 1}`}
        aria-label={ad.title || 'جایگاه تبلیغات کلمباز'}
        className={`w-full rounded-2xl p-3.5 transition-colors duration-200 relative overflow-hidden ${bgClasses}`}
      >
        <div className="flex items-center gap-1.5 mb-2">
          <span
            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md leading-none text-white ${btnClasses}`}
          >
            {ad.badgeText || 'پذیرش تبلیغات'}
          </span>
          {ad.subLabel && (
            <span className="text-[10px] font-bold opacity-80">
              {ad.subLabel}
            </span>
          )}
        </div>

        <div className="text-center my-1.5">
          {safeImageUrl ? (
            <img
              src={safeImageUrl}
              alt={ad.title}
              loading="lazy"
              className="w-full h-24 object-cover rounded-xl mb-2"
            />
          ) : (
            <div
              className={`w-10 h-10 mx-auto mb-1.5 rounded-xl flex items-center justify-center text-xl ${boxClasses}`}
            >
              {ad.icon}
            </div>
          )}
          <h4 className={`text-xs xl:text-sm font-extrabold mb-0.5 ${titleClasses}`}>
            {ad.title}
          </h4>
          {ad.tagline && (
            <p className="text-[11px] font-medium leading-snug px-1 opacity-90">
              {ad.tagline}
            </p>
          )}
        </div>

        {email && (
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
        )}

        {safeLinkUrl ? (
          <a
            href={safeLinkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`w-full mt-2 py-2 px-3 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm active:scale-98 transition-colors ${btnClasses}`}
          >
            <span>{ad.ctaText || 'مشاهده'}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        ) : (
          <button
            type="button"
            onClick={handleClickAd}
            className={`w-full mt-1.5 py-2 px-3 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm active:scale-98 transition-colors ${btnClasses}`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{ad.ctaText || 'سفارش تبلیغات'}</span>
          </button>
        )}
      </div>
    );
  }

  // Stretched horizontal ad banner slider filling full width & freed vertical distance cleanly
  const bottomStripText =
    ad.variant === 'social'
      ? `${KALAMBAZ_SOCIALS.telegram.handle}  •  ${KALAMBAZ_SOCIALS.x.handle}`
      : email || (safeLinkUrl ? extractSafeHost(safeLinkUrl) : ad.badgeText);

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
            setActiveSlide((prev) => (prev + 1) % activeAds.length);
          } else {
            setActiveSlide((prev) => (prev - 1 + activeAds.length) % activeAds.length);
          }
        }
        touchStartX.current = null;
      }}
      className={`w-full shrink-0 ${position === 'top' ? 'mt-0.5 mb-1.5 mobile-landscape:mt-0 mobile-landscape:mb-1' : 'mt-1.5'}`}
    >
      <div
        className={`relative overflow-hidden rounded-2xl mobile-landscape:rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 mobile-landscape:px-2.5 mobile-landscape:py-1.5 flex flex-col gap-2 mobile-landscape:gap-0 transition-colors duration-500 ${bgClasses}`}
      >
        {/* Top Row: Icon/Thumb + Title/Tagline + CTA */}
        <div className="flex items-center justify-between gap-2.5 mobile-landscape:gap-2">
          <div className="flex items-center gap-2.5 mobile-landscape:gap-2 min-w-0 flex-1">
            {safeImageUrl ? (
              <img
                src={safeImageUrl}
                alt={ad.title}
                loading="lazy"
                className="w-9 h-9 sm:w-10 sm:h-10 mobile-landscape:w-8 mobile-landscape:h-8 rounded-xl mobile-landscape:rounded-lg object-cover shrink-0"
              />
            ) : (
              <div
                className={`w-9 h-9 sm:w-10 sm:h-10 mobile-landscape:w-8 mobile-landscape:h-8 rounded-xl mobile-landscape:rounded-lg flex items-center justify-center text-lg sm:text-xl mobile-landscape:text-base shrink-0 select-none ${boxClasses}`}
              >
                {ad.icon}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h4 className="text-xs sm:text-sm mobile-landscape:text-xs font-extrabold leading-snug truncate">
                {ad.title}
              </h4>
              {ad.tagline && (
                <p className="text-[11px] sm:text-xs mobile-landscape:text-[10px] font-medium opacity-85 leading-snug line-clamp-1">
                  {ad.tagline}
                </p>
              )}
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
            ) : safeLinkUrl ? (
              <a
                href={safeLinkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold px-3 py-2 mobile-landscape:px-2.5 mobile-landscape:py-1.5 rounded-xl mobile-landscape:rounded-lg text-white transition-colors duration-300 whitespace-nowrap shadow-xs ${btnClasses}`}
              >
                <span>{ad.ctaText || 'مشاهده'}</span>
                <ExternalLink className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              </a>
            ) : (
              <button
                type="button"
                onClick={handleClickAd}
                className={`flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold px-3 py-2 mobile-landscape:px-2.5 mobile-landscape:py-1.5 rounded-xl mobile-landscape:rounded-lg text-white transition-colors duration-300 whitespace-nowrap shadow-xs ${btnClasses}`}
              >
                <Mail className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span>{ad.ctaText || 'سفارش تبلیغات'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Bottom Strip: Full Contact Email / Sponsor Domain / Social Handle + Slide Indicator Dots */}
        <div
          className={`flex mobile-landscape:hidden items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl ${boxClasses}`}
        >
          <span
            dir={ad.variant === 'social' || email || safeLinkUrl ? 'ltr' : 'rtl'}
            className={`text-[11px] sm:text-xs font-mono font-extrabold tracking-wide leading-none truncate ${emailClasses}`}
          >
            {bottomStripText}
          </span>

          {/* 4 Slide Indicator Dots */}
          <div
            className="flex items-center gap-1.5 shrink-0"
            role="tablist"
            aria-label="انتخاب اسلاید تبلیغ"
          >
            {activeAds.map((item, idx) => {
              const isActive = idx === currentIndex;
              const itemDot = resolveAdThemeClasses(item.theme).dot;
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
                      ? `w-4 ${itemDot} opacity-100`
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
