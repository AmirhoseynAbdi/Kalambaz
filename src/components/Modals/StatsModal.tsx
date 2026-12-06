import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Flame,
  Share2,
  Clock,
  Sparkles,
  Lightbulb,
  Instagram,
  Download,
  Loader2,
  BookOpen,
  ExternalLink,
  Bell,
  Trophy,
  BarChart3,
  Users,
  LogIn,
  Snowflake,
} from 'lucide-react';
import {
  PlayerStats,
  WordEntry,
  EvaluationResult,
  GameStatus,
  DailyGameState,
  FriendsSummaryResponse,
} from '../../types';
import {
  calculateGuessPoints,
  getTodayDateString,
  HINT_COST,
} from '../../game/wordleLogic';
import {
  MAX_STREAK_FREEZES,
  STREAK_FREEZE_COST,
  STREAK_FREEZE_REFILL_DAYS,
  normalizeStreakFreezeState,
  getDaysUntilNextFreezeRefill,
} from '../../utils/streakFreeze';
import { GreenSeedIcon } from '../GreenSeedIcon';
import { KALAMBAZ_SOCIALS, TelegramIcon, XSocialIcon } from '../SocialIcons';
import { ReferralCard } from '../ReferralCard';
import { StreakCalendar } from '../StreakCalendar';
import { FriendStreaksList } from '../FriendStreaksList';
import { getStreakTier, getStreakTierLabelFa } from '../../utils/streakCalendar';
import { formatJalaliDateLabel } from '../../utils/archivePuzzle';
import {
  renderInstagramStoryBlob,
  buildWebShareFilePayload,
  isIosSafariLike,
  triggerSafariSafePngDownload,
} from '../../utils/instagramShareCard';
import {
  PersianWordDefinition,
  fetchPersianWordDefinition,
} from '../../utils/persianDictionary';
import {
  NotificationPermissionState,
  isNotificationsOptedOut,
  shouldShowStatsNotificationCta,
} from '../../utils/notifications';

interface StatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode?: 'result' | 'streak';
  onChangeMode?: (mode: 'result' | 'streak') => void;
  stats: PlayerStats;
  targetWord?: WordEntry;
  gameStatus: GameStatus;
  guesses: string[];
  evaluations: EvaluationResult[][];
  wordLength: 4 | 5 | 6;
  hardMode: boolean;
  highContrast?: boolean;
  darkMode?: boolean;
  isLoggedIn?: boolean;
  username?: string;
  gameStates?: { [len: number]: DailyGameState };
  notificationPermission?: NotificationPermissionState;
  notificationsEnabled?: boolean;
  onEnableNotifications?: () => void;
  onOpenLogin?: () => void;
  onNotify?: (msg: string) => void;
  friendsSummary?: FriendsSummaryResponse | null;
  friendsLoading?: boolean;
  nudgingTarget?: string | null;
  onNudgeFriend?: (username: string) => void;
  onNudgeAll?: () => void;
  onOpenFriendsTab?: (tab: 'friends' | 'streaks') => void;
  activeDateKey?: string;
  todayDateKey?: string;
  onPlayCalendarDate?: (dateKey: string) => void;
  onReturnToToday?: () => void;
  onPurchaseStreakFreeze?: () => void;
}

export const StatsModal: React.FC<StatsModalProps> = ({
  isOpen,
  onClose,
  mode = 'streak',
  onChangeMode,
  stats,
  targetWord,
  gameStatus,
  guesses,
  evaluations,
  wordLength,
  hardMode,
  highContrast = false,
  darkMode = true,
  isLoggedIn = false,
  username,
  gameStates,
  notificationPermission = 'unsupported',
  notificationsEnabled = false,
  onEnableNotifications,
  onOpenLogin,
  onNotify,
  friendsSummary = null,
  friendsLoading = false,
  nudgingTarget = null,
  onNudgeFriend,
  onNudgeAll,
  onOpenFriendsTab,
  activeDateKey,
  todayDateKey,
  onPlayCalendarDate,
  onReturnToToday,
  onPurchaseStreakFreeze,
}) => {
  const isArchivePuzzle = Boolean(
    activeDateKey && todayDateKey && activeDateKey !== todayDateKey
  );
  const archiveDateLabel = isArchivePuzzle && activeDateKey
    ? formatJalaliDateLabel(activeDateKey, false)
    : '';
  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState('');
  const [igBusy, setIgBusy] = useState(false);
  const [igPreview, setIgPreview] = useState<{
    dataUrl: string;
    blob: Blob;
    filename: string;
  } | null>(null);
  const igPreviewRef = useRef<HTMLDivElement | null>(null);

  const [defOpen, setDefOpen] = useState(false);
  const [defLoading, setDefLoading] = useState(false);
  const [defError, setDefError] = useState<string | null>(null);
  const [defWord, setDefWord] = useState<string | null>(null);
  const [definitionData, setDefinitionData] = useState<PersianWordDefinition | null>(null);

  // Reset Instagram preview & dictionary panel when modal closes or puzzle changes
  useEffect(() => {
    if (!isOpen) {
      setIgPreview(null);
      setDefOpen(false);
    }
  }, [isOpen, wordLength, evaluations.length]);

  useEffect(() => {
    if (targetWord?.word && defWord && defWord !== targetWord.word) {
      setDefOpen(false);
      setDefinitionData(null);
      setDefError(null);
      setDefWord(null);
    }
  }, [targetWord?.word, defWord]);

  useEffect(() => {
    if (igPreview) {
      igPreviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [igPreview]);

  // Calculate countdown to midnight
  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date();
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      const diffMs = midnight.getTime() - now.getTime();
      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);
      setTimeLeft(
        `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
      );
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, []);

  if (!isOpen) return null;

  const isResultMode = mode === 'result' && gameStatus !== 'playing';

  const winRate =
    stats.gamesPlayed > 0
      ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100)
      : 0;
  const totalPoints = Math.max(0, Number(stats.points) || 0);
  const wonPointsThisGame =
    gameStatus === 'won' ? calculateGuessPoints(guesses.length, true) : 0;

  const maxGuessesCount = Math.max(
    1,
    ...Object.values(stats.guessDistribution || {})
  );

  const handleShare = () => {
    const title = `کلمباز (${wordLength.toLocaleString('fa-IR')} حرفی) ${
      gameStatus === 'won' ? `${guesses.length.toLocaleString('fa-IR')}/۶` : 'ناموفق'
    }${hardMode ? ' ⚡' : ''}`;

    const emojiGrid = evaluations
      .map((row) =>
        row
          .map((item) => {
            if (item.status === 'correct') return '🟩';
            if (item.status === 'present') return '🟨';
            return '⬛';
          })
          .join('')
      )
      .join('\n');

    const streakText = `🔥 استریک پیاپی: ${stats.currentStreak.toLocaleString('fa-IR')} روز | 🌱 بذر: ${totalPoints.toLocaleString('fa-IR')}`;
    const shareText = `${title}\n\n${emojiGrid}\n\n${streakText}\nکلمباز: بازی روزانه کلمات کلمی 🥦`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareText).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    }
  };

  const isIosDevice = isIosSafariLike();

  const tryNativeFileShare = async (
    blob: Blob,
    filename: string
  ): Promise<'shared' | 'aborted' | 'unsupported'> => {
    try {
      const payload = buildWebShareFilePayload(blob, filename);
      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
      };
      if (typeof nav.share === 'function') {
        const canShareFiles =
          typeof nav.canShare === 'function' ? nav.canShare(payload) : true;
        if (canShareFiles) {
          // Pass ONLY `{ files }` — iOS Safari rejects or breaks Save Image/Instagram when `title`/`text` are combined with `files`
          await nav.share(payload);
          return 'shared';
        }
      }
      return 'unsupported';
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return 'aborted';
      return 'unsupported';
    }
  };

  const handleOpenInstagramShare = async () => {
    if (igBusy) return;
    setIgBusy(true);
    try {
      const currentDateKey = gameStates?.[wordLength]?.dateKey;
      const result = await renderInstagramStoryBlob({
        evaluations,
        wordLength,
        gameStatus,
        hardMode,
        highContrast,
        currentStreak: stats.currentStreak,
        points: totalPoints,
        dateKey: currentDateKey,
      });
      setIgPreview({
        dataUrl: result.dataUrl,
        blob: result.blob,
        filename: result.filename,
      });
    } catch {
      onNotify?.('ساخت تصویر نتیجه با خطا مواجه شد.');
    } finally {
      setIgBusy(false);
    }
  };

  const handleNativeInstagramShare = async () => {
    if (!igPreview) return;
    const outcome = await tryNativeFileShare(igPreview.blob, igPreview.filename);
    if (outcome === 'shared' || outcome === 'aborted') return;

    triggerSafariSafePngDownload(igPreview.blob, igPreview.dataUrl, igPreview.filename);
    onNotify?.(
      isIosDevice
        ? 'روی تصویر بالا نگه دارید و Save to Photos را بزنید 📸'
        : 'تصویر بدون حروف ذخیره شد! حالا در استوری اینستاگرام منتشرش کن 📸'
    );
  };

  const handleDownloadInstagramPng = async () => {
    if (!igPreview) return;
    if (isIosDevice) {
      const outcome = await tryNativeFileShare(igPreview.blob, igPreview.filename);
      if (outcome === 'shared' || outcome === 'aborted') return;
    }
    triggerSafariSafePngDownload(igPreview.blob, igPreview.dataUrl, igPreview.filename);
    onNotify?.(
      isIosDevice
        ? 'فایل دانلود شد؛ همچنین می‌توانید با نگه‌داشتن روی تصویر، آن را در گالری ذخیره کنید 📸'
        : 'تصویر نتیجه کلمباز با موفقیت دانلود شد 📸'
    );
  };

  const handleToggleDefinition = async () => {
    if (!targetWord?.word) return;
    if (defOpen) {
      setDefOpen(false);
      return;
    }

    setDefOpen(true);
    if (defWord === targetWord.word && (definitionData || defError)) {
      return;
    }

    setDefLoading(true);
    setDefError(null);
    setDefWord(targetWord.word);
    try {
      const result = await fetchPersianWordDefinition(targetWord.word);
      if (result) {
        setDefinitionData(result);
      } else {
        setDefinitionData(null);
        setDefError('معنی مستقیمی برای این واژه در فرهنگ لغت آنلاین پیدا نشد.');
      }
    } catch {
      setDefinitionData(null);
      setDefError('خطا در اتصال به فرهنگ لغت فارسی. لطفاً دوباره تلاش کنید.');
    } finally {
      setDefLoading(false);
    }
  };

  const showNotificationCta =
    Boolean(onEnableNotifications) &&
    shouldShowStatsNotificationCta({
      permission: notificationPermission,
      enabled: notificationsEnabled,
      optedOut: isNotificationsOptedOut(),
      gamesWon: stats.gamesWon,
      isLoggedIn,
    });

  const friendStreaks = friendsSummary?.friends || [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isResultMode ? 'نتیجه معمای امروز کلمباز' : 'آمار و استریک کلمباز'}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-[2px] animate-fade-in"
    >
      <div
        dir="ltr"
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-md rounded-2xl p-5 sm:p-6 shadow-2xl overflow-y-auto max-h-[90vh] ${
          darkMode
            ? 'bg-[#211836] text-[#f5f3ff] shadow-black/50'
            : 'bg-white text-[#14532d] shadow-emerald-950/15'
        }`}
      >
        <div dir="rtl">
          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره"
            className={`absolute top-4 left-4 p-1.5 rounded-xl transition-colors ${
              darkMode
                ? 'bg-[#2e224b] text-[#d8b4fe] hover:text-white hover:bg-[#3c2d62]'
                : 'bg-[#eefaf2] text-[#166534] hover:text-[#14532d] hover:bg-[#dcfce7]'
            }`}
          >
            <X className="w-5 h-5" />
          </button>

          {/* =============================================================== */}
          {/* MODE 1: POST-PUZZLE RESULT PAGE (Uncluttered, Meaningful, with Friend Streaks) */}
          {/* =============================================================== */}
          {isResultMode ? (
            <div data-testid="puzzle-result-view" className="space-y-4">
              {/* Result Header */}
              <div className="text-center">
                <div
                  className={`inline-flex items-center justify-center w-12 h-12 rounded-2xl mb-2 ${
                    gameStatus === 'won'
                      ? darkMode
                        ? 'bg-[#16422b] text-[#4ade80]'
                        : 'bg-[#dcfce7] text-[#15803d]'
                      : darkMode
                      ? 'bg-[#2e224b] text-[#c084fc]'
                      : 'bg-[#f3e8ff] text-[#7e22ce]'
                  }`}
                >
                  <Trophy className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold font-['Lalezar',sans-serif]">
                  {isArchivePuzzle
                    ? gameStatus === 'won'
                      ? `آفرین! معمای ${archiveDateLabel} حل شد`
                      : `معمای ${archiveDateLabel} به پایان رسید`
                    : gameStatus === 'won'
                    ? 'آفرین! معمای امروز حل شد'
                    : 'فرصت امروز تمام شد'}
                </h2>
                <p
                  className={`text-xs font-bold mt-1 tabular-nums ${
                    darkMode ? 'text-[#c4b5fd]' : 'text-[#166534]'
                  }`}
                >
                  {gameStatus === 'won' ? (
                    <>
                      <span>
                        حل در {guesses.length.toLocaleString('fa-IR')} از ۶ حدس
                      </span>
                      {wonPointsThisGame > 0 && (
                        <>
                          <span aria-hidden="true" className="mx-1.5 opacity-60">
                            ·
                          </span>
                          <span className={darkMode ? 'text-[#86efac]' : 'text-[#15803d]'}>
                            +{wonPointsThisGame.toLocaleString('fa-IR')} بذر جایزه
                          </span>
                        </>
                      )}
                    </>
                  ) : (
                    <span>
                      کلمه {wordLength.toLocaleString('fa-IR')} حرفی{' '}
                      {isArchivePuzzle ? archiveDateLabel : 'امروز'}
                    </span>
                  )}
                </p>
              </div>

              {/* Word Reveal + Dictionary + Share Actions */}
              {targetWord && (
                <div
                  className={`p-4 rounded-2xl text-center ${
                    darkMode ? 'bg-[#2a1f45]' : 'bg-[#eefaf2]'
                  }`}
                >
                  <span
                    className={`text-[11px] font-extrabold ${
                      darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                    }`}
                  >
                    کلمه {wordLength.toLocaleString('fa-IR')} حرفی{' '}
                    {isArchivePuzzle ? archiveDateLabel : 'امروز'}
                  </span>
                  <h3 className="text-3xl font-black font-['Lalezar',sans-serif] my-1.5 tracking-wide">
                    {targetWord.word}
                  </h3>

                  {/* Definition Button + Expandable Persian Dictionary Card */}
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={handleToggleDefinition}
                      disabled={defLoading}
                      aria-expanded={defOpen}
                      aria-label="مشاهده معنی کلمه در فرهنگ لغت"
                      className={`w-full px-3 py-2 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-colors ${
                        darkMode
                          ? 'bg-[#38295c] hover:bg-[#463473] text-[#e9d5ff]'
                          : 'bg-white hover:bg-[#dcfce7] text-[#14532d] shadow-xs'
                      }`}
                    >
                      {defLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{defOpen ? 'بستن معنی کلمه' : 'معنی کلمه در فرهنگ لغت'}</span>
                    </button>

                    {defOpen && (
                      <div
                        role="region"
                        aria-label="معنی کلمه از فرهنگ لغت فارسی"
                        className={`mt-2.5 p-3 rounded-xl text-right ${
                          darkMode
                            ? 'bg-[#171126] text-[#f5f3ff]'
                            : 'bg-white text-[#14532d] shadow-xs'
                        }`}
                      >
                        {defLoading ? (
                          <div className="flex items-center justify-center gap-2 py-2 text-xs font-bold opacity-80">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>در حال دریافت معنی «{targetWord.word}»…</span>
                          </div>
                        ) : definitionData ? (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-black text-sm">{definitionData.word}</span>
                                {definitionData.partOfSpeech && (
                                  <span
                                    className={`text-[11px] font-bold ${
                                      darkMode ? 'text-[#c4b5fd]' : 'text-[#6b21a8]'
                                    }`}
                                  >
                                    · {definitionData.partOfSpeech}
                                  </span>
                                )}
                                {definitionData.pronunciation && (
                                  <span
                                    className={`text-[11px] font-semibold ${
                                      darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                                    }`}
                                  >
                                    · {definitionData.pronunciation}
                                  </span>
                                )}
                              </div>
                              <a
                                href={definitionData.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`inline-flex items-center gap-1 text-[10px] font-bold hover:underline ${
                                  darkMode ? 'text-[#a78bfa]' : 'text-[#7e22ce]'
                                }`}
                              >
                                <span>{definitionData.sourceLabel}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>

                            <ol className="space-y-1.5 text-xs font-medium leading-relaxed">
                              {definitionData.definitions.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <span
                                    className={`font-black shrink-0 ${
                                      darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                                    }`}
                                  >
                                    {(idx + 1).toLocaleString('fa-IR')}.
                                  </span>
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ol>
                          </div>
                        ) : (
                          <div className="text-center space-y-2 py-1">
                            <p className="text-xs font-semibold opacity-85">
                              {defError || 'معنی این کلمه یافت نشد.'}
                            </p>
                            <a
                              href={`https://fa.wiktionary.org/wiki/${encodeURIComponent(targetWord.word)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-1 text-[11px] font-extrabold hover:underline ${
                                darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                              }`}
                            >
                              <span>جستجو در ویکی‌واژه فارسی</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Quick Share Actions */}
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleOpenInstagramShare}
                      disabled={igBusy}
                      aria-label="ساخت تصویر نتیجه بدون حروف برای اینستاگرام"
                      className="px-3 py-2.5 rounded-xl text-white font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-sm bg-gradient-to-r from-[#833ab4] via-[#fd1d1d] to-[#fcb045] hover:brightness-110 disabled:opacity-60 whitespace-nowrap"
                    >
                      {igBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Instagram className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>تصویر اینستاگرام</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShare}
                      className={`px-3 py-2.5 rounded-xl text-white font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-colors shadow-sm whitespace-nowrap ${
                        darkMode
                          ? 'bg-[#16a34a] hover:bg-[#15803d]'
                          : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
                      }`}
                    >
                      <Share2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{copied ? 'کپی شد! 🎉' : 'کپی نتیجه متنی'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Spoiler-Free Instagram Story Picture Preview */}
              {igPreview && (
                <div
                  ref={igPreviewRef}
                  className={`p-3.5 rounded-2xl ${
                    darkMode ? 'bg-[#171126]' : 'bg-[#f5f3ff]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold">
                      <Instagram className="w-4 h-4 text-[#f472b6] shrink-0" />
                      <span>تصویر بدون حروف (آماده استوری اینستاگرام)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIgPreview(null)}
                      aria-label="بستن پیش‌نمایش تصویر اینستاگرام"
                      className={`p-1 rounded-lg transition-colors ${
                        darkMode
                          ? 'hover:bg-white/10 text-[#c4b5fd]'
                          : 'hover:bg-black/5 text-[#581c87]'
                      }`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex justify-center mb-3">
                    <img
                      src={igPreview.dataUrl}
                      alt="پیش‌نمایش تصویر نتیجه اینستاگرام کلمباز"
                      className="kalambaz-saveable-img max-h-[320px] w-auto rounded-2xl shadow-lg shadow-black/40"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleNativeInstagramShare}
                      className="py-2.5 px-3 rounded-xl text-white font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all bg-gradient-to-r from-[#833ab4] via-[#fd1d1d] to-[#fcb045] hover:brightness-110 shadow-sm whitespace-nowrap"
                    >
                      <Instagram className="w-4 h-4 shrink-0" />
                      <span>ارسال به اینستاگرام</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadInstagramPng}
                      className={`py-2.5 px-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-colors whitespace-nowrap ${
                        darkMode
                          ? 'bg-[#2e224b] hover:bg-[#3c2d62] text-white'
                          : 'bg-[#15803d] hover:bg-[#166534] text-white'
                      }`}
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>{isIosDevice ? 'ذخیره در گالری' : 'دانلود تصویر (PNG)'}</span>
                    </button>
                  </div>
                  {isIosDevice && (
                    <p
                      className={`mt-2 text-[10px] font-semibold text-center leading-relaxed ${
                        darkMode ? 'text-[#c4b5fd]' : 'text-[#581c87]'
                      }`}
                    >
                      نکته آیفون: می‌توانید روی تصویر بالا نگه دارید و «Save to Photos» را بزنید.
                    </p>
                  )}
                </div>
              )}

              {/* Friend Streaks Section right after finishing a puzzle */}
              <div
                data-testid="result-friend-streaks"
                className={`p-3.5 rounded-2xl space-y-2.5 ${
                  darkMode ? 'bg-[#2a1f45]/75' : 'bg-[#f5f3ff]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Flame
                      className={`w-4 h-4 fill-current shrink-0 ${
                        darkMode ? 'text-[#fbbf24]' : 'text-[#d97706]'
                      }`}
                    />
                    <h4 className="text-xs sm:text-sm font-extrabold">استریک با دوستان</h4>
                  </div>
                  {isLoggedIn && onOpenFriendsTab && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFriendsTab(friendStreaks.length > 0 ? 'streaks' : 'friends');
                      }}
                      className={`text-[11px] font-extrabold hover:underline whitespace-nowrap ${
                        darkMode ? 'text-[#86efac]' : 'text-[#7e22ce]'
                      }`}
                    >
                      {friendStreaks.length > 0 ? 'همه دوستان ←' : 'افزودن دوست +'}
                    </button>
                  )}
                </div>

                {isLoggedIn ? (
                  <FriendStreaksList
                    friends={friendStreaks}
                    loading={friendsLoading}
                    darkMode={darkMode}
                    compact
                    nudgingTarget={nudgingTarget}
                    onNudgeFriend={(target) => onNudgeFriend?.(target)}
                    onNudgeAll={() => onNudgeAll?.()}
                    onOpenAddFriends={
                      onOpenFriendsTab
                        ? () => {
                            onClose();
                            onOpenFriendsTab('friends');
                          }
                        : undefined
                    }
                  />
                ) : (
                  <div
                    className={`p-3 rounded-xl flex items-center justify-between gap-2.5 ${
                      darkMode ? 'bg-[#171126] text-[#e9d5ff]' : 'bg-white text-[#14532d]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Users className="w-4 h-4 shrink-0 text-[#86efac]" />
                      <span className="text-[11px] font-bold leading-snug">
                        برای ساخت استریک مشترک با دوستان وارد حساب شوید
                      </span>
                    </div>
                    {onOpenLogin && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenLogin();
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold text-white shrink-0 whitespace-nowrap ${
                          darkMode
                            ? 'bg-[#16a34a] hover:bg-[#15803d]'
                            : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
                        }`}
                      >
                        <LogIn className="w-3 h-3 shrink-0" />
                        <span>ورود</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* One-tap Daily Push Notification Activation Card (only if eligible) */}
              {showNotificationCta && (
                <div
                  className={`p-3 rounded-2xl flex items-center justify-between gap-2.5 ${
                    darkMode
                      ? 'bg-[#2a1f45] text-[#f5f3ff]'
                      : 'bg-[#f3e8ff] text-[#581c87]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        darkMode
                          ? 'bg-[#163f2a] text-[#86efac]'
                          : 'bg-[#15803d] text-white'
                      }`}
                    >
                      <Bell className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">
                        اعلان یادآور کلمه روزانه و تلنگر دوستان
                      </div>
                      <div
                        className={`text-[10px] font-semibold leading-snug ${
                          darkMode ? 'text-[#c4b5fd]' : 'text-[#6b21a8]'
                        }`}
                      >
                        از کلمه‌های جدید و تلنگر دوستانتان باخبر شوید
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onEnableNotifications}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold text-white shrink-0 active:scale-95 transition-colors whitespace-nowrap ${
                      darkMode
                        ? 'bg-[#16a34a] hover:bg-[#15803d]'
                        : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
                    }`}
                  >
                    فعال‌سازی
                  </button>
                </div>
              )}

              {/* Clean Footer: Countdown (or Back to Today in Archive) + Switch to Streak/Stats */}
              <div
                className={`pt-3.5 border-t flex items-center justify-between gap-2 flex-wrap ${
                  darkMode ? 'border-white/8' : 'border-emerald-950/8'
                }`}
              >
                {isArchivePuzzle && onReturnToToday ? (
                  <button
                    type="button"
                    onClick={() => {
                      onReturnToToday();
                      onClose();
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold text-white transition-colors whitespace-nowrap shrink-0 ${
                      darkMode
                        ? 'bg-[#16a34a] hover:bg-[#15803d]'
                        : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
                    }`}
                  >
                    <span>بازگشت به معمای امروز</span>
                  </button>
                ) : (
                  <div
                    className={`flex items-center gap-1.5 text-xs font-bold ${
                      darkMode ? 'text-[#d8c7f0]' : 'text-[#14532d]'
                    }`}
                  >
                    <Clock
                      className={`w-4 h-4 shrink-0 ${
                        darkMode ? 'text-[#86efac]' : 'text-[#6b21a8]'
                      }`}
                    />
                    <span>کلمه بعدی:</span>
                    <span className="font-mono font-extrabold tracking-wider tabular-nums">
                      {timeLeft}
                    </span>
                  </div>
                )}

                {onChangeMode && (
                  <button
                    type="button"
                    onClick={() => onChangeMode('streak')}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 ${
                      darkMode
                        ? 'bg-[#2e224b] hover:bg-[#3c2d62] text-[#e9d5ff]'
                        : 'bg-[#eefaf2] hover:bg-[#dcfce7] text-[#14532d]'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                    <span>آمار و استریک</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* =============================================================== */
            /* MODE 2: STREAK & STATS PAGE (Opened from Header Streak Flame)   */
            /* =============================================================== */
            <div data-testid="streak-stats-view">
              {/* Modal Header */}
              <div className="text-center mb-4">
                <div
                  className={`inline-flex items-center justify-center w-12 h-12 rounded-2xl mb-2 ${
                    darkMode
                      ? 'bg-[#2e224b] text-[#c084fc]'
                      : 'bg-[#dcfce7] text-[#15803d]'
                  }`}
                >
                  <Flame className="w-6 h-6 fill-current" />
                </div>
                <h2 className="text-xl font-bold font-['Lalezar',sans-serif]">
                  استریک، بذرها و کارنامه کلمباز
                </h2>
                <p
                  className={`text-xs font-semibold mt-0.5 ${
                    darkMode ? 'text-[#c4b5fd]' : 'text-[#166534]'
                  }`}
                >
                  ثبت روند پیشرفت، استریک روزانه و بذرهای راهنما
                </p>
              </div>

              {/* Total Seeds & Hint Cost Banner */}
              <div
                className={`mb-4 p-3.5 rounded-2xl flex items-center justify-between ${
                  darkMode
                    ? 'bg-[#163f2a] text-[#dcfce7]'
                    : 'bg-[#f3e8ff] text-[#581c87]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <GreenSeedIcon className="w-5 h-5 shrink-0" />
                  <div>
                    <div className="text-xs font-extrabold">
                      موجودی بذر شما:{' '}
                      <span
                        className={`text-sm font-black tabular-nums ${
                          darkMode ? 'text-[#86efac]' : 'text-[#6b21a8]'
                        }`}
                      >
                        {totalPoints.toLocaleString('fa-IR')} بذر
                      </span>
                    </div>
                    <div
                      className={`text-[10px] font-bold ${
                        darkMode ? 'text-[#bbf7d0]' : 'text-[#6b21a8]'
                      }`}
                    >
                      هر راهنمای حرف سبز: {HINT_COST.toLocaleString('fa-IR')} بذر
                    </div>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold tabular-nums ${
                    darkMode
                      ? 'bg-[#15803d] text-white'
                      : 'bg-[#7e22ce] text-white'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[#fde047] fill-[#fde047]" />
                  <span>
                    {Math.floor(totalPoints / HINT_COST).toLocaleString('fa-IR')} راهنما
                  </span>
                </span>
              </div>

              {/* Stats 4-Grid */}
              <div className="grid grid-cols-4 gap-2 text-center mb-4">
                <div
                  className={`p-2.5 rounded-xl ${
                    darkMode ? 'bg-[#2a1f45]' : 'bg-[#eefaf2]'
                  }`}
                >
                  <span
                    className={`block text-xl sm:text-2xl font-black tabular-nums ${
                      darkMode ? 'text-[#d8b4fe]' : 'text-[#15803d]'
                    }`}
                  >
                    {stats.gamesPlayed.toLocaleString('fa-IR')}
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      darkMode ? 'text-[#e9d5ff]' : 'text-[#14532d]'
                    }`}
                  >
                    بازی‌ها
                  </span>
                </div>

                <div
                  className={`p-2.5 rounded-xl ${
                    darkMode ? 'bg-[#163a2c]' : 'bg-[#dcfce7]'
                  }`}
                >
                  <span
                    className={`block text-xl sm:text-2xl font-black tabular-nums ${
                      darkMode ? 'text-[#86efac]' : 'text-[#166534]'
                    }`}
                  >
                    {winRate.toLocaleString('fa-IR')}٪
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      darkMode ? 'text-[#d1fae5]' : 'text-[#14532d]'
                    }`}
                  >
                    درصد برد
                  </span>
                </div>

                {(() => {
                  const currentTier = getStreakTier(stats.currentStreak);
                  const tierLabel = getStreakTierLabelFa(currentTier);
                  const cardClass =
                    currentTier === 'plasma'
                      ? 'animate-streak-plasma text-white'
                      : currentTier === 'diamond'
                      ? 'bg-gradient-to-br from-[#67e8f9] via-[#22d3ee] to-[#0284c7] text-[#082f49]'
                      : currentTier === 'gold'
                      ? 'bg-gradient-to-br from-[#fde047] via-[#f59e0b] to-[#d97706] text-[#1c1003]'
                      : currentTier === 'silver'
                      ? 'bg-gradient-to-br from-[#f8fafc] via-[#cbd5e1] to-[#94a3b8] text-[#0f172a]'
                      : currentTier === 'green'
                      ? darkMode
                        ? 'bg-[#164a2d] text-[#dcfce7]'
                        : 'bg-[#bbf7d0] text-[#14532d]'
                      : darkMode
                      ? 'bg-[#16422b]'
                      : 'bg-[#ede9fe]';
                  const numClass =
                    currentTier === 'plasma'
                      ? 'text-white'
                      : currentTier === 'diamond' ||
                        currentTier === 'gold' ||
                        currentTier === 'silver'
                      ? 'text-current'
                      : currentTier === 'green'
                      ? darkMode
                        ? 'text-[#4ade80]'
                        : 'text-[#15803d]'
                      : darkMode
                      ? 'text-[#86efac]'
                      : 'text-[#6b21a8]';

                  return (
                    <div className={`p-2.5 rounded-xl ${cardClass}`}>
                      <span
                        className={`block text-xl sm:text-2xl font-black tabular-nums ${numClass}`}
                      >
                        {stats.currentStreak.toLocaleString('fa-IR')}
                      </span>
                      <span className="text-[10px] font-extrabold block leading-tight">
                        {tierLabel ? `استریک ${tierLabel}` : 'استریک روزانه'}
                      </span>
                    </div>
                  );
                })()}

                <div
                  className={`p-2.5 rounded-xl ${
                    darkMode ? 'bg-[#262b45]' : 'bg-[#eefaf2]'
                  }`}
                >
                  <span
                    className={`block text-xl sm:text-2xl font-black tabular-nums ${
                      darkMode ? 'text-[#c4b5fd]' : 'text-[#15803d]'
                    }`}
                  >
                    {stats.maxStreak.toLocaleString('fa-IR')}
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      darkMode ? 'text-[#ddd6fe]' : 'text-[#14532d]'
                    }`}
                  >
                    بیشترین
                  </span>
                </div>
              </div>

              {/* Streak Freeze Protection Panel */}
              {(() => {
                const effectiveToday = todayDateKey || getTodayDateString();
                const freezeState = normalizeStreakFreezeState(stats);
                const ownedFreezes = freezeState.streakFreezes ?? MAX_STREAK_FREEZES;
                const daysUntilRefill = getDaysUntilNextFreezeRefill(freezeState, effectiveToday);
                const isFreezeFull = ownedFreezes >= MAX_STREAK_FREEZES;
                const canBuyFreeze =
                  Boolean(onPurchaseStreakFreeze) &&
                  !isFreezeFull &&
                  totalPoints >= STREAK_FREEZE_COST;

                return (
                  <div
                    data-testid="streak-freeze-panel"
                    className={`mb-4 p-3.5 rounded-2xl ${
                      darkMode
                        ? 'bg-[#0c273b] text-[#e0f2fe] ring-1 ring-[#38bdf8]/25'
                        : 'bg-[#e8f6ff] text-[#0c4a6e] ring-1 ring-[#0284c7]/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Snowflake
                          className={`w-4 h-4 shrink-0 ${
                            darkMode ? 'text-[#38bdf8]' : 'text-[#0284c7]'
                          }`}
                        />
                        <h4 className="text-xs font-extrabold truncate">
                          فریز استریک
                        </h4>
                      </div>
                      <span
                        data-testid="streak-freeze-count"
                        className={`text-xs font-black tabular-nums shrink-0 ${
                          darkMode ? 'text-[#7dd3fc]' : 'text-[#0369a1]'
                        }`}
                      >
                        {ownedFreezes.toLocaleString('fa-IR')} از{' '}
                        {MAX_STREAK_FREEZES.toLocaleString('fa-IR')} آماده
                      </span>
                    </div>

                    {/* 3 Shield Slots */}
                    <div className="grid grid-cols-3 gap-2 mb-2.5" aria-hidden="true">
                      {Array.from({ length: MAX_STREAK_FREEZES }).map((_, idx) => {
                        const armed = idx < ownedFreezes;
                        return (
                          <div
                            key={idx}
                            className={`h-9 rounded-xl flex items-center justify-center gap-1.5 text-[11px] font-extrabold transition-all ${
                              armed
                                ? darkMode
                                  ? 'bg-[#0369a1] text-white shadow-xs'
                                  : 'bg-[#0284c7] text-white shadow-xs'
                                : darkMode
                                ? 'bg-[#081a29]/75 text-[#38bdf8]/45 border border-dashed border-[#38bdf8]/30'
                                : 'bg-white/75 text-[#0284c7]/45 border border-dashed border-[#0284c7]/35'
                            }`}
                          >
                            <Snowflake className="w-3.5 h-3.5 shrink-0" />
                            <span>{armed ? 'فعال' : 'خالی'}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-2.5">
                      <div
                        className={`text-[10px] font-bold leading-relaxed min-w-0 ${
                          darkMode ? 'text-[#bae6fd]' : 'text-[#075985]'
                        }`}
                      >
                        {isFreezeFull ? (
                          <span>
                            ظرفیت تکمیل است · در روز غیبت به‌طور خودکار از استریک محافظت می‌کند
                          </span>
                        ) : (
                          <span>
                            شارژ رایگان بعدی:{' '}
                            <strong className="tabular-nums">
                              {(daysUntilRefill ?? STREAK_FREEZE_REFILL_DAYS).toLocaleString(
                                'fa-IR'
                              )}{' '}
                              روز دیگر
                            </strong>{' '}
                            (هر {STREAK_FREEZE_REFILL_DAYS.toLocaleString('fa-IR')} روز ۱ فریز)
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={onPurchaseStreakFreeze}
                        disabled={!canBuyFreeze}
                        data-testid="buy-streak-freeze-btn"
                        aria-label={
                          isFreezeFull
                            ? 'ظرفیت فریز استریک تکمیل است'
                            : `خرید یک فریز استریک با ${STREAK_FREEZE_COST.toLocaleString('fa-IR')} بذر`
                        }
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0 whitespace-nowrap transition-all active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed ${
                          darkMode
                            ? 'bg-[#0284c7] hover:bg-[#0369a1] text-white'
                            : 'bg-[#0369a1] hover:bg-[#075985] text-white'
                        }`}
                      >
                        {isFreezeFull
                          ? 'ظرفیت تکمیل'
                          : `خرید (${STREAK_FREEZE_COST.toLocaleString('fa-IR')} بذر)`}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Calendar View of Completed Daily Puzzles & Playable Archive */}
              <StreakCalendar
                stats={stats}
                gameStates={gameStates}
                darkMode={darkMode}
                activeDateKey={activeDateKey}
                onPlayDate={
                  onPlayCalendarDate
                    ? (dateKey) => {
                        onPlayCalendarDate(dateKey);
                        onClose();
                      }
                    : undefined
                }
              />

              {/* Note on Streak preservation */}
              <div
                className={`flex items-start gap-2 p-3 rounded-xl text-[11px] font-semibold leading-relaxed mb-4 ${
                  darkMode
                    ? 'bg-[#17362b] text-[#d1fae5]'
                    : 'bg-[#dcfce7] text-[#14532d]'
                }`}
              >
                <Sparkles
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                  }`}
                />
                <span>
                  <strong>جدول پاداش بذرها:</strong> هرچه در حدس‌های کمتری کلمه را پیدا کنید، بذر بیشتری می‌گیرید (حدس اول:{' '}
                  {calculateGuessPoints(1, true).toLocaleString('fa-IR')} بذر تا حدس ششم:{' '}
                  {calculateGuessPoints(6, true).toLocaleString('fa-IR')} بذر).
                </span>
              </div>

              {/* Guess Distribution Bars */}
              <div className="mb-5">
                <h4 className="text-xs font-extrabold mb-2.5">
                  توزیع تعداد حدس‌ها و پاداش هر مرحله:
                </h4>
                <div className="space-y-1.5 text-xs">
                  {[1, 2, 3, 4, 5, 6].map((attemptNum) => {
                    const count = stats.guessDistribution[attemptNum] || 0;
                    const percentage = Math.round((count / maxGuessesCount) * 100);
                    const isCurrentAttempt =
                      gameStatus === 'won' && guesses.length === attemptNum;
                    const isEvenBar = attemptNum % 2 === 0;
                    const ptsForAttempt = calculateGuessPoints(attemptNum, true);

                    return (
                      <div key={attemptNum} className="flex items-center gap-2">
                        <span className="w-4 text-center font-extrabold text-xs tabular-nums">
                          {attemptNum.toLocaleString('fa-IR')}
                        </span>
                        <div
                          className={`flex-1 rounded-lg overflow-hidden h-5 flex items-center ${
                            darkMode ? 'bg-[#171126]' : 'bg-[#dff5e7]'
                          }`}
                        >
                          <div
                            style={{ width: `${Math.max(8, percentage)}%` }}
                            className={`h-full flex items-center justify-end px-2 text-[11px] font-extrabold text-white transition-all duration-300 tabular-nums ${
                              isCurrentAttempt
                                ? darkMode
                                  ? 'bg-[#16a34a]'
                                  : 'bg-[#7e22ce]'
                                : count > 0
                                ? isEvenBar
                                  ? darkMode
                                    ? 'bg-[#7e22ce]'
                                    : 'bg-[#15803d]'
                                  : darkMode
                                  ? 'bg-[#15803d]'
                                  : 'bg-[#7e22ce]'
                                : darkMode
                                ? 'bg-[#2e224b] text-[#c4b5fd]'
                                : 'bg-[#bbf7d0] text-[#14532d]'
                            }`}
                          >
                            {count.toLocaleString('fa-IR')}
                          </div>
                        </div>
                        <span
                          className={`w-[68px] whitespace-nowrap text-left font-mono text-[10px] font-extrabold shrink-0 tabular-nums ${
                            darkMode ? 'text-[#bef264]' : 'text-[#6b21a8]'
                          }`}
                        >
                          +{ptsForAttempt.toLocaleString('fa-IR')} بذر
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* One-tap Daily Push Notification Activation Card */}
              {showNotificationCta && (
                <div
                  className={`mb-4 p-3 rounded-2xl flex items-center justify-between gap-2.5 ${
                    darkMode
                      ? 'bg-[#2a1f45] text-[#f5f3ff]'
                      : 'bg-[#f3e8ff] text-[#581c87]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        darkMode
                          ? 'bg-[#163f2a] text-[#86efac]'
                          : 'bg-[#15803d] text-white'
                      }`}
                    >
                      <Bell className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">
                        اعلان یادآور کلمه روزانه
                      </div>
                      <div
                        className={`text-[10px] font-semibold leading-snug ${
                          darkMode ? 'text-[#c4b5fd]' : 'text-[#6b21a8]'
                        }`}
                      >
                        با انتشار معماهای جدید، بلافاصله باخبر شوید
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onEnableNotifications}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold text-white shrink-0 active:scale-95 transition-colors whitespace-nowrap ${
                      darkMode
                        ? 'bg-[#16a34a] hover:bg-[#15803d]'
                        : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
                    }`}
                  >
                    فعال‌سازی
                  </button>
                </div>
              )}

              {/* Referral Link Card */}
              <div className="mb-4">
                <ReferralCard
                  username={isLoggedIn ? username : undefined}
                  referralsCount={stats.referralsCount || 0}
                  referralPointsEarned={stats.referralPointsEarned || 0}
                  darkMode={darkMode}
                  onOpenLogin={
                    onOpenLogin
                      ? () => {
                          onClose();
                          onOpenLogin();
                        }
                      : undefined
                  }
                  onNotify={onNotify}
                  compact
                />
              </div>

              {/* Social Channels Strip (Telegram & X) */}
              <div
                className={`mb-4 p-3.5 rounded-2xl ${
                  darkMode
                    ? 'bg-[#171126] text-[#f5f3ff]'
                    : 'bg-[#eefaf2] text-[#14532d]'
                }`}
              >
                <div className="text-[11px] font-extrabold text-center mb-2">
                  کلمباز را در تلگرام و ایکس دنبال کنید:
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={KALAMBAZ_SOCIALS.telegram.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-extrabold transition-colors"
                  >
                    <TelegramIcon className="w-3.5 h-3.5 shrink-0" />
                    <span dir="ltr" className="font-mono text-[11px] truncate">
                      {KALAMBAZ_SOCIALS.telegram.handle}
                    </span>
                  </a>
                  <a
                    href={KALAMBAZ_SOCIALS.x.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white text-xs font-extrabold transition-colors"
                  >
                    <XSocialIcon className="w-3.5 h-3.5 shrink-0" />
                    <span dir="ltr" className="font-mono text-[11px] truncate">
                      {KALAMBAZ_SOCIALS.x.handle}
                    </span>
                  </a>
                </div>
              </div>

              {/* Footer: Countdown & Optional Shortcut to Today's Finished Puzzle Result */}
              <div
                className={`pt-3.5 border-t flex flex-col sm:flex-row items-center justify-between gap-3 ${
                  darkMode ? 'border-white/8' : 'border-emerald-950/8'
                }`}
              >
                <div
                  className={`flex items-center gap-2 text-xs font-bold ${
                    darkMode ? 'text-[#d8c7f0]' : 'text-[#14532d]'
                  }`}
                >
                  <Clock
                    className={`w-4 h-4 ${
                      darkMode ? 'text-[#86efac]' : 'text-[#6b21a8]'
                    }`}
                  />
                  <span>کلمه جدید تا:</span>
                  <span className="font-mono font-extrabold tracking-widest tabular-nums">
                    {timeLeft}
                  </span>
                </div>

                {gameStatus !== 'playing' && onChangeMode && (
                  <button
                    type="button"
                    onClick={() => onChangeMode('result')}
                    className={`px-3.5 py-2 rounded-xl text-white font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-colors shadow-sm whitespace-nowrap ${
                      darkMode
                        ? 'bg-[#16a34a] hover:bg-[#15803d]'
                        : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5 shrink-0" />
                    <span>نتیجه معمای امروز</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
