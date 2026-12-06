import React, { useEffect, useState } from 'react';
import {
  Bell,
  Send,
  Gift,
  Sprout,
  Megaphone,
  ExternalLink,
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
} from 'lucide-react';
import {
  AdminPushStats,
  AdminReferralsData,
  SiteAnnouncement,
  UpdateAnnouncementRecord,
  UpdateNoteSection,
  adminApi,
} from '../../utils/adminApi';
import { DEFAULT_UPDATE_ANNOUNCEMENT } from '../../utils/updateAnnouncement';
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
// 3. IN-GAME ANNOUNCEMENT BANNER EDITOR
// ============================================================
interface AnnouncementsModuleProps {
  token: string;
  initial: SiteAnnouncement | null;
  initialUpdate?: UpdateAnnouncementRecord | null;
  darkMode: boolean;
  lang: AdminLang;
  t: AdminStrings;
  onSaved: (next: SiteAnnouncement) => void;
  onUpdateSaved?: (next: UpdateAnnouncementRecord) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const TONE_PREVIEW_STYLES: Record<
  SiteAnnouncement['tone'],
  { dark: string; light: string; swatch: string }
> = {
  emerald: {
    dark: 'bg-emerald-500/20 text-emerald-200',
    light: 'bg-emerald-100 text-emerald-900',
    swatch: 'bg-emerald-500',
  },
  purple: {
    dark: 'bg-purple-500/20 text-purple-200',
    light: 'bg-purple-100 text-purple-900',
    swatch: 'bg-purple-500',
  },
  amber: {
    dark: 'bg-amber-500/20 text-amber-200',
    light: 'bg-amber-100 text-amber-900',
    swatch: 'bg-amber-500',
  },
  sky: {
    dark: 'bg-sky-500/20 text-sky-200',
    light: 'bg-sky-100 text-sky-900',
    swatch: 'bg-sky-500',
  },
};

export const AnnouncementsModule: React.FC<AnnouncementsModuleProps> = ({
  token,
  initial,
  initialUpdate,
  darkMode,
  lang,
  t,
  onSaved,
  onUpdateSaved,
  onNotify,
}) => {
  const [enabled, setEnabled] = useState(Boolean(initial?.enabled));
  const [message, setMessage] = useState(initial?.message || '');
  const [linkUrl, setLinkUrl] = useState(initial?.linkUrl || '');
  const [tone, setTone] = useState<SiteAnnouncement['tone']>(initial?.tone || 'emerald');
  const [saving, setSaving] = useState(false);

  // Patch Notes / Recent Update Announcement state
  const [updateDraft, setUpdateDraft] = useState<UpdateAnnouncementRecord>(
    initialUpdate || DEFAULT_UPDATE_ANNOUNCEMENT
  );
  const [updateBusy, setUpdateBusy] = useState(false);
  const [showUpdateEditor, setShowUpdateEditor] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  useEffect(() => {
    if (initial) {
      setEnabled(Boolean(initial.enabled));
      setMessage(initial.message || '');
      setLinkUrl(initial.linkUrl || '');
      setTone(initial.tone || 'emerald');
    }
  }, [initial]);

  useEffect(() => {
    if (initialUpdate) {
      setUpdateDraft(initialUpdate);
    }
  }, [initialUpdate]);

  const cardBg = darkMode ? 'bg-[#141923]' : 'bg-white';
  const subBg = darkMode ? 'bg-[#1b2230]' : 'bg-[#f1f5f9]';
  const inputBg = darkMode
    ? 'bg-[#1b2230] text-white placeholder-slate-500'
    : 'bg-[#f1f5f9] text-slate-900 placeholder-slate-400';
  const mutedText = darkMode ? 'text-slate-400' : 'text-slate-500';
  const headingText = darkMode ? 'text-white' : 'text-slate-900';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await adminApi.updateAnnouncement(token, {
        enabled,
        message: message.trim(),
        linkUrl: linkUrl.trim(),
        tone,
      });
      onSaved(res.announcement);
      onNotify(lang === 'fa' ? 'تنظیمات بنر اطلاع‌رسانی ذخیره شد!' : 'Announcement banner updated!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save banner.', true);
    } finally {
      setSaving(false);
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

  const previewToneCls = darkMode
    ? TONE_PREVIEW_STYLES[tone].dark
    : TONE_PREVIEW_STYLES[tone].light;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className={`text-xl font-black tracking-tight flex items-center gap-2 ${headingText}`}>
          <Megaphone className="w-5 h-5 text-amber-400" />
          <span>{t.announcementTitle}</span>
        </h2>
        <p className={`text-xs mt-1 ${mutedText}`}>{t.announcementSubtitle}</p>
      </div>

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

      {/* ======================================================== */}
      {/* TOP IN-GAME ANNOUNCEMENT BANNER                          */}
      {/* ======================================================== */}
      <form onSubmit={handleSave} className={`rounded-2xl p-5 space-y-4 ${cardBg}`}>
        {/* Enable Toggle */}
        <button
          type="button"
          onClick={() => setEnabled((v) => !v)}
          className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-bold transition-colors ${
            enabled
              ? 'bg-emerald-500/20 text-emerald-400'
              : darkMode
                ? 'bg-[#1b2230] text-slate-300'
                : 'bg-slate-100 text-slate-700'
          }`}
        >
          <span>{t.enableBannerLabel}</span>
          <span
            className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
              enabled ? 'bg-emerald-500 justify-end' : 'bg-slate-500/50 justify-start'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
          </span>
        </button>

        {/* Message */}
        <div>
          <label className={`block text-xs font-bold mb-1.5 ${mutedText}`}>
            {t.bannerMessageLabel}
          </label>
          <textarea
            rows={3}
            maxLength={280}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={t.bannerMessagePlaceholder}
            className={`w-full px-3.5 py-2.5 rounded-xl text-sm outline-none resize-none ${inputBg}`}
          />
          <div className={`text-[11px] text-end mt-1 tabular-nums ${mutedText}`}>
            {formatNum(Array.from(message).length, lang)} / {formatNum(280, lang)}
          </div>
        </div>

        {/* Optional Link */}
        <div>
          <label className={`block text-xs font-bold mb-1.5 ${mutedText}`}>
            {t.bannerLinkLabel}
          </label>
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder={t.bannerLinkPlaceholder}
            dir="ltr"
            className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-mono outline-none ${inputBg}`}
          />
        </div>

        {/* Tone Selector */}
        <div>
          <label className={`block text-xs font-bold mb-2 ${mutedText}`}>{t.bannerToneLabel}</label>
          <div className="flex flex-wrap gap-2">
            {(['emerald', 'purple', 'amber', 'sky'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTone(k)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold capitalize transition-all ${
                  tone === k
                    ? `${TONE_PREVIEW_STYLES[k].swatch} text-white`
                    : darkMode
                      ? 'bg-[#1b2230] text-slate-300'
                      : 'bg-slate-100 text-slate-700'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${tone === k ? 'bg-white' : TONE_PREVIEW_STYLES[k].swatch}`} />
                <span>{k}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Live Preview */}
        <div className="pt-2">
          <div className={`text-xs font-bold mb-2 ${mutedText}`}>{t.livePreviewLabel}</div>
          <div className={`rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-bold ${previewToneCls}`}>
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="w-4 h-4 shrink-0" />
              <span className="truncate">{message.trim() || t.bannerMessagePlaceholder}</span>
            </div>
            {linkUrl.trim() && (
              <span className="inline-flex items-center gap-1 shrink-0 underline">
                <ExternalLink className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white transition-colors"
        >
          {saving ? t.saving : t.saveBannerBtn}
        </button>
      </form>
    </div>
  );
};
