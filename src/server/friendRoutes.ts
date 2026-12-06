import type { Express, Request, Response } from 'express';
import type Database from 'better-sqlite3';
import {
  buildFriendNudgeCopy,
  canonicalFriendPair,
  computeFriendStreakState,
  extractUserCompletedDateSet,
  getTehranTodayKey,
  sortFriendStreaks,
} from '../utils/friendStreaks.ts';
import {
  type PushSubscriptionRecord,
  type VapidKeyPair,
  type WebPushPayload,
  sendWebPushWakeup,
  sha256Hex,
  validatePushEndpoint,
} from './webPush.ts';
import { extractStoredVeggieAvatar } from '../utils/veggieAvatar.ts';
import type {
  FriendRequestItem,
  FriendSearchResult,
  FriendStreakEntry,
  FriendshipRelation,
  FriendsSummaryResponse,
  IncomingNudgeItem,
  VeggieAvatarConfig,
} from '../types.ts';

export interface FriendRoutesDeps {
  getOrCreateVapidKeys: () => VapidKeyPair;
  sendPushWakeup?: (
    sub: PushSubscriptionRecord,
    vapid: VapidKeyPair,
    ttlSeconds?: number,
    payload?: WebPushPayload | null,
    topic?: string
  ) => Promise<{ ok: boolean; status: number; expired: boolean }>;
  getNow?: () => Date;
}

interface DbUserMinimalRow {
  username: string;
  stats_json: string;
  game_states_json: string;
}

interface DbFriendshipRow {
  user_low: string;
  user_high: string;
  requester_username: string;
  status: 'pending' | 'accepted';
  best_streak: number;
  accepted_date: string | null;
  created_at: string;
  updated_at: string;
}

export function ensureFriendSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS friendships (
      user_low TEXT NOT NULL,
      user_high TEXT NOT NULL,
      requester_username TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      best_streak INTEGER NOT NULL DEFAULT 0,
      accepted_date TEXT DEFAULT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_low, user_high)
    );
    CREATE INDEX IF NOT EXISTS idx_friendships_low ON friendships(user_low);
    CREATE INDEX IF NOT EXISTS idx_friendships_high ON friendships(user_high);
    CREATE INDEX IF NOT EXISTS idx_friendships_status ON friendships(status);

    CREATE TABLE IF NOT EXISTS friend_nudges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_username TEXT NOT NULL,
      to_username TEXT NOT NULL,
      date_key TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      icon_path TEXT NOT NULL DEFAULT '/notif-icon-fire.png',
      created_at TEXT NOT NULL,
      delivered_at TEXT DEFAULT NULL,
      read_at TEXT DEFAULT NULL,
      UNIQUE(from_username, to_username, date_key)
    );
    CREATE INDEX IF NOT EXISTS idx_friend_nudges_to_date ON friend_nudges(to_username, date_key);
    CREATE INDEX IF NOT EXISTS idx_friend_nudges_from_date ON friend_nudges(from_username, date_key);
  `);
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function getUserPersonalStreak(row: DbUserMinimalRow): number {
  const stats = parseJsonSafe<{ currentStreak?: number }>(row.stats_json, {});
  return Math.max(0, Math.floor(Number(stats.currentStreak) || 0));
}

function getUserAvatar(row: DbUserMinimalRow): VeggieAvatarConfig | undefined {
  const stats = parseJsonSafe<{ avatar?: unknown }>(row.stats_json, {});
  return extractStoredVeggieAvatar(stats.avatar);
}

function getUserDateSet(row: DbUserMinimalRow): Set<string> {
  const stats = parseJsonSafe<Record<string, unknown>>(row.stats_json, {});
  const gameStates = parseJsonSafe<Record<string, unknown>>(row.game_states_json, {});
  return extractUserCompletedDateSet(stats as never, gameStates as never);
}

function escapeSqlLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function getAuthenticatedUser(db: Database.Database, req: Request): DbUserMinimalRow | null {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const row = db
    .prepare('SELECT username, stats_json, game_states_json FROM users WHERE session_token = ?')
    .get(token) as DbUserMinimalRow | undefined;
  return row || null;
}

function buildFriendsSummaryForUser(
  db: Database.Database,
  meRow: DbUserMinimalRow,
  todayKey: string,
  nowIso: string,
  markUnreadAsRead: boolean
): FriendsSummaryResponse {
  const me = meRow.username;
  const myDates = getUserDateSet(meRow);
  const meSolvedToday = myDates.has(todayKey);

  const relRows = db
    .prepare(
      `SELECT user_low, user_high, requester_username, status, best_streak, accepted_date, created_at, updated_at
       FROM friendships
       WHERE user_low = ? OR user_high = ?`
    )
    .all(me, me) as DbFriendshipRow[];

  const otherUsernames = Array.from(
    new Set(relRows.map((r) => (r.user_low === me ? r.user_high : r.user_low)))
  );

  const otherUserMap = new Map<string, DbUserMinimalRow>();
  if (otherUsernames.length > 0) {
    const placeholders = otherUsernames.map(() => '?').join(', ');
    const fetched = db
      .prepare(
        `SELECT username, stats_json, game_states_json FROM users WHERE username IN (${placeholders})`
      )
      .all(...otherUsernames) as DbUserMinimalRow[];
    for (const u of fetched) {
      otherUserMap.set(u.username, u);
    }
  }

  const nudgedRows = db
    .prepare(
      'SELECT to_username FROM friend_nudges WHERE from_username = ? AND date_key = ?'
    )
    .all(me, todayKey) as { to_username: string }[];
  const nudgedSet = new Set(nudgedRows.map((r) => r.to_username));

  const friends: FriendStreakEntry[] = [];
  const incomingRequests: FriendRequestItem[] = [];
  const outgoingRequests: FriendRequestItem[] = [];

  const updateBestStmt = db.prepare(
    'UPDATE friendships SET best_streak = ?, updated_at = ? WHERE user_low = ? AND user_high = ?'
  );

  for (const rel of relRows) {
    const otherName = rel.user_low === me ? rel.user_high : rel.user_low;
    const otherUser = otherUserMap.get(otherName);
    if (!otherUser) continue;

    const friendPersonalStreak = getUserPersonalStreak(otherUser);
    const friendAvatar = getUserAvatar(otherUser);

    if (rel.status === 'pending') {
      const reqItem: FriendRequestItem = {
        username: otherName,
        currentStreak: friendPersonalStreak,
        createdAt: rel.created_at,
        ...(friendAvatar ? { avatar: friendAvatar } : {}),
      };
      if (rel.requester_username === me) {
        outgoingRequests.push(reqItem);
      } else {
        incomingRequests.push(reqItem);
      }
      continue;
    }

    const friendDates = getUserDateSet(otherUser);
    const sinceDate = rel.accepted_date || rel.created_at.slice(0, 10);
    const computed = computeFriendStreakState({
      myDates,
      friendDates,
      todayKey,
      previousBestStreak: rel.best_streak,
      nudgedToday: nudgedSet.has(otherName),
      sinceDate,
    });

    if (computed.bestStreak > rel.best_streak) {
      updateBestStmt.run(computed.bestStreak, nowIso, rel.user_low, rel.user_high);
    }

    friends.push({
      username: otherName,
      friendPersonalStreak,
      currentStreak: computed.currentStreak,
      bestStreak: computed.bestStreak,
      meSolvedToday: computed.meSolvedToday,
      friendSolvedToday: computed.friendSolvedToday,
      bothSolvedToday: computed.bothSolvedToday,
      atRisk: computed.atRisk,
      status: computed.status,
      nudgedToday: nudgedSet.has(otherName),
      canNudge: computed.canNudge,
      sinceDate,
      ...(friendAvatar ? { avatar: friendAvatar } : {}),
    });
  }

  const unreadRows = db
    .prepare(
      `SELECT id, from_username, message, date_key, created_at
       FROM friend_nudges
       WHERE to_username = ? AND date_key = ? AND read_at IS NULL
       ORDER BY id DESC
       LIMIT 10`
    )
    .all(me, todayKey) as {
    id: number;
    from_username: string;
    message: string;
    date_key: string;
    created_at: string;
  }[];

  if (markUnreadAsRead && unreadRows.length > 0) {
    db.prepare(
      'UPDATE friend_nudges SET read_at = ? WHERE to_username = ? AND date_key = ? AND read_at IS NULL'
    ).run(nowIso, me, todayKey);
  }

  const unreadNudges: IncomingNudgeItem[] = unreadRows.map((row) => ({
    id: row.id,
    fromUsername: row.from_username,
    message: row.message,
    dateKey: row.date_key,
    createdAt: row.created_at,
  }));

  return {
    todayKey,
    meSolvedToday,
    friends: sortFriendStreaks(friends),
    incomingRequests,
    outgoingRequests,
    unreadNudges,
  };
}

export function registerFriendRoutes(
  app: Express,
  db: Database.Database,
  deps: FriendRoutesDeps
): void {
  ensureFriendSchema(db);
  const sendPush = deps.sendPushWakeup || sendWebPushWakeup;
  const getNow = deps.getNow || (() => new Date());

  // 1. GET /api/friends/summary — accepted friends with computed friend streaks, requests, and unread nudges
  app.get('/api/friends/summary', (req: Request, res: Response) => {
    try {
      const meRow = getAuthenticatedUser(db, req);
      if (!meRow) {
        res.status(401).json({ error: 'برای مشاهده لیست دوستان ابتدا وارد حساب کاربری شوید.' });
        return;
      }

      const now = getNow();
      const todayKey = getTehranTodayKey(now);
      const summary = buildFriendsSummaryForUser(db, meRow, todayKey, now.toISOString(), true);
      res.json(summary);
    } catch (err) {
      console.error('Friends summary error:', err);
      res.status(500).json({ error: 'خطا در دریافت لیست دوستان و استریک‌ها.' });
    }
  });

  // 2. GET /api/friends/search?q=<name> — search players by username (authenticated)
  app.get('/api/friends/search', (req: Request, res: Response) => {
    try {
      const meRow = getAuthenticatedUser(db, req);
      if (!meRow) {
        res.status(401).json({ error: 'برای جستجوی دوستان ابتدا وارد حساب کاربری شوید.' });
        return;
      }

      const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!rawQuery) {
        res.json({ results: [] });
        return;
      }
      if (rawQuery.length > 30) {
        res.status(400).json({ error: 'عبارت جستجو بیش از حد طولانی است.' });
        return;
      }

      const escaped = escapeSqlLikePattern(rawQuery);
      const pattern = `%${escaped}%`;
      const matchedUsers = db
        .prepare(
          `SELECT username, stats_json, game_states_json
           FROM users
           WHERE username != ? AND LOWER(username) LIKE LOWER(?) ESCAPE '\\'
           ORDER BY username ASC
           LIMIT 15`
        )
        .all(meRow.username, pattern) as DbUserMinimalRow[];

      const relRows = db
        .prepare(
          'SELECT user_low, user_high, requester_username, status FROM friendships WHERE user_low = ? OR user_high = ?'
        )
        .all(meRow.username, meRow.username) as Pick<
        DbFriendshipRow,
        'user_low' | 'user_high' | 'requester_username' | 'status'
      >[];

      const relationMap = new Map<string, FriendshipRelation>();
      for (const rel of relRows) {
        const other = rel.user_low === meRow.username ? rel.user_high : rel.user_low;
        if (rel.status === 'accepted') {
          relationMap.set(other, 'friends');
        } else if (rel.requester_username === meRow.username) {
          relationMap.set(other, 'outgoing');
        } else {
          relationMap.set(other, 'incoming');
        }
      }

      const results: FriendSearchResult[] = matchedUsers.map((u) => {
        const avatar = getUserAvatar(u);
        return {
          username: u.username,
          currentStreak: getUserPersonalStreak(u),
          relation: relationMap.get(u.username) || 'none',
          ...(avatar ? { avatar } : {}),
        };
      });

      res.json({ results });
    } catch (err) {
      console.error('Friends search error:', err);
      res.status(500).json({ error: 'خطا در جستجوی کاربران.' });
    }
  });

  // 3. POST /api/friends/request — send friend request (or auto-accept mutual pending request)
  app.post('/api/friends/request', (req: Request, res: Response) => {
    try {
      const meRow = getAuthenticatedUser(db, req);
      if (!meRow) {
        res.status(401).json({ error: 'برای افزودن دوست ابتدا وارد حساب کاربری شوید.' });
        return;
      }

      const targetUsername =
        typeof req.body?.targetUsername === 'string' ? req.body.targetUsername.trim() : '';
      if (!targetUsername || targetUsername.length < 2 || targetUsername.length > 30) {
        res.status(400).json({ error: 'نام کاربری دوست معتبر نیست.' });
        return;
      }
      if (targetUsername === meRow.username) {
        res.status(400).json({ error: 'نمی‌توانید خودتان را به لیست دوستان اضافه کنید.' });
        return;
      }

      const targetUser = db
        .prepare('SELECT username FROM users WHERE username = ?')
        .get(targetUsername) as { username: string } | undefined;
      if (!targetUser) {
        res.status(404).json({ error: 'کاربری با این نام در کلمباز پیدا نشد.' });
        return;
      }

      const [low, high] = canonicalFriendPair(meRow.username, targetUser.username);
      const existing = db
        .prepare('SELECT * FROM friendships WHERE user_low = ? AND user_high = ?')
        .get(low, high) as DbFriendshipRow | undefined;

      const now = getNow();
      const nowIso = now.toISOString();
      const todayKey = getTehranTodayKey(now);

      if (existing) {
        if (existing.status === 'accepted') {
          res.json({ ok: true, relation: 'friends', message: 'شما همین الان با هم دوست هستید.' });
          return;
        }
        if (existing.requester_username !== meRow.username) {
          db.prepare(
            `UPDATE friendships
             SET status = 'accepted', accepted_date = ?, updated_at = ?
             WHERE user_low = ? AND user_high = ?`
          ).run(todayKey, nowIso, low, high);
          res.json({
            ok: true,
            relation: 'friends',
            message: `درخواست دوستی «${targetUser.username}» تایید شد و به دوستان شما اضافه شد!`,
          });
          return;
        }
        res.json({
          ok: true,
          relation: 'outgoing',
          message: `درخواست دوستی شما برای «${targetUser.username}» قبلاً ارسال شده است.`,
        });
        return;
      }

      db.prepare(
        `INSERT INTO friendships (user_low, user_high, requester_username, status, best_streak, accepted_date, created_at, updated_at)
         VALUES (?, ?, ?, 'pending', 0, NULL, ?, ?)`
      ).run(low, high, meRow.username, nowIso, nowIso);

      res.status(201).json({
        ok: true,
        relation: 'outgoing',
        message: `درخواست دوستی برای «${targetUser.username}» ارسال شد.`,
      });
    } catch (err) {
      console.error('Friend request error:', err);
      res.status(500).json({ error: 'خطا در ارسال درخواست دوستی.' });
    }
  });

  // 4. POST /api/friends/respond — accept or decline an incoming friend request
  app.post('/api/friends/respond', (req: Request, res: Response) => {
    try {
      const meRow = getAuthenticatedUser(db, req);
      if (!meRow) {
        res.status(401).json({ error: 'ابتدا وارد حساب کاربری شوید.' });
        return;
      }

      const requesterUsername =
        typeof req.body?.requesterUsername === 'string' ? req.body.requesterUsername.trim() : '';
      const action = req.body?.action === 'accept' || req.body?.action === 'decline' ? req.body.action : null;

      if (!requesterUsername || !action) {
        res.status(400).json({ error: 'پارامترهای پاسخ به درخواست دوستی معتبر نیست.' });
        return;
      }

      const [low, high] = canonicalFriendPair(meRow.username, requesterUsername);
      const existing = db
        .prepare('SELECT * FROM friendships WHERE user_low = ? AND user_high = ?')
        .get(low, high) as DbFriendshipRow | undefined;

      if (!existing || existing.status !== 'pending' || existing.requester_username !== requesterUsername) {
        res.status(404).json({ error: 'درخواست دوستی در حال انتظاری از این کاربر یافت نشد.' });
        return;
      }

      const now = getNow();
      const nowIso = now.toISOString();
      const todayKey = getTehranTodayKey(now);

      if (action === 'accept') {
        db.prepare(
          `UPDATE friendships
           SET status = 'accepted', accepted_date = ?, updated_at = ?
           WHERE user_low = ? AND user_high = ?`
        ).run(todayKey, nowIso, low, high);
        res.json({
          ok: true,
          relation: 'friends',
          message: `«${requesterUsername}» به لیست دوستان شما اضافه شد!`,
        });
      } else {
        db.prepare('DELETE FROM friendships WHERE user_low = ? AND user_high = ?').run(low, high);
        res.json({
          ok: true,
          relation: 'none',
          message: `درخواست دوستی «${requesterUsername}» رد شد.`,
        });
      }
    } catch (err) {
      console.error('Friend respond error:', err);
      res.status(500).json({ error: 'خطا در پاسخ به درخواست دوستی.' });
    }
  });

  // 5. POST /api/friends/remove — unfriend or cancel outgoing friend request
  app.post('/api/friends/remove', (req: Request, res: Response) => {
    try {
      const meRow = getAuthenticatedUser(db, req);
      if (!meRow) {
        res.status(401).json({ error: 'ابتدا وارد حساب کاربری شوید.' });
        return;
      }

      const targetUsername =
        typeof req.body?.targetUsername === 'string' ? req.body.targetUsername.trim() : '';
      if (!targetUsername || targetUsername === meRow.username) {
        res.status(400).json({ error: 'نام کاربری معتبر نیست.' });
        return;
      }

      const [low, high] = canonicalFriendPair(meRow.username, targetUsername);
      db.prepare('DELETE FROM friendships WHERE user_low = ? AND user_high = ?').run(low, high);
      res.json({ ok: true, message: `«${targetUsername}» از لیست حذف شد.` });
    } catch (err) {
      console.error('Friend remove error:', err);
      res.status(500).json({ error: 'خطا در حذف دوست.' });
    }
  });

  // 6. POST /api/friends/nudge — nudge one friend or all eligible friends (with Web Push notification)
  app.post('/api/friends/nudge', async (req: Request, res: Response) => {
    try {
      const meRow = getAuthenticatedUser(db, req);
      if (!meRow) {
        res.status(401).json({ error: 'برای ارسال تلنگر ابتدا وارد حساب کاربری شوید.' });
        return;
      }

      const nudgeAll = Boolean(req.body?.nudgeAll);
      const targetUsername =
        typeof req.body?.targetUsername === 'string' ? req.body.targetUsername.trim() : '';

      if (!nudgeAll && !targetUsername) {
        res.status(400).json({ error: 'دوست مورد نظر برای تلنگر مشخص نشده است.' });
        return;
      }

      const now = getNow();
      const nowIso = now.toISOString();
      const todayKey = getTehranTodayKey(now);
      const summary = buildFriendsSummaryForUser(db, meRow, todayKey, nowIso, false);

      let candidates: FriendStreakEntry[];
      if (nudgeAll) {
        candidates = summary.friends;
      } else {
        const match = summary.friends.find((f) => f.username === targetUsername);
        if (!match) {
          res.status(404).json({ error: 'این کاربر در لیست دوستان شما نیست.' });
          return;
        }
        candidates = [match];
      }

      const insertNudgeStmt = db.prepare(
        `INSERT OR IGNORE INTO friend_nudges
         (from_username, to_username, date_key, title, message, icon_path, created_at, delivered_at, read_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL)`
      );
      const findSubsStmt = db.prepare(
        'SELECT endpoint_hash, endpoint, p256dh, auth, username FROM push_subscriptions WHERE username = ?'
      );
      const deleteSubStmt = db.prepare('DELETE FROM push_subscriptions WHERE endpoint_hash = ?');

      let vapid: VapidKeyPair | null = null;
      const nudgedUsernames: string[] = [];
      let pushSent = 0;
      let alreadyNudged = 0;
      let alreadySolved = 0;

      for (const friend of candidates) {
        if (friend.friendSolvedToday) {
          alreadySolved += 1;
          continue;
        }
        if (friend.nudgedToday) {
          alreadyNudged += 1;
          continue;
        }

        const copy = buildFriendNudgeCopy(meRow.username, friend.currentStreak);
        const inserted = insertNudgeStmt.run(
          meRow.username,
          friend.username,
          todayKey,
          copy.title,
          copy.body,
          copy.iconPath,
          nowIso
        );

        if (inserted.changes === 0) {
          alreadyNudged += 1;
          continue;
        }

        nudgedUsernames.push(friend.username);

        // Dispatch real Web Push wakeup to every registered device of this friend
        const subs = findSubsStmt.all(friend.username) as (PushSubscriptionRecord & {
          endpoint_hash: string;
        })[];
        if (subs.length > 0) {
          if (!vapid) {
            try {
              vapid = deps.getOrCreateVapidKeys();
            } catch {
              vapid = null;
            }
          }
          if (vapid) {
            const pushPayload: WebPushPayload = {
              title: copy.title,
              body: copy.body,
              icon: copy.iconPath,
              badge: '/notification-badge-96.png',
              tag: 'kalambaz-friend-nudge',
              url: '/',
            };
            for (const sub of subs) {
              try {
                const pushRes = await sendPush(sub, vapid, 43200, pushPayload, 'kalambaz-nudge');
                if (pushRes.ok) {
                  pushSent += 1;
                } else if (pushRes.expired) {
                  deleteSubStmt.run(sub.endpoint_hash);
                }
              } catch {
                // Keep nudge recorded even if push relay momentarily fails
              }
            }
          }
        }
      }

      const message =
        nudgedUsernames.length > 0
          ? nudgedUsernames.length === 1
            ? `تلنگر برای «${nudgedUsernames[0]}» ارسال شد! 🔔`
            : `تلنگر برای ${nudgedUsernames.length.toLocaleString('fa-IR')} دوست ارسال شد! 🔔`
          : alreadyNudged > 0
          ? 'امروز قبلاً برای این دوستان تلنگر فرستاده‌اید.'
          : 'همه دوستانتان امروز بازی کرده‌اند! 🎉';

      res.json({
        ok: true,
        nudgedUsernames,
        pushSent,
        alreadyNudged,
        alreadySolved,
        message,
      });
    } catch (err) {
      console.error('Friend nudge error:', err);
      res.status(500).json({ error: 'خطا در ارسال تلنگر.' });
    }
  });

  // 7. POST /api/push/pending-notification — authenticated by secret push endpoint hash so SW displays exact nudge
  app.post('/api/push/pending-notification', (req: Request, res: Response) => {
    try {
      const epCheck = validatePushEndpoint(req.body?.endpoint);
      if (!epCheck.valid || !epCheck.endpoint) {
        res.status(400).json({ hasNotification: false });
        return;
      }

      const endpointHash = sha256Hex(epCheck.endpoint);
      const subRow = db
        .prepare('SELECT username FROM push_subscriptions WHERE endpoint_hash = ?')
        .get(endpointHash) as { username: string | null } | undefined;

      if (!subRow?.username) {
        res.json({ hasNotification: false });
        return;
      }

      const now = getNow();
      const todayKey = getTehranTodayKey(now);
      const nudgeRow = db
        .prepare(
          `SELECT id, from_username, title, message, icon_path
           FROM friend_nudges
           WHERE to_username = ? AND date_key = ? AND delivered_at IS NULL
           ORDER BY id DESC
           LIMIT 1`
        )
        .get(subRow.username, todayKey) as
        | { id: number; from_username: string; title: string; message: string; icon_path: string }
        | undefined;

      if (!nudgeRow) {
        res.json({ hasNotification: false });
        return;
      }

      db.prepare('UPDATE friend_nudges SET delivered_at = ? WHERE id = ?').run(
        now.toISOString(),
        nudgeRow.id
      );

      res.json({
        hasNotification: true,
        title: nudgeRow.title,
        body: nudgeRow.message,
        icon: nudgeRow.icon_path || '/notif-icon-fire.png',
        tag: `kalambaz-nudge-${nudgeRow.id}`,
        url: '/',
      });
    } catch (err) {
      console.error('Pending push notification error:', err);
      res.status(500).json({ hasNotification: false });
    }
  });
}
