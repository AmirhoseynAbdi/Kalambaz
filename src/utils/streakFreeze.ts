import type { PlayerStats } from '../types.ts';

export const MAX_STREAK_FREEZES = 3;
export const STREAK_FREEZE_REFILL_DAYS = 20;
export const STREAK_FREEZE_COST = 200;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Adds a signed integer number of days to a YYYY-MM-DD date string using UTC math (DST-safe).
 */
export function addDaysUtc(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Returns signed integer days from fromDateKey to toDateKey (positive when toDateKey > fromDateKey).
 */
export function getSignedDaysDiff(fromDateKey: string, toDateKey: string): number {
  if (!ISO_DATE_RE.test(fromDateKey) || !ISO_DATE_RE.test(toDateKey)) return 0;
  const fromMs = new Date(`${fromDateKey}T00:00:00Z`).getTime();
  const toMs = new Date(`${toDateKey}T00:00:00Z`).getTime();
  return Math.round((toMs - fromMs) / (1000 * 60 * 60 * 24));
}

/**
 * Sanitizes streak freeze fields on PlayerStats without mutating the input object.
 * Existing accounts that predate streak freezes start cleanly with MAX_STREAK_FREEZES (3).
 */
export function normalizeStreakFreezeState(stats: PlayerStats): PlayerStats {
  const rawFreezes = stats.streakFreezes;
  const streakFreezes =
    typeof rawFreezes === 'number' && Number.isFinite(rawFreezes)
      ? Math.max(0, Math.min(MAX_STREAK_FREEZES, Math.floor(rawFreezes)))
      : MAX_STREAK_FREEZES;

  const frozenDates = Array.isArray(stats.frozenDates)
    ? Array.from(new Set(stats.frozenDates.filter((d) => typeof d === 'string' && ISO_DATE_RE.test(d)))).sort()
    : [];

  const validAnchor =
    streakFreezes < MAX_STREAK_FREEZES &&
    typeof stats.streakFreezeRefillAnchor === 'string' &&
    ISO_DATE_RE.test(stats.streakFreezeRefillAnchor)
      ? stats.streakFreezeRefillAnchor
      : undefined;

  return {
    ...stats,
    streakFreezes,
    frozenDates,
    streakFreezeRefillAnchor: validAnchor,
  };
}

/**
 * Applies automatic +1 streak freeze refills for every 20 elapsed days whenever
 * the player holds fewer than MAX_STREAK_FREEZES (3).
 */
export function applyStreakFreezeRefills(
  stats: PlayerStats,
  todayDateKey: string
): { stats: PlayerStats; refilledCount: number } {
  const normalized = normalizeStreakFreezeState(stats);
  const currentFreezes = normalized.streakFreezes ?? MAX_STREAK_FREEZES;

  if (currentFreezes >= MAX_STREAK_FREEZES || !ISO_DATE_RE.test(todayDateKey)) {
    return {
      stats: {
        ...normalized,
        streakFreezeRefillAnchor: undefined,
      },
      refilledCount: 0,
    };
  }

  const anchor = normalized.streakFreezeRefillAnchor;
  if (!anchor || getSignedDaysDiff(anchor, todayDateKey) < 0) {
    return {
      stats: {
        ...normalized,
        streakFreezeRefillAnchor: todayDateKey,
      },
      refilledCount: 0,
    };
  }

  const elapsedDays = getSignedDaysDiff(anchor, todayDateKey);
  if (elapsedDays < STREAK_FREEZE_REFILL_DAYS) {
    return { stats: normalized, refilledCount: 0 };
  }

  const earnedIntervals = Math.floor(elapsedDays / STREAK_FREEZE_REFILL_DAYS);
  const missingSlots = MAX_STREAK_FREEZES - currentFreezes;
  const refilledCount = Math.min(missingSlots, earnedIntervals);
  const nextFreezes = currentFreezes + refilledCount;
  const nextAnchor =
    nextFreezes >= MAX_STREAK_FREEZES
      ? undefined
      : addDaysUtc(anchor, refilledCount * STREAK_FREEZE_REFILL_DAYS);

  return {
    stats: {
      ...normalized,
      streakFreezes: nextFreezes,
      streakFreezeRefillAnchor: nextAnchor,
    },
    refilledCount,
  };
}

/**
 * Returns the number of days remaining until the next free automatic streak freeze refill,
 * or null if the player is already at full capacity (3/3).
 */
export function getDaysUntilNextFreezeRefill(
  stats: PlayerStats,
  todayDateKey: string
): number | null {
  const { stats: refilled } = applyStreakFreezeRefills(stats, todayDateKey);
  const count = refilled.streakFreezes ?? MAX_STREAK_FREEZES;
  if (count >= MAX_STREAK_FREEZES) return null;

  const anchor = refilled.streakFreezeRefillAnchor;
  if (!anchor || !ISO_DATE_RE.test(todayDateKey)) {
    return STREAK_FREEZE_REFILL_DAYS;
  }

  const elapsed = Math.max(0, getSignedDaysDiff(anchor, todayDateKey));
  const remaining = STREAK_FREEZE_REFILL_DAYS - (elapsed % STREAK_FREEZE_REFILL_DAYS);
  return Math.max(1, Math.min(STREAK_FREEZE_REFILL_DAYS, remaining));
}

export interface ReconcileStreakResult {
  stats: PlayerStats;
  refilledCount: number;
  freezesConsumed: number;
  newlyFrozenDates: string[];
  streakBroken: boolean;
}

/**
 * Reconciles automatic 20-day freeze refills AND protects an active streak across
 * missed days between lastPlayedDate and todayDateKey using available freezes.
 *
 * - Idempotent: dates already recorded in frozenDates are never charged twice.
 * - All-or-nothing gap protection: if missed unbridged days exceed available freezes,
 *   no freezes are wasted and currentStreak resets to 0.
 */
export function reconcileStreakWithFreezes(
  stats: PlayerStats,
  todayDateKey: string
): ReconcileStreakResult {
  const { stats: working, refilledCount } = applyStreakFreezeRefills(stats, todayDateKey);

  if (
    !ISO_DATE_RE.test(todayDateKey) ||
    !ISO_DATE_RE.test(working.lastPlayedDate || '') ||
    working.currentStreak <= 0
  ) {
    return {
      stats: working,
      refilledCount,
      freezesConsumed: 0,
      newlyFrozenDates: [],
      streakBroken: false,
    };
  }

  const diff = getSignedDaysDiff(working.lastPlayedDate, todayDateKey);
  if (diff <= 1) {
    return {
      stats: working,
      refilledCount,
      freezesConsumed: 0,
      newlyFrozenDates: [],
      streakBroken: false,
    };
  }

  const existingFrozenSet = new Set(working.frozenDates || []);
  const unbridgedMissedDates: string[] = [];
  for (let offset = 1; offset < diff; offset++) {
    const gapDate = addDaysUtc(working.lastPlayedDate, offset);
    if (!existingFrozenSet.has(gapDate)) {
      unbridgedMissedDates.push(gapDate);
    }
  }

  if (unbridgedMissedDates.length === 0) {
    return {
      stats: working,
      refilledCount,
      freezesConsumed: 0,
      newlyFrozenDates: [],
      streakBroken: false,
    };
  }

  const availableFreezes = working.streakFreezes ?? MAX_STREAK_FREEZES;
  if (availableFreezes >= unbridgedMissedDates.length) {
    const nextFreezes = availableFreezes - unbridgedMissedDates.length;
    const nextFrozenDates = Array.from(
      new Set([...(working.frozenDates || []), ...unbridgedMissedDates])
    ).sort();
    // Preserve existing refill progress if player was already below 3, otherwise start 20-day timer today
    const nextAnchor =
      nextFreezes >= MAX_STREAK_FREEZES
        ? undefined
        : working.streakFreezeRefillAnchor || todayDateKey;

    return {
      stats: {
        ...working,
        streakFreezes: nextFreezes,
        streakFreezeRefillAnchor: nextAnchor,
        frozenDates: nextFrozenDates,
      },
      refilledCount,
      freezesConsumed: unbridgedMissedDates.length,
      newlyFrozenDates: unbridgedMissedDates,
      streakBroken: false,
    };
  }

  // Not enough freezes to cover the gap: reset active streak without wasting remaining freezes
  return {
    stats: {
      ...working,
      currentStreak: 0,
    },
    refilledCount,
    freezesConsumed: 0,
    newlyFrozenDates: [],
    streakBroken: true,
  };
}

/**
 * Checks whether every day strictly between fromDateKey and toDateKey is bridged by frozenDates.
 */
export function isGapFullyBridgedByFreezes(
  fromDateKey: string,
  toDateKey: string,
  frozenDates?: string[]
): boolean {
  if (!ISO_DATE_RE.test(fromDateKey) || !ISO_DATE_RE.test(toDateKey)) return false;
  const diff = getSignedDaysDiff(fromDateKey, toDateKey);
  if (diff <= 1) return diff === 1;
  if (!Array.isArray(frozenDates) || frozenDates.length === 0) return false;
  const frozenSet = new Set(frozenDates);
  for (let offset = 1; offset < diff; offset++) {
    if (!frozenSet.has(addDaysUtc(fromDateKey, offset))) {
      return false;
    }
  }
  return true;
}

/**
 * Purchases 1 streak freeze for STREAK_FREEZE_COST (200) seeds whenever count < MAX_STREAK_FREEZES (3).
 */
export function purchaseStreakFreeze(
  stats: PlayerStats,
  todayDateKey: string
): { ok: boolean; error?: string; stats: PlayerStats } {
  const { stats: reconciled } = applyStreakFreezeRefills(stats, todayDateKey);
  const currentFreezes = reconciled.streakFreezes ?? MAX_STREAK_FREEZES;
  const currentPoints = Math.max(0, Number(reconciled.points) || 0);

  if (currentFreezes >= MAX_STREAK_FREEZES) {
    return {
      ok: false,
      error: `ظرفیت فریز استریک شما تکمیل است (${MAX_STREAK_FREEZES.toLocaleString('fa-IR')} از ${MAX_STREAK_FREEZES.toLocaleString('fa-IR')}).`,
      stats: reconciled,
    };
  }

  if (currentPoints < STREAK_FREEZE_COST) {
    return {
      ok: false,
      error: `بذر کافی ندارید! برای خرید هر فریز استریک به ${STREAK_FREEZE_COST.toLocaleString('fa-IR')} بذر نیاز دارید.`,
      stats: reconciled,
    };
  }

  const nextFreezes = currentFreezes + 1;
  const nextAnchor =
    nextFreezes >= MAX_STREAK_FREEZES
      ? undefined
      : reconciled.streakFreezeRefillAnchor || (ISO_DATE_RE.test(todayDateKey) ? todayDateKey : undefined);

  return {
    ok: true,
    stats: {
      ...reconciled,
      points: currentPoints - STREAK_FREEZE_COST,
      streakFreezes: nextFreezes,
      streakFreezeRefillAnchor: nextAnchor,
    },
  };
}
