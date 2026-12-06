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
  triggerId: 'v2.6-avatars-freeze',
  version: 'نسخه ۲.۶',
  releaseDate: '۱۵ آذر ۱۴۰۵',
  title: 'آپدیت بزرگ کلمباز: آواتار سبزیجات و فریز استریک!',
  subtitle:
    'کاراکتر سبزیجات کارتونی خودتان را بسازید، با سپر فریز استریک از رکوردتان محافظت کنید و کنار دوستانتان معما حل کنید.',
  sections: [
    {
      id: 'veggie-avatars',
      title: 'آواتار سبزیجات کارتونی شخصی‌سازی‌شدنی',
      description:
        'حالا می‌توانید برای پروفایل خود یک کاراکتر سبزیجات بامزه بسازید! از بین ۸ سبزیجات (بروکلی، هویج، بادمجان، گوجه، ذرت، فلفل، آووکادو و تربچه)، ۶ حالت چهره، ۷ اکسسوری (تاج، کلاه آشپزی، عینک، پاپیون و…) و ۸ پس‌زمینه انتخاب کنید.',
      highlights: [
        'ساخت و ویرایش آواتار از بخش پروفایل با دکمه «شانسی بساز!»',
        'نمایش آواتار اختصاصی شما در نوار بالا، لیست دوستان و استریک مشترک',
        'ذخیره خودکار در حساب کاربری و نمایش برای دوستانتان',
      ],
      imageUrl: '/updates/veggie-avatars.png',
      imageCaption: 'نمای واقعی بخش شخصی‌سازی آواتار سبزیجات کارتونی در پروفایل',
    },
    {
      id: 'streak-freeze',
      title: 'سپر فریز استریک (محافظ خودکار استریک روزانه)',
      description:
        'اگر روزی یادتان رفت کلمباز بازی کنید، نگران از دست رفتن استریک نباشید! تا ۳ فریز استریک آماده دارید که در صورت غیبت به‌طور خودکار فعال می‌شوند و استریک شما را حفظ می‌کنند.',
      highlights: [
        'ظرفیت تا ۳ فریز استریک با شارژ رایگان خودکار (هر ۲۰ روز ۱ فریز)',
        'امکان خرید فریز استریک اضافه با ۲۰۰ بذر از بخش آمار و استریک',
        'نمایش روزهای محافظت‌شده با آیکون برف روی تقویم شمسی',
      ],
      imageUrl: '/updates/streak-freeze.png',
      imageCaption: 'نمای واقعی پنل فریز استریک و روز محافظت‌شده روی تقویم شمسی',
    },
    {
      id: 'friend-streaks',
      title: 'استریک دوستان، دعوت با تایید و تلنگر',
      description:
        'دوستانتان را با نام کاربری پیدا کنید، درخواست دوستی بفرستید و پس از تایید، کنار هم استریک مشترک بسازید. اگر کسی هنوز معمای امروز را حل نکرده، با دکمه «تلنگر» یا «تلنگر به همه» به او یادآوری کنید.',
      highlights: [
        'سیستم درخواست دوستی دوطرفه با تایید یا رد دعوت در پروفایل',
        'نمایش آواتار سبزیجات و وضعیت حل روزانه هر دوست در تب «استریک دوستان»',
        'نمایش استریک مشترک دوستان بلافاصله بعد از اتمام معمای روزانه',
      ],
      imageUrl: '/updates/friend-streaks.png',
      imageCaption: 'نمای واقعی تب استریک دوستان همراه با آواتارهای سبزیجات و دکمه تلنگر',
    },
    {
      id: 'archive-calendar',
      title: 'معماهای آرشیو روی تقویم و صفحه نتیجه خلوت‌تر',
      description:
        'روی هر روز از تقویم شمسی (از ۱۱ دی ۱۴۰۴ تا امروز) بزنید تا معماهای گذشته را بازی کنید؛ بازی روزهای گذشته هیچ تغییری در استریک روزانه شما ایجاد نمی‌کند و فقط معماهای روز جاری روی استریک اثر دارند.',
      highlights: [
        'بازی آزاد معماهای روزهای قبل بدون تغییر یا آسیب به استریک فعلی',
        'صفحه پایان بازی خلوت‌تر با معنی کلمه، کارت اینستاگرام و دسترسی سریع به آمار از آیکون شعله',
      ],
    },
    {
      id: 'push-mobile-fixes',
      title: 'اعلان‌های روزانه بهینه‌شده و رفع باگ‌های موبایل',
      description:
        'اعلان‌های یادآور روزانه اکنون با رمزنگاری استاندارد وب‌پوش در پس‌زمینه (حتی هنگام بسته بودن سایت) و بدون مزاحمت ارسال می‌شوند. همچنین نگه‌داشتن کلیدهای فارسی و اشتراک‌گذاری تصویر در آیفون اصلاح شد.',
      highlights: [
        'ارسال اعلان واقعی در پس‌زمینه تنها در صورت فعال‌سازی دستی توسط خودتان',
        'عملکرد روان حروف ترکیبی صفحه‌کلید فارسی و ذخیره تصویر استوری در iOS Safari',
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
