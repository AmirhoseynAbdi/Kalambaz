export interface UpdateNoteSection {
  id: string;
  title: string;
  description: string;
  highlights: string[];
  imageUrl?: string;
  imageCaption?: string;
}

export interface UpdateAnnouncementRecord {
  enabled: boolean;
  triggerId: string;
  version: string;
  releaseDate: string;
  title: string;
  subtitle: string;
  sections: UpdateNoteSection[];
  updatedAt?: string;
}

export const UPDATE_SEEN_STORAGE_KEY = 'kalabaz_seen_update_trigger_v1';

export const DEFAULT_UPDATE_ANNOUNCEMENT: UpdateAnnouncementRecord = {
  enabled: false,
  triggerId: 'v2.5-initial',
  version: 'نسخه ۲.۵',
  releaseDate: '۱۴ آذر ۱۴۰۵',
  title: 'آپدیت تازه کلمباز منتشر شد!',
  subtitle:
    'استریک مشترک با دوستان، بازی معماهای روزهای قبل از روی تقویم، صفحه نتیجه خلوت‌تر و رفع باگ‌های موبایل.',
  sections: [
    {
      id: 'friend-streaks',
      title: 'استریک دوستان، جستجو و تلنگر',
      description:
        'منوی پروفایل حالا دو تب جداگانه برای «دوستان» و «استریک دوستان» دارد. دوستانتان را با نام کاربری پیدا کنید، هم‌زمان چند استریک مشترک بسازید و با دکمه «تلنگر» یا «تلنگر به همه» به آن‌ها یادآوری بفرستید.',
      highlights: [
        'جستجوی سریع دوستان با نام کاربری و مدیریت درخواست‌های دوستی',
        'نمایش وضعیت هر دوست (تکمیل شده یا در انتظار حل) و دکمه «تلنگر به همه»',
        'نمایش استریک دوستان بلافاصله بعد از اتمام هر معما',
      ],
      imageUrl: '/updates/friend-streaks.png',
      imageCaption: 'نمای واقعی بخش استریک دوستان و دکمه تلنگر به همه در پروفایل',
    },
    {
      id: 'clean-result',
      title: 'صفحه نتیجه خلوت‌تر و آمار در صفحه استریک',
      description:
        'صفحه پایان بازی حالا فقط اطلاعات مهم را نشان می‌دهد: کلمه معما، معنی آن در فرهنگ لغت، اشتراک‌گذاری اینستاگرام و استریک دوستان. آمار کامل و نمودار حدس‌ها به صفحه استریک منتقل شده است.',
      highlights: [
        'نمایش سریع و بدون شلوغی نتیجه پس از برد یا پایان حدس‌ها',
        'دسترسی به آمار کامل، تقویم و نمودار توزیع حدس‌ها از آیکون شعله در بالا',
      ],
      imageUrl: '/updates/result-view.png',
      imageCaption: 'نمای واقعی صفحه نتیجه جدید پس از حل معمای روزانه',
    },
    {
      id: 'archive-calendar',
      title: 'بازی معماهای روزهای قبل از روی تقویم',
      description:
        'اگر روزی را از دست داده‌اید، از صفحه استریک وارد تقویم شمسی شوید و روی هر روز از زمان شروع کلمباز (۱۱ دی ۱۴۰۴) تا امروز بزنید تا معماهای ۴، ۵ و ۶ حرفی آن روز را بازی کنید.',
      highlights: [
        'امکان بازی تمام معماهای گذشته از ۱۱ دی ۱۴۰۴ تا امروز بدون آسیب به استریک فعلی',
        'ثبت تیک سبز روی تقویم و دریافت بذر برای معماهای آرشیو',
      ],
      imageUrl: '/updates/archive-calendar.png',
      imageCaption: 'نمای واقعی تقویم شمسی با قابلیت انتخاب و بازی معماهای گذشته',
    },
    {
      id: 'mobile-fixes',
      title: 'رفع باگ‌های موبایل و آیفون',
      description:
        'نگه‌داشتن کلیدها برای حروف ترکیبی (مثل آ، ژ، ئ، ة، ؤ، ك) روی گوشی‌های موبایل پایدار شد و ساخت و ذخیره تصویر استوری اینستاگرام روی آیفون و سافاری کاملاً اصلاح شد.',
      highlights: [
        'عملکرد روان نگه‌داشتن کلیدهای صفحه‌کلید فارسی روی موبایل',
        'ساخت و اشتراک‌گذاری پایدار کارت اینستاگرام در iOS Safari',
      ],
    },
  ],
};

/**
 * Validates that an optional patch-note photo URL is strictly a safe local asset path
 * (/updates/... or /api/social/media/...) or a valid https:// URL.
 */
export function isSafeUpdateImageUrl(raw: string): boolean {
  const url = raw.trim();
  if (!url) return true;
  if (url.length > 500) return false;
  if (url.startsWith('/updates/') || url.startsWith('/api/social/media/')) {
    return !url.includes('..') && /^\/[a-zA-Z0-9/_\-.]+$/.test(url);
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function validateUpdateAnnouncementInput(input: unknown): {
  valid: boolean;
  value?: UpdateAnnouncementRecord;
  error?: string;
} {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'Invalid update announcement payload.' };
  }
  const raw = input as Record<string, unknown>;
  const enabled = Boolean(raw.enabled);
  const version = typeof raw.version === 'string' ? raw.version.trim() : '';
  const releaseDate = typeof raw.releaseDate === 'string' ? raw.releaseDate.trim() : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const subtitle = typeof raw.subtitle === 'string' ? raw.subtitle.trim() : '';
  const triggerIdRaw = typeof raw.triggerId === 'string' ? raw.triggerId.trim() : '';
  const triggerId = triggerIdRaw || DEFAULT_UPDATE_ANNOUNCEMENT.triggerId;

  if (version.length > 40) {
    return { valid: false, error: 'Version label must be 40 characters or less.' };
  }
  if (releaseDate.length > 40) {
    return { valid: false, error: 'Release date must be 40 characters or less.' };
  }
  if (title.length > 140) {
    return { valid: false, error: 'Title must be 140 characters or less.' };
  }
  if (subtitle.length > 360) {
    return { valid: false, error: 'Subtitle must be 360 characters or less.' };
  }
  if (triggerId.length > 80) {
    return { valid: false, error: 'Trigger ID is too long.' };
  }

  const rawSections = Array.isArray(raw.sections) ? raw.sections : [];
  if (rawSections.length > 10) {
    return { valid: false, error: 'Maximum 10 patch-note sections are allowed.' };
  }

  const sections: UpdateNoteSection[] = [];
  for (let i = 0; i < rawSections.length; i++) {
    const item = rawSections[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const secTitle = typeof obj.title === 'string' ? obj.title.trim() : '';
    const secDesc = typeof obj.description === 'string' ? obj.description.trim() : '';
    if (!secTitle && !secDesc) continue;
    if (secTitle.length > 140) {
      return { valid: false, error: `Section ${i + 1} title is too long.` };
    }
    if (secDesc.length > 800) {
      return { valid: false, error: `Section ${i + 1} description is too long.` };
    }
    const highlights = Array.isArray(obj.highlights)
      ? obj.highlights
          .filter((h): h is string => typeof h === 'string')
          .map((h) => h.trim())
          .filter(Boolean)
          .slice(0, 6)
          .map((h) => h.slice(0, 220))
      : [];

    const imageUrl = typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '';
    if (imageUrl && !isSafeUpdateImageUrl(imageUrl)) {
      return {
        valid: false,
        error: `Section ${i + 1} image URL must be a valid https:// URL or local /updates/ image path.`,
      };
    }

    const imageCaption =
      typeof obj.imageCaption === 'string' ? obj.imageCaption.trim().slice(0, 180) : '';

    const rawId = typeof obj.id === 'string' ? obj.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
    sections.push({
      id: rawId || `sec-${i + 1}`,
      title: secTitle || `تغییر ${i + 1}`,
      description: secDesc,
      highlights,
      ...(imageUrl ? { imageUrl } : {}),
      ...(imageCaption ? { imageCaption } : {}),
    });
  }

  if (enabled && (!title || sections.length === 0)) {
    return {
      valid: false,
      error: 'Please provide a title and at least one patch-note section before enabling.',
    };
  }

  return {
    valid: true,
    value: {
      enabled,
      triggerId,
      version: version || DEFAULT_UPDATE_ANNOUNCEMENT.version,
      releaseDate: releaseDate || DEFAULT_UPDATE_ANNOUNCEMENT.releaseDate,
      title: title || DEFAULT_UPDATE_ANNOUNCEMENT.title,
      subtitle,
      sections: sections.length > 0 ? sections : DEFAULT_UPDATE_ANNOUNCEMENT.sections,
      updatedAt: new Date().toISOString(),
    },
  };
}

/**
 * Determines whether the player should automatically see the update announcement popup.
 */
export function shouldAutoShowUpdateAnnouncement(
  announcement: UpdateAnnouncementRecord | null | undefined,
  lastSeenTriggerId: string | null | undefined
): boolean {
  if (!announcement || !announcement.enabled) return false;
  if (!announcement.triggerId || !announcement.title || announcement.sections.length === 0) {
    return false;
  }
  return announcement.triggerId !== (lastSeenTriggerId || '');
}
