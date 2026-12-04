/**
 * Deterministic shuffled-playlist daily word selector.
 *
 * Treats each word length's daily list as a shuffled playlist (Fisher-Yates permutation):
 * - Every word in the list appears ONCE before any word repeats.
 * - Once the full list finishes, the entire list is freshly reshuffled for the next cycle
 *   and played from first to last again.
 *
 * Pure TypeScript with zero external imports so both Vite (browser) and Node.js server
 * execute the exact same schedule.
 */

export type WordLength = 4 | 5 | 6;

export const GAME_LAUNCH_DATE_KEY = '2026-01-01'; // 11 Dey 1404 (game launch / cycle 0 day 0)
const PLAYLIST_EPOCH_UTC_MS = Date.UTC(2026, 0, 1); // 2026-01-01 UTC
const MS_PER_DAY = 86_400_000;
const MAX_CACHE_ENTRIES = 48;

const playlistCache = new Map<string, number[]>();

/**
 * Converts a YYYY-MM-DD calendar date string to an integer day offset from PLAYLIST_EPOCH_UTC_MS.
 * Falls back to a deterministic integer hash if dateStr is malformed.
 */
export function dateStringToDayIndex(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const utcMs = Date.UTC(year, month - 1, day);
      if (!Number.isNaN(utcMs)) {
        return Math.floor((utcMs - PLAYLIST_EPOCH_UTC_MS) / MS_PER_DAY);
      }
    }
  }

  // Deterministic fallback for non-ISO inputs
  let hash = 2166136261;
  const fallback = String(dateStr || '');
  for (let i = 0; i < fallback.length; i++) {
    hash ^= fallback.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Produces a well-mixed 32-bit unsigned seed from an arbitrary string
 * using FNV-1a followed by a Murmur3-style avalanche finalizer.
 */
function hashSeed32(seedStr: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  // Murmur3 32-bit finalizer for strong avalanche across adjacent cycle indices
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG returning uniform 32-bit unsigned integers.
 */
function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0);
  };
}

/**
 * Generates the Fisher-Yates permutation of [0 .. listLength - 1] for a given cycle.
 */
function buildRawCyclePermutation(
  prefix: 'four' | 'five' | 'six',
  cycleIndex: number,
  listLength: number
): number[] {
  const order = new Array<number>(listLength);
  for (let i = 0; i < listLength; i++) {
    order[i] = i;
  }

  const nextUint32 = createMulberry32(
    hashSeed32(`kalambaz_playlist_v1:${prefix}:cycle:${cycleIndex}:len:${listLength}`)
  );

  for (let i = listLength - 1; i > 0; i--) {
    const j = nextUint32() % (i + 1);
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }

  return order;
}

/**
 * Builds the pure Fisher-Yates shuffled playlist permutation for a cycle.
 * Every index [0 .. listLength - 1] appears once; once finished, the next cycle
 * generates a fresh randomized permutation of the entire list.
 */
export function buildDailyPlaylistOrder(
  length: WordLength,
  cycleIndex: number,
  listLength: number
): number[] {
  if (listLength <= 0) return [];
  if (listLength === 1) return [0];

  const prefix = length === 4 ? 'four' : length === 5 ? 'five' : 'six';
  const cacheKey = `${prefix}:${cycleIndex}:${listLength}`;
  const cached = playlistCache.get(cacheKey);
  if (cached) return cached;

  const order = buildRawCyclePermutation(prefix, cycleIndex, listLength);

  if (playlistCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = playlistCache.keys().next().value;
    if (oldestKey !== undefined) {
      playlistCache.delete(oldestKey);
    }
  }
  playlistCache.set(cacheKey, order);
  return order;
}

/**
 * Resolves the 0-based index in the normalized daily word list for the given date and length.
 */
export function getDailyPlaylistIndex(
  dateStr: string,
  length: WordLength,
  listLength: number
): { index: number; cycleIndex: number; positionInCycle: number } {
  if (listLength <= 0) {
    return { index: 0, cycleIndex: 0, positionInCycle: 0 };
  }
  const dayIndex = dateStringToDayIndex(dateStr);
  const cycleIndex = Math.floor(dayIndex / listLength);
  const positionInCycle = ((dayIndex % listLength) + listLength) % listLength;
  const order = buildDailyPlaylistOrder(length, cycleIndex, listLength);
  return {
    index: order[positionInCycle] ?? 0,
    cycleIndex,
    positionInCycle,
  };
}
