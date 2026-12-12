/**
 * Pure, Node v22 ESM-safe configuration, icon catalog, theme presets,
 * background framing defaults, and strict validation for the
 * 4 Advertisement / Sponsor Modules in Kalambaz (کلمباز).
 *
 * Slot positions on desktop:
 *  - Index 0: Right Sidebar · Top    (default: Emerald Ad Slot)
 *  - Index 1: Right Sidebar · Bottom (default: Purple Ad Slot)
 *  - Index 2: Left Sidebar  · Top    (default: Sky Social Follow Card)
 *  - Index 3: Left Sidebar  · Bottom (default: Amber Ad Slot)
 *
 * On mobile/tablet, the horizontal AdBanner carousel cycles through these exact same 4 slots.
 */

export type AdSlotTheme = 'emerald' | 'purple' | 'sky' | 'amber';
export type AdSlotVariant = 'ad' | 'social';

export const AD_SLOT_ICON_KEYS = [
  'megaphone',
  'sprout',
  'sparkles',
  'shopping-bag',
  'gift',
  'coffee',
  'star',
  'flame',
  'rocket',
  'heart',
  'crown',
  'globe',
  'percent',
  'tag',
  'award',
  'zap',
  'music',
  'gamepad',
  'none',
] as const;

export type AdSlotIconKey = (typeof AD_SLOT_ICON_KEYS)[number];

export interface EditableAdSlot {
  id: string;
  variant: AdSlotVariant;
  theme: AdSlotTheme;
  badgeText: string;
  subLabel: string;
  icon: AdSlotIconKey;
  iconImageUrl: string;
  title: string;
  tagline: string;
  ctaText: string;
  linkUrl: string;
  contactEmail: string;
  imageUrl: string;
  bgImageUrl: string;
  bgPosX: number;
  bgPosY: number;
  bgScale: number;
  bgOverlayOpacity: number;
}

export interface AdThemeClasses {
  bgDark: string;
  bgLight: string;
  btnDark: string;
  btnLight: string;
  emailDark: string;
  emailLight: string;
  boxDark: string;
  boxLight: string;
  titleLight: string;
  dot: string;
  swatch: string;
}

export const AD_SLOT_COUNT = 4;

export const DEFAULT_BG_POS_X = 50;
export const DEFAULT_BG_POS_Y = 50;
export const DEFAULT_BG_SCALE = 100;
export const DEFAULT_BG_OVERLAY_OPACITY = 45;

export const AD_SLOT_THEMES: readonly AdSlotTheme[] = [
  'emerald',
  'purple',
  'sky',
  'amber',
] as const;

export const AD_THEME_CLASSES: Record<AdSlotTheme, AdThemeClasses> = {
  emerald: {
    bgDark: 'bg-[#143326]',
    bgLight: 'bg-[#dcfce7]',
    btnDark: 'bg-[#16a34a] hover:bg-[#15803d]',
    btnLight: 'bg-[#15803d] hover:bg-[#166534]',
    emailDark: 'text-[#86efac]',
    emailLight: 'text-[#14532d]',
    boxDark: 'bg-[#0e261c]',
    boxLight: 'bg-white/90',
    titleLight: 'text-[#17382b]',
    dot: 'bg-emerald-400',
    swatch: 'bg-emerald-500',
  },
  purple: {
    bgDark: 'bg-[#281845]',
    bgLight: 'bg-[#f3e8ff]',
    btnDark: 'bg-[#7e22ce] hover:bg-[#9333ea]',
    btnLight: 'bg-[#7e22ce] hover:bg-[#6b21a8]',
    emailDark: 'text-[#d8b4fe]',
    emailLight: 'text-[#581c87]',
    boxDark: 'bg-[#1c1033]',
    boxLight: 'bg-white/90',
    titleLight: 'text-[#3b0764]',
    dot: 'bg-purple-400',
    swatch: 'bg-purple-500',
  },
  sky: {
    bgDark: 'bg-[#13294a]',
    bgLight: 'bg-[#e0f2fe]',
    btnDark: 'bg-[#0284c7] hover:bg-[#0369a1]',
    btnLight: 'bg-[#0284c7] hover:bg-[#0369a1]',
    emailDark: 'text-[#7dd3fc]',
    emailLight: 'text-[#0c4a6e]',
    boxDark: 'bg-[#0d1d36]',
    boxLight: 'bg-white/90',
    titleLight: 'text-[#0c4a6e]',
    dot: 'bg-sky-400',
    swatch: 'bg-sky-500',
  },
  amber: {
    bgDark: 'bg-[#382211]',
    bgLight: 'bg-[#fef3c7]',
    btnDark: 'bg-[#d97706] hover:bg-[#b45309]',
    btnLight: 'bg-[#b45309] hover:bg-[#92400e]',
    emailDark: 'text-[#fcd34d]',
    emailLight: 'text-[#78350f]',
    boxDark: 'bg-[#28170b]',
    boxLight: 'bg-white/90',
    titleLight: 'text-[#78350f]',
    dot: 'bg-amber-400',
    swatch: 'bg-amber-500',
  },
};

export const DEFAULT_AD_SLOTS: EditableAdSlot[] = [
  {
    id: 'ad_slot_1',
    variant: 'ad',
    theme: 'emerald',
    badgeText: 'پذیرش تبلیغات',
    subLabel: 'جایگاه آگهی',
    icon: 'megaphone',
    iconImageUrl: '',
    title: 'تبلیغات خود را به ما بسپارید',
    tagline: 'جهت سفارش و رزرو تبلیغات در کلمباز با ما در تماس باشید:',
    ctaText: 'سفارش تبلیغات',
    linkUrl: '',
    contactEmail: 'justhawkstuff@gmail.com',
    imageUrl: '',
    bgImageUrl: '',
    bgPosX: DEFAULT_BG_POS_X,
    bgPosY: DEFAULT_BG_POS_Y,
    bgScale: DEFAULT_BG_SCALE,
    bgOverlayOpacity: DEFAULT_BG_OVERLAY_OPACITY,
  },
  {
    id: 'ad_slot_2',
    variant: 'ad',
    theme: 'purple',
    badgeText: 'پذیرش تبلیغات',
    subLabel: 'جایگاه آگهی',
    icon: 'megaphone',
    iconImageUrl: '',
    title: 'تبلیغات خود را به ما بسپارید',
    tagline: 'جهت سفارش و رزرو تبلیغات در کلمباز با ما در تماس باشید:',
    ctaText: 'سفارش تبلیغات',
    linkUrl: '',
    contactEmail: 'justhawkstuff@gmail.com',
    imageUrl: '',
    bgImageUrl: '',
    bgPosX: DEFAULT_BG_POS_X,
    bgPosY: DEFAULT_BG_POS_Y,
    bgScale: DEFAULT_BG_SCALE,
    bgOverlayOpacity: DEFAULT_BG_OVERLAY_OPACITY,
  },
  {
    id: 'ad_slot_3',
    variant: 'social',
    theme: 'sky',
    badgeText: 'شبکه‌های اجتماعی',
    subLabel: 'صفحات رسمی',
    icon: 'sprout',
    iconImageUrl: '',
    title: 'کلمباز در تلگرام و ایکس',
    tagline: 'چالش‌های روزانه، خبرهای تازه و دورهمی کلمبازها را دنبال کنید:',
    ctaText: 'دنبال کردن',
    linkUrl: '',
    contactEmail: '',
    imageUrl: '',
    bgImageUrl: '',
    bgPosX: DEFAULT_BG_POS_X,
    bgPosY: DEFAULT_BG_POS_Y,
    bgScale: DEFAULT_BG_SCALE,
    bgOverlayOpacity: DEFAULT_BG_OVERLAY_OPACITY,
  },
  {
    id: 'ad_slot_4',
    variant: 'ad',
    theme: 'amber',
    badgeText: 'پذیرش تبلیغات',
    subLabel: 'جایگاه آگهی',
    icon: 'megaphone',
    iconImageUrl: '',
    title: 'تبلیغات خود را به ما بسپارید',
    tagline: 'جهت سفارش و رزرو تبلیغات در کلمباز با ما در تماس باشید:',
    ctaText: 'سفارش تبلیغات',
    linkUrl: '',
    contactEmail: 'justhawkstuff@gmail.com',
    imageUrl: '',
    bgImageUrl: '',
    bgPosX: DEFAULT_BG_POS_X,
    bgPosY: DEFAULT_BG_POS_Y,
    bgScale: DEFAULT_BG_SCALE,
    bgOverlayOpacity: DEFAULT_BG_OVERLAY_OPACITY,
  },
];

const LEGACY_EMOJI_TO_ICON: Record<string, AdSlotIconKey> = {
  '📣': 'megaphone',
  '📢': 'megaphone',
  '🥦': 'sprout',
  '🌱': 'sprout',
  '✨': 'sparkles',
  '🛍️': 'shopping-bag',
  '🛍': 'shopping-bag',
  '🎁': 'gift',
  '☕': 'coffee',
  '⭐': 'star',
  '🔥': 'flame',
  '🚀': 'rocket',
  '❤️': 'heart',
  '👑': 'crown',
  '🌐': 'globe',
  '🏷️': 'tag',
  '🏆': 'award',
  '⚡': 'zap',
  '🎵': 'music',
  '🎮': 'gamepad',
};

const VALID_ICON_SET = new Set<string>(AD_SLOT_ICON_KEYS);

export function normalizeAdSlotIconKey(
  raw: unknown,
  fallback: AdSlotIconKey = 'megaphone'
): AdSlotIconKey {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (VALID_ICON_SET.has(trimmed)) {
    return trimmed as AdSlotIconKey;
  }
  const lower = trimmed.toLowerCase();
  if (VALID_ICON_SET.has(lower)) {
    return lower as AdSlotIconKey;
  }
  if (LEGACY_EMOJI_TO_ICON[trimmed]) {
    return LEGACY_EMOJI_TO_ICON[trimmed];
  }
  return fallback;
}

export function clampAdBgNumber(
  raw: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(max, Math.max(min, num)));
}

export function cloneDefaultAdSlots(): EditableAdSlot[] {
  return DEFAULT_AD_SLOTS.map((slot) => ({ ...slot }));
}

export function resolveAdThemeClasses(theme: string | undefined): AdThemeClasses {
  if (theme === 'purple' || theme === 'sky' || theme === 'amber' || theme === 'emerald') {
    return AD_THEME_CLASSES[theme];
  }
  return AD_THEME_CLASSES.emerald;
}

export function isSafeAdLinkUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeAdImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  if (/^\/api\/social\/media\/[a-f0-9]{32}\.(jpg|png|webp)$/i.test(trimmed)) {
    return true;
  }
  if (/^\/updates\/[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$/i.test(trimmed) && !trimmed.includes('..')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const str = typeof val === 'string' ? val.trim() : fallback;
  return Array.from(str).slice(0, maxLen).join('');
}

export function validateAdSlotsInput(input: unknown): {
  valid: boolean;
  value?: EditableAdSlot[];
  error?: string;
} {
  const rawList = Array.isArray(input)
    ? input
    : input && typeof input === 'object' && Array.isArray((input as { adSlots?: unknown }).adSlots)
      ? (input as { adSlots: unknown[] }).adSlots
      : null;

  if (!rawList || rawList.length !== AD_SLOT_COUNT) {
    return {
      valid: false,
      error: `Exactly ${AD_SLOT_COUNT} advertisement slots are required.`,
    };
  }

  const normalized: EditableAdSlot[] = [];

  for (let i = 0; i < AD_SLOT_COUNT; i++) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') {
      return { valid: false, error: `Slot ${i + 1} is invalid.` };
    }
    const obj = item as Record<string, unknown>;
    const def = DEFAULT_AD_SLOTS[i];

    const variant: AdSlotVariant = obj.variant === 'social' ? 'social' : 'ad';
    const rawTheme = typeof obj.theme === 'string' ? obj.theme : def.theme;
    const theme: AdSlotTheme =
      rawTheme === 'emerald' || rawTheme === 'purple' || rawTheme === 'sky' || rawTheme === 'amber'
        ? rawTheme
        : def.theme;

    const title = clampString(obj.title, 100);
    if (!title) {
      return { valid: false, error: `Slot ${i + 1} requires a title.` };
    }

    const tagline = clampString(obj.tagline, 220);
    const badgeText = clampString(obj.badgeText, 40) || def.badgeText;
    const subLabel = clampString(obj.subLabel, 40);
    const icon = normalizeAdSlotIconKey(obj.icon, variant === 'social' ? 'sprout' : def.icon);
    const iconImageUrl = typeof obj.iconImageUrl === 'string' ? obj.iconImageUrl.trim() : '';
    const ctaText = clampString(obj.ctaText, 50) || def.ctaText;
    const linkUrl = typeof obj.linkUrl === 'string' ? obj.linkUrl.trim() : '';
    const imageUrl = typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '';
    const bgImageUrl = typeof obj.bgImageUrl === 'string' ? obj.bgImageUrl.trim() : '';
    const contactEmail = clampString(obj.contactEmail, 120);

    const bgPosX = clampAdBgNumber(obj.bgPosX, 0, 100, DEFAULT_BG_POS_X);
    const bgPosY = clampAdBgNumber(obj.bgPosY, 0, 100, DEFAULT_BG_POS_Y);
    const bgScale = clampAdBgNumber(obj.bgScale, 100, 220, DEFAULT_BG_SCALE);
    const bgOverlayOpacity = clampAdBgNumber(
      obj.bgOverlayOpacity,
      0,
      85,
      DEFAULT_BG_OVERLAY_OPACITY
    );

    if (!isSafeAdLinkUrl(linkUrl)) {
      return {
        valid: false,
        error: `Slot ${i + 1} link URL must start with https://`,
      };
    }

    if (!isSafeAdImageUrl(iconImageUrl)) {
      return {
        valid: false,
        error: `Slot ${i + 1} icon image URL must be an https:// URL or an uploaded media path.`,
      };
    }

    if (!isSafeAdImageUrl(imageUrl)) {
      return {
        valid: false,
        error: `Slot ${i + 1} image URL must be an https:// URL or an uploaded media path.`,
      };
    }

    if (!isSafeAdImageUrl(bgImageUrl)) {
      return {
        valid: false,
        error: `Slot ${i + 1} background image URL must be an https:// URL or an uploaded media path.`,
      };
    }

    normalized.push({
      id: `ad_slot_${i + 1}`,
      variant,
      theme,
      badgeText,
      subLabel,
      icon,
      iconImageUrl,
      title,
      tagline,
      ctaText,
      linkUrl,
      contactEmail,
      imageUrl,
      bgImageUrl,
      bgPosX,
      bgPosY,
      bgScale,
      bgOverlayOpacity,
    });
  }

  return { valid: true, value: normalized };
}

export function normalizeAdSlots(input: unknown): EditableAdSlot[] {
  const check = validateAdSlotsInput(input);
  if (check.valid && check.value) {
    return check.value;
  }
  return cloneDefaultAdSlots();
}
