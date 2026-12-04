import React from 'react';
import { BellRing, Check, Flame, Loader2, UserPlus, Users } from 'lucide-react';
import { FriendStreakEntry } from '../types';
import { getNudgeableFriends } from '../utils/friendStreaks';

interface FriendStreaksListProps {
  friends: FriendStreakEntry[];
  loading?: boolean;
  darkMode?: boolean;
  compact?: boolean;
  nudgingTarget?: string | null;
  onNudgeFriend: (username: string) => void;
  onNudgeAll: () => void;
  onOpenAddFriends?: () => void;
}

export const FriendStreaksList: React.FC<FriendStreaksListProps> = ({
  friends,
  loading = false,
  darkMode = true,
  compact = false,
  nudgingTarget = null,
  onNudgeFriend,
  onNudgeAll,
  onOpenAddFriends,
}) => {
  const nudgeable = getNudgeableFriends(friends);
  const isNudgingAll = nudgingTarget === 'ALL';

  const getStatusMeta = (friend: FriendStreakEntry) => {
    switch (friend.status) {
      case 'extended_today':
        return {
          text: 'هر دو امروز حل کردید ✓',
          colorClass: darkMode ? 'text-[#86efac]' : 'text-[#15803d]',
        };
      case 'waiting_friend':
        return {
          text: friend.atRisk
            ? `شما حل کردید · استریک در خطر، منتظر ${friend.username}`
            : `شما حل کردید · منتظر ${friend.username}`,
          colorClass: darkMode ? 'text-[#fcd34d]' : 'text-[#b45309]',
        };
      case 'waiting_me':
        return {
          text: `${friend.username} حل کرد · نوبت شماست`,
          colorClass: darkMode ? 'text-[#c4b5fd]' : 'text-[#6b21a8]',
        };
      default:
        return {
          text: 'امروز هنوز هیچ‌کدام حل نکرده‌اید',
          colorClass: darkMode ? 'text-[#a89cc8]' : 'text-[#4b6b57]',
        };
    }
  };

  if (loading && friends.length === 0) {
    return (
      <div
        className={`py-6 flex items-center justify-center gap-2 text-xs font-bold ${
          darkMode ? 'text-[#c4b5fd]' : 'text-[#166534]'
        }`}
      >
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>در حال دریافت استریک دوستان…</span>
      </div>
    );
  }

  if (friends.length === 0) {
    return (
      <div
        className={`p-4 rounded-xl text-center space-y-2.5 ${
          darkMode ? 'bg-[#171126] text-[#e9d5ff]' : 'bg-[#eefaf2] text-[#14532d]'
        }`}
      >
        <div
          className={`w-10 h-10 mx-auto rounded-xl flex items-center justify-center ${
            darkMode ? 'bg-[#2a1f45] text-[#86efac]' : 'bg-[#dcfce7] text-[#15803d]'
          }`}
        >
          <Users className="w-5 h-5" />
        </div>
        <div>
          <div className="text-xs font-extrabold">هنوز استریک مشترکی ندارید</div>
          <p
            className={`text-[11px] font-semibold mt-1 leading-relaxed ${
              darkMode ? 'text-[#bdb0dc]' : 'text-[#356348]'
            }`}
          >
            دوستانتان را با نام کاربری پیدا کنید تا هر روز با هم استریک مشترک بسازید و به هم تلنگر بزنید.
          </p>
        </div>
        {onOpenAddFriends && (
          <button
            type="button"
            onClick={onOpenAddFriends}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold text-white transition-colors active:scale-95 whitespace-nowrap ${
              darkMode
                ? 'bg-[#16a34a] hover:bg-[#15803d]'
                : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            <span>جستجو و افزودن دوست</span>
          </button>
        )}
      </div>
    );
  }

  const visibleFriends = compact ? friends.slice(0, 5) : friends;

  return (
    <div className="space-y-2.5">
      {/* Top Action Row: Summary + Nudge All Button */}
      <div className="flex items-center justify-between gap-2">
        <div
          className={`text-[11px] font-bold ${
            darkMode ? 'text-[#cfc3eb]' : 'text-[#166534]'
          }`}
        >
          <span className="tabular-nums">
            {friends.length.toLocaleString('fa-IR')} دوست
          </span>
          <span aria-hidden="true" className="mx-1.5 opacity-60">
            ·
          </span>
          <span className="tabular-nums">
            {friends.filter((f) => f.bothSolvedToday).length.toLocaleString('fa-IR')} تکمیل امروز
          </span>
        </div>

        {nudgeable.length > 0 && (
          <button
            type="button"
            onClick={onNudgeAll}
            disabled={Boolean(nudgingTarget)}
            aria-label="تلنگر به همه دوستان"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold text-white transition-colors active:scale-95 disabled:opacity-60 whitespace-nowrap shrink-0 ${
              darkMode
                ? 'bg-[#d97706] hover:bg-[#b45309]'
                : 'bg-[#d97706] hover:bg-[#b45309]'
            }`}
          >
            {isNudgingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <BellRing className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="tabular-nums">
              تلنگر به همه ({nudgeable.length.toLocaleString('fa-IR')})
            </span>
          </button>
        )}
      </div>

      {/* Friend Streak Rows */}
      <div className="space-y-2">
        {visibleFriends.map((friend) => {
          const statusMeta = getStatusMeta(friend);
          const isNudgingThis = isNudgingAll || nudgingTarget === friend.username;
          const initial = Array.from(friend.username.trim())[0] || '؟';

          return (
            <div
              key={friend.username}
              data-testid={`friend-streak-row-${friend.username}`}
              className={`p-3 rounded-xl flex items-center justify-between gap-2.5 transition-colors ${
                darkMode
                  ? 'bg-[#171126] border border-white/6'
                  : 'bg-[#eefaf2] border border-emerald-950/8'
              }`}
            >
              {/* Right side (RTL): Avatar + Name + Mutual Streak + Today Status */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                    friend.bothSolvedToday
                      ? darkMode
                        ? 'bg-[#164a2d] text-[#86efac]'
                        : 'bg-[#bbf7d0] text-[#14532d]'
                      : friend.atRisk
                      ? darkMode
                        ? 'bg-[#422a10] text-[#fcd34d]'
                        : 'bg-[#fef3c7] text-[#b45309]'
                      : darkMode
                      ? 'bg-[#2a1f45] text-[#d8b4fe]'
                      : 'bg-[#e9d5ff] text-[#6b21a8]'
                  }`}
                >
                  {initial}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs sm:text-sm font-extrabold truncate">
                      {friend.username}
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 text-xs font-black tabular-nums shrink-0 ${
                        friend.currentStreak > 0
                          ? friend.bothSolvedToday
                            ? darkMode
                              ? 'text-[#4ade80]'
                              : 'text-[#15803d]'
                            : darkMode
                            ? 'text-[#fbbf24]'
                            : 'text-[#d97706]'
                          : darkMode
                          ? 'text-[#9e8fc0]'
                          : 'text-[#64748b]'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>{friend.currentStreak.toLocaleString('fa-IR')}</span>
                    </span>
                    {!compact && friend.bestStreak > 0 && (
                      <span
                        className={`text-[10px] font-bold tabular-nums shrink-0 ${
                          darkMode ? 'text-[#9e8fc0]' : 'text-[#4b6b57]'
                        }`}
                      >
                        · رکورد {friend.bestStreak.toLocaleString('fa-IR')}
                      </span>
                    )}
                  </div>

                  <div className={`text-[11px] font-semibold mt-0.5 truncate ${statusMeta.colorClass}`}>
                    {statusMeta.text}
                  </div>
                </div>
              </div>

              {/* Left side (RTL): Nudge Button / Confirmed State */}
              <div className="shrink-0">
                {friend.friendSolvedToday ? (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-extrabold whitespace-nowrap ${
                      darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>حل کرد</span>
                  </span>
                ) : friend.nudgedToday ? (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                      darkMode
                        ? 'bg-[#261c3d] text-[#a7f3d0]'
                        : 'bg-[#dcfce7] text-[#15803d]'
                    }`}
                  >
                    <Check className="w-3 h-3 shrink-0" />
                    <span>تلنگر ارسال شد</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNudgeFriend(friend.username)}
                    disabled={Boolean(nudgingTarget)}
                    aria-label={`ارسال تلنگر به ${friend.username}`}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold text-white transition-colors active:scale-95 disabled:opacity-60 whitespace-nowrap ${
                      darkMode
                        ? 'bg-[#7e22ce] hover:bg-[#6b21a8]'
                        : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
                    }`}
                  >
                    {isNudgingThis ? (
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    ) : (
                      <BellRing className="w-3 h-3 shrink-0" />
                    )}
                    <span>تلنگر</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {compact && friends.length > visibleFriends.length && onOpenAddFriends && (
        <button
          type="button"
          onClick={onOpenAddFriends}
          className={`w-full py-2 rounded-xl text-[11px] font-extrabold transition-colors ${
            darkMode
              ? 'bg-[#2a1f45] hover:bg-[#38295c] text-[#d8b4fe]'
              : 'bg-[#e3f6ea] hover:bg-[#d1f0dc] text-[#14532d]'
          }`}
        >
          مشاهده همه {friends.length.toLocaleString('fa-IR')} استریک دوستان
        </button>
      )}
    </div>
  );
};
