import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Database from 'better-sqlite3';
import { registerFriendRoutes } from './friendRoutes';
import { generateVapidKeyPair, sha256Hex } from './webPush';

function setupTestServer() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (
      username TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL,
      session_token TEXT,
      stats_json TEXT NOT NULL,
      game_states_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE push_subscriptions (
      endpoint_hash TEXT PRIMARY KEY,
      endpoint TEXT NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      username TEXT DEFAULT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_pushed_date TEXT DEFAULT NULL
    );
  `);

  const pushCalls: Array<{ endpoint: string; title?: string; body?: string; topic?: string }> = [];
  const vapid = generateVapidKeyPair('mailto:test@kalambaz.ir');
  const fixedNow = new Date('2026-12-04T12:00:00Z'); // Tehran 2026-12-04

  const app = express();
  app.use(express.json());
  registerFriendRoutes(app, db, {
    getOrCreateVapidKeys: () => vapid,
    sendPushWakeup: async (sub, _vapid, _ttl, payload, topic) => {
      pushCalls.push({
        endpoint: sub.endpoint,
        title: payload?.title,
        body: payload?.body,
        topic,
      });
      return { ok: true, status: 201, expired: false };
    },
    getNow: () => fixedNow,
  });

  const server = app.listen(0);
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  const insertUser = (
    username: string,
    token: string,
    completedDates: Record<string, number[]>,
    currentStreak = 0,
    avatar?: { veggie: string; expression: string; accessory: string; backdrop: string }
  ) => {
    db.prepare(
      `INSERT INTO users (username, password_hash, session_token, stats_json, game_states_json, created_at, updated_at)
       VALUES (?, 'hash', ?, ?, '{}', '2026-12-01T00:00:00Z', '2026-12-04T00:00:00Z')`
    ).run(
      username,
      token,
      JSON.stringify({ currentStreak, completedDates, ...(avatar ? { avatar } : {}) })
    );
  };

  return {
    db,
    baseUrl,
    pushCalls,
    insertUser,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}

test('friend routes enforce auth, search safely, manage requests, compute streaks, and dispatch nudges + push payload', async () => {
  const ctx = setupTestServer();
  try {
    const saraAvatar = { veggie: 'carrot', expression: 'cool', accessory: 'crown', backdrop: 'plum' };
    ctx.insertUser('آرش', 'tok-arash', { '2026-12-03': [5], '2026-12-04': [5] }, 2);
    ctx.insertUser('سارا', 'tok-sara', { '2026-12-03': [5] }, 1, saraAvatar);
    ctx.insertUser('نیما', 'tok-nima', { '2026-12-03': [5], '2026-12-04': [4] }, 2);

    // Register a push subscription for سارا
    const saraEndpoint = 'https://fcm.googleapis.com/fcm/send/sara-test-device-123';
    ctx.db
      .prepare(
        `INSERT INTO push_subscriptions (endpoint_hash, endpoint, p256dh, auth, username, created_at, updated_at)
         VALUES (?, ?, 'BTestKey', 'AuthKey', 'سارا', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')`
      )
      .run(sha256Hex(saraEndpoint), saraEndpoint);

    // 1. Unauthenticated requests are rejected with 401
    const unauth = await fetch(`${ctx.baseUrl}/api/friends/summary`);
    assert.equal(unauth.status, 401);

    // 2. Search finds سارا and excludes self (آرش), never leaking sensitive columns
    const searchRes = await fetch(
      `${ctx.baseUrl}/api/friends/search?q=${encodeURIComponent('سار')}`,
      { headers: { Authorization: 'Bearer tok-arash' } }
    );
    assert.equal(searchRes.status, 200);
    const searchJson = (await searchRes.json()) as {
      results: Array<{ username: string; relation: string; password_hash?: string; avatar?: typeof saraAvatar }>;
    };
    assert.equal(searchJson.results.length, 1);
    assert.equal(searchJson.results[0].username, 'سارا');
    assert.equal(searchJson.results[0].relation, 'none');
    assert.equal(searchJson.results[0].password_hash, undefined);
    assert.deepEqual(searchJson.results[0].avatar, saraAvatar);

    // 3. آرش sends friend requests to سارا and نیما
    const reqSara = await fetch(`${ctx.baseUrl}/api/friends/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-arash' },
      body: JSON.stringify({ targetUsername: 'سارا' }),
    });
    assert.equal(reqSara.status, 201);

    const reqNima = await fetch(`${ctx.baseUrl}/api/friends/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-arash' },
      body: JSON.stringify({ targetUsername: 'نیما' }),
    });
    assert.equal(reqNima.status, 201);

    // 4. آرش cannot self-accept his own outgoing request
    const badAccept = await fetch(`${ctx.baseUrl}/api/friends/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-arash' },
      body: JSON.stringify({ requesterUsername: 'آرش', action: 'accept' }),
    });
    assert.equal(badAccept.status, 404);

    // 5. سارا and نیما accept
    const accSara = await fetch(`${ctx.baseUrl}/api/friends/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-sara' },
      body: JSON.stringify({ requesterUsername: 'آرش', action: 'accept' }),
    });
    assert.equal(accSara.status, 200);

    const accNima = await fetch(`${ctx.baseUrl}/api/friends/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-nima' },
      body: JSON.stringify({ requesterUsername: 'آرش', action: 'accept' }),
    });
    assert.equal(accNima.status, 200);

    // Backdate accepted_date to 2026-12-03 so yesterday's mutual solve counts
    ctx.db.prepare("UPDATE friendships SET accepted_date = '2026-12-03'").run();

    // 6. Summary for آرش shows both friends with accurate streaks & nudge eligibility
    const sumRes = await fetch(`${ctx.baseUrl}/api/friends/summary`, {
      headers: { Authorization: 'Bearer tok-arash' },
    });
    const sumJson = (await sumRes.json()) as {
      friends: Array<{
        username: string;
        currentStreak: number;
        canNudge: boolean;
        bothSolvedToday: boolean;
        avatar?: typeof saraAvatar;
      }>;
    };
    assert.equal(sumJson.friends.length, 2);
    const saraRow = sumJson.friends.find((f) => f.username === 'سارا')!;
    const nimaRow = sumJson.friends.find((f) => f.username === 'نیما')!;
    assert.equal(saraRow.currentStreak, 1);
    assert.equal(saraRow.canNudge, true);
    assert.deepEqual(saraRow.avatar, saraAvatar);
    assert.equal(nimaRow.currentStreak, 2);
    assert.equal(nimaRow.bothSolvedToday, true);
    assert.equal(nimaRow.canNudge, false);

    // 7. Nudge All nudges ONLY سارا (not نیما who already solved today) and triggers encrypted Web Push
    const nudgeRes = await fetch(`${ctx.baseUrl}/api/friends/nudge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-arash' },
      body: JSON.stringify({ nudgeAll: true }),
    });
    const nudgeJson = (await nudgeRes.json()) as { nudgedUsernames: string[]; pushSent: number };
    assert.deepEqual(nudgeJson.nudgedUsernames, ['سارا']);
    assert.equal(nudgeJson.pushSent, 1);
    assert.equal(ctx.pushCalls.length, 1);
    assert.equal(ctx.pushCalls[0].endpoint, saraEndpoint);
    assert.equal(ctx.pushCalls[0].topic, 'kalambaz-nudge');
    assert.ok(ctx.pushCalls[0].title?.includes('آرش'));
    assert.ok(ctx.pushCalls[0].body?.includes('آرش'));

    // 8. Second nudge same day is deduplicated
    const nudgeAgain = await fetch(`${ctx.baseUrl}/api/friends/nudge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-arash' },
      body: JSON.stringify({ targetUsername: 'سارا' }),
    });
    const nudgeAgainJson = (await nudgeAgain.json()) as { nudgedUsernames: string[]; alreadyNudged: number };
    assert.deepEqual(nudgeAgainJson.nudgedUsernames, []);
    assert.equal(nudgeAgainJson.alreadyNudged, 1);

    // 9. Service Worker fetches pending personalized push notification using its endpoint
    const pendingRes = await fetch(`${ctx.baseUrl}/api/push/pending-notification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: saraEndpoint }),
    });
    const pendingJson = (await pendingRes.json()) as { hasNotification: boolean; title?: string; body?: string };
    assert.equal(pendingJson.hasNotification, true);
    assert.ok(pendingJson.title?.includes('آرش'));
    assert.ok(pendingJson.body?.includes('آرش'));

    // Second fetch returns hasNotification: false (already delivered)
    const pendingRes2 = await fetch(`${ctx.baseUrl}/api/push/pending-notification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: saraEndpoint }),
    });
    const pendingJson2 = (await pendingRes2.json()) as { hasNotification: boolean };
    assert.equal(pendingJson2.hasNotification, false);
  } finally {
    await ctx.close();
  }
});
