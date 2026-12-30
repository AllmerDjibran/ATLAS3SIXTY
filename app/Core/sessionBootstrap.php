<?php
// ==========================================
// SESSION BOOTSTRAP (dipakai semua endpoint, gantikan session_start() langsung)
// - Cookie sesi diperkuat (HttpOnly, SameSite=Lax, Secure saat HTTPS)
// - Security header dasar untuk semua respons
// - Token CSRF: dibuat per sesi, wajib untuk semua request selain GET/HEAD/OPTIONS
//   (dikirim lewat header X-CSRF-Token oleh utils.js, atau field "csrf" di form biasa).
//   File yang ingin menangani kegagalan CSRF sendiri (auth.php) mendefinisikan
//   PV_CSRF_MANUAL sebelum include file ini.
// - Role/status user di sesi disegarkan dari database setiap request, sehingga
//   perubahan role/status atau penghapusan akun oleh admin langsung berlaku.
// ==========================================
require_once __DIR__ . '/databaseConnection.php';
require_once __DIR__ . '/httpResponse.php';

/**
 * Deteksi HTTPS yang juga bekerja di balik reverse proxy.
 * ATLAS_FORCE_HTTPS=1 dipakai bila TLS diterminasi di depan aplikasi;
 * X-Forwarded-Proto hanya dipercaya saat ATLAS_TRUST_PROXY=1.
 */
function pv_requestIsHttps(): bool {
    $force = getenv('ATLAS_FORCE_HTTPS');
    if ($force !== false && $force !== '' && $force !== '0') {
        return true;
    }
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        return true;
    }
    if (getenv('ATLAS_TRUST_PROXY') === '1') {
        $proto = strtolower(trim(explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0]));
        if ($proto === 'https') {
            return true;
        }
    }
    return false;
}

if (session_status() === PHP_SESSION_NONE) {
    // Tanpa batas idle: sesi server tetap hidup selama cookie sesi masih ada di browser.
    ini_set('session.gc_maxlifetime', (string) (60 * 60 * 24 * 30));
    ini_set('session.gc_probability', '1');
    ini_set('session.gc_divisor', '1000');
    session_set_cookie_params([
        'httponly' => true,
        'samesite' => 'Lax',
        'secure'   => pv_requestIsHttps(),
    ]);
    session_start();
}

function pv_cspNonce(): string {
    static $nonce = null;
    if ($nonce === null) {
        $nonce = bin2hex(random_bytes(16));
    }
    return $nonce;
}

if (!headers_sent()) {
    // Jangan bocorkan versi PHP lewat header (bila expose_php aktif).
    header_remove('X-Powered-By');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    // Ke situs lain hanya origin yang dikirim (tile OpenStreetMap mewajibkan Referer)
    header('Referrer-Policy: strict-origin-when-cross-origin');
    $pvNonce = pv_cspNonce();
    header("Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-{$pvNonce}' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.tile.openstreetmap.org; connect-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'");
    if (pv_requestIsHttps()) {
        header('Strict-Transport-Security: max-age=31536000');
    }
}

// ---------- Sesi terikat pada proses server ----------
// php -S memakai satu proses untuk seluruh request (atau beberapa worker dengan
// induk yang sama bila PHP_CLI_SERVER_WORKERS > 1). PID proses itu dipakai sebagai
// penanda "server ini". Saat server dimatikan lalu dinyalakan lagi, penandanya
// berubah sehingga sesi login dari proses sebelumnya tidak berlaku dan pengguna
// wajib masuk ulang. SAPI lain (Apache/FPM) tidak diikat karena request bisa
// dilayani proses berbeda-beda.
function pv_serverInstance(): ?string {
    if (PHP_SAPI !== 'cli-server') return null;
    if ((int) getenv('PHP_CLI_SERVER_WORKERS') > 1 && function_exists('posix_getppid')) {
        return 'cli-parent-' . posix_getppid();
    }
    return 'cli-' . getmypid();
}

$pvServerInstance = pv_serverInstance();
if ($pvServerInstance !== null) {
    $pvStaleUser = (string) ($_SESSION['user'] ?? '');
    if ($pvStaleUser !== '' && ($_SESSION['server_instance'] ?? null) !== $pvServerInstance) {
        // Buang sesi dari proses server sebelumnya dan mulai sesi anonim yang baru.
        // Token di database tidak dicabut: token baru dibuat saat pengguna masuk lagi.
        $_SESSION = [];
        session_regenerate_id(true);
        $_SESSION['server_instance'] = $pvServerInstance;
        $_SESSION['logout_reason'] = 'restart';
        $_SESSION['logout_reason_at'] = time();
        try {
            getDBConnection()->prepare('DELETE FROM user_presence WHERE username = ?')->execute([$pvStaleUser]);
        } catch (Exception $e) {
            // presence best-effort, sama seperti alur logout biasa
        }
        if (!defined('PV_CSRF_MANUAL')
            && !in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD', 'OPTIONS'], true)) {
            jsonError('The server was restarted. Please sign in again.', 401);
        }
    }
    if (($_SESSION['server_instance'] ?? null) !== $pvServerInstance) {
        $_SESSION['server_instance'] = $pvServerInstance;
    }
}

// ---------- Rate Limiting: batas permintaan per pengguna ----------
// Melindungi server agar satu pengguna tidak memenuhi kapasitas request.
// Semua request yang lewat PHP dihitung kecuali piController.php (data PI
// harus selalu segar) dan polling sesi otomatis dari session-idle.js
// (session_check dan session_activity). Batas berlaku per aksi endpoint per
// akun: pengguna masuk dibatasi 10/menit per endpoint+aksi, tamu/tanpa login
// 60/menit per endpoint+aksi per IP, dan request tulis POST/PUT/DELETE punya
// batas tambahan 60/menit per IP. Satu halaman memakai beberapa endpoint dan
// beberapa aksi (mis. proceduresController.php?what=scenarios dan ?what=runs),
// jadi batas dihitung per endpoint+aksi (?action / ?what / action_type) agar
// halaman tetap bisa dibuka tanpa melonggarkan batas terhadap spam ke aksi yang
// sama. Jendela tetap 60 detik. Batas per akun bersifat pribadi: 2 pengguna
// aktif berarti 2 x 10/menit per endpoint+aksi. Nilai dapat ditimpa lewat
// environment (mis. untuk pengujian).
const PV_RATE_LIMIT_USER_DEFAULT = 10;
const PV_RATE_LIMIT_ANON_DEFAULT = 60;
const PV_RATE_LIMIT_MUTATE_DEFAULT = 60;
const PV_RATE_LIMIT_WINDOW_SECONDS = 60;

function pv_rateLimitMax(string $env, int $default): int {
    $value = getenv($env);
    if ($value === false || $value === '' || !ctype_digit((string) $value)) return $default;
    return max(1, (int) $value);
}

// 0 = boleh lanjut; > 0 = sisa detik sampai jendela berikutnya.
function pv_rateLimitRetryAfter(string $bucketKey, int $maxRequests, int $windowSeconds = PV_RATE_LIMIT_WINDOW_SECONDS): int {
    if (PHP_SAPI === 'cli') return 0;
    $now = time();
    $bucket = $_SESSION['rate'][$bucketKey] ?? null;

    if (!is_array($bucket) || $now - (int) ($bucket['start'] ?? 0) >= $windowSeconds) {
        $_SESSION['rate'][$bucketKey] = ['count' => 1, 'start' => $now];
        return 0;
    }

    if ((int) ($bucket['count'] ?? 0) >= $maxRequests) {
        return max(1, $windowSeconds - ($now - (int) $bucket['start']));
    }

    $_SESSION['rate'][$bucketKey]['count'] = (int) $bucket['count'] + 1;
    return 0;
}

function pv_rateLimitCheck(string $action = 'api', int $maxRequests = 120, int $windowSeconds = 60): bool {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
    return pv_rateLimitRetryAfter(md5($ip . '_' . $action), $maxRequests, $windowSeconds) === 0;
}

function pv_rateLimitRespond(int $retryAfter): void {
    http_response_code(429);
    header('Content-Type: application/json; charset=utf-8');
    header('Retry-After: ' . $retryAfter);
    echo json_encode(atlasWithErrorCode(['status' => 'error', 'code' => 'E-104', 'message' => 'Too many requests. Please wait a moment.', 'retry_after' => $retryAfter]));
    exit;
}

function pv_rateLimitEnforce(string $action = 'api', int $maxRequests = 120, int $windowSeconds = 60): void {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
    $retryAfter = pv_rateLimitRetryAfter(md5($ip . '_' . $action), $maxRequests, $windowSeconds);
    if ($retryAfter > 0) {
        pv_rateLimitRespond($retryAfter);
    }
}

// Batas global: berlaku untuk semua endpoint dan metode kecuali piController.php,
// sebelum CSRF dan pengambilan data, sehingga request berlebih ditolak murah.
// Permintaan PI tidak dihitung dan tidak ditolak karena data lapangan harus segar.
$pvRatePath = strtolower(basename((string) (parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '')));
// Media lewat serveUpload.php?f=... dihitung per berkas, sama seperti /uploads/<path>;
// kalau tidak, satu halaman berisi banyak foto langsung menghabiskan kuota.
if ($pvRatePath === 'serveupload.php' && is_string($_GET['f'] ?? null)) {
    $pvRatePath = 'uploads/' . strtolower(basename($_GET['f']));
}
$pvRateMethod = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
// Polling sesi dari session-idle.js (session_check tiap 10 detik dan heartbeat
// session_activity) berjalan otomatis tanpa aksi pengguna, jadi tidak dihitung
// dan tidak ditolak; kalau ikut dihitung, kuota pengguna habis sebelum halaman
// sempat memuat datanya.
$pvRatePolling = $pvRatePath === 'auth.php' && (
    ($pvRateMethod === 'GET' && (string) ($_GET['action'] ?? '') === 'session_check')
    || (string) ($_POST['action_type'] ?? '') === 'session_activity'
);
if ($pvRatePath !== 'picontroller.php' && !$pvRatePolling) {
    $pvRateUser = trim((string) ($_SESSION['user'] ?? ''));
    // Aksi dipisah per ?action / ?what / action_type. Parameter lain (mis.
    // ?fields=list) tidak memecah bucket, jadi spam ke endpoint yang sama tetap
    // kena batas walau parameternya diubah.
    $pvRateAction = strtolower((string) ($_GET['action'] ?? $_POST['action_type'] ?? ''));
    $pvRateWhat = strtolower((string) ($_GET['what'] ?? ''));
    // observationController.php dipanggil beberapa halaman dengan jenis tampilan
    // berbeda: daftar (list), ringkasan Dashboard (summary=1), observation per
    // scene (scene_id), dan detail (id). Keempatnya dipisah agar perpindahan
    // halaman normal tidak berbagi satu kuota 10/menit, tetapi nilai id/scene_id
    // tidak masuk kunci sehingga mengganti-ganti id tetap dihitung satu bucket.
    if ($pvRatePath === 'observationcontroller.php' && $pvRateAction === '' && in_array($pvRateMethod, ['GET', 'HEAD'], true)) {
        if ((string) ($_GET['summary'] ?? '') === '1') {
            $pvRateWhat = 'summary';
        } elseif ((string) ($_GET['scene_id'] ?? '') !== '') {
            $pvRateWhat = 'scene';
        } elseif ((string) ($_GET['id'] ?? '') !== '') {
            $pvRateWhat = 'detail';
        } else {
            $pvRateWhat = 'list';
        }
    }
    $pvRateScope = md5(($pvRatePath !== '' ? $pvRatePath : 'index.php') . '|' . $pvRateAction . '|' . $pvRateWhat);
    if ($pvRateUser !== '') {
        $pvRateRetryAfter = pv_rateLimitRetryAfter(
            'user_' . md5(strtolower($pvRateUser)) . '_' . $pvRateScope,
            pv_rateLimitMax('ATLAS_RATE_LIMIT_PER_MINUTE', PV_RATE_LIMIT_USER_DEFAULT)
        );
    } else {
        $pvRateRetryAfter = pv_rateLimitRetryAfter(
            'ip_' . md5((string) ($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1')) . '_' . $pvRateScope,
            pv_rateLimitMax('ATLAS_RATE_LIMIT_ANON_PER_MINUTE', PV_RATE_LIMIT_ANON_DEFAULT)
        );
    }
    if ($pvRateRetryAfter > 0) {
        pv_rateLimitRespond($pvRateRetryAfter);
    }

    // Perlindungan tambahan untuk request mutasi (POST/PUT/DELETE)
    if (!in_array($pvRateMethod, ['GET', 'HEAD', 'OPTIONS'], true)) {
        pv_rateLimitEnforce('mutate', pv_rateLimitMax('ATLAS_RATE_LIMIT_MUTATE_PER_MINUTE', PV_RATE_LIMIT_MUTATE_DEFAULT), PV_RATE_LIMIT_WINDOW_SECONDS);
    }
}

// ---------- CSRF ----------

function pv_csrfToken(): string {
    if (empty($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

/** Token dari header X-CSRF-Token, atau dari $fallback (mis. $_POST['csrf']) */
function pv_csrfValid($fallback = null): bool {
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? $fallback ?? '';
    return is_string($sent) && $sent !== '' && hash_equals(pv_csrfToken(), $sent);
}

function pv_csrfReject(): void {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(atlasWithErrorCode(['status' => 'error', 'message' => 'Form session expired. Reload the page and try again.']));
    exit;
}

pv_csrfToken();

$pvRequestMethod = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (!defined('PV_CSRF_MANUAL')
    && !in_array($pvRequestMethod, ['GET', 'HEAD', 'OPTIONS'], true)
    && !pv_csrfValid($_POST['csrf'] ?? null)) {
    pv_csrfReject();
}

// ---------- Sinkronisasi user sesi dengan database ----------

function pv_sessionTokenMatches($stored, $sent): bool {
    return is_string($stored) && $stored !== '' && is_string($sent) && $sent !== '' && hash_equals($stored, $sent);
}

function pv_refreshSessionUser(PDO $pdo): ?string {
    if (!isset($_SESSION['user'])) return null;

    if (!empty($_SESSION['user_id'])) {
        $stmt = $pdo->prepare('SELECT id, username, role, status, session_token, avatar FROM users WHERE id = ?');
        $stmt->execute([(int) $_SESSION['user_id']]);
    } else {
        // Sesi lama (sebelum user_id disimpan): cari lewat username
        $stmt = $pdo->prepare('SELECT id, username, role, status, session_token, avatar FROM users WHERE username = ? ORDER BY id LIMIT 1');
        $stmt->execute([$_SESSION['user']]);
    }
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$user) {
        // Akun sudah dihapus: cabut semua hak akses sesi ini
        unset($_SESSION['user'], $_SESSION['user_id'], $_SESSION['role'], $_SESSION['status'], $_SESSION['token']);
        return 'deleted';
    }

    // Login di perangkat lain mengganti session_token di database. Halaman
    // (auth.php) menangani redirect + alasan logout; endpoint JSON langsung 401.
    if (!pv_sessionTokenMatches($user['session_token'], $_SESSION['token'] ?? null)) {
        return 'concurrent';
    }

    $_SESSION['user_id'] = (int) $user['id'];
    $_SESSION['user'] = $user['username'];
    $_SESSION['role'] = $user['role'];
    $_SESSION['status'] = $user['status'];
    $_SESSION['avatar'] = (string) ($user['avatar'] ?? '');
    return null;
}

$pvRefreshReason = pv_refreshSessionUser(getDBConnection());
if ($pvRefreshReason === 'concurrent' && !defined('PV_CSRF_MANUAL')) {
    unset($_SESSION['user'], $_SESSION['user_id'], $_SESSION['role'], $_SESSION['status'], $_SESSION['token']);
    jsonError('Your session ended because this account signed in on another device.', 401);
}

// ---------- Kebijakan password ----------

const PV_PASSWORD_MIN_LENGTH = 8;

/** Return pesan error bila password tidak memenuhi kebijakan, atau null bila valid */
function pv_passwordPolicyError(string $username, string $password): ?string {
    if (mb_strlen($password) < PV_PASSWORD_MIN_LENGTH) {
        return 'Password must be at least ' . PV_PASSWORD_MIN_LENGTH . ' characters.';
    }
    if ($username !== '' && mb_strtolower(trim($password)) === mb_strtolower(trim($username))) {
        return 'Password cannot be the same as the username.';
    }
    if (count(array_unique(mb_str_split($password))) < 4) {
        return 'Password is too easy to guess; use a more varied mix of characters.';
    }
    return null;
}
