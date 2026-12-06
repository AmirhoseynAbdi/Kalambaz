/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import confetti from 'canvas-confetti';
import { Megaphone, X, ExternalLink, CalendarDays, RotateCcw } from 'lucide-react';
import { DAILY_WORDS, ELIGIBLE_WORDS } from './data/wordLists';
import {
  GameStatus,
  PlayerStats,
  UserAccount,
  AppSettings,
  DailyGameState,
  FriendsSummaryResponse,
  VeggieAvatarConfig,
} from './types';
import { sanitizeVeggieAvatar } from './utils/veggieAvatar';
import {
  normalizePersian,
  evaluateGuess,
  validateHardMode,
  updateDailyStreak,
  getDailyWord,
  getTodayDateString,
  isWordInVocabulary,
  HINT_COST,
  STARTING_POINTS,
  calculateGuessPoints,
  getAvailableGreenHint,
  applyGreenHint,
  ensureStarterBonus,
} from './game/wordleLogic';
import {
  MAX_STREAK_FREEZES,
  STREAK_FREEZE_COST,
  reconcileStreakWithFreezes,
  purchaseStreakFreeze,
} from './utils/streakFreeze';
import {
  playKeySound,
  playFlipSound,
  playErrorSound,
  playWinSound,
} from './utils/audio';
import {
  apiFetchCurrentUser,
  apiSyncUserData,
  apiFetchFriendsSummary,
  apiNudgeFriends,
  setSessionToken,
} from './utils/api';
import {
  fetchPublicGameConfig,
  SiteAnnouncement,
  UpdateAnnouncementRecord,
} from './utils/adminApi';
import {
  isPlayablePuzzleDate,
  formatJalaliDateLabel,
  getPuzzleStorageKey,
  applyArchivePuzzleCompletion,
} from './utils/archivePuzzle';
import {
  UPDATE_SEEN_STORAGE_KEY,
  shouldAutoShowUpdateAnnouncement,
} from './utils/updateAnnouncement';
import { UpdateNotesModal } from './components/Modals/UpdateNotesModal';
import {
  extractReferralFromUrl,
  getPendingReferrer,
  setPendingReferrer,
  clearPendingReferrer,
} from './utils/referral';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  NotificationPermissionState,
  NotificationAutoTrigger,
  getBrowserNotificationPermission,
  isDailyNotificationEnabled,
  getLastNotifiedDate,
  markDateNotified,
  shouldTriggerDailyNotification,
  requestAndEnableNotifications,
  autoEnableNotificationsOnMilestone,
  showDailyRageBaitNotification,
  sendServerTestPush,
  syncNotificationProfileToSw,
  unsubscribeFromWebPush,
  syncExistingPushSubscription,
} from './utils/notifications';

import { Header } from './components/Header';
import { GameBoard } from './components/GameBoard';
import { LeftHintRail, RightLengthRail } from './components/BoardSideControls';
import { PersianKeyboard } from './components/PersianKeyboard';
import { AdBanner } from './components/AdBanner';
import { DesktopSponsorPanel } from './components/DesktopSponsorPanel';
import { PreGameAdModal } from './components/PreGameAdModal';
import { LoginModal } from './components/Modals/LoginModal';
import { StatsModal } from './components/Modals/StatsModal';
import { SettingsModal } from './components/Modals/SettingsModal';
import { HelpModal } from './components/Modals/HelpModal';
import { ContactModal } from './components/Modals/ContactModal';

const INITIAL_STATS: PlayerStats = {
  gamesPlayed: 0,
  gamesWon: 0,
  currentStreak: 0,
  maxStreak: 0,
  points: STARTING_POINTS,
  starterBonusGranted: true,
  lastPlayedDate: '',
  guessDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
  streakFreezes: MAX_STREAK_FREEZES,
  frozenDates: [],
};

const INITIAL_SETTINGS: AppSettings = {
  darkMode: true,
  hardMode: false,
  soundEnabled: true,
  highContrast: true,
  showAds: true,
};

export default function App() {
  const isAutostart = typeof window !== 'undefined' && window.location.search.includes('autostart=1');

  // App Settings (High Contrast enabled by default)
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem('kalabaz_settings');
      const migrated = localStorage.getItem('kalabaz_hc_default_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!migrated) {
          localStorage.setItem('kalabaz_hc_default_v1', '1');
          return { ...INITIAL_SETTINGS, ...parsed, highContrast: true, showAds: true };
        }
        return { ...INITIAL_SETTINGS, ...parsed, showAds: true };
      }
      localStorage.setItem('kalabaz_hc_default_v1', '1');
      return INITIAL_SETTINGS;
    } catch {
      return INITIAL_SETTINGS;
    }
  });

  // Current Logged-in User Account
  const [currentAccount, setCurrentAccount] = useState<UserAccount | null>(() => {
    try {
      const savedUsername = localStorage.getItem('kalabaz_current_user');
      if (savedUsername) {
        const accountsRaw = localStorage.getItem('kalabaz_accounts');
        if (accountsRaw) {
          const accounts = JSON.parse(accountsRaw);
          if (accounts[savedUsername]) {
            return accounts[savedUsername];
          }
        }
      }
      return null;
    } catch {
      return null;
    }
  });

  // Active letter length (4, 5, or 6)
  const [currentLength, setCurrentLength] = useState<4 | 5 | 6>(5);

  // Today's Date String (YYYY-MM-DD) & currently active puzzle date (today or past archive)
  const todayStr = useMemo(() => getTodayDateString(), []);
  const [activeDateKey, setActiveDateKey] = useState<string>(() => todayStr);
  const activeDateKeyRef = useRef<string>(activeDateKey);
  activeDateKeyRef.current = activeDateKey;
  const isArchiveMode = activeDateKey !== todayStr;

  const buildGameStatesForDate = useCallback(
    (
      targetDateKey: string,
      accountStates?: { [len: number]: DailyGameState } | null,
      hardModeDefault = false
    ): { [len: number]: DailyGameState } => {
      const states: { [len: number]: DailyGameState } = {};
      const lengths: (4 | 5 | 6)[] = [4, 5, 6];

      lengths.forEach((len) => {
        const dailyListForLen = DAILY_WORDS[len];
        const canonicalTarget = getDailyWord(targetDateKey, len, dailyListForLen);

        const accountState = accountStates?.[len];
        if (
          accountState &&
          accountState.dateKey === targetDateKey &&
          accountState.targetWord?.word === canonicalTarget.word
        ) {
          states[len] = {
            ...accountState,
            targetWord: canonicalTarget,
          };
          return;
        }

        try {
          const saved = localStorage.getItem(getPuzzleStorageKey(len, targetDateKey));
          if (saved) {
            const parsedState: DailyGameState = JSON.parse(saved);
            if (parsedState.targetWord?.word === canonicalTarget.word) {
              states[len] = {
                ...parsedState,
                dateKey: targetDateKey,
                targetWord: canonicalTarget,
              };
              return;
            }
          }
        } catch {}

        states[len] = {
          wordLength: len,
          targetWord: canonicalTarget,
          guesses: [],
          evaluations: [],
          status: 'playing',
          hardMode: hardModeDefault,
          dateKey: targetDateKey,
        };
      });

      return states;
    },
    []
  );

  // Player Stats (tracked with account if logged in)
  const [stats, setStats] = useState<PlayerStats>(() => {
    if (currentAccount && currentAccount.stats) {
      return ensureStarterBonus({
        ...INITIAL_STATS,
        ...currentAccount.stats,
        points: Number(currentAccount.stats.points) || 0,
        starterBonusGranted: Boolean(currentAccount.stats.starterBonusGranted),
      });
    }
    try {
      const saved = localStorage.getItem('kalabaz_stats');
      if (saved) {
        const parsed = JSON.parse(saved);
        return ensureStarterBonus({
          ...INITIAL_STATS,
          ...parsed,
          points: Number(parsed.points) || 0,
          starterBonusGranted: Boolean(parsed.starterBonusGranted),
        });
      }
      return INITIAL_STATS;
    } catch {
      return INITIAL_STATS;
    }
  });

  // Multi-length Game States dictionary: length -> DailyGameState (for activeDateKey)
  const [gameStates, setGameStates] = useState<{ [len: number]: DailyGameState }>(() =>
    buildGameStatesForDate(todayStr, currentAccount?.gameStates, false)
  );

  // Current guess string in active board
  const [currentGuess, setCurrentGuess] = useState<string>('');
  const [isShaking, setIsShaking] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [lastPressedKey, setLastPressedKey] = useState<{ key: string; seq: number } | null>(null);
  const keyPulseSeqRef = useRef<number>(0);

  // Pending referral inviter captured from ?ref=<username> or localStorage
  const [pendingReferrer, setPendingReferrerState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const fromUrl = extractReferralFromUrl(window.location.search);
    if (fromUrl) {
      setPendingReferrer(fromUrl);
      return fromUrl;
    }
    return getPendingReferrer();
  });

  // Modals state: Login is NOT required to play; new devices only see the tutorial first
  const [isLoginOpen, setIsLoginOpen] = useState<boolean>(false);
  const [loginPromptReason, setLoginPromptReason] = useState<'default' | 'first_win' | 'hint_required'>('default');
  const [isPreGameAdOpen, setIsPreGameAdOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(() => {
    if (isAutostart) return false;
    try {
      return !localStorage.getItem('kalabaz_tutorial_seen_v1');
    } catch {
      return true;
    }
  });
  const [helpInitialSlide, setHelpInitialSlide] = useState<0 | 1 | 2>(0);
  const [isStatsOpen, setIsStatsOpen] = useState<boolean>(false);
  const [statsModalMode, setStatsModalMode] = useState<'result' | 'streak'>('streak');
  const [profileInitialTab, setProfileInitialTab] = useState<'friends' | 'streaks'>('friends');
  const [friendsSummary, setFriendsSummary] = useState<FriendsSummaryResponse | null>(null);
  const [friendsLoading, setFriendsLoading] = useState<boolean>(false);
  const [nudgingTarget, setNudgingTarget] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isContactOpen, setIsContactOpen] = useState<boolean>(false);

  // PWA install prompt & daily notifications state
  const { isInstallable, isInstalled, isIOS, install: triggerPWAInstall } = usePWAInstall();
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(() => getBrowserNotificationPermission());
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() =>
    isDailyNotificationEnabled()
  );

  // Live server announcement banner, recent update patch-notes & daily word overrides
  const [siteAnnouncement, setSiteAnnouncement] = useState<SiteAnnouncement | null>(null);
  const [announcementDismissed, setAnnouncementDismissed] = useState<boolean>(false);
  const [updateAnnouncement, setUpdateAnnouncement] =
    useState<UpdateAnnouncementRecord | null>(null);
  const [isUpdateNotesOpen, setIsUpdateNotesOpen] = useState<boolean>(false);

  const handleDismissUpdateNotes = useCallback(() => {
    setIsUpdateNotesOpen(false);
    if (updateAnnouncement?.triggerId) {
      try {
        localStorage.setItem(UPDATE_SEEN_STORAGE_KEY, updateAnnouncement.triggerId);
      } catch {}
    }
  }, [updateAnnouncement?.triggerId]);

  useEffect(() => {
    let active = true;
    fetchPublicGameConfig(activeDateKey).then((cfg) => {
      if (!active || !cfg) return;

      if (cfg.announcement?.enabled && cfg.announcement.message) {
        setSiteAnnouncement(cfg.announcement);
      }

      if (cfg.updateAnnouncement) {
        setUpdateAnnouncement(cfg.updateAnnouncement);
        let seenTriggerId: string | null = null;
        try {
          seenTriggerId = localStorage.getItem(UPDATE_SEEN_STORAGE_KEY);
        } catch {}
        if (
          !isHelpOpen &&
          shouldAutoShowUpdateAnnouncement(cfg.updateAnnouncement, seenTriggerId)
        ) {
          setIsUpdateNotesOpen(true);
        }
      }

      if (cfg.wordOverrides && Object.keys(cfg.wordOverrides).length > 0) {
        setGameStates((prev) => {
          let changed = false;
          const next = { ...prev };
          ([4, 5, 6] as const).forEach((len) => {
            const overrideWord = cfg.wordOverrides[len];
            if (!overrideWord || Array.from(overrideWord).length !== len) return;
            const existing = next[len];
            if (
              existing &&
              existing.dateKey === activeDateKey &&
              existing.targetWord?.word === overrideWord
            ) {
              return;
            }
            changed = true;
            const overrideTarget = {
              id: `override_${activeDateKey}_${len}`,
              word: overrideWord,
            };
            // Check if saved local state already matches the overridden word
            try {
              const saved = localStorage.getItem(getPuzzleStorageKey(len, activeDateKey));
              if (saved) {
                const parsed: DailyGameState = JSON.parse(saved);
                if (parsed.targetWord?.word === overrideWord) {
                  next[len] = { ...parsed, dateKey: activeDateKey, targetWord: overrideTarget };
                  return;
                }
              }
            } catch {}
            next[len] = {
              wordLength: len,
              targetWord: overrideTarget,
              guesses: [],
              evaluations: [],
              status: 'playing',
              hardMode: existing?.hardMode ?? false,
              dateKey: activeDateKey,
            };
          });
          return changed ? next : prev;
        });
      }
    });
    return () => {
      active = false;
    };
  }, [activeDateKey, isHelpOpen]);

  // Active game state
  const currentGame = gameStates[currentLength] || {
    wordLength: currentLength,
    targetWord: getDailyWord(activeDateKey, currentLength, DAILY_WORDS[currentLength]),
    guesses: [],
    evaluations: [],
    status: 'playing',
    hardMode: settings.hardMode,
    dateKey: activeDateKey,
  };

  // Switch active board to any playable date (past archive back to launch date or today)
  const handleSelectPlayableDate = useCallback(
    (dateKey: string) => {
      if (!isPlayablePuzzleDate(dateKey, todayStr)) return;
      setActiveDateKey(dateKey);
      setCurrentGuess('');
      setGameStates(
        buildGameStatesForDate(
          dateKey,
          dateKey === todayStr ? currentAccount?.gameStates : null,
          settings.hardMode
        )
      );
      if (dateKey === todayStr) {
        setToastMessage('بازگشت به معمای امروز 🥦');
      } else {
        setToastMessage(`معمای آرشیو ${formatJalaliDateLabel(dateKey, false)} بارگذاری شد`);
      }
      setTimeout(() => {
        setToastMessage(null);
      }, 2500);
    },
    [todayStr, buildGameStatesForDate, currentAccount?.gameStates, settings.hardMode]
  );

  // Toast message helper
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  // Save settings
  useEffect(() => {
    try {
      localStorage.setItem('kalabaz_settings', JSON.stringify(settings));
    } catch {}
  }, [settings]);

  // Keep the Service Worker's cached notification profile synced with the signed-in username
  useEffect(() => {
    void syncNotificationProfileToSw(currentAccount?.username || null);
  }, [currentAccount?.username]);

  // Only fire a local fallback notification when the page is NOT currently visible
  // (real background reminders are delivered by encrypted server Web Push)
  useEffect(() => {
    const checkAndNotify = () => {
      const currentPerm = getBrowserNotificationPermission();
      setNotificationPermission(currentPerm);
      const latestDateKey = getTodayDateString();
      const hasUnsolved = ([4, 5, 6] as const).some(
        (len) => gameStates[len]?.status !== 'won'
      );
      const isPageVisible =
        typeof document !== 'undefined' ? document.visibilityState === 'visible' : true;
      if (
        shouldTriggerDailyNotification({
          enabled: notificationsEnabled,
          permission: currentPerm,
          todayDateKey: latestDateKey,
          lastNotifiedDateKey: getLastNotifiedDate(),
          hasUnsolvedPuzzleToday: hasUnsolved,
          isPageVisible,
        })
      ) {
        markDateNotified(latestDateKey);
        showDailyRageBaitNotification(currentAccount?.username, 'kalambaz-daily').catch(() => {});
      }
    };

    checkAndNotify();
    const timer = window.setInterval(checkAndNotify, 60_000);
    return () => window.clearInterval(timer);
  }, [notificationsEnabled, gameStates, currentAccount?.username]);

  // Apply account data to local states (including automatic streak freeze reconciliation & 20-day refills)
  const applyAccountState = useCallback(
    (account: UserAccount) => {
      let effectiveAccount = account;

      if (account.stats) {
        const baseNormalized = ensureStarterBonus({
          ...INITIAL_STATS,
          ...account.stats,
          points: Number(account.stats.points) || 0,
          starterBonusGranted: Boolean(account.stats.starterBonusGranted),
        });
        const reconciled = reconcileStreakWithFreezes(baseNormalized, todayStr);
        const normalizedStats = reconciled.stats;

        effectiveAccount = {
          ...account,
          stats: normalizedStats,
        };

        setStats(normalizedStats);
        try {
          localStorage.setItem('kalabaz_stats', JSON.stringify(normalizedStats));
        } catch {}

        if (
          reconciled.freezesConsumed > 0 ||
          reconciled.refilledCount > 0 ||
          reconciled.streakBroken
        ) {
          void apiSyncUserData(normalizedStats, account.gameStates || {}).catch(() => {});
          if (reconciled.freezesConsumed > 0) {
            showToast(
              `❄️ ${reconciled.freezesConsumed.toLocaleString('fa-IR')} فریز استریک از استریک ${normalizedStats.currentStreak.toLocaleString('fa-IR')} روزه شما محافظت کرد!`
            );
          } else if (reconciled.refilledCount > 0) {
            showToast(
              `❄️ ${reconciled.refilledCount.toLocaleString('fa-IR')} فریز استریک رایگان شارژ شد!`
            );
          }
        }
      }

      setCurrentAccount(effectiveAccount);
      try {
        localStorage.setItem('kalabaz_current_user', effectiveAccount.username);
        const accountsRaw = localStorage.getItem('kalabaz_accounts');
        const accounts = accountsRaw ? JSON.parse(accountsRaw) : {};
        accounts[effectiveAccount.username] = effectiveAccount;
        localStorage.setItem('kalabaz_accounts', JSON.stringify(accounts));
      } catch {}

      if (activeDateKeyRef.current === todayStr) {
        setGameStates(
          buildGameStatesForDate(todayStr, effectiveAccount.gameStates, settings.hardMode)
        );
      }
    },
    [todayStr, buildGameStatesForDate, settings.hardMode, showToast]
  );

  // Reconcile guest local streak freezes & 20-day auto-refills once on mount
  const guestFreezeReconciledRef = useRef<boolean>(false);
  useEffect(() => {
    if (guestFreezeReconciledRef.current || currentAccount) return;
    guestFreezeReconciledRef.current = true;
    const reconciled = reconcileStreakWithFreezes(stats, todayStr);
    if (
      reconciled.freezesConsumed > 0 ||
      reconciled.refilledCount > 0 ||
      reconciled.streakBroken
    ) {
      setStats(reconciled.stats);
      if (reconciled.freezesConsumed > 0) {
        showToast(
          `❄️ ${reconciled.freezesConsumed.toLocaleString('fa-IR')} فریز استریک از استریک ${reconciled.stats.currentStreak.toLocaleString('fa-IR')} روزه شما محافظت کرد!`
        );
      } else if (reconciled.refilledCount > 0) {
        showToast(
          `❄️ ${reconciled.refilledCount.toLocaleString('fa-IR')} فریز استریک رایگان شارژ شد!`
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayStr]);

  // On initial load, fetch latest profile from SQLite/MySQL server if a session token exists
  useEffect(() => {
    let active = true;
    apiFetchCurrentUser()
      .then((serverAccount) => {
        if (active && serverAccount) {
          applyAccountState(serverAccount);
          setIsLoginOpen(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [applyAccountState]);

  // Welcome toast when a guest arrives via a referral link (?ref=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fromUrl = extractReferralFromUrl(window.location.search);
    if (fromUrl) {
      setPendingReferrer(fromUrl);
      setPendingReferrerState(fromUrl);
      if (!currentAccount) {
        showToast(`🎁 شما با دعوت «${fromUrl}» وارد کلمباز شدید!`);
      }
    }
    // Only run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Silently refresh profile from server when Stats or Profile modal opens to show newly earned referral rewards
  useEffect(() => {
    if ((!isStatsOpen && !isLoginOpen) || !currentAccount) return;
    let active = true;
    const prevRefPts = Number(stats.referralPointsEarned) || 0;
    apiFetchCurrentUser()
      .then((serverAccount) => {
        if (!active || !serverAccount) return;
        const newRefPts = Number(serverAccount.stats?.referralPointsEarned) || 0;
        if (newRefPts > prevRefPts) {
          const gained = newRefPts - prevRefPts;
          showToast(
            `🎉 دعوت موفق! +${gained.toLocaleString('fa-IR')} بذر هدیه به حساب شما اضافه شد!`
          );
        }
        applyAccountState(serverAccount);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStatsOpen, isLoginOpen]);

  // Refresh Friends List & Friend Streaks from server
  const refreshFriendsSummary = useCallback(async () => {
    if (!currentAccount) {
      setFriendsSummary(null);
      return;
    }
    setFriendsLoading(true);
    try {
      const summary = await apiFetchFriendsSummary();
      if (summary) {
        setFriendsSummary(summary);
        if (summary.unreadNudges && summary.unreadNudges.length > 0) {
          const latest = summary.unreadNudges[0];
          showToast(`🔔 تلنگر از «${latest.fromUsername}»: ${latest.message}`);
        }
      }
    } finally {
      setFriendsLoading(false);
    }
  }, [currentAccount, showToast]);

  // Load friends summary whenever the authenticated user changes
  useEffect(() => {
    if (currentAccount?.username) {
      void refreshFriendsSummary();
    } else {
      setFriendsSummary(null);
    }
  }, [currentAccount?.username, refreshFriendsSummary]);

  const handleNudgeFriend = useCallback(
    async (targetUsername: string) => {
      if (nudgingTarget) return;
      setNudgingTarget(targetUsername);
      try {
        const res = await apiNudgeFriends({ targetUsername });
        showToast(res.message);
        await refreshFriendsSummary();
      } catch (err: any) {
        showToast(err?.message || 'خطا در ارسال تلنگر.');
      } finally {
        setNudgingTarget(null);
      }
    },
    [nudgingTarget, refreshFriendsSummary, showToast]
  );

  const handleNudgeAllFriends = useCallback(async () => {
    if (nudgingTarget) return;
    setNudgingTarget('ALL');
    try {
      const res = await apiNudgeFriends({ nudgeAll: true });
      showToast(res.message);
      await refreshFriendsSummary();
    } catch (err: any) {
      showToast(err?.message || 'خطا در ارسال تلنگر.');
    } finally {
      setNudgingTarget(null);
    }
  }, [nudgingTarget, refreshFriendsSummary, showToast]);

  // Sync account updates to SQLite/MySQL backend and localStorage cache
  const syncAccountData = useCallback(
    (
      updatedStats: PlayerStats,
      updatedGameStates: { [len: number]: DailyGameState },
      onAfterSync?: () => void
    ) => {
      if (!currentAccount) return;
      try {
        const accountsRaw = localStorage.getItem('kalabaz_accounts');
        const accounts = accountsRaw ? JSON.parse(accountsRaw) : {};
        const updatedAccount: UserAccount = {
          ...currentAccount,
          stats: updatedStats,
          gameStates: updatedGameStates,
        };
        accounts[currentAccount.username] = updatedAccount;
        localStorage.setItem('kalabaz_accounts', JSON.stringify(accounts));
        setCurrentAccount(updatedAccount);
      } catch {}

      // Persist asynchronously to backend and reconcile any server-credited referral bonuses
      const knownRefPts = Number(updatedStats.referralPointsEarned) || 0;
      apiSyncUserData(updatedStats, updatedGameStates)
        .then((serverAccount) => {
          if (serverAccount?.stats) {
            const serverRefPts = Number(serverAccount.stats.referralPointsEarned) || 0;
            if (serverRefPts > knownRefPts) {
              const gained = serverRefPts - knownRefPts;
              const mergedStats: PlayerStats = {
                ...updatedStats,
                points: Number(serverAccount.stats.points) || updatedStats.points,
                referralsCount: serverAccount.stats.referralsCount,
                referralPointsEarned: serverRefPts,
              };
              setStats(mergedStats);
              setCurrentAccount((prev) =>
                prev ? { ...prev, stats: mergedStats } : prev
              );
              showToast(
                `🎉 دعوت موفق! +${gained.toLocaleString('fa-IR')} بذر هدیه به حساب شما اضافه شد!`
              );
            }
          }
          onAfterSync?.();
        })
        .catch(() => {
          onAfterSync?.();
        });
    },
    [currentAccount, showToast]
  );

  // Resolved cartoon vegetable avatar for the active player (deterministic default until customized)
  const currentAvatar = useMemo<VeggieAvatarConfig>(
    () => sanitizeVeggieAvatar(stats.avatar, currentAccount?.username),
    [stats.avatar, currentAccount?.username]
  );

  const handleSaveAvatar = useCallback(
    (newAvatar: VeggieAvatarConfig) => {
      const cleanAvatar = sanitizeVeggieAvatar(newAvatar, currentAccount?.username);
      const updatedStats: PlayerStats = {
        ...stats,
        avatar: cleanAvatar,
      };
      setStats(updatedStats);
      const syncBoardStates = isArchiveMode
        ? currentAccount?.gameStates || {}
        : gameStates;
      syncAccountData(updatedStats, syncBoardStates, () => {
        void refreshFriendsSummary();
      });
      showToast('آواتار سبزیجات شما ذخیره شد! 🥦✨');
    },
    [
      currentAccount?.username,
      currentAccount?.gameStates,
      gameStates,
      isArchiveMode,
      refreshFriendsSummary,
      showToast,
      stats,
      syncAccountData,
    ]
  );

  // Purchase 1 Streak Freeze for 200 seeds (up to max 3)
  const handlePurchaseStreakFreeze = useCallback(() => {
    const result = purchaseStreakFreeze(stats, todayStr);
    if (!result.ok) {
      playErrorSound(settings.soundEnabled);
      showToast(result.error || 'امکان خرید فریز استریک وجود ندارد.');
      return;
    }
    setStats(result.stats);
    const syncBoardStates = isArchiveMode
      ? currentAccount?.gameStates || {}
      : gameStates;
    syncAccountData(result.stats, syncBoardStates);
    showToast(
      `❄️ ۱ فریز استریک خریداری شد! (${STREAK_FREEZE_COST.toLocaleString('fa-IR')}- بذر)`
    );
  }, [
    stats,
    todayStr,
    settings.soundEnabled,
    showToast,
    isArchiveMode,
    currentAccount?.gameStates,
    gameStates,
    syncAccountData,
  ]);

  // Save active game state and player stats locally (scoped strictly to currentGame.dateKey)
  useEffect(() => {
    try {
      if (currentGame && currentGame.dateKey) {
        localStorage.setItem(
          getPuzzleStorageKey(currentLength, currentGame.dateKey),
          JSON.stringify(currentGame)
        );
      }
    } catch {}
  }, [currentGame, currentLength]);

  useEffect(() => {
    try {
      localStorage.setItem('kalabaz_stats', JSON.stringify(stats));
    } catch {}
  }, [stats]);

  // Check whether the user can currently purchase a green-letter hint (login required)
  const canUseHint = useMemo(() => {
    if (!currentAccount) return false;
    if (currentGame.status !== 'playing') return false;
    if ((stats.points || 0) < HINT_COST) return false;
    const nextHint = getAvailableGreenHint(
      currentGame.targetWord.word,
      currentGame.evaluations,
      currentGame.revealedHints || []
    );
    return nextHint !== null;
  }, [
    currentAccount,
    currentGame.status,
    currentGame.targetWord.word,
    currentGame.evaluations,
    currentGame.revealedHints,
    stats.points,
  ]);

  // Purchase/activate a green-letter hint (only available after login)
  const handleUseHint = useCallback(() => {
    if (!currentAccount) {
      playErrorSound(settings.soundEnabled);
      showToast('برای استفاده از راهنمای حرف سبز، ابتدا وارد حساب کاربری شوید.');
      setLoginPromptReason('hint_required');
      setIsLoginOpen(true);
      return;
    }

    if (currentGame.status !== 'playing') {
      showToast('این جدول قبلاً به پایان رسیده است!');
      return;
    }

    const res = applyGreenHint(
      stats.points || 0,
      currentGame.targetWord.word,
      currentGame.evaluations,
      currentGame.revealedHints || [],
      HINT_COST
    );

    if (!res.ok || !res.hint) {
      playErrorSound(settings.soundEnabled);
      showToast(res.error || 'امکان استفاده از راهنما وجود ندارد.');
      return;
    }

    playFlipSound(settings.soundEnabled, 0);

    const updatedStats: PlayerStats = {
      ...stats,
      points: res.remainingPoints,
    };

    const updatedGame: DailyGameState = {
      ...currentGame,
      revealedHints: res.updatedHints,
    };

    const newGameStates = {
      ...gameStates,
      [currentLength]: updatedGame,
    };

    setStats(updatedStats);
    setGameStates(newGameStates);
    syncAccountData(updatedStats, newGameStates);

    showToast(
      `💡 راهنما: حرف ${(res.hint.index + 1).toLocaleString('fa-IR')}ام کلمه «${res.hint.letter}» است! (${HINT_COST.toLocaleString('fa-IR')}- بذر 🌱)`
    );
  }, [
    currentAccount,
    currentGame,
    currentLength,
    gameStates,
    settings.soundEnabled,
    showToast,
    stats,
    syncAccountData,
  ]);

  // Close Help/Tutorial and mark it seen on this device
  const handleCloseHelp = useCallback(() => {
    setIsHelpOpen(false);
    try {
      localStorage.setItem('kalabaz_tutorial_seen_v1', '1');
    } catch {}
  }, []);

  // Trigger Chrome native PWA install prompt
  const handleInstallApp = useCallback(async () => {
    const outcome = await triggerPWAInstall();
    if (outcome === 'accepted') {
      showToast('کلمباز با موفقیت روی صفحه گوشی نصب شد! 🥦📱');
    } else if (outcome === 'unavailable') {
      setHelpInitialSlide(1);
      setIsHelpOpen(true);
    }
  }, [triggerPWAInstall, showToast]);

  // Enable daily puzzle notifications
  const handleEnableNotifications = useCallback(async () => {
    const res = await requestAndEnableNotifications({
      username: currentAccount?.username || null,
    });
    setNotificationPermission(res.permission);
    if (res.ok) {
      setNotificationsEnabled(true);
      markDateNotified(getTodayDateString());
      showToast('اعلان روزانه کلمباز فعال شد! 🔔');
    } else if (res.permission === 'denied') {
      setNotificationsEnabled(false);
      showToast('اعلان در مرورگر مسدود است؛ از تنظیمات سایت کروم آن را Allow کنید.');
    } else if (res.permission === 'unsupported') {
      showToast('مرورگر فعلی شما از اعلان پشتیبانی نمی‌کند.');
    }
  }, [showToast, currentAccount?.username]);

  // Toggle daily notifications from Settings
  const handleToggleNotifications = useCallback(async () => {
    if (notificationPermission === 'granted' && notificationsEnabled) {
      await unsubscribeFromWebPush();
      setNotificationsEnabled(false);
      showToast('اعلان روزانه غیرفعال شد.');
      return;
    }
    if (notificationPermission === 'denied') {
      setIsSettingsOpen(false);
      setHelpInitialSlide(2);
      setIsHelpOpen(true);
      return;
    }
    await handleEnableNotifications();
  }, [notificationPermission, notificationsEnabled, handleEnableNotifications, showToast]);

  // Send a real end-to-end encrypted Web Push test from the server (with clean local fallback if unsubscribed)
  const handleSendTestNotification = useCallback(async () => {
    const serverRes = await sendServerTestPush();
    if (serverRes.ok) {
      showToast('اعلان واقعی از سرور ارسال شد! تا چند لحظه روی دستگاه ظاهر می‌شود 🔔');
      return;
    }
    if (serverRes.viaServer && serverRes.error) {
      showToast(serverRes.error);
      return;
    }
    const sent = await showDailyRageBaitNotification(
      currentAccount?.username || null,
      `kalambaz-test-${Date.now()}`
    );
    if (sent) {
      showToast('اعلان آزمایشی محلی ارسال شد! 🔔');
    } else {
      showToast('امکان نمایش اعلان وجود ندارد؛ تنظیمات اعلان گوشی را بررسی کنید.');
    }
  }, [showToast, currentAccount?.username]);

  // Automatically turn on push notifications after 1st win or 1st login (respects user opt-out)
  const handleAutoEnableNotifications = useCallback(
    async (trigger: NotificationAutoTrigger, usernameOverride?: string | null) => {
      const activeName =
        usernameOverride !== undefined ? usernameOverride : currentAccount?.username || null;
      const res = await autoEnableNotificationsOnMilestone(trigger, activeName);
      setNotificationPermission(res.permission);
      if (res.ok) {
        setNotificationsEnabled(true);
        markDateNotified(getTodayDateString());
        if (res.attempted) {
          showToast('اعلان روزانه کلمباز برای شما فعال شد! 🔔');
        }
      } else if (res.permission === 'denied') {
        setNotificationsEnabled(false);
      }
    },
    [showToast, currentAccount?.username]
  );

  // Handle Login / Signup
  const handleLoginSuccess = (account: UserAccount) => {
    const wasFirstWinPrompt = loginPromptReason === 'first_win';
    applyAccountState(account);
    void syncNotificationProfileToSw(account.username);
    syncExistingPushSubscription().catch(() => {});
    // Automatically enable push notifications on first login so daily reminders work for everyone
    void handleAutoEnableNotifications('first_login', account.username);
    setLoginPromptReason('default');
    showToast(`خوش آمدید، ${account.username}! استریک و امتیاز شما ذخیره شد.`);
    if (wasFirstWinPrompt) {
      setStatsModalMode('result');
      setIsStatsOpen(true);
    }
  };

  // Handle Closing LoginModal (if dismissed from first_win prompt, show Result modal so user still sees results)
  const handleCloseLogin = () => {
    const wasFirstWinPrompt = loginPromptReason === 'first_win';
    setIsLoginOpen(false);
    setLoginPromptReason('default');
    if (wasFirstWinPrompt) {
      setStatsModalMode('result');
      setIsStatsOpen(true);
    }
  };

  // Handle Logout (stay playable as guest without forcing login)
  const handleLogout = () => {
    localStorage.removeItem('kalabaz_current_user');
    setSessionToken(null);
    setCurrentAccount(null);
    setFriendsSummary(null);
    setIsLoginOpen(false);
    showToast('از حساب کاربری خارج شدید.');
  };

  // Keyboard letter input
  const handleChar = useCallback(
    (char: string) => {
      if (currentGame.status !== 'playing') return;
      if (currentGuess.length >= currentLength) return;

      playKeySound(settings.soundEnabled);
      setCurrentGuess((prev) => prev + char);
    },
    [currentGame.status, currentGuess.length, currentLength, settings.soundEnabled]
  );

  // Keyboard delete letter
  const handleDelete = useCallback(() => {
    if (currentGame.status !== 'playing') return;
    if (currentGuess.length === 0) return;

    playKeySound(settings.soundEnabled);
    setCurrentGuess((prev) => prev.slice(0, -1));
  }, [currentGame.status, currentGuess.length, settings.soundEnabled]);

  // Keyboard submit guess
  const handleEnter = useCallback(() => {
    if (currentGame.status !== 'playing') return;

    const normalizedGuess = normalizePersian(currentGuess);

    // 1. Length check
    if (normalizedGuess.length !== currentLength) {
      setIsShaking(true);
      playErrorSound(settings.soundEnabled);
      showToast(`کلمه باید دقیقاً ${currentLength.toLocaleString('fa-IR')} حرفی باشد`);
      setTimeout(() => setIsShaking(false), 500);
      return;
    }

    // 2. Dictionary validity check from Eligible Guess Word List + Daily Puzzle Target Word List
    const isValidWord = isWordInVocabulary(
      normalizedGuess,
      ELIGIBLE_WORDS[currentLength],
      DAILY_WORDS[currentLength]
    );

    if (!isValidWord) {
      setIsShaking(true);
      playErrorSound(settings.soundEnabled);
      showToast(`کلمه در لیست کلمات مجاز ${currentLength.toLocaleString('fa-IR')} حرفی یافت نشد!`);
      setTimeout(() => setIsShaking(false), 500);
      return;
    }

    // 3. Hard Mode constraint check
    if (settings.hardMode && currentGame.guesses.length > 0) {
      const prevEvals = currentGame.guesses.map((word, idx) => ({
        word,
        result: currentGame.evaluations[idx],
      }));
      const hardModeCheck = validateHardMode(normalizedGuess, prevEvals);
      if (!hardModeCheck.valid) {
        setIsShaking(true);
        playErrorSound(settings.soundEnabled);
        showToast(hardModeCheck.reason || 'قوانین حالت سخت رعایت نشده است!');
        setTimeout(() => setIsShaking(false), 500);
        return;
      }
    }

    // 4. Evaluate guess
    const target = currentGame.targetWord.word;
    const evaluation = evaluateGuess(normalizedGuess, target);

    // Staggered sound
    evaluation.forEach((_, idx) => {
      setTimeout(() => {
        playFlipSound(settings.soundEnabled, idx);
      }, idx * 140);
    });

    const isWin = normalizedGuess === normalizePersian(target);
    const newGuesses = [...currentGame.guesses, normalizedGuess];
    const newEvaluations = [...currentGame.evaluations, evaluation];
    const isLoss = !isWin && newGuesses.length >= 6;
    const newStatus: GameStatus = isWin ? 'won' : isLoss ? 'lost' : 'playing';
    const earnedPoints = isWin ? calculateGuessPoints(newGuesses.length, true) : 0;

    const updatedGame: DailyGameState = {
      ...currentGame,
      guesses: newGuesses,
      evaluations: newEvaluations,
      status: newStatus,
      ...(isWin ? { pointsEarned: earnedPoints } : {}),
    };

    const newGameStates = {
      ...gameStates,
      [currentLength]: updatedGame,
    };

    setGameStates(newGameStates);
    setCurrentGuess('');

    // Handle Game Conclusion (Win or Loss) or intermediate guess sync
    const syncBoardStates = isArchiveMode
      ? currentAccount?.gameStates || {}
      : newGameStates;

    if (isWin || isLoss) {
      const updatedStats = isArchiveMode
        ? applyArchivePuzzleCompletion(
            stats,
            activeDateKey,
            isWin,
            newGuesses.length,
            currentLength
          )
        : updateDailyStreak(
            stats,
            todayStr,
            isWin,
            newGuesses.length,
            currentLength
          );
      setStats(updatedStats);

      // Sync to current account and SQLite server, then refresh Friend Streaks immediately
      syncAccountData(updatedStats, syncBoardStates, () => {
        void refreshFriendsSummary();
      });

      if (isWin) {
        // Trigger push notification opt-in right inside the winning Enter/Submit user gesture
        if (updatedStats.gamesWon >= 1) {
          void handleAutoEnableNotifications('first_win');
        }

        const shouldPromptGuestAuth = (() => {
          if (currentAccount) return false;
          try {
            return !localStorage.getItem('kalabaz_post_win_auth_prompted');
          } catch {
            return true;
          }
        })();

        setTimeout(() => {
          playWinSound(settings.soundEnabled);
          confetti({
            particleCount: 80,
            spread: 70,
            origin: { y: 0.6 },
            colors: ['#2b8a68', '#6ee7b7', '#7c4dff', '#c4b5fd', '#1f634b', '#5e358c'],
          });
          showToast(
            `تبریک! کلمه را درست حدس زدید (+${earnedPoints.toLocaleString('fa-IR')} بذر 🌱) 🥦🎉`
          );
          setTimeout(() => {
            if (shouldPromptGuestAuth) {
              try {
                localStorage.setItem('kalabaz_post_win_auth_prompted', '1');
              } catch {}
              setLoginPromptReason('first_win');
              setIsLoginOpen(true);
            } else {
              setStatsModalMode('result');
              setIsStatsOpen(true);
            }
          }, 1500);
        }, newGuesses.length * 150);
      } else {
        setTimeout(() => {
          showToast(
            isArchiveMode
              ? `فرصت تمام شد! کلمه ${formatJalaliDateLabel(activeDateKey, false)}: «${target}» بود`
              : `فرصت تمام شد! کلمه امروز: «${target}» بود`
          );
          setTimeout(() => {
            setStatsModalMode('result');
            setIsStatsOpen(true);
          }, 1500);
        }, newGuesses.length * 150);
      }
    } else if (!isArchiveMode) {
      syncAccountData(stats, newGameStates);
    }
  }, [
    activeDateKey,
    currentAccount,
    currentGame,
    currentGuess,
    currentLength,
    gameStates,
    handleAutoEnableNotifications,
    isArchiveMode,
    settings.hardMode,
    settings.soundEnabled,
    showToast,
    stats,
    syncAccountData,
    refreshFriendsSummary,
    todayStr,
  ]);

  // Physical Keyboard Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        keyPulseSeqRef.current += 1;
        setLastPressedKey({ key: 'ENTER', seq: keyPulseSeqRef.current });
        handleEnter();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        keyPulseSeqRef.current += 1;
        setLastPressedKey({ key: 'BACKSPACE', seq: keyPulseSeqRef.current });
        handleDelete();
      } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const char = normalizePersian(e.key);
        if (/[\u0600-\u06FF]/.test(char)) {
          e.preventDefault();
          keyPulseSeqRef.current += 1;
          setLastPressedKey({ key: char, seq: keyPulseSeqRef.current });
          handleChar(char);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleEnter, handleDelete, handleChar]);

  return (
    <div
      dir="rtl"
      className={`relative h-[100dvh] min-h-[540px] mobile-landscape:min-h-0 lg:min-h-screen lg:h-auto overflow-hidden lg:overflow-visible flex flex-col justify-between transition-colors duration-200 ${
        settings.darkMode
          ? 'bg-[#140e21] text-[#f5f3ff]'
          : 'bg-[#eefaf2] text-[#14532d]'
      }`}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 pointer-events-none animate-bounce w-max max-w-[92vw]">
          <div
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold shadow-xl text-center ${
              settings.darkMode
                ? 'bg-[#15803d] text-white shadow-black/45'
                : 'bg-[#6b21a8] text-white shadow-purple-950/25'
            }`}
          >
            {toastMessage}
          </div>
        </div>
      )}

      {/* Header with Cabbage logo, streak, and utility actions */}
      <Header
        streak={stats.currentStreak}
        username={currentAccount?.username}
        avatar={currentAvatar}
        onOpenHelp={() => {
          setHelpInitialSlide(0);
          setIsHelpOpen(true);
        }}
        onOpenStats={() => {
          setStatsModalMode('streak');
          setIsStatsOpen(true);
        }}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenProfile={() => {
          setLoginPromptReason('default');
          setProfileInitialTab('friends');
          setIsLoginOpen(true);
        }}
        onOpenContact={() => setIsContactOpen(true)}
        darkMode={settings.darkMode}
        hardMode={settings.hardMode}
      />

      {/* Main Container: Stretched Mobile Ad Strip + Centered Word Panel with Left/Right Rotated Rails */}
      <div className="w-full max-w-7xl mx-auto px-1.5 sm:px-4 lg:px-6 mobile-landscape:px-2 flex-1 flex flex-col justify-between min-h-0 overflow-hidden">
        {/* Stretched Full-Width Top Ad Banner on Mobile Portrait & Tablet (< lg, hidden in mobile-landscape where it sits beside the board) */}
        <div className="lg:hidden mobile-landscape:hidden w-full shrink-0">
          <AdBanner
            position="top"
            darkMode={settings.darkMode}
            onNotify={showToast}
            onOpenContact={() => setIsContactOpen(true)}
          />
        </div>

        <div className="flex-1 flex flex-col lg:grid lg:grid-cols-[1fr_minmax(0,36rem)_1fr] items-center gap-1 sm:gap-3 xl:gap-6 mobile-landscape:gap-0 w-full min-h-0 py-0.5 sm:py-1 mobile-landscape:py-0.5">
          {/* Desktop Right Ad Panel (2 stacked banners) */}
          <DesktopSponsorPanel
            side="right"
            adIndices={[0, 1]}
            darkMode={settings.darkMode}
            showAds={true}
            onOpenContact={() => setIsContactOpen(true)}
            onNotify={showToast}
          />

          {/* Center Column: Vertical Stack on Portrait/Desktop, Side-by-Side Split on Mobile Landscape */}
          <main className="flex-1 flex flex-col items-center justify-between lg:justify-center lg:gap-5 mobile-landscape:grid mobile-landscape:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)] mobile-landscape:items-center mobile-landscape:gap-2.5 mobile-landscape:max-w-none w-full max-w-xl mx-auto h-full min-h-0">
            {/* Live Admin Announcement Banner */}
            {siteAnnouncement?.enabled && siteAnnouncement.message && !announcementDismissed && (
              <div
                className={`w-full shrink-0 mb-1 mobile-landscape:col-span-2 mobile-landscape:mb-0 px-3 py-2 mobile-landscape:py-1 rounded-xl flex items-center justify-between gap-2 text-xs font-bold ${
                  siteAnnouncement.tone === 'purple'
                    ? settings.darkMode
                      ? 'bg-purple-500/20 text-purple-200'
                      : 'bg-purple-100 text-purple-900'
                    : siteAnnouncement.tone === 'amber'
                      ? settings.darkMode
                        ? 'bg-amber-500/20 text-amber-200'
                        : 'bg-amber-100 text-amber-900'
                      : siteAnnouncement.tone === 'sky'
                        ? settings.darkMode
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'bg-sky-100 text-sky-900'
                        : settings.darkMode
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : 'bg-emerald-100 text-emerald-900'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Megaphone className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{siteAnnouncement.message}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {siteAnnouncement.linkUrl && siteAnnouncement.linkUrl.startsWith('https://') && (
                    <a
                      href={siteAnnouncement.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/15 hover:bg-black/25 transition-colors text-[11px]"
                    >
                      <span>مشاهده</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setAnnouncementDismissed(true)}
                    className="p-1 rounded-lg hover:bg-black/15 transition-colors"
                    aria-label="بستن اطلاعیه"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Archive Past-Puzzle Active Mode Banner */}
            {isArchiveMode && (
              <div
                data-testid="archive-mode-banner"
                className={`w-full shrink-0 mb-1 mobile-landscape:col-span-2 mobile-landscape:mb-0 px-3 py-2 mobile-landscape:py-1 rounded-xl flex items-center justify-between gap-2 text-xs font-extrabold ${
                  settings.darkMode
                    ? 'bg-[#2a1f45] text-[#e9d5ff]'
                    : 'bg-[#dcfce7] text-[#14532d]'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <CalendarDays
                    className={`w-4 h-4 shrink-0 ${
                      settings.darkMode ? 'text-[#4ade80]' : 'text-[#6b21a8]'
                    }`}
                  />
                  <span className="truncate">
                    معمای آرشیو: {formatJalaliDateLabel(activeDateKey)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectPlayableDate(todayStr)}
                  data-testid="return-to-today-btn"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black text-white shrink-0 active:scale-95 transition-colors whitespace-nowrap ${
                    settings.darkMode
                      ? 'bg-[#16a34a] hover:bg-[#15803d]'
                      : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
                  }`}
                >
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  <span>بازگشت به امروز</span>
                </button>
              </div>
            )}

            {/* Game Board flanked by Left Hint Rail (-90° CCW) and Right Puzzle Selector Rail (+90° CW) */}
            <div
              dir="ltr"
              className="flex-1 lg:flex-none mobile-landscape:h-full flex items-center justify-between sm:justify-center sm:gap-4 mobile-landscape:justify-center mobile-landscape:gap-2 py-0.5 sm:py-1 mobile-landscape:py-0 min-h-0 w-full relative"
            >
              <LeftHintRail
                points={stats.points || 0}
                hintCost={HINT_COST}
                canUseHint={canUseHint}
                onUseHint={handleUseHint}
                username={currentAccount?.username}
                darkMode={settings.darkMode}
              />

              <div dir="rtl" className="flex-1 sm:flex-none min-w-0 flex items-center justify-center">
                <GameBoard
                  key={`${activeDateKey}-${currentLength}`}
                  wordLength={currentLength}
                  guesses={currentGame.guesses}
                  evaluations={currentGame.evaluations}
                  currentGuess={currentGuess}
                  isShaking={isShaking}
                  gameStatus={currentGame.status}
                  darkMode={settings.darkMode}
                  highContrast={settings.highContrast}
                  targetWord={currentGame.targetWord.word}
                  revealedHints={currentGame.revealedHints || []}
                />
              </div>

              <RightLengthRail
                currentLength={currentLength}
                onSelectLength={(len) => {
                  setCurrentLength(len);
                  setCurrentGuess('');
                }}
                darkMode={settings.darkMode}
                gameStates={gameStates}
              />
            </div>

            {/* Persian Virtual Keyboard (+ compact AdBanner stacked directly above it in mobile landscape) */}
            <div className="w-full pb-1 sm:pb-2 mobile-landscape:pb-0 shrink-0 flex flex-col items-center justify-center mobile-landscape:gap-1.5">
              <div className="hidden mobile-landscape:block w-full">
                <AdBanner
                  position="top"
                  darkMode={settings.darkMode}
                  onNotify={showToast}
                  onOpenContact={() => setIsContactOpen(true)}
                />
              </div>
              <PersianKeyboard
                key={`kb-${activeDateKey}-${currentLength}`}
                onChar={handleChar}
                onEnter={handleEnter}
                onDelete={handleDelete}
                evaluations={currentGame.evaluations}
                targetWord={currentGame.targetWord.word}
                revealedHints={currentGame.revealedHints || []}
                disabled={currentGame.status !== 'playing'}
                darkMode={settings.darkMode}
                highContrast={settings.highContrast}
                wordLength={currentLength}
                lastPressedKey={lastPressedKey}
              />
            </div>
          </main>

          {/* Desktop Left Ad Panel (2 stacked banners) */}
          <DesktopSponsorPanel
            side="left"
            adIndices={[2, 3]}
            darkMode={settings.darkMode}
            showAds={true}
            onOpenContact={() => setIsContactOpen(true)}
            onNotify={showToast}
          />
        </div>
      </div>

      {/* Modals */}
      <LoginModal
        isOpen={isLoginOpen}
        onLoginSuccess={handleLoginSuccess}
        onClose={handleCloseLogin}
        currentUsername={currentAccount?.username}
        onLogout={handleLogout}
        darkMode={settings.darkMode}
        promptReason={loginPromptReason}
        guestStats={stats}
        guestGameStates={gameStates}
        pendingReferrer={pendingReferrer}
        referralsCount={stats.referralsCount || 0}
        referralPointsEarned={stats.referralPointsEarned || 0}
        onNotify={showToast}
        onReferralConsumed={() => {
          clearPendingReferrer();
          setPendingReferrerState(null);
        }}
        initialProfileTab={profileInitialTab}
        friendsSummary={friendsSummary}
        friendsLoading={friendsLoading}
        nudgingTarget={nudgingTarget}
        onRefreshFriends={refreshFriendsSummary}
        onNudgeFriend={handleNudgeFriend}
        onNudgeAll={handleNudgeAllFriends}
        currentAvatar={currentAvatar}
        onSaveAvatar={handleSaveAvatar}
      />

      <PreGameAdModal
        isOpen={isPreGameAdOpen}
        onProceed={() => setIsPreGameAdOpen(false)}
        username={currentAccount?.username}
        darkMode={settings.darkMode}
      />

      <StatsModal
        isOpen={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
        mode={statsModalMode}
        onChangeMode={setStatsModalMode}
        stats={stats}
        targetWord={currentGame.targetWord}
        gameStatus={currentGame.status}
        guesses={currentGame.guesses}
        evaluations={currentGame.evaluations}
        wordLength={currentLength}
        hardMode={settings.hardMode}
        highContrast={settings.highContrast}
        darkMode={settings.darkMode}
        isLoggedIn={Boolean(currentAccount)}
        username={currentAccount?.username}
        gameStates={gameStates}
        notificationPermission={notificationPermission}
        notificationsEnabled={notificationsEnabled}
        onEnableNotifications={handleEnableNotifications}
        onOpenLogin={() => {
          setLoginPromptReason('default');
          setIsLoginOpen(true);
        }}
        onNotify={showToast}
        friendsSummary={friendsSummary}
        friendsLoading={friendsLoading}
        nudgingTarget={nudgingTarget}
        onNudgeFriend={handleNudgeFriend}
        onNudgeAll={handleNudgeAllFriends}
        onOpenFriendsTab={(tab) => {
          setLoginPromptReason('default');
          setProfileInitialTab(tab);
          setIsLoginOpen(true);
        }}
        activeDateKey={activeDateKey}
        todayDateKey={todayStr}
        onPlayCalendarDate={handleSelectPlayableDate}
        onReturnToToday={() => handleSelectPlayableDate(todayStr)}
        onPurchaseStreakFreeze={handlePurchaseStreakFreeze}
      />

      <UpdateNotesModal
        isOpen={isUpdateNotesOpen}
        announcement={updateAnnouncement}
        onClose={handleDismissUpdateNotes}
        darkMode={settings.darkMode}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={(newSettings) =>
          setSettings((prev) => ({ ...prev, ...newSettings }))
        }
        canChangeHardMode={currentGame.guesses.length === 0}
        notificationPermission={notificationPermission}
        notificationsEnabled={notificationsEnabled}
        onToggleNotifications={handleToggleNotifications}
        onSendTestNotification={handleSendTestNotification}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        onInstallApp={handleInstallApp}
        onOpenInstallGuide={() => {
          setHelpInitialSlide(1);
          setIsHelpOpen(true);
        }}
      />

      <HelpModal
        isOpen={isHelpOpen}
        onClose={handleCloseHelp}
        darkMode={settings.darkMode}
        initialSlide={helpInitialSlide}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isIOS={isIOS}
        onInstallApp={handleInstallApp}
        notificationPermission={notificationPermission}
        notificationsEnabled={notificationsEnabled}
        onEnableNotifications={handleEnableNotifications}
        onSendTestNotification={handleSendTestNotification}
      />

      <ContactModal
        isOpen={isContactOpen}
        onClose={() => setIsContactOpen(false)}
        darkMode={settings.darkMode}
        onNotify={showToast}
      />
    </div>
  );
}
