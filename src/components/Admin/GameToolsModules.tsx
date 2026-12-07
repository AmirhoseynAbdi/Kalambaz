import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Send,
  Gift,
  Sprout,
  Megaphone,
  Check,
  Search,
  Sparkles,
  Eye,
  Rocket,
  Plus,
  Trash2,
  Image as ImageIcon,
  Power,
  RotateCcw,
  Upload,
  Sun,
  Moon,
} from 'lucide-react';
import {
  AdminPushStats,
  AdminReferralsData,
  EditableAdSlot,
  UpdateAnnouncementRecord,
  UpdateNoteSection,
  adminApi,
} from '../../utils/adminApi';
import {
  AD_SLOT_THEMES,
  AD_THEME_CLASSES,
  AdSlotTheme,
  DEFAULT_AD_SLOTS,
  cloneDefaultAdSlots,
} from '../../utils/adSlots';
import { DEFAULT_UPDATE_ANNOUNCEMENT } from '../../utils/updateAnnouncement';
import { AdBanner } from '../AdBanner';
import { UpdateNotesModal } from '../Modals/UpdateNotesModal';
import { AdminLang, AdminStrings, formatNum } from './adminI18n';

// ============================================================
// 1. WEB PUSH BROADCAST & SUBSCRIBERS MODULE
// ============================================================
interface PushModuleProps {
  token: string;
  stats: AdminPushStats | null;
  loading: boolean;
  darkMode: boolean;
  lang: AdminLang;
  t: AdminStrings;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const PushModule: React.FC<PushModuleProps> = ({
  token,
  stats,
  loading,
  darkMode,
  lang,
  t,
  onRefresh,
  onNotify,
}) => {
  const [forceAll, setForceAll] = useState(true);
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<{
    totalChecked: number;
    sent: number;
    pruned: number;
    failed: number;
  } | null>(null);

  const cardBg = darkMode ? 'bg-[#141923]' : 'bg-white';
  const subBg = darkMode ? 'bg-[#1b2230]' : 'bg-[#f1f5f9]';
  const mutedText = darkMode ? 'text-slate-400' : 'text-slate-500';
  const headingText = darkMode ? 'text-white' : 'text-slate-900';

  const handleBroadcast = async () => {
    setSending(true);
    try {
      const res = await adminApi.sendPushBroadcast(token, forceAll);
      setLastResult(res);
      await onRefresh();
      onNotify(
        lang === 'fa'
          ? `ارسال اعلان انجام شد: ${formatNum(res.sent, lang)} موفق، ${formatNum(res.pruned, lang)} منقضی حذف شد.`
          : `Broadcast done: ${res.sent} sent, ${res.pruned} pruned, ${res.failed} failed.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Broadcast failed.', true);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className={`text-xl font-black tracking-tight flex items-center gap-2 ${headingText}`}>
          <Bell className="w-5 h-5 text-purple-400" />
          <span>{t.pushTitle}</span>
        </h2>
        <p className={`text-xs mt-1 ${mutedText}`}>{t.pushSubtitle}</p>
      </div>

      {loading && !stats ? (
        <div className={`rounded-2xl p-8 text-center text-sm ${cardBg} ${mutedText}`}>
          {t.loading}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {[
              { label: t.kpiPushSubscribers, val: stats?.totalSubscriptions || 0, color: 'text-purple-400' },
              { label: t.linkedDevices, val: stats?.linkedUsersCount || 0, color: 'text-emerald-500' },
              { label: t.guestDevices, val: stats?.guestDevicesCount || 0, color: 'text-sky-400' },
              { label: t.pushedToday, val: stats?.pushedTodayCount || 0, color: 'text-amber-500' },
            ].map((item) => (
              <div key={item.label} className={`rounded-2xl p-4 ${cardBg}`}>
                <div className={`text-xs font-semibold mb-2 ${mutedText}`}>{item.label}</div>
                <div className={`text-2xl font-black tabular-nums ${item.color}`}>
                  {formatNum(item.val, lang)}
                </div>
              </div>
            ))}
          </div>

          <div className={`rounded-2xl p-5 space-y-4 ${cardBg}`}>
            <button
              type="button"
              onClick={() => setForceAll((v) => !v)}
              className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                forceAll
                  ? 'bg-purple-500/15 text-purple-400'
                  : `${subBg} ${mutedText}`
              }`}
            >
              <span
                className={`w-4 h-4 rounded-md flex items-center justify-center ${
                  forceAll ? 'bg-purple-500 text-white' : darkMode ? 'bg-slate-700' : 'bg-slate-300'
                }`}
              >
                {forceAll && <Check className="w-3 h-3" />}
              </span>
              <span>{t.forceAllLabel}</span>
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={sending}
                onClick={handleBroadcast}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? t.loading : t.sendBroadcastBtn}</span>
              </button>

              {lastResult && (
                <div className={`text-xs font-bold tabular-nums px-3.5 py-2 rounded-xl ${subBg} ${headingText}`}>
                  Checked: {formatNum(lastResult.totalChecked, lang)} · Sent:{' '}
                  <span className="text-emerald-500">{formatNum(lastResult.sent, lang)}</span> · Pruned:{' '}
                  <span className="text-amber-500">{formatNum(lastResult.pruned, lang)}</span> · Failed:{' '}
                  <span className="text-rose-500">{formatNum(lastResult.failed, lang)}</span>
                </div>
              )}
            </div>
          </div>

          <div className={`rounded-2xl overflow-hidden ${cardBg}`}>
            <div className={`px-4 py-3 text-xs font-bold ${darkMode ? 'bg-[#1a202d] text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
              {t.recentDevicesTitle}
            </div>
            {!stats || stats.recentSubscriptions.length === 0 ? (
              <div className={`p-6 text-center text-sm ${mutedText}`}>{t.noData}</div>
            ) : (
              <div className="divide-y divide-slate-500/10">
                {stats.recentSubscriptions.map((sub) => (
                  <div
                    key={sub.id}
                    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className={`font-bold ${headingText}`}>{sub.username || 'Guest'}</span>
                      <span className={`font-mono ${mutedText}`}>{sub.host}</span>
                    </div>
                    <span className={`font-mono ${mutedText}`}>
                      {sub.lastPushedDate || '—'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

// ============================================================
// 2. REFERRALS TRACKING & LEADERBOARD MODULE
// ============================================================
interface ReferralsModuleProps {
  data: AdminReferralsData | null;
  loading: boolean;
  darkMode: boolean;
  lang: AdminLang;
  t: AdminStrings;
}

export const ReferralsModule: React.FC<ReferralsModuleProps> = ({
  data,
  loading,
  darkMode,
  lang,
  t,
}) => {
  const [query, setQuery] = useState('');
  const cardBg = darkMode ? 'bg-[#141923]' : 'bg-white';
  const inputBg = darkMode
    ? 'bg-[#1b2230] text-white placeholder-slate-500'
    : 'bg-[#f1f5f9] text-slate-900 placeholder-slate-400';
  const mutedText = darkMode ? 'text-slate-400' : 'text-slate-500';
  const headingText = darkMode ? 'text-white' : 'text-slate-900';

  const q = query.trim().toLowerCase();
  const filteredRecent = (data?.recent || []).filter(
    (r) =>
      !q ||
      r.referrerUsername.toLowerCase().includes(q) ||
      r.inviteeUsername.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className={`text-xl font-black tracking-tight flex items-center gap-2 ${headingText}`}>
          <Gift className="w-5 h-5 text-pink-400" />
          <span>{t.referralsTitle}</span>
        </h2>
        <p className={`text-xs mt-1 ${mutedText}`}>{t.referralsSubtitle}</p>
      </div>

      {loading && !data ? (
        <div className={`rounded-2xl p-8 text-center text-sm ${cardBg} ${mutedText}`}>
          {t.loading}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className={`rounded-2xl p-5 ${cardBg}`}>
              <div className={`text-xs font-semibold mb-2 ${mutedText}`}>{t.totalReferralsCount}</div>
              <div className={`text-3xl font-black tabular-nums ${headingText}`}>
                {formatNum(data?.totalReferrals || 0, lang)}
              </div>
            </div>
            <div className={`rounded-2xl p-5 ${cardBg}`}>
              <div className={`text-xs font-semibold mb-2 ${mutedText}`}>{t.totalRewardSeeds}</div>
              <div className="text-3xl font-black tabular-nums text-emerald-500 flex items-center gap-2">
                <Sprout className="w-6 h-6" />
                <span>{formatNum(data?.totalRewardSeeds || 0, lang)}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Leaderboard */}
            <div className={`rounded-2xl overflow-hidden ${cardBg}`}>
              <div className={`px-4 py-3 text-xs font-bold ${darkMode ? 'bg-[#1a202d] text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                {t.leaderboardTitle}
              </div>
              {!data || data.leaderboard.length === 0 ? (
                <div className={`p-6 text-center text-sm ${mutedText}`}>{t.noData}</div>
              ) : (
                <div className="divide-y divide-slate-500/10">
                  {data.leaderboard.map((row, idx) => (
                    <div
                      key={row.username}
                      className="px-4 py-3 flex items-center justify-between text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-black tabular-nums ${
                            idx === 0
                              ? 'bg-amber-500/20 text-amber-400'
                              : idx === 1
                                ? 'bg-slate-400/20 text-slate-300'
                                : 'bg-slate-500/15 text-slate-400'
                          }`}
                        >
                          {formatNum(idx + 1, lang)}
                        </span>
                        <span className={`font-bold ${headingText}`}>{row.username}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
                        <span className={mutedText}>{formatNum(row.referralsCount, lang)}×</span>
                        <span className="text-emerald-500">
                          +{formatNum(row.totalRewardSeeds, lang)} 🌱
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Audit Log */}
            <div className={`rounded-2xl overflow-hidden ${cardBg}`}>
              <div className={`px-4 py-2.5 flex items-center justify-between gap-2 ${darkMode ? 'bg-[#1a202d]' : 'bg-slate-100'}`}>
                <span className={`text-xs font-bold ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                  {t.recentReferralsTitle}
                </span>
                <div className="relative w-44">
                  <Search
                    className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 ${
                      lang === 'fa' ? 'right-2.5' : 'left-2.5'
                    } ${mutedText}`}
                  />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.searchUsersPlaceholder}
                    className={`w-full py-1.5 rounded-lg text-[11px] outline-none ${
                      lang === 'fa' ? 'pr-7 pl-2' : 'pl-7 pr-2'
                    } ${inputBg}`}
                  />
                </div>
              </div>
              {filteredRecent.length === 0 ? (
                <div className={`p-6 text-center text-sm ${mutedText}`}>{t.noData}</div>
              ) : (
                <div className="divide-y divide-slate-500/10 max-h-[380px] overflow-y-auto">
                  {filteredRecent.map((item) => (
                    <div
                      key={`${item.referrerUsername}-${item.inviteeUsername}`}
                      className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`font-bold ${headingText}`}>{item.referrerUsername}</span>
                        <span className={mutedText}>→</span>
                        <span className="font-semibold text-emerald-500">{item.inviteeUsername}</span>
                      </div>
                      <span className={`font-mono text-[11px] ${mutedText}`}>
                        {(item.createdAt || '').slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

// ============================================================
// 3. 4-SLOT ADVERTISEMENT MODULES & PATCH NOTES EDITOR
// ============================================================
interface AnnouncementsModuleProps {
  token: string;
  initialAdSlots?: EditableAdSlot[] | null;
  initialUpdate?: UpdateAnnouncementRecord | null;
  darkMode: boolean;
  lang: AdminLang;
  t: AdminStrings;
  onAdSlotsSaved?: (next: EditableAdSlot[]) => void;
  onUpdateSaved?: (next: UpdateAnnouncementRecord) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const SLOT_POSITIONS: Array<{ fa: string; en: string; descFa: string; descEn: string }> = [
  {
    fa: 'جایگاه ۱ · راست بالا',
    en: 'Slot 1 · Right Top',
    descFa: 'ستون راست (بالا) در دسکتاپ + اسلاید ۱ موبایل',
    descEn: 'Desktop Right Top + Mobile Slide 1',
  },
  {
    fa: 'جایگاه ۲ · راست پایین',
    en: 'Slot 2 · Right Bottom',
    descFa: 'ستون راست (پایین) در دسکتاپ + اسلاید ۲ موبایل',
    descEn: 'Desktop Right Bottom + Mobile Slide 2',
  },
  {
    fa: 'جایگاه ۳ · چپ بالا',
    en: 'Slot 3 · Left Top',
    descFa: 'ستون چپ (بالا) در دسکتاپ + اسلاید ۳ موبایل',
    descEn: 'Desktop Left Top + Mobile Slide 3',
  },
  {
    fa: 'جایگاه ۴ · چپ پایین',
    en: 'Slot 4 · Left Bottom',
    descFa: 'ستون چپ (پایین) در دسکتاپ + اسلاید ۴ موبایل',
    descEn: 'Desktop Left Bottom + Mobile Slide 4',
  },
];

const THEME_LABELS: Record<AdSlotTheme, { fa: string; en: string }> = {
  emerald: { fa: 'سبز', en: 'Emerald' },
  purple: { fa: 'بنفش', en: 'Purple' },
  sky: { fa: 'آبی', en: 'Sky' },
  amber: { fa: 'طلایی', en: 'Amber' },
};

export const AnnouncementsModule: React.FC<AnnouncementsModuleProps> = ({
  token,
  initialAdSlots,
  initialUpdate,
  darkMode,
  lang,
  t,
  onAdSlotsSaved,
  onUpdateSaved,
  onNotify,
}) => {
  const [adSlotsDraft, setAdSlotsDraft] = useState<EditableAdSlot[]>(() =>
    initialAdSlots && initialAdSlots.length === 4
      ? initialAdSlots.map((s) => ({ ...s }))
      : cloneDefaultAdSlots()
  );
  const [activeSlotIdx, setActiveSlotIdx] = useState<number>(0);
  const [savingAds, setSavingAds] = useState(false);
  const [uploadingAdImage, setUploadingAdImage] = useState(false);
  const [previewDarkMode, setPreviewDarkMode] = useState<boolean>(darkMode);
  const adImageInputRef = useRef<HTMLInputElement | null>(null);

  // Patch Notes / Recent Update Announcement state
  const [updateDraft, setUpdateDraft] = useState<UpdateAnnouncementRecord>(
    initialUpdate || DEFAULT_UPDATE_ANNOUNCEMENT
  );
  const [updateBusy, setUpdateBusy] = useState(false);
  const [showUpdateEditor, setShowUpdateEditor] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  useEffect(() => {
    if (initialAdSlots && initialAdSlots.length === 4) {
      setAdSlotsDraft(initialAdSlots.map((s) => ({ ...s })));
    }
  }, [initialAdSlots]);

  useEffect(() => {
    if (initialUpdate) {
      setUpdateDraft(initialUpdate);
    }
  }, [initialUpdate]);

  useEffect(() => {
    setPreviewDarkMode(darkMode);
  }, [darkMode]);

  const cardBg = darkMode ? 'bg-[#141923]' : 'bg-white';
  const subBg = darkMode ? 'bg-[#1b2230]' : 'bg-[#f1f5f9]';
  const inputBg = darkMode
    ? 'bg-[#1b2230] text-white placeholder-slate-500'
    : 'bg-[#f1f5f9] text-slate-900 placeholder-slate-400';
  const mutedText = darkMode ? 'text-slate-400' : 'text-slate-500';
  const headingText = darkMode ? 'text-white' : 'text-slate-900';

  const currentSlot = adSlotsDraft[activeSlotIdx] || DEFAULT_AD_SLOTS[0];
  const currentPos = SLOT_POSITIONS[activeSlotIdx] || SLOT_POSITIONS[0];

  const updateCurrentSlot = (patch: Partial<EditableAdSlot>) => {
    setAdSlotsDraft((prev) =>
      prev.map((slot, idx) => (idx === activeSlotIdx ? { ...slot, ...patch } : slot))
    );
  };

  const handleResetCurrentSlot = () => {
    const def = DEFAULT_AD_SLOTS[activeSlotIdx];
    if (!def) return;
    setAdSlotsDraft((prev) =>
      prev.map((slot, idx) => (idx === activeSlotIdx ? { ...def } : slot))
    );
    onNotify(
      lang === 'fa'
        ? `جایگاه ${formatNum(activeSlotIdx + 1, lang)} به حالت پیش‌فرض بازگشت. برای اعمال نهایی روی دکمه ذخیره بزنید.`
        : `Slot ${activeSlotIdx + 1} reset to default. Click Save to publish.`
    );
  };

  const handleUploadAdImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      onNotify(
        lang === 'fa' ? 'حجم تصویر نباید بیشتر از ۴ مگابایت باشد.' : 'Image must be under 4MB.',
        true
      );
      return;
    }
    setUploadingAdImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const uploaded = await adminApi.uploadSocialMedia(token, {
        dataBase64: base64,
        mimeType: file.type || 'image/png',
      });
      updateCurrentSlot({ imageUrl: uploaded.mediaUrl });
      onNotify(
        lang === 'fa'
          ? 'تصویر بنر آپلود شد! برای انتشار نهایی روی ذخیره بزنید.'
          : 'Banner image uploaded! Click Save to publish.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to upload image.', true);
    } finally {
      setUploadingAdImage(false);
    }
  };

  const handleSaveAdSlots = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAds(true);
    try {
      const res = await adminApi.updateAdSlots(token, adSlotsDraft);
      setAdSlotsDraft(res.adSlots.map((s) => ({ ...s })));
      onAdSlotsSaved?.(res.adSlots);
      onNotify(
        lang === 'fa'
          ? 'هر ۴ جایگاه تبلیغات با موفقیت ذخیره و در بازی به‌روز شد!'
          : 'All 4 advertisement modules saved and updated live!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save advertisement slots.', true);
    } finally {
      setSavingAds(false);
    }
  };

  const handleTriggerUpdateAnnouncement = async () => {
    setUpdateBusy(true);
    try {
      const res = await adminApi.triggerUpdateAnnouncement(token, updateDraft);
      setUpdateDraft(res.updateAnnouncement);
      onUpdateSaved?.(res.updateAnnouncement);
      onNotify(
        lang === 'fa'
          ? 'اطلاعیه آپدیت جدید فعال شد و در ورود بعدی به همه بازیکنان نمایش داده می‌شود!'
          : 'Update announcement triggered! All players will see the patch notes on their next visit.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to trigger update announcement.', true);
    } finally {
      setUpdateBusy(false);
    }
  };

  const handleSaveUpdateAnnouncement = async (nextEnabled?: boolean) => {
    setUpdateBusy(true);
    try {
      const payload: UpdateAnnouncementRecord = {
        ...updateDraft,
        enabled: nextEnabled !== undefined ? nextEnabled : updateDraft.enabled,
      };
      const res = await adminApi.updateUpdateAnnouncement(token, payload);
      setUpdateDraft(res.updateAnnouncement);
      onUpdateSaved?.(res.updateAnnouncement);
      onNotify(
        lang === 'fa'
          ? nextEnabled === false
            ? 'نمایش اطلاعیه آپدیت غیرفعال شد.'
            : 'تغییرات پچ‌نوت ذخیره شد.'
          : nextEnabled === false
            ? 'Update announcement disabled.'
            : 'Patch notes saved.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save update announcement.', true);
    } finally {
      setUpdateBusy(false);
    }
  };

  const updateSection = (idx: number, patch: Partial<UpdateNoteSection>) => {
    setUpdateDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  };

  const addSection = () => {
    if (updateDraft.sections.length >= 10) return;
    setUpdateDraft((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          id: `sec-${Date.now().toString(36)}`,
          title: lang === 'fa' ? 'قابلیت جدید' : 'New Feature',
          description: '',
          highlights: [],
          imageUrl: '',
          imageCaption: '',
        },
      ],
    }));
  };

  const removeSection = (idx: number) => {
    if (updateDraft.sections.length <= 1) return;
    setUpdateDraft((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className={`text-xl font-black tracking-tight flex items-center gap-2 ${headingText}`}>
          <Megaphone className="w-5 h-5 text-amber-400" />
          <span>{t.announcementTitle}</span>
        </h2>
        <p className={`text-xs mt-1 ${mutedText}`}>{t.announcementSubtitle}</p>
      </div>

      {/* ======================================================== */}
      {/* 4 ADVERTISEMENT MODULES DIRECT EDITOR                    */}
      {/* ======================================================== */}
      <form
        onSubmit={handleSaveAdSlots}
        data-testid="admin-ad-slots-editor"
        className={`rounded-2xl p-5 space-y-5 ${cardBg}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className={`text-base font-black ${headingText}`}>
              {lang === 'fa' ? 'ویرایش مستقیم ۴ جایگاه تبلیغات بازی' : 'Edit the 4 Live Ad Modules'}
            </h3>
            <p className={`text-xs mt-0.5 ${mutedText}`}>
              {lang === 'fa'
                ? 'روی هر جایگاه کلیک کنید تا متن، رنگ، لینک، ایمیل یا تصویر همان کارت را تغییر دهید.'
                : 'Select any of the 4 existing ad slots below to customize its content, theme, link, email, or image.'}
            </p>
          </div>
          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg ${subBg} ${mutedText}`}>
            {lang === 'fa' ? 'بدون ساخت بنر اضافه' : 'Edits existing 4 slots'}
          </span>
        </div>

        {/* 4-Slot Selector Grid */}
        <div
          className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
          role="tablist"
          aria-label={lang === 'fa' ? 'انتخاب جایگاه تبلیغ' : 'Select ad slot'}
        >
          {adSlotsDraft.map((slot, idx) => {
            const isSelected = idx === activeSlotIdx;
            const pos = SLOT_POSITIONS[idx];
            const swatch = AD_THEME_CLASSES[slot.theme]?.swatch || 'bg-emerald-500';
            return (
              <button
                key={slot.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`admin-ad-slot-tab-${idx + 1}`}
                onClick={() => setActiveSlotIdx(idx)}
                className={`text-start p-3 rounded-xl border transition-all ${
                  isSelected
                    ? darkMode
                      ? 'border-emerald-500 bg-emerald-500/15 ring-1 ring-emerald-500/40'
                      : 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-500/30'
                    : darkMode
                      ? 'border-slate-800 bg-[#1b2230] hover:border-slate-700'
                      : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 mb-1">
                  <span className={`text-[11px] font-black ${headingText}`}>
                    {lang === 'fa' ? pos.fa : pos.en}
                  </span>
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${swatch}`} />
                </div>
                <div className={`text-[11px] font-medium truncate ${mutedText}`}>
                  {slot.icon} {slot.title}
                </div>
              </button>
            );
          })}
        </div>

        {/* Editor Form + Live Sidebar Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">
          {/* Form Fields for Active Slot */}
          <div className={`rounded-2xl p-4 space-y-4 ${subBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-500/15">
              <div>
                <div className={`text-sm font-black ${headingText}`}>
                  {lang === 'fa' ? currentPos.fa : currentPos.en}
                </div>
                <div className={`text-[11px] ${mutedText}`}>
                  {lang === 'fa' ? currentPos.descFa : currentPos.descEn}
                </div>
              </div>

              {/* Card Variant Toggle */}
              <div className={`inline-flex rounded-xl p-1 ${cardBg}`}>
                <button
                  type="button"
                  onClick={() => updateCurrentSlot({ variant: 'ad' })}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors ${
                    currentSlot.variant === 'ad'
                      ? 'bg-emerald-600 text-white'
                      : `${mutedText} hover:opacity-80`
                  }`}
                >
                  {lang === 'fa' ? 'کارت تبلیغاتی' : 'Sponsor / Ad'}
                </button>
                <button
                  type="button"
                  onClick={() => updateCurrentSlot({ variant: 'social' })}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors ${
                    currentSlot.variant === 'social'
                      ? 'bg-sky-600 text-white'
                      : `${mutedText} hover:opacity-80`
                  }`}
                >
                  {lang === 'fa' ? 'شبکه‌های اجتماعی' : 'Official Socials'}
                </button>
              </div>
            </div>

            {/* Theme Swatches */}
            <div>
              <label className={`block text-[11px] font-bold mb-1.5 ${mutedText}`}>
                {lang === 'fa' ? 'رنگ‌بندی کارت' : 'Card Color Theme'}
              </label>
              <div className="flex flex-wrap gap-2">
                {AD_SLOT_THEMES.map((themeKey) => {
                  const active = currentSlot.theme === themeKey;
                  return (
                    <button
                      key={themeKey}
                      type="button"
                      data-testid={`admin-ad-theme-${themeKey}`}
                      onClick={() => updateCurrentSlot({ theme: themeKey })}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                        active
                          ? `${AD_THEME_CLASSES[themeKey].swatch} text-white shadow-xs`
                          : `${cardBg} ${headingText}`
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          active ? 'bg-white' : AD_THEME_CLASSES[themeKey].swatch
                        }`}
                      />
                      <span>{lang === 'fa' ? THEME_LABELS[themeKey].fa : THEME_LABELS[themeKey].en}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Badge + SubLabel + Icon */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_92px] gap-3">
              <div>
                <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                  {lang === 'fa' ? 'برچسب رنگی بالا' : 'Top Badge'}
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={currentSlot.badgeText}
                  onChange={(e) => updateCurrentSlot({ badgeText: e.target.value })}
                  placeholder={lang === 'fa' ? 'مثلاً: اسپانسر ویژه' : 'e.g. Sponsored'}
                  className={`w-full px-3 py-2 rounded-xl text-xs font-bold outline-none ${cardBg} ${headingText}`}
                />
              </div>
              <div>
                <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                  {lang === 'fa' ? 'زیربرچسب (اختیاری)' : 'Sub-label (Optional)'}
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={currentSlot.subLabel}
                  onChange={(e) => updateCurrentSlot({ subLabel: e.target.value })}
                  placeholder={lang === 'fa' ? 'مثلاً: جایگاه آگهی' : 'e.g. Ad Slot'}
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none ${cardBg} ${headingText}`}
                />
              </div>
              <div>
                <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                  {lang === 'fa' ? 'آیکون' : 'Emoji'}
                </label>
                <input
                  type="text"
                  maxLength={12}
                  value={currentSlot.icon}
                  onChange={(e) => updateCurrentSlot({ icon: e.target.value })}
                  className={`w-full px-3 py-2 rounded-xl text-center text-sm outline-none ${cardBg} ${headingText}`}
                />
              </div>
            </div>

            {/* Title */}
            <div>
              <label
                htmlFor="admin-ad-title-input"
                className={`block text-[11px] font-bold mb-1 ${mutedText}`}
              >
                {lang === 'fa' ? 'عنوان کارت تبلیغ' : 'Card Headline'}
              </label>
              <input
                id="admin-ad-title-input"
                data-testid="admin-ad-title-input"
                type="text"
                required
                maxLength={100}
                value={currentSlot.title}
                onChange={(e) => updateCurrentSlot({ title: e.target.value })}
                placeholder={lang === 'fa' ? 'عنوان تبلیغ را وارد کنید…' : 'Enter headline...'}
                className={`w-full px-3 py-2 rounded-xl text-xs font-extrabold outline-none ${cardBg} ${headingText}`}
              />
            </div>

            {/* Tagline */}
            <div>
              <label
                htmlFor="admin-ad-tagline-input"
                className={`block text-[11px] font-bold mb-1 ${mutedText}`}
              >
                {lang === 'fa' ? 'توضیح کوتاه' : 'Description / Tagline'}
              </label>
              <textarea
                id="admin-ad-tagline-input"
                data-testid="admin-ad-tagline-input"
                rows={2}
                maxLength={220}
                value={currentSlot.tagline}
                onChange={(e) => updateCurrentSlot({ tagline: e.target.value })}
                placeholder={lang === 'fa' ? 'متن کوتاه تبلیغ…' : 'Short description...'}
                className={`w-full px-3 py-2 rounded-xl text-xs outline-none resize-none ${cardBg} ${headingText}`}
              />
            </div>

            {currentSlot.variant === 'ad' && (
              <>
                {/* CTA Button Text + Destination URL */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="admin-ad-cta-input"
                      className={`block text-[11px] font-bold mb-1 ${mutedText}`}
                    >
                      {lang === 'fa' ? 'متن دکمه' : 'Button Label'}
                    </label>
                    <input
                      id="admin-ad-cta-input"
                      data-testid="admin-ad-cta-input"
                      type="text"
                      maxLength={50}
                      value={currentSlot.ctaText}
                      onChange={(e) => updateCurrentSlot({ ctaText: e.target.value })}
                      placeholder={lang === 'fa' ? 'مثلاً: مشاهده و خرید' : 'e.g. Visit Website'}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-bold outline-none ${cardBg} ${headingText}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-ad-link-input"
                      className={`block text-[11px] font-bold mb-1 ${mutedText}`}
                    >
                      {lang === 'fa' ? 'لینک مقصد دکمه (اختیاری، https://)' : 'Button Link URL (Optional, https://)'}
                    </label>
                    <input
                      id="admin-ad-link-input"
                      data-testid="admin-ad-link-input"
                      type="url"
                      dir="ltr"
                      value={currentSlot.linkUrl}
                      onChange={(e) => updateCurrentSlot({ linkUrl: e.target.value })}
                      placeholder="https://example.com"
                      className={`w-full px-3 py-2 rounded-xl text-xs font-mono outline-none ${cardBg} ${headingText}`}
                    />
                  </div>
                </div>

                {/* Contact Email */}
                <div>
                  <label
                    htmlFor="admin-ad-email-input"
                    className={`block text-[11px] font-bold mb-1 ${mutedText}`}
                  >
                    {lang === 'fa'
                      ? 'ایمیل نمایش‌داده‌شده در کادر کارت (اختیاری — برای تبلیغ برندها خالی بگذارید)'
                      : 'Displayed Contact Email (Optional — leave blank for external brand ads)'}
                  </label>
                  <input
                    id="admin-ad-email-input"
                    data-testid="admin-ad-email-input"
                    type="text"
                    dir="ltr"
                    maxLength={120}
                    value={currentSlot.contactEmail}
                    onChange={(e) => updateCurrentSlot({ contactEmail: e.target.value })}
                    placeholder="justhawkstuff@gmail.com"
                    className={`w-full px-3 py-2 rounded-xl text-xs font-mono outline-none ${cardBg} ${headingText}`}
                  />
                </div>
              </>
            )}

            {/* Optional Banner Image Upload / URL */}
            <div>
              <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                {lang === 'fa' ? 'تصویر بنر کارت (اختیاری)' : 'Card Banner Image (Optional)'}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={currentSlot.imageUrl}
                  onChange={(e) => updateCurrentSlot({ imageUrl: e.target.value })}
                  placeholder="https://... or upload"
                  className={`flex-1 min-w-[180px] px-3 py-2 rounded-xl text-xs font-mono outline-none ${cardBg} ${headingText}`}
                />
                <input
                  ref={adImageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleUploadAdImage}
                />
                <button
                  type="button"
                  disabled={uploadingAdImage}
                  onClick={() => adImageInputRef.current?.click()}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                    darkMode
                      ? 'bg-purple-500/20 hover:bg-purple-500/30 text-purple-300'
                      : 'bg-purple-100 hover:bg-purple-200 text-purple-800'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {uploadingAdImage
                      ? lang === 'fa'
                        ? 'در حال آپلود...'
                        : 'Uploading...'
                      : lang === 'fa'
                        ? 'آپلود تصویر'
                        : 'Upload'}
                  </span>
                </button>
                {currentSlot.imageUrl && (
                  <button
                    type="button"
                    onClick={() => updateCurrentSlot({ imageUrl: '' })}
                    className="p-2 rounded-xl text-rose-400 hover:bg-rose-500/15"
                    aria-label={lang === 'fa' ? 'حذف تصویر' : 'Remove image'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Sticky Live Card Preview */}
          <div className={`rounded-2xl p-4 space-y-3 ${subBg}`} data-testid="admin-ad-live-preview">
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-extrabold ${headingText}`}>
                {t.livePreviewLabel}
              </span>
              <button
                type="button"
                onClick={() => setPreviewDarkMode((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${cardBg} ${mutedText}`}
              >
                {previewDarkMode ? <Sun className="w-3 h-3 text-amber-400" /> : <Moon className="w-3 h-3" />}
                <span>
                  {previewDarkMode
                    ? lang === 'fa'
                      ? 'تم روشن'
                      : 'Light'
                    : lang === 'fa'
                      ? 'تم تاریک'
                      : 'Dark'}
                </span>
              </button>
            </div>

            <div
              dir="rtl"
              className={`rounded-2xl p-3 transition-colors ${
                previewDarkMode ? 'bg-[#120d1d]' : 'bg-[#f4f7f5]'
              }`}
            >
              <AdBanner
                position="sidebar"
                adIndex={activeSlotIdx}
                ads={adSlotsDraft}
                darkMode={previewDarkMode}
              />
            </div>

            <p className={`text-[11px] leading-relaxed ${mutedText}`}>
              {lang === 'fa'
                ? 'این دقیقاً همان کارتی است که در ستون کناری دسکتاپ و اسلایدر موبایل نمایش داده می‌شود.'
                : 'Exact live preview of how this module renders in the desktop sidebar and mobile carousel.'}
            </p>
          </div>
        </div>

        {/* Save / Reset Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="submit"
            disabled={savingAds}
            data-testid="admin-save-ads-btn"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white transition-colors"
          >
            <Check className="w-4 h-4" />
            <span>{savingAds ? t.saving : t.saveBannerBtn}</span>
          </button>

          <button
            type="button"
            disabled={savingAds}
            onClick={handleResetCurrentSlot}
            data-testid="admin-reset-slot-btn"
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${subBg} ${mutedText} hover:opacity-90`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              {lang === 'fa' ? 'بازنشانی این جایگاه به پیش‌فرض' : 'Reset This Slot to Default'}
            </span>
          </button>
        </div>
      </form>

      {/* ======================================================== */}
      {/* RECENT UPDATE ANNOUNCEMENT (PATCH NOTES + LIVE PHOTOS)   */}
      {/* ======================================================== */}
      <section className={`rounded-2xl p-5 space-y-4 ${cardBg}`} data-testid="admin-update-announcement-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className={`text-base font-black flex items-center gap-2 ${headingText}`}>
              <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {lang === 'fa'
                  ? 'اطلاعیه آپدیت اخیر (پچ‌نوت با تصاویر واقعی)'
                  : 'Recent Update Announcement (Patch Notes & Live Photos)'}
              </span>
            </h3>
            <p className={`text-xs mt-1 ${mutedText}`}>
              {lang === 'fa'
                ? 'با یک کلیک، پنجره معرفی تغییرات آخرین آپدیت همراه با تصاویر تست زنده را به همه بازیکنان نمایش دهید.'
                : 'Trigger the patch-notes popup with live test photos for all players on their next visit.'}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-lg text-[11px] font-black shrink-0 ${
              updateDraft.enabled
                ? 'bg-emerald-500/20 text-emerald-400'
                : darkMode
                  ? 'bg-slate-700/60 text-slate-300'
                  : 'bg-slate-200 text-slate-600'
            }`}
          >
            {updateDraft.enabled
              ? lang === 'fa'
                ? 'فعال برای بازیکنان'
                : 'Active for players'
              : lang === 'fa'
                ? 'غیرفعال'
                : 'Inactive'}
          </span>
        </div>

        {/* Summary Card */}
        <div className={`rounded-xl p-3.5 space-y-2 ${subBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span className={headingText}>
              {updateDraft.version} · {updateDraft.title}
            </span>
            <span className={mutedText}>{updateDraft.releaseDate}</span>
          </div>
          <p className={`text-xs leading-relaxed ${mutedText}`}>{updateDraft.subtitle}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {updateDraft.sections.map((sec) => (
              <span
                key={sec.id}
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg ${
                  darkMode ? 'bg-[#141923] text-slate-200' : 'bg-white text-slate-700'
                }`}
              >
                {sec.imageUrl && <ImageIcon className="w-3 h-3 text-purple-400 shrink-0" />}
                <span>{sec.title}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={updateBusy}
            onClick={handleTriggerUpdateAnnouncement}
            data-testid="admin-trigger-update-btn"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white transition-colors"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>
              {updateBusy
                ? t.saving
                : lang === 'fa'
                  ? 'انتشار و نمایش به بازیکنان'
                  : 'Trigger Update Popup Now'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            data-testid="admin-preview-update-btn"
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition-colors ${
              darkMode
                ? 'bg-purple-500/20 hover:bg-purple-500/30 text-purple-300'
                : 'bg-purple-100 hover:bg-purple-200 text-purple-800'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{lang === 'fa' ? 'پیش‌نمایش زنده' : 'Live Preview'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowUpdateEditor((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${subBg} ${headingText}`}
          >
            <span>
              {showUpdateEditor
                ? lang === 'fa'
                  ? 'بستن ویرایشگر'
                  : 'Hide Editor'
                : lang === 'fa'
                  ? 'ویرایش متن و تصاویر پچ‌نوت'
                  : 'Edit Patch Notes & Photos'}
            </span>
          </button>

          {updateDraft.triggerId !== DEFAULT_UPDATE_ANNOUNCEMENT.triggerId && (
            <button
              type="button"
              disabled={updateBusy}
              onClick={() => {
                setUpdateDraft({
                  ...DEFAULT_UPDATE_ANNOUNCEMENT,
                  enabled: updateDraft.enabled,
                });
                onNotify(
                  lang === 'fa'
                    ? `قالب آماده ${DEFAULT_UPDATE_ANNOUNCEMENT.version} (آواتار و فریز استریک) بارگذاری شد. برای ذخیره یا انتشار اقدام کنید.`
                    : `Loaded ${DEFAULT_UPDATE_ANNOUNCEMENT.version} template. Save or Trigger when ready.`
                );
              }}
              data-testid="admin-load-default-update-btn"
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                darkMode
                  ? 'bg-sky-500/20 hover:bg-sky-500/30 text-sky-300'
                  : 'bg-sky-100 hover:bg-sky-200 text-sky-800'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>
                {lang === 'fa'
                  ? `بارگذاری قالب ${DEFAULT_UPDATE_ANNOUNCEMENT.version}`
                  : `Load ${DEFAULT_UPDATE_ANNOUNCEMENT.version} Template`}
              </span>
            </button>
          )}

          {updateDraft.enabled && (
            <button
              type="button"
              disabled={updateBusy}
              onClick={() => handleSaveUpdateAnnouncement(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 transition-colors"
            >
              <Power className="w-3.5 h-3.5" />
              <span>{lang === 'fa' ? 'توقف نمایش' : 'Disable'}</span>
            </button>
          )}
        </div>

        {/* Collapsible Patch Notes Editor */}
        {showUpdateEditor && (
          <div className={`pt-4 border-t space-y-4 ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                  {lang === 'fa' ? 'نسخه' : 'Version'}
                </label>
                <input
                  type="text"
                  value={updateDraft.version}
                  onChange={(e) => setUpdateDraft((p) => ({ ...p, version: e.target.value }))}
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none ${inputBg}`}
                />
              </div>
              <div>
                <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                  {lang === 'fa' ? 'تاریخ انتشار' : 'Release Date'}
                </label>
                <input
                  type="text"
                  value={updateDraft.releaseDate}
                  onChange={(e) => setUpdateDraft((p) => ({ ...p, releaseDate: e.target.value }))}
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none ${inputBg}`}
                />
              </div>
            </div>

            <div>
              <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                {lang === 'fa' ? 'عنوان اصلی آپدیت' : 'Update Title'}
              </label>
              <input
                type="text"
                value={updateDraft.title}
                onChange={(e) => setUpdateDraft((p) => ({ ...p, title: e.target.value }))}
                className={`w-full px-3 py-2 rounded-xl text-xs font-bold outline-none ${inputBg}`}
              />
            </div>

            <div>
              <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                {lang === 'fa' ? 'توضیح کوتاه زیرعنوان' : 'Subtitle'}
              </label>
              <textarea
                rows={2}
                value={updateDraft.subtitle}
                onChange={(e) => setUpdateDraft((p) => ({ ...p, subtitle: e.target.value }))}
                className={`w-full px-3 py-2 rounded-xl text-xs outline-none resize-none ${inputBg}`}
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className={`text-xs font-extrabold ${headingText}`}>
                  {lang === 'fa' ? 'بخش‌های پچ‌نوت' : 'Patch Note Sections'}
                </span>
                <button
                  type="button"
                  onClick={addSection}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-purple-600 hover:bg-purple-500 text-white"
                >
                  <Plus className="w-3 h-3" />
                  <span>{lang === 'fa' ? 'افزودن بخش' : 'Add Section'}</span>
                </button>
              </div>

              {updateDraft.sections.map((sec, idx) => (
                <div key={sec.id} className={`rounded-xl p-3.5 space-y-2.5 ${subBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-extrabold ${mutedText}`}>
                      #{formatNum(idx + 1, lang)}
                    </span>
                    {updateDraft.sections.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSection(idx)}
                        className="p-1 rounded-lg text-rose-400 hover:bg-rose-500/15"
                        aria-label="Remove section"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) => updateSection(idx, { title: e.target.value })}
                    placeholder={lang === 'fa' ? 'عنوان تغییر…' : 'Section title...'}
                    className={`w-full px-3 py-2 rounded-lg text-xs font-bold outline-none ${cardBg} ${headingText}`}
                  />
                  <textarea
                    rows={2}
                    value={sec.description}
                    onChange={(e) => updateSection(idx, { description: e.target.value })}
                    placeholder={lang === 'fa' ? 'توضیح کامل این قابلیت…' : 'Explanation...'}
                    className={`w-full px-3 py-2 rounded-lg text-xs outline-none resize-none ${cardBg} ${headingText}`}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={sec.imageUrl || ''}
                      onChange={(e) => updateSection(idx, { imageUrl: e.target.value })}
                      placeholder="/updates/friend-streaks.png"
                      className={`w-full px-3 py-1.5 rounded-lg text-[11px] font-mono outline-none ${cardBg} ${headingText}`}
                    />
                    <input
                      type="text"
                      value={sec.imageCaption || ''}
                      onChange={(e) => updateSection(idx, { imageCaption: e.target.value })}
                      placeholder={lang === 'fa' ? 'توضیح زیر تصویر…' : 'Photo caption...'}
                      className={`w-full px-3 py-1.5 rounded-lg text-[11px] outline-none ${cardBg} ${headingText}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={updateBusy}
                onClick={() => handleSaveUpdateAnnouncement()}
                className="px-4 py-2 rounded-xl text-xs font-black bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white"
              >
                {lang === 'fa' ? 'ذخیره پیش‌نویس' : 'Save Draft'}
              </button>
            </div>
          </div>
        )}
      </section>

      <UpdateNotesModal
        isOpen={isPreviewOpen}
        announcement={updateDraft}
        onClose={() => setIsPreviewOpen(false)}
        darkMode={darkMode}
        isPreview={true}
      />
    </div>
  );
};
