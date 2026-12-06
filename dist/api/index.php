<?php
/**
 * Kalambaz (کلمه‌باز) — Production PHP API Backend for cPanel (MySQL & SQLite)
 * Supports:
 *   GET  /api/health
 *   POST /api/auth/signup
 *   POST /api/auth/login
 *   GET  /api/auth/me
 *   PUT  /api/user/sync
 *   GET  /api/push/public-key
 *   POST /api/push/subscribe
 *   POST /api/push/unsubscribe
 */

require_once __DIR__ . '/web-push-lib.php';
require_once __DIR__ . '/admin-lib.php';
require_once __DIR__ . '/friends-lib.php';

$route = isset($_GET['route']) ? trim((string)$_GET['route'], '/') : '';
if ($route === '') {
    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '';
    if (preg_match('#/api/(.*)$#', $uriPath, $matches)) {
        $route = trim($matches[1], '/');
    }
}

$isAdminRoute = ($route === 'admin' || strpos($route, 'admin/') === 0);
$isNonJsonPublicRoute = ($route === 'social/rss' || strpos($route, 'social/media/') === 0);

if (!$isNonJsonPublicRoute) {
    header('Content-Type: application/json; charset=utf-8');
}
if (!$isAdminRoute) {
    header('Access-Control-Allow-Origin: *');
} else {
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if ($origin !== '' && $host !== '') {
        $parsedOrigin = parse_url($origin);
        $originHost = ($parsedOrigin['host'] ?? '') . (isset($parsedOrigin['port']) ? ':' . $parsedOrigin['port'] : '');
        if ($originHost !== '' && strcasecmp($originHost, $host) === 0) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Vary: Origin');
        }
    }
}
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function sendJson(int $status, array $payload): void {
    header('Content-Type: application/json; charset=utf-8', true);
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

const REFERRAL_REWARD_POINTS = 100;

function getDefaultStats(): array {
    return [
        'gamesPlayed' => 0,
        'gamesWon' => 0,
        'currentStreak' => 0,
        'maxStreak' => 0,
        'lastPlayedDate' => '',
        'guessDistribution' => [
            '1' => 0,
            '2' => 0,
            '3' => 0,
            '4' => 0,
            '5' => 0,
            '6' => 0,
        ],
        'points' => 50,
        'starterBonusGranted' => true,
        'referralsCount' => 0,
        'referralPointsEarned' => 0,
        'streakFreezes' => 3,
        'frozenDates' => [],
    ];
}

function getDatabaseConnection(): array {
    $configPath = __DIR__ . '/db-config.php';
    $config = file_exists($configPath) ? require $configPath : [];

    $dbHost = trim((string)($config['DB_HOST'] ?? 'localhost'));
    $dbPort = trim((string)($config['DB_PORT'] ?? '3306'));
    $dbName = trim((string)($config['DB_NAME'] ?? ''));
    $dbUser = trim((string)($config['DB_USER'] ?? ''));
    $dbPass = (string)($config['DB_PASS'] ?? '');

    if ($dbName !== '' && $dbUser !== '') {
        $dsn = "mysql:host={$dbHost};port={$dbPort};dbname={$dbName};charset=utf8mb4";
        $pdo = new PDO($dsn, $dbUser, $dbPass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS users (
                username VARCHAR(64) PRIMARY KEY,
                password_hash VARCHAR(255) NOT NULL,
                session_token VARCHAR(128) DEFAULT NULL,
                stats_json LONGTEXT NOT NULL,
                game_states_json LONGTEXT NOT NULL,
                created_at VARCHAR(40) NOT NULL,
                updated_at VARCHAR(40) NOT NULL,
                INDEX idx_users_session_token (session_token)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        ");

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS referrals (
                invitee_username VARCHAR(64) PRIMARY KEY,
                referrer_username VARCHAR(64) NOT NULL,
                reward_points INT NOT NULL DEFAULT 100,
                created_at VARCHAR(40) NOT NULL,
                INDEX idx_referrals_referrer (referrer_username)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        ");

        return [$pdo, 'mysql'];
    }

    // Automatic fallback to SQLite in api/storage/ if MySQL is not configured yet
    $storageDir = __DIR__ . '/storage';
    if (!is_dir($storageDir)) {
        @mkdir($storageDir, 0755, true);
    }
    $htaccessPath = $storageDir . '/.htaccess';
    if (!file_exists($htaccessPath)) {
        @file_put_contents($htaccessPath, "Deny from all\n");
    }

    $sqlitePath = $storageDir . '/kalambaz.sqlite';
    $pdo = new PDO('sqlite:' . $sqlitePath, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS users (
            username TEXT PRIMARY KEY,
            password_hash TEXT NOT NULL,
            session_token TEXT,
            stats_json TEXT NOT NULL,
            game_states_json TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_users_session_token ON users(session_token);
        CREATE TABLE IF NOT EXISTS referrals (
            invitee_username TEXT PRIMARY KEY,
            referrer_username TEXT NOT NULL,
            reward_points INTEGER NOT NULL DEFAULT 100,
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_username);
    ");

    return [$pdo, 'sqlite'];
}

function getBearerToken(): string {
    $authHeader = '';
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    } elseif (function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        foreach ($headers as $key => $val) {
            if (strtolower($key) === 'authorization') {
                $authHeader = $val;
                break;
            }
        }
    }

    if (stripos($authHeader, 'Bearer ') === 0) {
        return trim(substr($authHeader, 7));
    }
    return '';
}

function getUserReferralTotals(?PDO $pdo, string $username): array {
    if ($pdo === null || $username === '') {
        return ['count' => 0, 'totalPoints' => 0];
    }
    $stmt = $pdo->prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(reward_points), 0) AS total FROM referrals WHERE referrer_username = ?');
    $stmt->execute([$username]);
    $row = $stmt->fetch();
    return [
        'count' => max(0, (int)($row['cnt'] ?? 0)),
        'totalPoints' => max(0, (int)($row['total'] ?? 0)),
    ];
}

function formatUserAccount(array $row, ?PDO $pdo = null): array {
    $defaultStats = getDefaultStats();
    $decodedStats = json_decode($row['stats_json'] ?? '{}', true);
    $refTotals = getUserReferralTotals($pdo, (string)($row['username'] ?? ''));

    if (is_array($decodedStats)) {
        $hadStarterBonus = !empty($decodedStats['starterBonusGranted']);
        $storedRefPoints = max(0, (int)($decodedStats['referralPointsEarned'] ?? 0));
        $uncreditedRefDelta = max(0, $refTotals['totalPoints'] - $storedRefPoints);
        $basePoints = max(0, (int)($decodedStats['points'] ?? 0));
        $stats = array_replace_recursive($defaultStats, $decodedStats);
        $stats['points'] = ($hadStarterBonus ? $basePoints : ($basePoints + 50)) + $uncreditedRefDelta;
        $stats['starterBonusGranted'] = true;
        $stats['referralsCount'] = $refTotals['count'];
        $stats['referralPointsEarned'] = $refTotals['totalPoints'];

        $needsPersist = !$hadStarterBonus
            || $uncreditedRefDelta > 0
            || (int)($decodedStats['referralsCount'] ?? 0) !== $refTotals['count']
            || $storedRefPoints !== $refTotals['totalPoints'];

        if ($needsPersist && $pdo !== null && !empty($row['username'])) {
            $upd = $pdo->prepare('UPDATE users SET stats_json = ?, updated_at = ? WHERE username = ?');
            $upd->execute([
                json_encode($stats, JSON_UNESCAPED_UNICODE),
                gmdate('Y-m-d\TH:i:s\Z'),
                $row['username'],
            ]);
        }
    } else {
        $stats = $defaultStats;
        $stats['referralsCount'] = $refTotals['count'];
        $stats['referralPointsEarned'] = $refTotals['totalPoints'];
        $stats['points'] = 50 + $refTotals['totalPoints'];
    }

    $decodedStates = json_decode($row['game_states_json'] ?? '{}', true);
    $gameStates = is_array($decodedStates) ? $decodedStates : new stdClass();

    return [
        'username' => $row['username'],
        'stats' => $stats,
        'gameStates' => $gameStates,
        'createdAt' => $row['created_at'],
    ];
}

try {
    [$pdo, $engine] = getDatabaseConnection();
    ensurePushTables($pdo, $engine);
    ensureAdminTablesPhp($pdo, $engine);
    ensureFriendTablesPhp($pdo, $engine);
} catch (Throwable $e) {
    sendJson(500, [
        'error' => 'خطا در اتصال به دیتابیس هاست. لطفاً تنظیمات فایل api/db-config.php را بررسی کنید.',
    ]);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$rawBody = file_get_contents('php://input');
$body = json_decode($rawBody ?: '{}', true);
if (!is_array($body)) {
    $body = [];
}

if (handleAdminAndConfigRoutes($pdo, $engine, $route, $method, $body)) {
    exit;
}
if (handleFriendRoutesPhp($pdo, $engine, $route, $method, $body)) {
    exit;
}

// 1. GET /api/health
if ($route === 'health' && $method === 'GET') {
    $stmt = $pdo->query('SELECT COUNT(*) AS cnt FROM users');
    $row = $stmt->fetch();
    sendJson(200, [
        'status' => 'ok',
        'engine' => $engine,
        'totalUsers' => (int)($row['cnt'] ?? 0),
    ]);
}

// 2. POST /api/auth/signup
if ($route === 'auth/signup' && $method === 'POST') {
    $username = isset($body['username']) && is_string($body['username']) ? trim($body['username']) : '';
    $password = isset($body['password']) && is_string($body['password']) ? $body['password'] : '';

    if ($username === '' || mb_strlen($username, 'UTF-8') < 2) {
        sendJson(400, ['error' => 'نام کاربری باید حداقل ۲ نویسه باشد.']);
    }
    if (mb_strlen($username, 'UTF-8') > 30) {
        sendJson(400, ['error' => 'نام کاربری نمی‌تواند بیشتر از ۳۰ نویسه باشد.']);
    }
    if ($password === '' || mb_strlen($password, 'UTF-8') < 4) {
        sendJson(400, ['error' => 'رمز عبور باید حداقل ۴ نویسه باشد.']);
    }

    $checkStmt = $pdo->prepare('SELECT username FROM users WHERE username = ?');
    $checkStmt->execute([$username]);
    if ($checkStmt->fetch()) {
        sendJson(409, ['error' => 'این نام کاربری قبلاً ثبت شده است. لطفاً وارد شوید.']);
    }

    $rawReferredBy = isset($body['referredBy']) && is_string($body['referredBy']) ? trim($body['referredBy']) : '';
    $validReferrerCandidate = (
        $rawReferredBy !== ''
        && mb_strlen($rawReferredBy, 'UTF-8') >= 2
        && mb_strlen($rawReferredBy, 'UTF-8') <= 30
        && $rawReferredBy !== $username
    ) ? $rawReferredBy : '';

    $now = gmdate('Y-m-d\TH:i:s\Z');
    $passwordHash = password_hash($password, PASSWORD_DEFAULT);
    $sessionToken = bin2hex(random_bytes(32));

    $defaultStats = getDefaultStats();
    if (isset($body['stats']) && is_array($body['stats'])) {
        $incomingHadBonus = !empty($body['stats']['starterBonusGranted']);
        $incomingPoints = max(0, (int)($body['stats']['points'] ?? 0));
        $initialStats = array_replace_recursive($defaultStats, $body['stats']);
        $initialStats['points'] = $incomingHadBonus ? $incomingPoints : ($incomingPoints + 50);
        $initialStats['starterBonusGranted'] = true;
        $initialStats['referralsCount'] = 0;
        $initialStats['referralPointsEarned'] = 0;
    } else {
        $initialStats = $defaultStats;
    }
    $initialGameStates = isset($body['gameStates']) && is_array($body['gameStates'])
        ? $body['gameStates']
        : new stdClass();

    $insertStmt = $pdo->prepare('
        INSERT INTO users (username, password_hash, session_token, stats_json, game_states_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ');
    $insertStmt->execute([
        $username,
        $passwordHash,
        $sessionToken,
        json_encode($initialStats, JSON_UNESCAPED_UNICODE),
        json_encode($initialGameStates, JSON_UNESCAPED_UNICODE),
        $now,
        $now,
    ]);

    $referralApplied = false;
    if ($validReferrerCandidate !== '') {
        $refUserStmt = $pdo->prepare('SELECT * FROM users WHERE username = ?');
        $refUserStmt->execute([$validReferrerCandidate]);
        $referrerRow = $refUserStmt->fetch();
        if ($referrerRow) {
            $refInsertSql = $engine === 'mysql'
                ? 'INSERT IGNORE INTO referrals (invitee_username, referrer_username, reward_points, created_at) VALUES (?, ?, ?, ?)'
                : 'INSERT OR IGNORE INTO referrals (invitee_username, referrer_username, reward_points, created_at) VALUES (?, ?, ?, ?)';
            $refInsertStmt = $pdo->prepare($refInsertSql);
            $refInsertStmt->execute([$username, $referrerRow['username'], REFERRAL_REWARD_POINTS, $now]);
            if ($refInsertStmt->rowCount() > 0) {
                formatUserAccount($referrerRow, $pdo);
                $referralApplied = true;
            }
        }
    }

    $fetchStmt = $pdo->prepare('SELECT * FROM users WHERE username = ?');
    $fetchStmt->execute([$username]);
    $createdRow = $fetchStmt->fetch();

    sendJson(201, [
        'account' => formatUserAccount($createdRow, $pdo),
        'token' => $sessionToken,
        'referralApplied' => $referralApplied,
    ]);
}

// 3. POST /api/auth/login
if ($route === 'auth/login' && $method === 'POST') {
    $username = isset($body['username']) && is_string($body['username']) ? trim($body['username']) : '';
    $password = isset($body['password']) && is_string($body['password']) ? $body['password'] : '';

    if ($username === '') {
        sendJson(400, ['error' => 'لطفاً نام کاربری را وارد کنید.']);
    }
    if ($password === '') {
        sendJson(400, ['error' => 'لطفاً رمز عبور را وارد کنید.']);
    }

    $stmt = $pdo->prepare('SELECT * FROM users WHERE username = ?');
    $stmt->execute([$username]);
    $userRow = $stmt->fetch();

    if (!$userRow) {
        sendJson(404, ['error' => 'حساب کاربری با این نام یافت نشد. می‌توانید ثبت‌نام کنید.']);
    }

    if (!password_verify($password, $userRow['password_hash'])) {
        sendJson(401, ['error' => 'رمز عبور وارد شده نادرست است.']);
    }

    $sessionToken = !empty($userRow['session_token']) ? $userRow['session_token'] : bin2hex(random_bytes(32));
    $now = gmdate('Y-m-d\TH:i:s\Z');

    $updStmt = $pdo->prepare('UPDATE users SET session_token = ?, updated_at = ? WHERE username = ?');
    $updStmt->execute([$sessionToken, $now, $username]);

    sendJson(200, [
        'account' => formatUserAccount($userRow, $pdo),
        'token' => $sessionToken,
    ]);
}

// 4. GET /api/auth/me
if ($route === 'auth/me' && $method === 'GET') {
    $token = getBearerToken();
    if ($token === '') {
        sendJson(401, ['error' => 'توکن احراز هویت یافت نشد.']);
    }

    $stmt = $pdo->prepare('SELECT * FROM users WHERE session_token = ?');
    $stmt->execute([$token]);
    $userRow = $stmt->fetch();

    if (!$userRow) {
        sendJson(401, ['error' => 'نشست کاربری معتبر نیست.']);
    }

    sendJson(200, [
        'account' => formatUserAccount($userRow, $pdo),
    ]);
}

// 5. PUT /api/user/sync
if ($route === 'user/sync' && ($method === 'PUT' || $method === 'POST')) {
    $token = getBearerToken();
    if ($token === '') {
        sendJson(401, ['error' => 'توکن احراز هویت یافت نشد.']);
    }

    $stmt = $pdo->prepare('SELECT * FROM users WHERE session_token = ?');
    $stmt->execute([$token]);
    $userRow = $stmt->fetch();

    if (!$userRow) {
        sendJson(401, ['error' => 'نشست کاربری معتبر نیست.']);
    }

    $defaultStats = getDefaultStats();
    $refTotals = getUserReferralTotals($pdo, (string)$userRow['username']);
    if (isset($body['stats']) && is_array($body['stats'])) {
        $clientKnownRefPts = max(0, (int)($body['stats']['referralPointsEarned'] ?? 0));
        $unseenRefBonus = max(0, $refTotals['totalPoints'] - $clientKnownRefPts);
        $updatedStats = array_replace_recursive($defaultStats, $body['stats']);
        $updatedStats['points'] = max(0, (int)($body['stats']['points'] ?? 0)) + $unseenRefBonus;
        $updatedStats['starterBonusGranted'] = true;
        $updatedStats['referralsCount'] = $refTotals['count'];
        $updatedStats['referralPointsEarned'] = $refTotals['totalPoints'];
    } else {
        $updatedStats = formatUserAccount($userRow, $pdo)['stats'];
    }

    $updatedGameStates = isset($body['gameStates']) && is_array($body['gameStates'])
        ? $body['gameStates']
        : json_decode($userRow['game_states_json'], true);

    $now = gmdate('Y-m-d\TH:i:s\Z');
    $updStmt = $pdo->prepare('
        UPDATE users SET stats_json = ?, game_states_json = ?, updated_at = ? WHERE username = ?
    ');
    $updStmt->execute([
        json_encode($updatedStats, JSON_UNESCAPED_UNICODE),
        json_encode($updatedGameStates, JSON_UNESCAPED_UNICODE),
        $now,
        $userRow['username'],
    ]);

    $freshStmt = $pdo->prepare('SELECT * FROM users WHERE username = ?');
    $freshStmt->execute([$userRow['username']]);
    $freshRow = $freshStmt->fetch();

    sendJson(200, [
        'ok' => true,
        'account' => formatUserAccount($freshRow, $pdo),
    ]);
}

// 6. GET /api/push/public-key — returns the public VAPID key for browser PushManager.subscribe
if ($route === 'push/public-key' && $method === 'GET') {
    try {
        $configPath = __DIR__ . '/db-config.php';
        $config = file_exists($configPath) ? require $configPath : [];
        $vapid = getOrCreateVapidKeys($pdo, $config);
        sendJson(200, [
            'publicKey' => $vapid['publicKey'],
        ]);
    } catch (Throwable $e) {
        sendJson(500, ['error' => 'خطا در تولید کلید اعلان سرور.']);
    }
}

// 7. POST /api/push/subscribe — save or update a browser Web Push subscription
if ($route === 'push/subscribe' && $method === 'POST') {
    $epCheck = validatePushEndpointUrl($body['endpoint'] ?? null);
    if (!$epCheck['valid']) {
        sendJson(400, ['error' => $epCheck['error']]);
    }

    $keys = isset($body['keys']) && is_array($body['keys']) ? $body['keys'] : [];
    $keyCheck = validatePushKeys($keys['p256dh'] ?? null, $keys['auth'] ?? null);
    if (!$keyCheck['valid']) {
        sendJson(400, ['error' => $keyCheck['error']]);
    }

    // Optionally link subscription to authenticated user when Bearer token is present
    $linkedUsername = null;
    $token = getBearerToken();
    if ($token !== '') {
        $uStmt = $pdo->prepare('SELECT username FROM users WHERE session_token = ?');
        $uStmt->execute([$token]);
        $uRow = $uStmt->fetch();
        if ($uRow && !empty($uRow['username'])) {
            $linkedUsername = (string)$uRow['username'];
        }
    }

    $endpoint = $epCheck['endpoint'];
    $endpointHash = hash('sha256', $endpoint);
    $now = gmdate('Y-m-d\TH:i:s\Z');

    $existingStmt = $pdo->prepare('SELECT endpoint_hash, username FROM push_subscriptions WHERE endpoint_hash = ?');
    $existingStmt->execute([$endpointHash]);
    $existing = $existingStmt->fetch();

    if ($existing) {
        $finalUsername = $linkedUsername !== null ? $linkedUsername : ($existing['username'] ?? null);
        $upd = $pdo->prepare('
            UPDATE push_subscriptions
            SET endpoint = ?, p256dh = ?, auth = ?, username = ?, updated_at = ?
            WHERE endpoint_hash = ?
        ');
        $upd->execute([
            $endpoint,
            $keyCheck['p256dh'],
            $keyCheck['auth'],
            $finalUsername,
            $now,
            $endpointHash,
        ]);
    } else {
        $ins = $pdo->prepare('
            INSERT INTO push_subscriptions (endpoint_hash, endpoint, p256dh, auth, username, created_at, updated_at, last_pushed_date)
            VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
        ');
        $ins->execute([
            $endpointHash,
            $endpoint,
            $keyCheck['p256dh'],
            $keyCheck['auth'],
            $linkedUsername,
            $now,
            $now,
        ]);
    }

    sendJson(200, ['ok' => true, 'subscribed' => true]);
}

// 8. POST /api/push/unsubscribe — remove a browser Web Push subscription
if ($route === 'push/unsubscribe' && $method === 'POST') {
    $epCheck = validatePushEndpointUrl($body['endpoint'] ?? null);
    if (!$epCheck['valid']) {
        sendJson(400, ['error' => $epCheck['error']]);
    }

    $endpointHash = hash('sha256', $epCheck['endpoint']);
    $del = $pdo->prepare('DELETE FROM push_subscriptions WHERE endpoint_hash = ?');
    $del->execute([$endpointHash]);

    sendJson(200, ['ok' => true, 'subscribed' => false]);
}

// 8b. POST /api/push/test-self — send a real RFC 8291 encrypted push notification to the requesting device
if ($route === 'push/test-self' && $method === 'POST') {
    $epCheck = validatePushEndpointUrl($body['endpoint'] ?? null);
    if (!$epCheck['valid']) {
        sendJson(400, ['error' => $epCheck['error']]);
    }

    $endpointHash = hash('sha256', $epCheck['endpoint']);
    $subStmt = $pdo->prepare('SELECT endpoint_hash, endpoint, p256dh, auth, username FROM push_subscriptions WHERE endpoint_hash = ?');
    $subStmt->execute([$endpointHash]);
    $sub = $subStmt->fetch();
    if (!$sub) {
        sendJson(404, ['error' => 'اشتراک اعلان برای این دستگاه ثبت نشده است.']);
    }

    try {
        $configPath = __DIR__ . '/db-config.php';
        $config = file_exists($configPath) ? require $configPath : [];
        $vapid = getOrCreateVapidKeys($pdo, is_array($config) ? $config : []);
        $displayName = !empty($sub['username']) && trim((string)$sub['username']) !== ''
            ? trim((string)$sub['username'])
            : 'دوست عزیز';
        $payload = [
            'title' => '🥦 اعلان پس‌زمینه کلمباز فعال است',
            'body' => "{$displayName}، این اعلان مستقیم از سرور ارسال شد و حتی با مرورگر بسته هم کار می‌کند.",
            'icon' => '/notif-icon-toxic.png',
            'badge' => '/notification-badge-96.png',
            'tag' => 'kalambaz-test',
            'url' => '/',
        ];

        $res = dispatchWebPushMessage(
            (string)$sub['endpoint'],
            $vapid,
            $payload,
            (string)($sub['p256dh'] ?? ''),
            (string)($sub['auth'] ?? ''),
            300,
            'kalambaz-test'
        );

        if (!empty($res['ok'])) {
            sendJson(200, ['ok' => true, 'status' => (int)$res['status']]);
        }
        if (!empty($res['expired'])) {
            $del = $pdo->prepare('DELETE FROM push_subscriptions WHERE endpoint_hash = ?');
            $del->execute([$endpointHash]);
            sendJson(410, [
                'ok' => false,
                'expired' => true,
                'error' => 'اشتراک اعلان این دستگاه منقضی شده بود؛ لطفاً اعلان را یک بار خاموش و روشن کنید.',
            ]);
        }

        sendJson(502, [
            'ok' => false,
            'status' => (int)($res['status'] ?? 0),
            'error' => 'سرویس‌دهنده اعلان پاسخ نداد؛ لطفاً دوباره امتحان کنید.',
        ]);
    } catch (Throwable $e) {
        sendJson(500, ['error' => 'خطا در ارسال اعلان آزمایشی سرور.']);
    }
}

// 9. GET /api/word-definition — public Persian dictionary lookup (fa.wiktionary.org -> fa.wikipedia.org)
if ($route === 'word-definition' && $method === 'GET') {
    $rawWord = isset($_GET['word']) ? trim((string)$_GET['word']) : '';
    $word = preg_replace('/[\x{064B}-\x{065F}\x{0670}]/u', '', $rawWord);
    $word = str_replace(['ي', 'ك'], ['ی', 'ک'], (string)$word);
    if (!preg_match('/^[\x{0600}-\x{06FF}\x{200C}]{2,16}$/u', $word)) {
        sendJson(400, ['error' => 'کلمه فارسی معتبر وارد نشده است.']);
    }

    $httpGetJson = function (string $url) {
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_MAXREDIRS => 3,
                CURLOPT_TIMEOUT => 5,
                CURLOPT_CONNECTTIMEOUT => 3,
                CURLOPT_HTTPHEADER => [
                    'Accept: application/json',
                    'User-Agent: Kalambaz/1.0 (https://kalambaz.ir)',
                ],
            ]);
            $body = curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($body !== false && $code >= 200 && $code < 300) {
                $decoded = json_decode($body, true);
                return is_array($decoded) ? $decoded : null;
            }
            return null;
        }
        $ctx = stream_context_create([
            'http' => [
                'method' => 'GET',
                'timeout' => 5,
                'header' => "Accept: application/json\r\nUser-Agent: Kalambaz/1.0 (https://kalambaz.ir)\r\n",
            ],
        ]);
        $body = @file_get_contents($url, false, $ctx);
        if ($body === false) return null;
        $decoded = json_decode($body, true);
        return is_array($decoded) ? $decoded : null;
    };

    $definition = null;

    // 1. Persian Wiktionary
    $wiktUrl = 'https://fa.wiktionary.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&titles=' . rawurlencode($word) . '&format=json';
    $wiktData = $httpGetJson($wiktUrl);
    if (is_array($wiktData) && isset($wiktData['query']['pages']) && is_array($wiktData['query']['pages'])) {
        $firstPage = reset($wiktData['query']['pages']);
        $extract = is_array($firstPage) && isset($firstPage['extract']) ? (string)$firstPage['extract'] : '';
        if ($extract !== '') {
            $lines = array_map('trim', preg_split('/\r?\n/', $extract) ?: []);
            $startIdx = 0;
            $endIdx = count($lines);
            foreach ($lines as $idx => $ln) {
                if (preg_match('/^==\s*فارسی\s*==$/u', $ln)) {
                    $startIdx = $idx + 1;
                    for ($j = $startIdx; $j < count($lines); $j++) {
                        if (preg_match('/^==[^=].*==$/u', $lines[$j])) {
                            $endIdx = $j;
                            break;
                        }
                    }
                    break;
                }
            }
            $posMap = [
                ['/اسم|نام/u', 'اسم'],
                ['/صفت/u', 'صفت'],
                ['/مصدر/u', 'مصدر'],
                ['/فعل/u', 'فعل'],
                ['/قید/u', 'قید'],
                ['/حرف/u', 'حرف'],
            ];
            $ignoredRe = '/منابع|برگردان|ترجمه|مترادف|هم‌معنی|متضاد|جستارهای وابسته|پیوند به بیرون|مشتقات|واژه‌های مرتبط|ریشه|تلفظ|آوایش|املا|نگارش|یادداشت|پانویس|مثال|کاربرد/u';
            $curHeading = '';
            $pos = null;
            $pron = null;
            $defs = [];
            for ($i = $startIdx; $i < $endIdx; $i++) {
                $ln = $lines[$i];
                if ($ln === '') continue;
                if (preg_match('/^={2,5}\s*(.+?)\s*={2,5}$/u', $ln, $hm)) {
                    $curHeading = trim($hm[1]);
                    if ($pos === null && !preg_match($ignoredRe, $curHeading)) {
                        foreach ($posMap as $pair) {
                            if (preg_match($pair[0], $curHeading)) {
                                $pos = $pair[1];
                                break;
                            }
                        }
                    }
                    continue;
                }
                if (preg_match('/آوایش|تلفظ/u', $curHeading)) {
                    if ($pron === null && mb_strlen($ln, 'UTF-8') <= 45) {
                        $pron = trim(str_replace(["\u{200E}", "\u{200F}"], '', $ln));
                    }
                    continue;
                }
                if ($curHeading !== '' && preg_match($ignoredRe, $curHeading)) continue;
                $clean = trim(preg_replace('/^[\s•·\-*–—۰-۹0-9.)]+/u', '', str_replace(["\u{200E}", "\u{200F}"], '', $ln)));
                $clean = preg_replace('/\s+/u', ' ', $clean);
                $strippedHead = trim(preg_replace('/[.:،؛!؟]/u', '', preg_replace('/\([^)]{1,24}\)/u', '', $clean)));
                if ($clean === '' || $strippedHead === $word || mb_strlen($strippedHead, 'UTF-8') < 3) continue;
                if (!preg_match('/[\x{0600}-\x{06FF}]{2,}/u', $clean)) continue;
                if (preg_match('/^\([^)]{1,14}$/u', $clean)) continue;
                if (mb_strlen($clean, 'UTF-8') > 220) {
                    $clean = trim(mb_substr($clean, 0, 217, 'UTF-8')) . '…';
                }
                if (!in_array($clean, $defs, true)) {
                    $defs[] = $clean;
                    if (count($defs) >= 3) break;
                }
            }
            if (count($defs) > 0) {
                $definition = [
                    'word' => $word,
                    'partOfSpeech' => $pos,
                    'pronunciation' => $pron,
                    'definitions' => $defs,
                    'source' => 'wiktionary',
                    'sourceLabel' => 'ویکی‌واژه فارسی',
                    'sourceUrl' => 'https://fa.wiktionary.org/wiki/' . rawurlencode($word),
                ];
            }
        }
    }

    // 2. Fallback: Persian Wikipedia summary
    if ($definition === null) {
        $wikiUrl = 'https://fa.wikipedia.org/api/rest_v1/page/summary/' . rawurlencode($word);
        $wikiData = $httpGetJson($wikiUrl);
        if (
            is_array($wikiData) &&
            ($wikiData['type'] ?? '') !== 'disambiguation' &&
            !empty($wikiData['extract'])
        ) {
            $raw = trim(preg_replace('/\s+/u', ' ', (string)$wikiData['extract']));
            if (mb_strlen($raw, 'UTF-8') >= 12 && preg_match('/[\x{0600}-\x{06FF}]{3,}/u', $raw)) {
                if (mb_strlen($raw, 'UTF-8') > 270) {
                    $raw = trim(mb_substr($raw, 0, 267, 'UTF-8')) . '…';
                }
                $title = !empty($wikiData['title']) ? (string)$wikiData['title'] : $word;
                $definition = [
                    'word' => $word,
                    'partOfSpeech' => null,
                    'pronunciation' => null,
                    'definitions' => [$raw],
                    'source' => 'wikipedia',
                    'sourceLabel' => 'ویکی‌پدیا فارسی',
                    'sourceUrl' => 'https://fa.wikipedia.org/wiki/' . rawurlencode($title),
                ];
            }
        }
    }

    sendJson(200, ['found' => $definition !== null, 'definition' => $definition]);
}

sendJson(404, ['error' => 'مسیر API یافت نشد.']);
