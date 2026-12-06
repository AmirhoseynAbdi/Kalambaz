import React, { useState, useEffect, useRef } from 'react';
import {
  User,
  Lock,
  KeyRound,
  UserPlus,
  LogIn,
  LogOut,
  X,
  AlertCircle,
  Loader2,
  Flame,
  Share2,
  Sparkles,
  Gift,
  Users,
  Search,
  Check,
  UserMinus,
  Clock,
  Pencil,
} from 'lucide-react';
import {
  UserAccount,
  PlayerStats,
  DailyGameState,
  FriendSearchResult,
  FriendsSummaryResponse,
  VeggieAvatarConfig,
} from '../../types';
import {
  apiLogin,
  apiSignup,
  apiSearchFriends,
  apiSendFriendRequest,
  apiRespondFriendRequest,
  apiRemoveFriend,
} from '../../utils/api';
import { REFERRAL_REWARD_POINTS } from '../../utils/referral';
import { sanitizeVeggieAvatar } from '../../utils/veggieAvatar';
import { ReferralCard } from '../ReferralCard';
import { FriendStreaksList } from '../FriendStreaksList';
import { VeggieAvatar } from '../VeggieAvatar';
import { VeggieAvatarCustomizer } from '../VeggieAvatarCustomizer';

interface LoginModalProps {
  isOpen: boolean;
  onLoginSuccess: (account: UserAccount) => void;
  onClose: () => void;
  currentUsername?: string;
  onLogout?: () => void;
  darkMode?: boolean;
  promptReason?: 'default' | 'first_win' | 'hint_required';
  guestStats?: PlayerStats;
  guestGameStates?: { [len: number]: DailyGameState };
  pendingReferrer?: string | null;
  referralsCount?: number;
  referralPointsEarned?: number;
  onNotify?: (msg: string) => void;
  onReferralConsumed?: () => void;
  initialProfileTab?: 'friends' | 'streaks';
  friendsSummary?: FriendsSummaryResponse | null;
  friendsLoading?: boolean;
  nudgingTarget?: string | null;
  onRefreshFriends?: () => Promise<void> | void;
  onNudgeFriend?: (username: string) => void;
  onNudgeAll?: () => void;
  currentAvatar?: VeggieAvatarConfig;
  onSaveAvatar?: (avatar: VeggieAvatarConfig) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onLoginSuccess,
  onClose,
  currentUsername,
  onLogout,
  darkMode = true,
  promptReason = 'default',
  guestStats,
  guestGameStates,
  pendingReferrer = null,
  referralsCount = 0,
  referralPointsEarned = 0,
  onNotify,
  onReferralConsumed,
  initialProfileTab = 'friends',
  friendsSummary = null,
  friendsLoading = false,
  nudgingTarget = null,
  onRefreshFriends,
  onNudgeFriend,
  onNudgeAll,
  currentAvatar,
  onSaveAvatar,
}) => {
  const shouldDefaultSignup =
    promptReason === 'first_win' || (!currentUsername && Boolean(pendingReferrer));
  const [authTab, setAuthTab] = useState<'login' | 'signup'>(
    shouldDefaultSignup ? 'signup' : 'login'
  );
  const [profileTab, setProfileTab] = useState<'friends' | 'streaks'>(initialProfileTab);
  const [isEditingAvatar, setIsEditingAvatar] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Friends search & mutation states (when logged in)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FriendSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const searchSeqRef = useRef(0);

  // Sync active tab when modal opens
  useEffect(() => {
    if (isOpen) {
      setAuthTab(
        promptReason === 'first_win' || (!currentUsername && Boolean(pendingReferrer))
          ? 'signup'
          : 'login'
      );
      setProfileTab(initialProfileTab);
      setIsEditingAvatar(false);
      setErrorMessage('');
      setSearchError('');
      if (currentUsername) {
        void onRefreshFriends?.();
      }
    } else {
      setIsEditingAvatar(false);
      setSearchQuery('');
      setSearchResults([]);
      setSearchError('');
    }
  }, [isOpen, promptReason, currentUsername, pendingReferrer, initialProfileTab]);

  // Debounced player search by name in Friends tab
  useEffect(() => {
    if (!isOpen || !currentUsername) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchError('');
      setIsSearching(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    setIsSearching(true);
    setSearchError('');

    const timer = window.setTimeout(async () => {
      try {
        const results = await apiSearchFriends(trimmed);
        if (searchSeqRef.current === seq) {
          setSearchResults(results);
        }
      } catch (err: any) {
        if (searchSeqRef.current === seq) {
          setSearchResults([]);
          setSearchError(err?.message || 'خطا در جستجوی کاربران.');
        }
      } finally {
        if (searchSeqRef.current === seq) {
          setIsSearching(false);
        }
      }
    }, 240);

    return () => window.clearTimeout(timer);
  }, [searchQuery, isOpen, currentUsername]);

  if (!isOpen) return null;

  const isFirstWinPrompt = promptReason === 'first_win' && !currentUsername;
  const isHintPrompt = promptReason === 'hint_required' && !currentUsername;

  const getStoredAccounts = (): { [username: string]: UserAccount } => {
    try {
      const data = localStorage.getItem('kalabaz_accounts');
      return data ? JSON.parse(data) : {};
    } catch {
      return {};
    }
  };

  const saveStoredAccounts = (accounts: { [username: string]: UserAccount }) => {
    try {
      localStorage.setItem('kalabaz_accounts', JSON.stringify(accounts));
    } catch {}
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanUsername = username.trim();
    if (!cleanUsername) {
      setErrorMessage('لطفاً نام کاربری را وارد کنید.');
      return;
    }
    if (!password) {
      setErrorMessage('لطفاً رمز عبور را وارد کنید.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { account } = await apiLogin(cleanUsername, password);
      const accounts = getStoredAccounts();
      accounts[account.username] = account;
      saveStoredAccounts(accounts);
      onLoginSuccess(account);
      onClose();
    } catch (err: any) {
      const localAccounts = getStoredAccounts();
      const legacy = localAccounts[cleanUsername];
      if (legacy && legacy.password === password) {
        try {
          const { account } = await apiSignup(
            cleanUsername,
            password,
            legacy.stats,
            legacy.gameStates
          );
          localAccounts[account.username] = account;
          saveStoredAccounts(localAccounts);
          onLoginSuccess(account);
          onClose();
          return;
        } catch {}
      }
      setErrorMessage(err?.message || 'خطا در ورود به حساب کاربری.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanUsername = username.trim();
    if (!cleanUsername) {
      setErrorMessage('لطفاً نام کاربری را وارد کنید.');
      return;
    }
    if (cleanUsername.length < 2) {
      setErrorMessage('نام کاربری باید حداقل ۲ نویسه باشد.');
      return;
    }
    if (password.length < 4) {
      setErrorMessage('رمز عبور باید حداقل ۴ نویسه باشد.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('تکرار رمز عبور با رمز اصلی یکسان نیست.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { account, referralApplied } = await apiSignup(
        cleanUsername,
        password,
        guestStats,
        guestGameStates,
        pendingReferrer
      );
      const accounts = getStoredAccounts();
      accounts[account.username] = account;
      saveStoredAccounts(accounts);
      onReferralConsumed?.();
      if (referralApplied && pendingReferrer) {
        onNotify?.(
          `🎁 دعوت «${pendingReferrer}» ثبت شد و ${REFERRAL_REWARD_POINTS.toLocaleString('fa-IR')} بذر هدیه به ایشان تعلق گرفت!`
        );
      }
      onLoginSuccess(account);
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || 'خطا در ایجاد حساب کاربری.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const refreshAfterFriendMutation = async () => {
    await onRefreshFriends?.();
    const trimmed = searchQuery.trim();
    if (trimmed) {
      try {
        const refreshed = await apiSearchFriends(trimmed);
        setSearchResults(refreshed);
      } catch {}
    }
  };

  const handleSendFriendRequest = async (targetUsername: string) => {
    if (busyUser) return;
    setBusyUser(targetUsername);
    try {
      const res = await apiSendFriendRequest(targetUsername);
      onNotify?.(res.message);
      await refreshAfterFriendMutation();
    } catch (err: any) {
      onNotify?.(err?.message || 'خطا در ارسال درخواست دوستی.');
    } finally {
      setBusyUser(null);
    }
  };

  const handleRespondRequest = async (
    requesterUsername: string,
    action: 'accept' | 'decline'
  ) => {
    if (busyUser) return;
    setBusyUser(requesterUsername);
    try {
      const res = await apiRespondFriendRequest(requesterUsername, action);
      onNotify?.(res.message);
      await refreshAfterFriendMutation();
    } catch (err: any) {
      onNotify?.(err?.message || 'خطا در پاسخ به درخواست دوستی.');
    } finally {
      setBusyUser(null);
    }
  };

  const handleRemoveFriend = async (targetUsername: string) => {
    if (busyUser) return;
    setBusyUser(targetUsername);
    try {
      const res = await apiRemoveFriend(targetUsername);
      onNotify?.(res.message);
      await refreshAfterFriendMutation();
    } catch (err: any) {
      onNotify?.(err?.message || 'خطا در حذف دوست.');
    } finally {
      setBusyUser(null);
    }
  };

  const inputClass = darkMode
    ? 'bg-[#161024] text-white placeholder-[#8e7fb0] focus:ring-2 focus:ring-[#4ade80]'
    : 'bg-[#eefaf2] text-[#14532d] placeholder-[#527d63] focus:ring-2 focus:ring-[#7e22ce]';

  // =========================================================================
  // LOGGED-IN PROFILE VIEW (No Login/Signup buttons — Only Logout + 2 Tabs: Friends & Friend Streaks)
  // =========================================================================
  if (currentUsername) {
    const friendsList = friendsSummary?.friends || [];
    const incomingRequests = friendsSummary?.incomingRequests || [];
    const outgoingRequests = friendsSummary?.outgoingRequests || [];
    const trimmedSearch = searchQuery.trim().toLowerCase();
    const filteredFriends = trimmedSearch
      ? friendsList.filter((f) => f.username.toLowerCase().includes(trimmedSearch))
      : friendsList;
    const resolvedAvatar = sanitizeVeggieAvatar(currentAvatar, currentUsername);

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="پروفایل و دوستان کلمباز"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-[2px] animate-fade-in"
      >
        <div
          dir="rtl"
          onClick={(e) => e.stopPropagation()}
          className={`relative w-full max-w-md rounded-2xl p-5 sm:p-6 shadow-2xl overflow-y-auto max-h-[92vh] ${
            darkMode
              ? 'bg-[#211836] text-[#f5f3ff] shadow-black/50'
              : 'bg-white text-[#14532d] shadow-emerald-950/15'
          }`}
        >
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

          {/* Profile Header + Veggie Avatar + Log Out Button */}
          <div className="flex items-center justify-between gap-3 pl-10 mb-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                data-testid="open-avatar-editor-btn"
                onClick={() => setIsEditingAvatar((prev) => !prev)}
                aria-label="شخصی‌سازی آواتار سبزیجات"
                title="تغییر آواتار سبزیجات"
                className="relative group shrink-0 focus:outline-hidden active:scale-95 transition-transform"
              >
                <VeggieAvatar
                  config={resolvedAvatar}
                  username={currentUsername}
                  size={52}
                  roundedClass="rounded-2xl shadow-md"
                  className={
                    darkMode
                      ? 'ring-2 ring-[#4ade80]/55 group-hover:ring-[#4ade80]'
                      : 'ring-2 ring-[#7e22ce]/45 group-hover:ring-[#7e22ce]'
                  }
                />
                <span
                  className={`absolute -bottom-1 -left-1 w-5 h-5 rounded-full flex items-center justify-center shadow-sm border-2 ${
                    darkMode
                      ? 'bg-[#16a34a] border-[#211836] text-white'
                      : 'bg-[#7e22ce] border-white text-white'
                  }`}
                >
                  <Pencil className="w-2.5 h-2.5" />
                </span>
              </button>

              <div className="min-w-0">
                <h2 className="text-lg font-black font-['Lalezar',sans-serif] truncate">
                  {currentUsername}
                </h2>
                <div
                  className={`text-[11px] font-bold flex items-center gap-1.5 ${
                    darkMode ? 'text-[#c4b5fd]' : 'text-[#166534]'
                  }`}
                >
                  <span className="tabular-nums">
                    {friendsList.length.toLocaleString('fa-IR')} دوست
                  </span>
                  <span aria-hidden="true" className="opacity-60">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsEditingAvatar((prev) => !prev)}
                    className={`underline underline-offset-2 font-extrabold whitespace-nowrap ${
                      darkMode ? 'text-[#86efac] hover:text-white' : 'text-[#7e22ce] hover:text-[#581c87]'
                    }`}
                  >
                    {isEditingAvatar ? 'بستن ویرایشگر' : 'تغییر آواتار'}
                  </button>
                </div>
              </div>
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                aria-label="خروج از حساب کاربری"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold transition-colors active:scale-95 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>خروج</span>
              </button>
            )}
          </div>

          {isEditingAvatar ? (
            <VeggieAvatarCustomizer
              initialAvatar={resolvedAvatar}
              username={currentUsername}
              darkMode={darkMode}
              onSave={(newAvatar) => {
                onSaveAvatar?.(newAvatar);
                setIsEditingAvatar(false);
              }}
              onCancel={() => setIsEditingAvatar(false)}
            />
          ) : (
            <>

          {/* 2 Separate Profile Tabs: Friends List | Friend Streaks */}
          <div
            role="tablist"
            aria-label="بخش‌های پروفایل"
            className={`flex rounded-xl p-1 gap-1 mb-4 ${
              darkMode ? 'bg-[#150f24]' : 'bg-[#e3f6ea]'
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={profileTab === 'friends'}
              onClick={() => setProfileTab('friends')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                profileTab === 'friends'
                  ? darkMode
                    ? 'bg-[#15803d] text-white shadow-xs'
                    : 'bg-[#7e22ce] text-white shadow-xs'
                  : darkMode
                  ? 'text-[#c4b5fd] hover:text-white hover:bg-[#2a1f44]'
                  : 'text-[#166534] hover:bg-[#ccefd9]'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">
                دوستان
                {incomingRequests.length > 0
                  ? ` (${incomingRequests.length.toLocaleString('fa-IR')})`
                  : ''}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={profileTab === 'streaks'}
              onClick={() => setProfileTab('streaks')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                profileTab === 'streaks'
                  ? darkMode
                    ? 'bg-[#7e22ce] text-white shadow-xs'
                    : 'bg-[#15803d] text-white shadow-xs'
                  : darkMode
                  ? 'text-[#c4b5fd] hover:text-white hover:bg-[#2a1f44]'
                  : 'text-[#166534] hover:bg-[#ccefd9]'
              }`}
            >
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>استریک دوستان</span>
            </button>
          </div>

          {/* TAB 1: FRIENDS LIST & SEARCH BY NAME */}
          {profileTab === 'friends' && (
            <div className="space-y-4">
              {/* Search Friends by Name */}
              <div>
                <label htmlFor="friend-search-input" className="sr-only">
                  جستجوی نام دوست در کلمباز
                </label>
                <div className="relative">
                  <input
                    id="friend-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="جستجوی دوست با نام کاربری…"
                    maxLength={30}
                    className={`w-full pl-9 pr-9 py-2.5 rounded-xl text-xs font-bold focus:outline-hidden text-right transition-shadow ${inputClass}`}
                  />
                  <Search
                    className={`w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                      darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                    }`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="پاک کردن جستجو"
                      className={`absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg transition-colors ${
                        darkMode
                          ? 'text-[#c4b5fd] hover:text-white hover:bg-white/10'
                          : 'text-[#166534] hover:bg-black/5'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Search Results */}
              {searchQuery.trim().length > 0 && (
                <div className="space-y-2">
                  <div
                    className={`text-[11px] font-extrabold ${
                      darkMode ? 'text-[#c4b5fd]' : 'text-[#166534]'
                    }`}
                  >
                    نتایج جستجو
                  </div>

                  {isSearching ? (
                    <div className="py-3 flex items-center justify-center gap-2 text-xs font-bold opacity-80">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال جستجو…</span>
                    </div>
                  ) : searchError ? (
                    <div className="p-2.5 rounded-xl bg-rose-600/20 text-rose-300 text-xs font-bold">
                      {searchError}
                    </div>
                  ) : searchResults.length === 0 ? (
                    <div
                      className={`p-3 rounded-xl text-center text-xs font-semibold ${
                        darkMode ? 'bg-[#171126] text-[#bdb0dc]' : 'bg-[#eefaf2] text-[#356348]'
                      }`}
                    >
                      کاربری با نام «{searchQuery.trim()}» پیدا نشد.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {searchResults.map((user) => {
                        const isBusy = busyUser === user.username;
                        return (
                          <div
                            key={user.username}
                            data-testid={`friend-search-result-${user.username}`}
                            className={`p-2.5 rounded-xl flex items-center justify-between gap-2 ${
                              darkMode
                                ? 'bg-[#171126] border border-white/6'
                                : 'bg-[#eefaf2] border border-emerald-950/8'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <VeggieAvatar
                                config={user.avatar}
                                username={user.username}
                                size={36}
                                roundedClass="rounded-xl"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold truncate">
                                  {user.username}
                                </div>
                                <div
                                  className={`text-[10px] font-bold tabular-nums ${
                                    darkMode ? 'text-[#a89cc8]' : 'text-[#4b6b57]'
                                  }`}
                                >
                                  استریک شخصی: {user.currentStreak.toLocaleString('fa-IR')} روز
                                </div>
                              </div>
                            </div>

                            {user.relation === 'friends' ? (
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-extrabold whitespace-nowrap ${
                                  darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>دوست شما</span>
                              </span>
                            ) : user.relation === 'outgoing' ? (
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap ${
                                  darkMode ? 'text-[#fcd34d]' : 'text-[#b45309]'
                                }`}
                              >
                                <Clock className="w-3.5 h-3.5" />
                                <span>در انتظار تایید</span>
                              </span>
                            ) : user.relation === 'incoming' ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRespondRequest(user.username, 'accept')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-[11px] font-extrabold transition-colors whitespace-nowrap disabled:opacity-60"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Check className="w-3 h-3" />
                                )}
                                <span>پذیرفتن</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSendFriendRequest(user.username)}
                                aria-label={`افزودن ${user.username} به دوستان`}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-white text-[11px] font-extrabold transition-colors whitespace-nowrap disabled:opacity-60 ${
                                  darkMode
                                    ? 'bg-[#16a34a] hover:bg-[#15803d]'
                                    : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
                                }`}
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <UserPlus className="w-3 h-3" />
                                )}
                                <span>افزودن</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Incoming Friend Requests */}
              {incomingRequests.length > 0 && (
                <div className="space-y-2">
                  <div
                    className={`text-[11px] font-extrabold ${
                      darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                    }`}
                  >
                    درخواست‌های دوستی ({incomingRequests.length.toLocaleString('fa-IR')})
                  </div>
                  <div className="space-y-1.5">
                    {incomingRequests.map((req) => {
                      const isBusy = busyUser === req.username;
                      return (
                        <div
                          key={req.username}
                          data-testid={`incoming-request-${req.username}`}
                          className={`p-2.5 rounded-xl flex items-center justify-between gap-2 ${
                            darkMode
                              ? 'bg-[#163f2a]/60 border border-[#4ade80]/20'
                              : 'bg-[#dcfce7] border border-emerald-700/15'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <VeggieAvatar
                              config={req.avatar}
                              username={req.username}
                              size={36}
                              roundedClass="rounded-xl"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold truncate">{req.username}</div>
                              <div
                                className={`text-[10px] font-bold tabular-nums ${
                                  darkMode ? 'text-[#bbf7d0]' : 'text-[#166534]'
                                }`}
                              >
                                استریک شخصی: {req.currentStreak.toLocaleString('fa-IR')} روز
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRespondRequest(req.username, 'accept')}
                              className="px-2.5 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-[11px] font-extrabold transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              پذیرفتن
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRespondRequest(req.username, 'decline')}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap disabled:opacity-60 ${
                                darkMode
                                  ? 'bg-[#2e224b] hover:bg-[#3c2d62] text-[#e9d5ff]'
                                  : 'bg-white hover:bg-rose-50 text-rose-700'
                              }`}
                            >
                              رد
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Accepted Friends List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-extrabold ${
                      darkMode ? 'text-[#c4b5fd]' : 'text-[#166534]'
                    }`}
                  >
                    لیست دوستان شما ({friendsList.length.toLocaleString('fa-IR')})
                  </span>
                  {friendsList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setProfileTab('streaks')}
                      className={`text-[11px] font-extrabold hover:underline ${
                        darkMode ? 'text-[#86efac]' : 'text-[#7e22ce]'
                      }`}
                    >
                      مشاهده استریک‌ها ←
                    </button>
                  )}
                </div>

                {friendsLoading && friendsList.length === 0 ? (
                  <div className="py-5 flex items-center justify-center gap-2 text-xs font-bold opacity-80">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال دریافت لیست دوستان…</span>
                  </div>
                ) : filteredFriends.length === 0 ? (
                  <div
                    className={`p-4 rounded-xl text-center text-xs font-semibold ${
                      darkMode ? 'bg-[#171126] text-[#bdb0dc]' : 'bg-[#eefaf2] text-[#356348]'
                    }`}
                  >
                    {trimmedSearch
                      ? 'دوستی با این نام در لیست شما پیدا نشد.'
                      : 'هنوز دوستی در لیست شما نیست. نام کاربری دوستتان را بالا جستجو کنید!'}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {filteredFriends.map((friend) => {
                      const isBusy = busyUser === friend.username;
                      return (
                        <div
                          key={friend.username}
                          data-testid={`friend-list-item-${friend.username}`}
                          className={`p-2.5 rounded-xl flex items-center justify-between gap-2.5 ${
                            darkMode
                              ? 'bg-[#171126] border border-white/6'
                              : 'bg-[#eefaf2] border border-emerald-950/8'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <VeggieAvatar
                              config={friend.avatar}
                              username={friend.username}
                              size={36}
                              roundedClass="rounded-xl"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold truncate">
                                {friend.username}
                              </div>
                              <div
                                className={`text-[10px] font-bold tabular-nums ${
                                  darkMode ? 'text-[#a89cc8]' : 'text-[#4b6b57]'
                                }`}
                              >
                                استریک مشترک: {friend.currentStreak.toLocaleString('fa-IR')} روز ·{' '}
                                {friend.friendSolvedToday ? 'امروز حل کرد' : 'امروز بازی نکرده'}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRemoveFriend(friend.username)}
                            aria-label={`حذف ${friend.username} از دوستان`}
                            title="حذف از دوستان"
                            className={`p-2 rounded-lg transition-colors disabled:opacity-50 shrink-0 ${
                              darkMode
                                ? 'text-[#a89cc8] hover:text-rose-400 hover:bg-rose-500/15'
                                : 'text-[#527d63] hover:text-rose-700 hover:bg-rose-100'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <UserMinus className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Outgoing Pending Requests */}
              {outgoingRequests.length > 0 && (
                <div className="space-y-1.5">
                  <div
                    className={`text-[11px] font-extrabold ${
                      darkMode ? 'text-[#a89cc8]' : 'text-[#4b6b57]'
                    }`}
                  >
                    درخواست‌های ارسالی در انتظار ({outgoingRequests.length.toLocaleString('fa-IR')})
                  </div>
                  {outgoingRequests.map((req) => (
                    <div
                      key={req.username}
                      className={`px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs ${
                        darkMode ? 'bg-[#171126]/70' : 'bg-[#f5f3ff]'
                      }`}
                    >
                      <span className="font-bold truncate">{req.username}</span>
                      <button
                        type="button"
                        disabled={busyUser === req.username}
                        onClick={() => handleRemoveFriend(req.username)}
                        className="text-[11px] font-bold text-rose-400 hover:text-rose-300 whitespace-nowrap"
                      >
                        لغو درخواست
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Invite New Friends via Referral Link */}
              <div className="pt-1">
                <ReferralCard
                  username={currentUsername}
                  referralsCount={referralsCount}
                  referralPointsEarned={referralPointsEarned}
                  darkMode={darkMode}
                  onNotify={onNotify}
                  compact
                />
              </div>
            </div>
          )}

          {/* TAB 2: MULTIPLE FRIEND STREAKS + NUDGE / NUDGE ALL */}
          {profileTab === 'streaks' && (
            <FriendStreaksList
              friends={friendsList}
              loading={friendsLoading}
              darkMode={darkMode}
              nudgingTarget={nudgingTarget}
              onNudgeFriend={(target) => onNudgeFriend?.(target)}
              onNudgeAll={() => onNudgeAll?.()}
              onOpenAddFriends={() => setProfileTab('friends')}
            />
          )}
            </>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // GUEST AUTH VIEW (Login / Sign Up)
  // =========================================================================
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ورود و ثبت‌نام حساب کلمباز"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[2px] animate-fade-in"
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-sm rounded-2xl p-5 sm:p-6 shadow-2xl overflow-y-auto max-h-[92vh] ${
          darkMode
            ? 'bg-[#211836] text-[#f5f3ff] shadow-black/50'
            : 'bg-white text-[#14532d] shadow-emerald-950/15'
        }`}
      >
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

        {/* Header */}
        <div className="text-center mb-4">
          <div
            className={`w-13 h-13 mx-auto mb-2 rounded-2xl flex items-center justify-center text-3xl ${
              darkMode ? 'bg-[#16422b]' : 'bg-[#f3e8ff]'
            }`}
          >
            {isFirstWinPrompt ? '🎉' : isHintPrompt ? '💡' : '🥦'}
          </div>
          <h2 className="text-xl font-black font-['Lalezar',sans-serif]">
            {isFirstWinPrompt
              ? 'آفرین! اولین معما را حل کردید!'
              : isHintPrompt
              ? 'راهنما ویژه کاربران عضو است'
              : 'حساب کاربری کلمباز'}
          </h2>
          <p
            className={`text-xs font-semibold mt-1 leading-relaxed ${
              darkMode ? 'text-[#d8c7f0]' : 'text-[#166534]'
            }`}
          >
            {isFirstWinPrompt
              ? 'حساب بسازید یا وارد حساب قبلی شوید تا امتیاز و استریک شما ذخیره بماند:'
              : isHintPrompt
              ? 'برای استفاده از راهنمای حرف سبز با بذرهایتان، وارد حساب کاربری شوید یا یک حساب رایگان بسازید.'
              : 'ورود با نام و رمز عبور برای ذخیره استریک، دوستان و استریک مشترک'}
          </p>
        </div>

        {/* Post-first-win benefits list */}
        {isFirstWinPrompt && (
          <div
            className={`mb-4 p-3 rounded-xl space-y-1.5 text-[11px] font-bold ${
              darkMode
                ? 'bg-[#171126] text-[#e9d5ff]'
                : 'bg-[#eefaf2] text-[#14532d]'
            }`}
          >
            <div className="flex items-center gap-2">
              <Flame className={`w-3.5 h-3.5 shrink-0 ${darkMode ? 'text-[#4ade80]' : 'text-[#6b21a8]'}`} />
              <span>حفظ استریک روزانه و استریک مشترک با دوستان</span>
            </div>
            <div className="flex items-center gap-2">
              <Share2 className={`w-3.5 h-3.5 shrink-0 ${darkMode ? 'text-[#4ade80]' : 'text-[#6b21a8]'}`} />
              <span>اشتراک‌گذاری نتیجه با دوستان و تلنگر روزانه</span>
            </div>
            <div className="flex items-center gap-2">
              <Sparkles className={`w-3.5 h-3.5 shrink-0 ${darkMode ? 'text-[#4ade80]' : 'text-[#6b21a8]'}`} />
              <span>استفاده از بذرها برای راهنمای حرف سبز و ذخیره پیشرفت</span>
            </div>
          </div>
        )}

        {/* Referral invite banner for guests arriving via ?ref= */}
        {pendingReferrer && (
          <div
            className={`mb-4 p-3 rounded-xl flex items-start gap-2 text-[11px] font-bold leading-relaxed ${
              darkMode
                ? 'bg-[#16422b] text-[#dcfce7]'
                : 'bg-[#dcfce7] text-[#14532d]'
            }`}
          >
            <Gift className="w-4 h-4 shrink-0 mt-0.5 text-[#4ade80]" />
            <span>
              دعوت‌شده توسط <strong>«{pendingReferrer}»</strong> — با ساخت حساب جدید،{' '}
              {REFERRAL_REWARD_POINTS.toLocaleString('fa-IR')} بذر راهنما به ایشان هدیه داده می‌شود!
            </span>
          </div>
        )}

        {/* Tabs: Sign Up / Login */}
        <div
          className={`flex rounded-xl p-1 gap-1 mb-4 ${
            darkMode ? 'bg-[#150f24]' : 'bg-[#e3f6ea]'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setAuthTab('signup');
              setErrorMessage('');
            }}
            className={`flex-1 py-2 rounded-lg text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5 ${
              authTab === 'signup'
                ? darkMode
                  ? 'bg-[#15803d] text-white shadow-xs'
                  : 'bg-[#7e22ce] text-white shadow-xs'
                : darkMode
                ? 'text-[#c4b5fd] hover:text-white hover:bg-[#2a1f44]'
                : 'text-[#166534] hover:bg-[#ccefd9]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>ساخت حساب جدید</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab('login');
              setErrorMessage('');
            }}
            className={`flex-1 py-2 rounded-lg text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5 ${
              authTab === 'login'
                ? darkMode
                  ? 'bg-[#7e22ce] text-white shadow-xs'
                  : 'bg-[#15803d] text-white shadow-xs'
                : darkMode
                ? 'text-[#c4b5fd] hover:text-white hover:bg-[#2a1f44]'
                : 'text-[#166534] hover:bg-[#ccefd9]'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>ورود به حساب</span>
          </button>
        </div>

        {/* Error message */}
        {errorMessage && (
          <div className="mb-3 p-2.5 rounded-xl bg-rose-600 text-white flex items-center gap-2 text-xs font-bold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={authTab === 'login' ? handleLogin : handleSignup} className="space-y-3">
          {/* Username */}
          <div>
            <label
              htmlFor="auth-username"
              className={`block text-xs font-extrabold mb-1 ${
                darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
              }`}
            >
              نام / نام کاربری:
            </label>
            <div className="relative">
              <input
                id="auth-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="مثلاً: سهراب"
                maxLength={30}
                required
                className={`w-full pl-3 pr-9 py-2.5 rounded-xl text-xs font-bold focus:outline-hidden text-right transition-shadow ${inputClass}`}
              />
              <User
                className={`w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 ${
                  darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                }`}
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="auth-password"
              className={`block text-xs font-extrabold mb-1 ${
                darkMode ? 'text-[#d8b4fe]' : 'text-[#166534]'
              }`}
            >
              رمز عبور:
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="حداقل ۴ نویسه"
                required
                className={`w-full pl-3 pr-9 py-2.5 rounded-xl text-xs font-bold focus:outline-hidden text-right transition-shadow ${inputClass}`}
              />
              <Lock
                className={`w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 ${
                  darkMode ? 'text-[#d8b4fe]' : 'text-[#166534]'
                }`}
              />
            </div>
          </div>

          {/* Confirm Password (Sign up only) */}
          {authTab === 'signup' && (
            <div className="animate-fade-in">
              <label
                htmlFor="auth-confirm-password"
                className={`block text-xs font-extrabold mb-1 ${
                  darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                }`}
              >
                تکرار رمز عبور:
              </label>
              <div className="relative">
                <input
                  id="auth-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="تکرار رمز عبور"
                  required
                  className={`w-full pl-3 pr-9 py-2.5 rounded-xl text-xs font-bold focus:outline-hidden text-right transition-shadow ${inputClass}`}
                />
                <KeyRound
                  className={`w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 ${
                    darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                  }`}
                />
              </div>
            </div>
          )}

          {/* Submit Button */}
          <div className="pt-2 space-y-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full py-2.5 px-4 rounded-xl font-extrabold text-white active:scale-98 transition-colors flex items-center justify-center gap-2 text-xs sm:text-sm disabled:opacity-60 shadow-sm ${
                darkMode
                  ? 'bg-[#16a34a] hover:bg-[#15803d]'
                  : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>در حال ارتباط با سرور...</span>
                </>
              ) : authTab === 'login' ? (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>ورود به حساب</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {isFirstWinPrompt
                      ? 'ساخت حساب و ذخیره استریک'
                      : 'ایجاد حساب جدید'}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs transition-colors ${
                darkMode
                  ? 'bg-[#2e224b] text-[#d8c8ff] hover:text-white hover:bg-[#3c2d62]'
                  : 'bg-[#dff5e7] text-[#14532d] hover:bg-[#c5ecd4]'
              }`}
            >
              فعلاً نه، ادامه به عنوان مهمان
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
