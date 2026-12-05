export interface WordEntry {
  id: string; // e.g., "four1", "five1", "six1"
  word: string; // The Persian word
}

export type TileStatus = 'correct' | 'present' | 'absent' | 'empty' | 'tbd';

export interface EvaluationResult {
  letter: string;
  status: 'correct' | 'present' | 'absent';
}

export type GameStatus = 'playing' | 'won' | 'lost';

export interface DailyGameState {
  wordLength: 4 | 5 | 6;
  targetWord: WordEntry;
  guesses: string[];
  evaluations: EvaluationResult[][];
  status: GameStatus;
  hardMode: boolean;
  dateKey: string;
  lastPlayedAt?: number;
  revealedHints?: number[];
  pointsEarned?: number;
}

export interface PlayerStats {
  gamesPlayed: number;
  gamesWon: number;
  currentStreak: number;
  maxStreak: number;
  lastPlayedDate: string; // YYYY-MM-DD
  guessDistribution: { [guesses: number]: number }; // 1..6 -> count
  points: number;
  starterBonusGranted?: boolean;
  referralsCount?: number;
  referralPointsEarned?: number;
  completedDates?: { [dateKey: string]: (4 | 5 | 6)[] }; // YYYY-MM-DD -> live-day solved word lengths (counts toward streaks)
  archiveCompletedDates?: { [dateKey: string]: (4 | 5 | 6)[] }; // YYYY-MM-DD -> archive solved word lengths (never affects streaks)
}

export interface UserAccount {
  username: string;
  password?: string;
  stats: PlayerStats;
  gameStates: { [len: number]: DailyGameState };
  createdAt: string;
}

export interface AppSettings {
  darkMode: boolean;
  hardMode: boolean;
  soundEnabled: boolean;
  highContrast: boolean;
  showAds: boolean;
}

export type FriendshipRelation = 'none' | 'friends' | 'incoming' | 'outgoing';

export interface FriendSearchResult {
  username: string;
  currentStreak: number;
  relation: FriendshipRelation;
}

export interface FriendRequestItem {
  username: string;
  currentStreak: number;
  createdAt: string;
}

export type FriendStreakStatus =
  | 'extended_today'
  | 'waiting_friend'
  | 'waiting_me'
  | 'waiting_both';

export interface FriendStreakEntry {
  username: string;
  friendPersonalStreak: number;
  currentStreak: number;
  bestStreak: number;
  meSolvedToday: boolean;
  friendSolvedToday: boolean;
  bothSolvedToday: boolean;
  atRisk: boolean;
  status: FriendStreakStatus;
  nudgedToday: boolean;
  canNudge: boolean;
  sinceDate: string;
}

export interface IncomingNudgeItem {
  id: number;
  fromUsername: string;
  message: string;
  dateKey: string;
  createdAt: string;
}

export interface FriendsSummaryResponse {
  todayKey: string;
  meSolvedToday: boolean;
  friends: FriendStreakEntry[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
  unreadNudges: IncomingNudgeItem[];
}

