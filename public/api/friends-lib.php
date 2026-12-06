<?php
/**
 * Kalambaz Friends, Friend Streaks & Nudge Notifications API for cPanel PHP (MySQL & SQLite)
 */

function ensureFriendTablesPhp(PDO $pdo, string $engine): void {
    if ($engine === 'mysql') {
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS friendships (
                user_low VARCHAR(64) NOT NULL,
                user_high VARCHAR(64) NOT NULL,
                requester_username VARCHAR(64) NOT NULL,
                status VARCHAR(16) NOT NULL DEFAULT 'pending',
                best_streak INT NOT NULL DEFAULT 0,
                accepted_date VARCHAR(20) DEFAULT NULL,
                created_at VARCHAR(40) NOT NULL,
                updated_at VARCHAR(40) NOT NULL,
                PRIMARY KEY (user_low, user_high),
                INDEX idx_friendships_low (user_low),
                INDEX idx_friendships_high (user_high),
                INDEX idx_friendships_status (status)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        ");

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS friend_nudges (
                id INT AUTO_INCREMENT PRIMARY KEY,
                from_username VARCHAR(64) NOT NULL,
                to_username VARCHAR(64) NOT NULL,
                date_key VARCHAR(20) NOT NULL,
                title VARCHAR(191) NOT NULL,
                message TEXT NOT NULL,
                icon_path VARCHAR(128) NOT NULL DEFAULT '/notif-icon-fire.png',
                created_at VARCHAR(40) NOT NULL,
                delivered_at VARCHAR(40) DEFAULT NULL,
                read_at VARCHAR(40) DEFAULT NULL,
                UNIQUE KEY uq_friend_nudge_day (from_username, to_username, date_key),
                INDEX idx_friend_nudges_to_date (to_username, date_key),
                INDEX idx_friend_nudges_from_date (from_username, date_key)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        ");
    } else {
        $pdo->exec("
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
        ");
    }
}

function friendsTehranTodayKey(): string {
    $tz = new DateTimeZone('Asia/Tehran');
    return (new DateTimeImmutable('now', $tz))->format('Y-m-d');
}

function friendsAddDays(string $dateKey, int $deltaDays): string {
    $dt = DateTimeImmutable::createFromFormat('!Y-m-d', $dateKey, new DateTimeZone('UTC'));
    if ($dt === false) return $dateKey;
    $sign = $deltaDays >= 0 ? '+' : '-';
    $abs = abs($deltaDays);
    return $dt->modify("{$sign}{$abs} days")->format('Y-m-d');
}

function friendsCanonicalPair(string $a, string $b): array {
    $ta = trim($a);
    $tb = trim($b);
    return strcmp($ta, $tb) <= 0 ? [$ta, $tb] : [$tb, $ta];
}

function friendsFormatPersianNumber(int $num): string {
    $latin = (string)max(0, $num);
    return strtr($latin, ['0'=>'۰','1'=>'۱','2'=>'۲','3'=>'۳','4'=>'۴','5'=>'۵','6'=>'۶','7'=>'۷','8'=>'۸','9'=>'۹']);
}

function friendsExtractDateSet(array $userRow): array {
    $dates = [];
    $stats = json_decode((string)($userRow['stats_json'] ?? '{}'), true);
    $states = json_decode((string)($userRow['game_states_json'] ?? '{}'), true);

    if (is_array($stats) && isset($stats['completedDates']) && is_array($stats['completedDates'])) {
        foreach ($stats['completedDates'] as $dk => $lens) {
            if (is_string($dk) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dk) && is_array($lens) && count($lens) > 0) {
                $dates[$dk] = true;
            }
        }
    }

    if (is_array($states)) {
        foreach ($states as $st) {
            if (is_array($st) && ($st['status'] ?? '') === 'won' && !empty($st['dateKey']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$st['dateKey'])) {
                $dates[(string)$st['dateKey']] = true;
            }
        }
    }

    if (is_array($stats) && !empty($stats['lastPlayedDate']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$stats['lastPlayedDate'])) {
        $streakLen = min(365, max(0, (int)($stats['currentStreak'] ?? 0)));
        for ($i = 0; $i < $streakLen; $i++) {
            $dates[friendsAddDays((string)$stats['lastPlayedDate'], -$i)] = true;
        }
    }

    return $dates;
}

function friendsGetPersonalStreak(array $userRow): int {
    $stats = json_decode((string)($userRow['stats_json'] ?? '{}'), true);
    return is_array($stats) ? max(0, (int)($stats['currentStreak'] ?? 0)) : 0;
}

function friendsExtractAvatar(array $userRow): ?array {
    $stats = json_decode((string)($userRow['stats_json'] ?? '{}'), true);
    if (!is_array($stats) || !isset($stats['avatar']) || !is_array($stats['avatar'])) {
        return null;
    }
    $av = $stats['avatar'];
    $validVeggies = ['broccoli', 'carrot', 'eggplant', 'tomato', 'corn', 'chili', 'avocado', 'radish'];
    $validExpressions = ['happy', 'cool', 'wink', 'sleepy', 'surprised', 'cheeky'];
    $validAccessories = ['none', 'crown', 'beanie', 'glasses', 'bow', 'chef', 'sprout'];
    $validBackdrops = ['mint', 'lavender', 'peach', 'sky', 'butter', 'rose', 'plum', 'forest'];

    $v = is_string($av['veggie'] ?? null) ? $av['veggie'] : '';
    $e = is_string($av['expression'] ?? null) ? $av['expression'] : '';
    $a = is_string($av['accessory'] ?? null) ? $av['accessory'] : '';
    $b = is_string($av['backdrop'] ?? null) ? $av['backdrop'] : '';

    if (
        in_array($v, $validVeggies, true) &&
        in_array($e, $validExpressions, true) &&
        in_array($a, $validAccessories, true) &&
        in_array($b, $validBackdrops, true)
    ) {
        return [
            'veggie' => $v,
            'expression' => $e,
            'accessory' => $a,
            'backdrop' => $b,
        ];
    }
    return null;
}

function friendsComputeStreak(
    array $myDates,
    array $friendDates,
    string $todayKey,
    int $previousBest,
    bool $nudgedToday,
    ?string $sinceDate
): array {
    $meSolvedToday = isset($myDates[$todayKey]);
    $friendSolvedToday = isset($friendDates[$todayKey]);
    $bothSolvedToday = $meSolvedToday && $friendSolvedToday;

    $validSince = ($sinceDate !== null && preg_match('/^\d{4}-\d{2}-\d{2}$/', $sinceDate)) ? $sinceDate : null;
    $cursor = $bothSolvedToday ? $todayKey : friendsAddDays($todayKey, -1);
    $currentStreak = 0;

    for ($i = 0; $i < 3650; $i++) {
        if ($validSince !== null && $cursor < $validSince) break;
        if (isset($myDates[$cursor]) && isset($friendDates[$cursor])) {
            $currentStreak++;
            $cursor = friendsAddDays($cursor, -1);
        } else {
            break;
        }
    }

    $bestStreak = max(max(0, $previousBest), $currentStreak);
    $atRisk = $currentStreak > 0 && !$bothSolvedToday;

    if ($bothSolvedToday) {
        $status = 'extended_today';
    } elseif ($meSolvedToday && !$friendSolvedToday) {
        $status = 'waiting_friend';
    } elseif (!$meSolvedToday && $friendSolvedToday) {
        $status = 'waiting_me';
    } else {
        $status = 'waiting_both';
    }

    return [
        'currentStreak' => $currentStreak,
        'bestStreak' => $bestStreak,
        'meSolvedToday' => $meSolvedToday,
        'friendSolvedToday' => $friendSolvedToday,
        'bothSolvedToday' => $bothSolvedToday,
        'atRisk' => $atRisk,
        'status' => $status,
        'canNudge' => !$friendSolvedToday && !$nudgedToday,
    ];
}

function friendsBuildNudgeCopy(string $sender, int $streakCount): array {
    $clean = trim($sender) !== '' ? trim($sender) : 'دوستت';
    $daysFa = friendsFormatPersianNumber($streakCount);

    if ($streakCount >= 3) {
        return [
            'title' => "🔥 تلنگر از طرف {$clean}",
            'body' => "«{$clean}» منتظرته تا استریک {$daysFa} روزه‌تون در کلمباز ادامه پیدا کنه! کلمه امروز آماده است 🥦",
            'iconPath' => '/notif-icon-fire.png',
        ];
    }
    if ($streakCount >= 1) {
        return [
            'title' => "✨ {$clean} بهت یادآوری کرد",
            'body' => "با حل یک کلمه امروز، استریک {$daysFa} روزه مشترکتون با «{$clean}» حفظ می‌شود.",
            'iconPath' => '/notif-icon-amber.png',
        ];
    }
    return [
        'title' => "👋 دعوت کلمبازی از {$clean}",
        'body' => "«{$clean}» امروز معمای کلمباز را حل کرد و منتظرته استریک مشترکتون را شروع کنید 🥦",
        'iconPath' => '/notif-icon-toxic.png',
    ];
}

function friendsGetAuthUser(PDO $pdo): ?array {
    $token = getBearerToken();
    if ($token === '') return null;
    $stmt = $pdo->prepare('SELECT username, stats_json, game_states_json FROM users WHERE session_token = ?');
    $stmt->execute([$token]);
    $row = $stmt->fetch();
    return is_array($row) ? $row : null;
}

function friendsBuildSummary(PDO $pdo, array $meRow, string $todayKey, string $nowIso, bool $markRead): array {
    $me = (string)$meRow['username'];
    $myDates = friendsExtractDateSet($meRow);
    $meSolvedToday = isset($myDates[$todayKey]);

    $relStmt = $pdo->prepare(
        'SELECT user_low, user_high, requester_username, status, best_streak, accepted_date, created_at, updated_at
         FROM friendships WHERE user_low = ? OR user_high = ?'
    );
    $relStmt->execute([$me, $me]);
    $relRows = $relStmt->fetchAll() ?: [];

    $others = [];
    foreach ($relRows as $r) {
        $other = ($r['user_low'] === $me) ? $r['user_high'] : $r['user_low'];
        $others[$other] = true;
    }
    $otherNames = array_keys($others);
    $otherMap = [];
    if (count($otherNames) > 0) {
        $placeholders = implode(', ', array_fill(0, count($otherNames), '?'));
        $uStmt = $pdo->prepare("SELECT username, stats_json, game_states_json FROM users WHERE username IN ({$placeholders})");
        $uStmt->execute($otherNames);
        foreach ($uStmt->fetchAll() ?: [] as $u) {
            $otherMap[$u['username']] = $u;
        }
    }

    $nudgedStmt = $pdo->prepare('SELECT to_username FROM friend_nudges WHERE from_username = ? AND date_key = ?');
    $nudgedStmt->execute([$me, $todayKey]);
    $nudgedSet = [];
    foreach ($nudgedStmt->fetchAll() ?: [] as $nr) {
        $nudgedSet[$nr['to_username']] = true;
    }

    $friends = [];
    $incoming = [];
    $outgoing = [];

    $updBest = $pdo->prepare('UPDATE friendships SET best_streak = ?, updated_at = ? WHERE user_low = ? AND user_high = ?');

    foreach ($relRows as $rel) {
        $otherName = ($rel['user_low'] === $me) ? $rel['user_high'] : $rel['user_low'];
        if (!isset($otherMap[$otherName])) continue;
        $otherUser = $otherMap[$otherName];
        $personalStreak = friendsGetPersonalStreak($otherUser);
        $friendAvatar = friendsExtractAvatar($otherUser);

        if ($rel['status'] === 'pending') {
            $item = [
                'username' => $otherName,
                'currentStreak' => $personalStreak,
                'createdAt' => (string)$rel['created_at'],
            ];
            if ($friendAvatar !== null) {
                $item['avatar'] = $friendAvatar;
            }
            if ($rel['requester_username'] === $me) {
                $outgoing[] = $item;
            } else {
                $incoming[] = $item;
            }
            continue;
        }

        $friendDates = friendsExtractDateSet($otherUser);
        $sinceDate = !empty($rel['accepted_date']) ? (string)$rel['accepted_date'] : substr((string)$rel['created_at'], 0, 10);
        $nudgedToday = isset($nudgedSet[$otherName]);
        $prevBest = (int)($rel['best_streak'] ?? 0);

        $computed = friendsComputeStreak($myDates, $friendDates, $todayKey, $prevBest, $nudgedToday, $sinceDate);
        if ($computed['bestStreak'] > $prevBest) {
            $updBest->execute([$computed['bestStreak'], $nowIso, $rel['user_low'], $rel['user_high']]);
        }

        $entry = [
            'username' => $otherName,
            'friendPersonalStreak' => $personalStreak,
            'currentStreak' => $computed['currentStreak'],
            'bestStreak' => $computed['bestStreak'],
            'meSolvedToday' => $computed['meSolvedToday'],
            'friendSolvedToday' => $computed['friendSolvedToday'],
            'bothSolvedToday' => $computed['bothSolvedToday'],
            'atRisk' => $computed['atRisk'],
            'status' => $computed['status'],
            'nudgedToday' => $nudgedToday,
            'canNudge' => $computed['canNudge'],
            'sinceDate' => $sinceDate,
        ];
        if ($friendAvatar !== null) {
            $entry['avatar'] = $friendAvatar;
        }
        $friends[] = $entry;
    }

    usort($friends, function (array $a, array $b): int {
        $rank = function (array $f): int {
            if ($f['atRisk'] && !$f['friendSolvedToday']) return 0;
            if ($f['bothSolvedToday'] && $f['currentStreak'] > 0) return 1;
            if ($f['currentStreak'] > 0) return 2;
            if ($f['meSolvedToday'] && !$f['friendSolvedToday']) return 3;
            return 4;
        };
        $rd = $rank($a) - $rank($b);
        if ($rd !== 0) return $rd;
        if ($b['currentStreak'] !== $a['currentStreak']) return $b['currentStreak'] - $a['currentStreak'];
        if ($b['bestStreak'] !== $a['bestStreak']) return $b['bestStreak'] - $a['bestStreak'];
        return strcmp($a['username'], $b['username']);
    });

    $unreadStmt = $pdo->prepare(
        'SELECT id, from_username, message, date_key, created_at
         FROM friend_nudges
         WHERE to_username = ? AND date_key = ? AND read_at IS NULL
         ORDER BY id DESC
         LIMIT 10'
    );
    $unreadStmt->execute([$me, $todayKey]);
    $unreadRows = $unreadStmt->fetchAll() ?: [];

    if ($markRead && count($unreadRows) > 0) {
        $markStmt = $pdo->prepare(
            'UPDATE friend_nudges SET read_at = ? WHERE to_username = ? AND date_key = ? AND read_at IS NULL'
        );
        $markStmt->execute([$nowIso, $me, $todayKey]);
    }

    $unreadNudges = [];
    foreach ($unreadRows as $row) {
        $unreadNudges[] = [
            'id' => (int)$row['id'],
            'fromUsername' => (string)$row['from_username'],
            'message' => (string)$row['message'],
            'dateKey' => (string)$row['date_key'],
            'createdAt' => (string)$row['created_at'],
        ];
    }

    return [
        'todayKey' => $todayKey,
        'meSolvedToday' => $meSolvedToday,
        'friends' => $friends,
        'incomingRequests' => $incoming,
        'outgoingRequests' => $outgoing,
        'unreadNudges' => $unreadNudges,
    ];
}

function handleFriendRoutesPhp(PDO $pdo, string $engine, string $route, string $method, array $body): bool {
    // 1. GET /api/friends/summary
    if ($route === 'friends/summary' && $method === 'GET') {
        $meRow = friendsGetAuthUser($pdo);
        if (!$meRow) {
            sendJson(401, ['error' => 'برای مشاهده لیست دوستان ابتدا وارد حساب کاربری شوید.']);
        }
        $todayKey = friendsTehranTodayKey();
        $nowIso = gmdate('Y-m-d\TH:i:s\Z');
        sendJson(200, friendsBuildSummary($pdo, $meRow, $todayKey, $nowIso, true));
    }

    // 2. GET /api/friends/search?q=...
    if ($route === 'friends/search' && $method === 'GET') {
        $meRow = friendsGetAuthUser($pdo);
        if (!$meRow) {
            sendJson(401, ['error' => 'برای جستجوی دوستان ابتدا وارد حساب کاربری شوید.']);
        }
        $rawQuery = isset($_GET['q']) ? trim((string)$_GET['q']) : '';
        if ($rawQuery === '') {
            sendJson(200, ['results' => []]);
        }
        if (mb_strlen($rawQuery, 'UTF-8') > 30) {
            sendJson(400, ['error' => 'عبارت جستجو بیش از حد طولانی است.']);
        }

        $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $rawQuery);
        $pattern = '%' . $escaped . '%';
        $stmt = $pdo->prepare(
            "SELECT username, stats_json, game_states_json
             FROM users
             WHERE username != ? AND LOWER(username) LIKE LOWER(?) ESCAPE '\\\\'
             ORDER BY username ASC
             LIMIT 15"
        );
        $stmt->execute([$meRow['username'], $pattern]);
        $matched = $stmt->fetchAll() ?: [];

        $relStmt = $pdo->prepare('SELECT user_low, user_high, requester_username, status FROM friendships WHERE user_low = ? OR user_high = ?');
        $relStmt->execute([$meRow['username'], $meRow['username']]);
        $relMap = [];
        foreach ($relStmt->fetchAll() ?: [] as $rel) {
            $other = ($rel['user_low'] === $meRow['username']) ? $rel['user_high'] : $rel['user_low'];
            if ($rel['status'] === 'accepted') {
                $relMap[$other] = 'friends';
            } elseif ($rel['requester_username'] === $meRow['username']) {
                $relMap[$other] = 'outgoing';
            } else {
                $relMap[$other] = 'incoming';
            }
        }

        $results = [];
        foreach ($matched as $u) {
            $row = [
                'username' => (string)$u['username'],
                'currentStreak' => friendsGetPersonalStreak($u),
                'relation' => $relMap[$u['username']] ?? 'none',
            ];
            $av = friendsExtractAvatar($u);
            if ($av !== null) {
                $row['avatar'] = $av;
            }
            $results[] = $row;
        }
        sendJson(200, ['results' => $results]);
    }

    // 3. POST /api/friends/request
    if ($route === 'friends/request' && $method === 'POST') {
        $meRow = friendsGetAuthUser($pdo);
        if (!$meRow) {
            sendJson(401, ['error' => 'برای افزودن دوست ابتدا وارد حساب کاربری شوید.']);
        }
        $target = isset($body['targetUsername']) && is_string($body['targetUsername']) ? trim($body['targetUsername']) : '';
        if ($target === '' || mb_strlen($target, 'UTF-8') < 2 || mb_strlen($target, 'UTF-8') > 30) {
            sendJson(400, ['error' => 'نام کاربری دوست معتبر نیست.']);
        }
        if ($target === $meRow['username']) {
            sendJson(400, ['error' => 'نمی‌توانید خودتان را به لیست دوستان اضافه کنید.']);
        }

        $uStmt = $pdo->prepare('SELECT username FROM users WHERE username = ?');
        $uStmt->execute([$target]);
        $targetRow = $uStmt->fetch();
        if (!$targetRow) {
            sendJson(404, ['error' => 'کاربری با این نام در کلمباز پیدا نشد.']);
        }

        [$low, $high] = friendsCanonicalPair($meRow['username'], $targetRow['username']);
        $exStmt = $pdo->prepare('SELECT * FROM friendships WHERE user_low = ? AND user_high = ?');
        $exStmt->execute([$low, $high]);
        $existing = $exStmt->fetch();

        $nowIso = gmdate('Y-m-d\TH:i:s\Z');
        $todayKey = friendsTehranTodayKey();

        if ($existing) {
            if ($existing['status'] === 'accepted') {
                sendJson(200, ['ok' => true, 'relation' => 'friends', 'message' => 'شما همین الان با هم دوست هستید.']);
            }
            if ($existing['requester_username'] !== $meRow['username']) {
                $upd = $pdo->prepare("UPDATE friendships SET status = 'accepted', accepted_date = ?, updated_at = ? WHERE user_low = ? AND user_high = ?");
                $upd->execute([$todayKey, $nowIso, $low, $high]);
                sendJson(200, ['ok' => true, 'relation' => 'friends', 'message' => "درخواست دوستی «{$targetRow['username']}» تایید شد و به دوستان شما اضافه شد!"]);
            }
            sendJson(200, ['ok' => true, 'relation' => 'outgoing', 'message' => "درخواست دوستی شما برای «{$targetRow['username']}» قبلاً ارسال شده است."]);
        }

        $ins = $pdo->prepare(
            "INSERT INTO friendships (user_low, user_high, requester_username, status, best_streak, accepted_date, created_at, updated_at)
             VALUES (?, ?, ?, 'pending', 0, NULL, ?, ?)"
        );
        $ins->execute([$low, $high, $meRow['username'], $nowIso, $nowIso]);
        sendJson(201, ['ok' => true, 'relation' => 'outgoing', 'message' => "درخواست دوستی برای «{$targetRow['username']}» ارسال شد."]);
    }

    // 4. POST /api/friends/respond
    if ($route === 'friends/respond' && $method === 'POST') {
        $meRow = friendsGetAuthUser($pdo);
        if (!$meRow) {
            sendJson(401, ['error' => 'ابتدا وارد حساب کاربری شوید.']);
        }
        $requester = isset($body['requesterUsername']) && is_string($body['requesterUsername']) ? trim($body['requesterUsername']) : '';
        $action = ($body['action'] ?? '') === 'accept' || ($body['action'] ?? '') === 'decline' ? $body['action'] : '';
        if ($requester === '' || $action === '') {
            sendJson(400, ['error' => 'پارامترهای پاسخ به درخواست دوستی معتبر نیست.']);
        }

        [$low, $high] = friendsCanonicalPair($meRow['username'], $requester);
        $exStmt = $pdo->prepare('SELECT * FROM friendships WHERE user_low = ? AND user_high = ?');
        $exStmt->execute([$low, $high]);
        $existing = $exStmt->fetch();

        if (!$existing || $existing['status'] !== 'pending' || $existing['requester_username'] !== $requester) {
            sendJson(404, ['error' => 'درخواست دوستی در حال انتظاری از این کاربر یافت نشد.']);
        }

        $nowIso = gmdate('Y-m-d\TH:i:s\Z');
        $todayKey = friendsTehranTodayKey();

        if ($action === 'accept') {
            $upd = $pdo->prepare("UPDATE friendships SET status = 'accepted', accepted_date = ?, updated_at = ? WHERE user_low = ? AND user_high = ?");
            $upd->execute([$todayKey, $nowIso, $low, $high]);
            sendJson(200, ['ok' => true, 'relation' => 'friends', 'message' => "«{$requester}» به لیست دوستان شما اضافه شد!"]);
        }

        $del = $pdo->prepare('DELETE FROM friendships WHERE user_low = ? AND user_high = ?');
        $del->execute([$low, $high]);
        sendJson(200, ['ok' => true, 'relation' => 'none', 'message' => "درخواست دوستی «{$requester}» رد شد."]);
    }

    // 5. POST /api/friends/remove
    if ($route === 'friends/remove' && $method === 'POST') {
        $meRow = friendsGetAuthUser($pdo);
        if (!$meRow) {
            sendJson(401, ['error' => 'ابتدا وارد حساب کاربری شوید.']);
        }
        $target = isset($body['targetUsername']) && is_string($body['targetUsername']) ? trim($body['targetUsername']) : '';
        if ($target === '' || $target === $meRow['username']) {
            sendJson(400, ['error' => 'نام کاربری معتبر نیست.']);
        }
        [$low, $high] = friendsCanonicalPair($meRow['username'], $target);
        $del = $pdo->prepare('DELETE FROM friendships WHERE user_low = ? AND user_high = ?');
        $del->execute([$low, $high]);
        sendJson(200, ['ok' => true, 'message' => "«{$target}» از لیست حذف شد."]);
    }

    // 6. POST /api/friends/nudge
    if ($route === 'friends/nudge' && $method === 'POST') {
        $meRow = friendsGetAuthUser($pdo);
        if (!$meRow) {
            sendJson(401, ['error' => 'برای ارسال تلنگر ابتدا وارد حساب کاربری شوید.']);
        }
        $nudgeAll = !empty($body['nudgeAll']);
        $target = isset($body['targetUsername']) && is_string($body['targetUsername']) ? trim($body['targetUsername']) : '';
        if (!$nudgeAll && $target === '') {
            sendJson(400, ['error' => 'دوست مورد نظر برای تلنگر مشخص نشده است.']);
        }

        $todayKey = friendsTehranTodayKey();
        $nowIso = gmdate('Y-m-d\TH:i:s\Z');
        $summary = friendsBuildSummary($pdo, $meRow, $todayKey, $nowIso, false);

        if ($nudgeAll) {
            $candidates = $summary['friends'];
        } else {
            $candidates = [];
            foreach ($summary['friends'] as $f) {
                if ($f['username'] === $target) {
                    $candidates[] = $f;
                    break;
                }
            }
            if (count($candidates) === 0) {
                sendJson(404, ['error' => 'این کاربر در لیست دوستان شما نیست.']);
            }
        }

        $insertSql = $engine === 'mysql'
            ? 'INSERT IGNORE INTO friend_nudges (from_username, to_username, date_key, title, message, icon_path, created_at, delivered_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL)'
            : 'INSERT OR IGNORE INTO friend_nudges (from_username, to_username, date_key, title, message, icon_path, created_at, delivered_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL)';
        $insStmt = $pdo->prepare($insertSql);
        $subsStmt = $pdo->prepare('SELECT endpoint_hash, endpoint, p256dh, auth FROM push_subscriptions WHERE username = ?');
        $delSubStmt = $pdo->prepare('DELETE FROM push_subscriptions WHERE endpoint_hash = ?');

        $vapid = null;
        $configPath = __DIR__ . '/db-config.php';
        $config = file_exists($configPath) ? require $configPath : [];

        $nudged = [];
        $pushSent = 0;
        $alreadyNudged = 0;
        $alreadySolved = 0;

        foreach ($candidates as $friend) {
            if (!empty($friend['friendSolvedToday'])) {
                $alreadySolved++;
                continue;
            }
            if (!empty($friend['nudgedToday'])) {
                $alreadyNudged++;
                continue;
            }

            $copy = friendsBuildNudgeCopy($meRow['username'], (int)$friend['currentStreak']);
            $insStmt->execute([
                $meRow['username'],
                $friend['username'],
                $todayKey,
                $copy['title'],
                $copy['body'],
                $copy['iconPath'],
                $nowIso,
            ]);
            if ($insStmt->rowCount() === 0) {
                $alreadyNudged++;
                continue;
            }

            $nudged[] = $friend['username'];

            $subsStmt->execute([$friend['username']]);
            $subs = $subsStmt->fetchAll() ?: [];
            if (count($subs) > 0) {
                if ($vapid === null) {
                    try {
                        $vapid = getOrCreateVapidKeys($pdo, is_array($config) ? $config : []);
                    } catch (Throwable $e) {
                        $vapid = false;
                    }
                }
                if (is_array($vapid)) {
                    $pushPayload = [
                        'title' => $copy['title'],
                        'body' => $copy['body'],
                        'icon' => $copy['iconPath'],
                        'badge' => '/notification-badge-96.png',
                        'tag' => 'kalambaz-friend-nudge',
                        'url' => '/',
                    ];
                    foreach ($subs as $sub) {
                        try {
                            $pRes = dispatchWebPushMessage(
                                (string)$sub['endpoint'],
                                $vapid,
                                $pushPayload,
                                (string)($sub['p256dh'] ?? ''),
                                (string)($sub['auth'] ?? ''),
                                43200,
                                'kalambaz-nudge'
                            );
                            if (!empty($pRes['ok'])) {
                                $pushSent++;
                            } elseif (!empty($pRes['expired'])) {
                                $delSubStmt->execute([$sub['endpoint_hash']]);
                            }
                        } catch (Throwable $e) {
                            // Keep nudge recorded
                        }
                    }
                }
            }
        }

        if (count($nudged) === 1) {
            $msg = "تلنگر برای «{$nudged[0]}» ارسال شد! 🔔";
        } elseif (count($nudged) > 1) {
            $cntFa = friendsFormatPersianNumber(count($nudged));
            $msg = "تلنگر برای {$cntFa} دوست ارسال شد! 🔔";
        } elseif ($alreadyNudged > 0) {
            $msg = 'امروز قبلاً برای این دوستان تلنگر فرستاده‌اید.';
        } else {
            $msg = 'همه دوستانتان امروز بازی کرده‌اند! 🎉';
        }

        sendJson(200, [
            'ok' => true,
            'nudgedUsernames' => $nudged,
            'pushSent' => $pushSent,
            'alreadyNudged' => $alreadyNudged,
            'alreadySolved' => $alreadySolved,
            'message' => $msg,
        ]);
    }

    // 7. POST /api/push/pending-notification
    if ($route === 'push/pending-notification' && $method === 'POST') {
        $epCheck = validatePushEndpointUrl($body['endpoint'] ?? null);
        if (!$epCheck['valid']) {
            sendJson(400, ['hasNotification' => false]);
        }
        $endpointHash = hash('sha256', $epCheck['endpoint']);
        $subStmt = $pdo->prepare('SELECT username FROM push_subscriptions WHERE endpoint_hash = ?');
        $subStmt->execute([$endpointHash]);
        $subRow = $subStmt->fetch();
        if (!$subRow || empty($subRow['username'])) {
            sendJson(200, ['hasNotification' => false]);
        }

        $todayKey = friendsTehranTodayKey();
        $nStmt = $pdo->prepare(
            'SELECT id, title, message, icon_path
             FROM friend_nudges
             WHERE to_username = ? AND date_key = ? AND delivered_at IS NULL
             ORDER BY id DESC
             LIMIT 1'
        );
        $nStmt->execute([(string)$subRow['username'], $todayKey]);
        $nRow = $nStmt->fetch();
        if (!$nRow) {
            sendJson(200, ['hasNotification' => false]);
        }

        $upd = $pdo->prepare('UPDATE friend_nudges SET delivered_at = ? WHERE id = ?');
        $upd->execute([gmdate('Y-m-d\TH:i:s\Z'), (int)$nRow['id']]);

        sendJson(200, [
            'hasNotification' => true,
            'title' => (string)$nRow['title'],
            'body' => (string)$nRow['message'],
            'icon' => !empty($nRow['icon_path']) ? (string)$nRow['icon_path'] : '/notif-icon-fire.png',
            'tag' => 'kalambaz-nudge-' . (int)$nRow['id'],
            'url' => '/',
        ]);
    }

    return false;
}
