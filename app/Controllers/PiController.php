<?php
// ==========================================
// PI HISTORIAN CONTROLLER (AVEVA PI Web API, proxy sisi server)
// GET  action=settings            -> konfigurasi PI (tanpa password)
// POST action=settings            -> simpan konfigurasi (admin approved saja)
// GET  action=test                -> uji koneksi ke /system/versions
// POST action=batch  {paths:[..]} -> ambil nilai terkini banyak tag sekaligus
// ==========================================
require_once __DIR__ . '/../Core/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/activityLog.php';

header('Content-Type: application/json; charset=utf-8');

const PI_PASS_PLACEHOLDER = '••••••••';
// Batas total untuk satu permintaan batch/uji. Tanpa ini, cache WebId dingin
// atau server PI yang lambat dapat membuat satu request berjalan sangat lama.
const PI_REQUEST_BUDGET_SECONDS = 4;
// Satu panggilan HTTP ke PI tidak boleh lebih lama dari ini.
const PI_HTTP_TIMEOUT_SECONDS = 3;
// Sambungan yang tidak terjawab diputus cepat agar batch paralel tetap singkat.
const PI_CONNECT_TIMEOUT_SECONDS = 2;
// Throttling aksi PI yang menghubungi server PI (test/batch): maksimal 10
// permintaan per 60 detik untuk setiap sesi pengguna.
const PI_RATE_LIMIT_MAX = 10;
const PI_RATE_LIMIT_WINDOW_SECONDS = 60;

function piRespond($payload, $code = null) {
    httpRespond($payload, $code);
}

function piDeadlineStart($seconds = PI_REQUEST_BUDGET_SECONDS) {
    $GLOBALS['PI_DEADLINE'] = microtime(true) + max(1, (int) $seconds);
}

function piDeadlineRemaining() {
    $deadline = (float) ($GLOBALS['PI_DEADLINE'] ?? 0);
    return $deadline > 0 ? $deadline - microtime(true) : null;
}

function piDeadlineExceeded() {
    $remaining = piDeadlineRemaining();
    return $remaining !== null && $remaining <= 0;
}

function piTimeoutMessage() {
    return 'Could not connect to PI Web API: the request timed out.';
}

function piCircuitTripped(PDO $pdo): bool {
    $until = (int) piSetting($pdo, 'pi_circuit_tripped_until', '0');
    return $until > time();
}

function piCircuitRecordFailure(PDO $pdo): void {
    $fails = (int) piSetting($pdo, 'pi_consecutive_failures', '0') + 1;
    piSetSetting($pdo, 'pi_consecutive_failures', (string) $fails);
    if ($fails >= 3) {
        piSetSetting($pdo, 'pi_circuit_tripped_until', (string) (time() + 60));
    }
}

function piCircuitRecordSuccess(PDO $pdo): void {
    $fails = (int) piSetting($pdo, 'pi_consecutive_failures', '0');
    if ($fails > 0 || (int) piSetting($pdo, 'pi_circuit_tripped_until', '0') > 0) {
        piSetSetting($pdo, 'pi_consecutive_failures', '0');
        piSetSetting($pdo, 'pi_circuit_tripped_until', '0');
    }
}

function piApproved() {
    return ($_SESSION['status'] ?? 'guest') === 'approved' && isset($_SESSION['user']);
}

function piIsAdmin() {
    return piApproved() && ($_SESSION['role'] ?? '') === 'admin';
}

/**
 * Catat satu permintaan PI untuk pengguna ini (jendela tetap 60 detik).
 * Return sisa detik bila batas terlampaui, atau null bila permintaan boleh jalan.
 */
function piThrottleRetryAfter() {
    $key = 'rate_pi_' . md5(($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1') . '_' . ($_SESSION['user'] ?? ''));
    $now = time();
    $bucket = $_SESSION[$key] ?? null;
    if (!is_array($bucket) || $now - (int) ($bucket['start'] ?? 0) >= PI_RATE_LIMIT_WINDOW_SECONDS) {
        $_SESSION[$key] = ['count' => 1, 'start' => $now];
        return null;
    }
    if ((int) ($bucket['count'] ?? 0) >= PI_RATE_LIMIT_MAX) {
        return max(1, PI_RATE_LIMIT_WINDOW_SECONDS - ($now - (int) $bucket['start']));
    }
    $_SESSION[$key]['count'] = (int) $bucket['count'] + 1;
    return null;
}

function piSetting(PDO $pdo, $key, $default = '') {
    $stmt = $pdo->prepare('SELECT value FROM settings WHERE `key` = ?');
    $stmt->execute([$key]);
    $value = $stmt->fetchColumn();
    return $value === false || $value === null ? $default : $value;
}

function piSetSetting(PDO $pdo, $key, $value) {
    $stmt = $pdo->prepare("INSERT INTO settings (`key`, value) VALUES (?, ?)
        ON DUPLICATE KEY UPDATE value = VALUES(value)");
    $stmt->execute([$key, $value]);
}

function piConfig(PDO $pdo) {
    //baseUrl diisi persis seperti di AssetVerse, mis. https://server/piwebapi/
    $baseUrl = rtrim(piSetting($pdo, 'pi_base_url'), '/');
    // Hanya HTTP(S) tanpa kredensial di URL yang boleh dipanggil curl; nilai
    // lama tanpa skema atau dengan userinfo diabaikan.
    $baseParts = $baseUrl === '' ? null : parse_url($baseUrl);
    if ($baseUrl !== '' && (!is_array($baseParts)
        || !in_array(strtolower((string) ($baseParts['scheme'] ?? '')), ['http', 'https'], true)
        || isset($baseParts['user']) || isset($baseParts['pass']))) {
        $baseUrl = '';
    }
    return [
        'baseUrl' => $baseUrl,
        'username' => piSetting($pdo, 'pi_username'),
        // Password bisa disimpan di environment (ATLAS_PI_PASSWORD) agar tidak ada di database
        'password' => getenv('ATLAS_PI_PASSWORD') ?: piSetting($pdo, 'pi_password'),
        'pollInterval' => intval(piSetting($pdo, 'pi_poll_interval', '60')) ?: 60,
        'staleMinutes' => max(1, intval(piSetting($pdo, 'pi_stale_minutes', '5')) ?: 5),
        'insecureTls' => piSetting($pdo, 'pi_insecure_tls', '0') === '1',
    ];
}

/**
 * GET/POST ke PI Web API memakai curl. Return [ok, decodedArray|errorMessage, httpStatus].
 */
function piHttp($method, $url, $config, $body = null) {
    if (!function_exists('curl_init')) {
        return [false, 'The PHP curl extension is not available on this server.', 0];
    }
    if ($config['baseUrl'] === '') {
        return [false, 'PI Web API base URL is not configured.', 0];
    }

    if (piDeadlineExceeded()) {
        return [false, piTimeoutMessage(), 0];
    }

    $request = function ($basicHeader = false) use ($method, $url, $config, $body) {
        $remaining = piDeadlineRemaining();
        $timeout = $remaining === null ? PI_HTTP_TIMEOUT_SECONDS
            : max(1, (int) ceil(min(PI_HTTP_TIMEOUT_SECONDS, $remaining)));
        $connectTimeout = $remaining === null ? PI_CONNECT_TIMEOUT_SECONDS
            : max(1, (int) ceil(min(PI_CONNECT_TIMEOUT_SECONDS, $remaining)));
        $headers = $body !== null
            ? ['Content-Type: application/json', 'Accept: application/json']
            : ['Accept: application/json'];
        // Sebagian PI Web API (termasuk simulator lokal) menolak POST tanpa header ini
        // sebagai perlindungan CSRF. Harmless bagi server PI standar.
        $headers[] = 'X-Requested-With: XMLHttpRequest';
        if ($basicHeader) {
            // Aplikasi lama mengirim Basic langsung. Header eksplisit membuat
            // server/proxy yang tidak mengirim tantangan tetap bisa diautentikasi.
            $headers[] = 'Authorization: Basic ' . base64_encode($config['username'] . ':' . $config['password']);
        }

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_CONNECTTIMEOUT => $connectTimeout,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_SSL_VERIFYPEER => !$config['insecureTls'],
            CURLOPT_SSL_VERIFYHOST => $config['insecureTls'] ? 0 : 2,
            // Hanya HTTP(S): cegah file://, gopher://, dan skema lain lewat curl.
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            // Ikuti redirect HTTP(S) terbatas (mis. http -> https). Kredensial
            // tidak diteruskan ke host lain karena CURLOPT_UNRESTRICTED_AUTH tidak dipakai.
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS => 3,
            CURLOPT_POSTREDIR => CURL_REDIR_POST_ALL,
        ]);
        if (!$basicHeader && $config['username'] !== '') {
            // PI Web API umumnya memakai Windows Integrated Auth (Negotiate/NTLM);
            // biarkan curl tawar-menawar metode yang didukung server.
            curl_setopt($ch, CURLOPT_HTTPAUTH, CURLAUTH_BASIC | CURLAUTH_NTLM | CURLAUTH_GSSNEGOTIATE);
            curl_setopt($ch, CURLOPT_USERNAME, $config['username']);
            curl_setopt($ch, CURLOPT_PASSWORD, $config['password']);
        }
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
        }

        $raw = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        return [$raw, $status, $err];
    };

    [$raw, $status, $err] = $request();

    // Kompatibilitas aplikasi lama: bila negosiasi gagal, ulangi sekali dengan
    // Basic langsung seperti pi-integration.js lama.
    if ($status === 401 && $config['username'] !== '') {
        if (piDeadlineExceeded()) {
            return [false, piTimeoutMessage(), 0];
        }
        [$rawBasic, $statusBasic, $errBasic] = $request(true);
        if ($rawBasic !== false && $statusBasic !== 401) {
            [$raw, $status, $err] = [$rawBasic, $statusBasic, $errBasic];
        }
    }

    if ($raw === false) {
        error_log('[piController] ' . $method . ' ' . $url . ' gagal: ' . $err);
        return [false, 'Could not connect to PI Web API: ' . $err, 0];
    }

    $decoded = json_decode($raw, true);
    if ($status < 200 || $status >= 300) {
        if ($status >= 500) {
            error_log('[piController] ' . $method . ' ' . $url . ' HTTP ' . $status);
        }
        $detail = '';
        if (is_array($decoded)) {
            $detail = $decoded['error'] ?? $decoded['message'] ?? '';
        }
        if (!$detail) $detail = mb_substr(strip_tags((string) $raw), 0, 300);
        return [false, "PI Web API error $status" . ($detail ? ": $detail" : ''), $status];
    }
    if (!is_array($decoded)) {
        return [false, 'The PI Web API response is not valid JSON.', $status];
    }
    return [true, $decoded, $status];
}

/**
 * Normalize satu konten /streams/{webId}/value menjadi bentuk ringkas untuk frontend.
 */
function piNormalize($piTag, $content) {
    if (!is_array($content)) {
        return ['piTag' => $piTag, 'value' => null, 'timestamp' => null, 'uom' => '', 'status' => 'Error', 'code' => 'E-509', 'error' => 'Invalid response content'];
    }
    $value = $content['Value'] ?? null;
    if (isset($content['Good']) && $content['Good'] === false) {
        return ['piTag' => $piTag, 'value' => null, 'timestamp' => $content['Timestamp'] ?? null, 'uom' => '', 'status' => 'Error', 'code' => 'E-510', 'error' => 'Bad data quality (Good=false)'];
    }
    $digital = (is_array($value) && isset($value['Name'])) ? $value['Name'] : null;
    return [
        'piTag' => $piTag,
        'value' => $digital !== null ? ['Name' => $digital, 'Value' => $value['Value'] ?? null] : $value,
        'timestamp' => $content['Timestamp'] ?? null,
        'uom' => $content['UnitsAbbreviation'] ?? '',
        // Status tetap "Good"; nama digital state disimpan terpisah agar state
        // bernama "Error"/"Not Configured" tidak dianggap galat oleh UI.
        'status' => 'Good',
        'state' => $digital,
        'error' => null,
    ];
}

function piForgetWebId(PDO $pdo, $path) {
    if ($path === '') return;
    $stmt = $pdo->prepare('DELETE FROM pi_webids WHERE path = ?');
    $stmt->execute([$path]);
}

/**
 * Hapus cache WebId yang sudah tidak dikenal PI (404/410), agar titik yang
 * dibuat ulang dapat diresolusi lagi pada permintaan berikutnya.
 */
function piForgetMissingResults(PDO $pdo, array $results) {
    foreach ($results as $result) {
        $error = (string) ($result['error'] ?? '');
        if (($result['code'] ?? '') === 'E-511' && preg_match('/\b(404|410)\b/', $error)) {
            piForgetWebId($pdo, (string) ($result['piTag'] ?? ''));
        }
    }
}

/**
 * Ambil (atau buat cache) WebId untuk satu path tag.
 */
function piWebId(PDO $pdo, $path, $config) {
    $stmt = $pdo->prepare('SELECT webid FROM pi_webids WHERE path = ?');
    $stmt->execute([$path]);
    $webId = $stmt->fetchColumn();
    if ($webId) return $webId;

    // Aplikasi lama memakai /points?path=; endpoint itu dicoba lebih dulu agar
    // hasilnya identik, lalu /points/findbypath sebagai cadangan.
    $lastError = 'No WebId found for PI tag: ' . $path;
    foreach (['/points?path=', '/points/findbypath?path='] as $endpoint) {
        if (piDeadlineExceeded()) {
            $lastError = piTimeoutMessage();
            break;
        }
        [$ok, $data] = piHttp('GET', $config['baseUrl'] . $endpoint . rawurlencode($path), $config);
        if ($ok && is_array($data) && !empty($data['WebId'])) {
            $webId = $data['WebId'];
            $ins = $pdo->prepare('INSERT INTO pi_webids (path, webid) VALUES (?, ?) ON DUPLICATE KEY UPDATE webid = VALUES(webid)');
            $ins->execute([$path, $webId]);
            return $webId;
        }
        if (!$ok) $lastError = $data;
    }
    throw new RuntimeException($lastError);
}

/**
 * Jalankan banyak GET PI sekaligus (curl_multi) dengan kredensial dan batas
 * waktu yang sama seperti piHttp. Return [key => [ok, data|pesanError, status]].
 * Dipakai untuk resolusi WebId: satu tag yang lambat tidak menahan tag lain.
 */
function piHttpGetMany(array $urls, $config) {
    $results = [];
    if (!$urls) return $results;
    if ($config['baseUrl'] === '') {
        foreach ($urls as $key => $url) {
            $results[$key] = [false, 'PI Web API base URL is not configured.', 0];
        }
        return $results;
    }
    if (!function_exists('curl_multi_init')) {
        foreach ($urls as $key => $url) {
            $results[$key] = piHttp('GET', $url, $config);
        }
        return $results;
    }

    $remaining = piDeadlineRemaining();
    $timeout = $remaining === null ? PI_HTTP_TIMEOUT_SECONDS
        : max(1, (int) ceil(min(PI_HTTP_TIMEOUT_SECONDS, $remaining)));
    $connectTimeout = $remaining === null ? PI_CONNECT_TIMEOUT_SECONDS
        : max(1, (int) ceil(min(PI_CONNECT_TIMEOUT_SECONDS, $remaining)));

    $multi = curl_multi_init();
    $handles = [];
    foreach ($urls as $key => $url) {
        $ch = curl_init($url);
        $options = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_CONNECTTIMEOUT => $connectTimeout,
            CURLOPT_HTTPHEADER => ['Accept: application/json', 'X-Requested-With: XMLHttpRequest'],
            CURLOPT_SSL_VERIFYPEER => !$config['insecureTls'],
            CURLOPT_SSL_VERIFYHOST => $config['insecureTls'] ? 0 : 2,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS => 3,
        ];
        if ($config['username'] !== '') {
            $options[CURLOPT_HTTPAUTH] = CURLAUTH_BASIC | CURLAUTH_NTLM | CURLAUTH_GSSNEGOTIATE;
            $options[CURLOPT_USERNAME] = $config['username'];
            $options[CURLOPT_PASSWORD] = $config['password'];
        }
        curl_setopt_array($ch, $options);
        curl_multi_add_handle($multi, $ch);
        $handles[$key] = $ch;
    }

    $running = null;
    do {
        $state = curl_multi_exec($multi, $running);
        if ($running) curl_multi_select($multi, 0.2);
    } while ($running > 0 && $state === CURLM_OK);

    foreach ($handles as $key => $ch) {
        $raw = curl_multi_getcontent($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_multi_remove_handle($multi, $ch);
        curl_close($ch);
        if (($raw === null || $raw === false || $raw === '') && $err !== '') {
            error_log('[piController] GET ' . $urls[$key] . ' gagal: ' . $err);
            $results[$key] = [false, 'Could not connect to PI Web API: ' . $err, 0];
            continue;
        }
        $decoded = json_decode((string) $raw, true);
        if ($status < 200 || $status >= 300) {
            $detail = is_array($decoded) ? ($decoded['error'] ?? $decoded['message'] ?? '') : '';
            if (!$detail) $detail = mb_substr(strip_tags((string) $raw), 0, 300);
            $results[$key] = [false, "PI Web API error $status" . ($detail ? ": $detail" : ''), $status];
            continue;
        }
        if (!is_array($decoded)) {
            $results[$key] = [false, 'The PI Web API response is not valid JSON.', $status];
            continue;
        }
        $results[$key] = [true, $decoded, $status];
    }
    curl_multi_close($multi);
    return $results;
}

/**
 * Simpan cache WebId sekaligus (satu INSERT) agar resolusi paralel tidak
 * menghasilkan satu query per tag.
 */
function piStoreWebIds(PDO $pdo, array $webIds) {
    if (!$webIds) return;
    $values = [];
    $params = [];
    foreach ($webIds as $path => $webId) {
        $values[] = '(?, ?)';
        $params[] = (string) $path;
        $params[] = (string) $webId;
    }
    $pdo->prepare('INSERT INTO pi_webids (path, webid) VALUES ' . implode(',', $values)
        . ' ON DUPLICATE KEY UPDATE webid = VALUES(webid)')->execute($params);
}

/**
 * Resolusi WebId untuk banyak path: cache DB dibaca dalam satu query, lalu
 * sisa tag diresolusi paralel (bukan satu per satu). Return [webIds, errors].
 */
function piResolveWebIds(PDO $pdo, array $paths, $config) {
    $webIds = [];
    $resolveErrors = [];
    if (!$paths) return [$webIds, $resolveErrors];

    $placeholders = implode(',', array_fill(0, count($paths), '?'));
    $stmt = $pdo->prepare("SELECT path, webid FROM pi_webids WHERE path IN ($placeholders)");
    $stmt->execute(array_values($paths));
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $webIds[(string) $row['path']] = (string) $row['webid'];
    }

    $missing = array_values(array_diff($paths, array_keys($webIds)));
    $lastError = [];
    // Aplikasi lama memakai /points?path=; endpoint itu dicoba lebih dulu agar
    // hasilnya identik, lalu /points/findbypath sebagai cadangan.
    foreach (['/points?path=', '/points/findbypath?path='] as $endpoint) {
        if (!$missing) break;
        if (piDeadlineExceeded()) {
            foreach ($missing as $path) $lastError[$path] = piTimeoutMessage();
            break;
        }
        $requests = [];
        foreach ($missing as $path) {
            $requests[$path] = $config['baseUrl'] . $endpoint . rawurlencode($path);
        }
        $responses = piHttpGetMany($requests, $config);
        $found = [];
        $next = [];
        foreach ($missing as $path) {
            [$ok, $data, $status] = $responses[$path] ?? [false, 'No WebId found for PI tag: ' . $path, 0];
            if ($ok && is_array($data) && !empty($data['WebId'])) {
                $webIds[$path] = (string) $data['WebId'];
                $found[$path] = (string) $data['WebId'];
            } else {
                $lastError[$path] = is_string($data) ? $data : 'No WebId found for PI tag: ' . $path;
                // Endpoint cadangan hanya berguna bila endpoint utama memang
                // tidak ada. Kegagalan jaringan/timeout tidak diulang agar
                // request tidak menunggu dua kali batas waktu.
                if ($status === 400 || $status === 404 || $status === 405 || ($ok && empty($data['WebId']))) {
                    $next[] = $path;
                }
            }
        }
        piStoreWebIds($pdo, $found);
        $missing = $next;
    }

    foreach ($paths as $path) {
        if (!isset($webIds[$path])) {
            $resolveErrors[$path] = $lastError[$path] ?? ('No WebId found for PI tag: ' . $path);
        }
    }
    return [$webIds, $resolveErrors];
}

/**
 * Parse respons /batch PI Web API. Format resmi:
 *   {"Items":[{"RequestId":"req_0","Response":{"Code":200,"Body":{...}}}]}
 * Return array hasil normalisasi, atau null jika format tidak dikenal (pemanggil fallback).
 */
function piParseBatchResponse($data, array $keys) {
    if (!is_array($data)) return null;

    $entries = [];
    if (isset($data['Items']) && is_array($data['Items'])) {
        foreach ($data['Items'] as $item) {
            if (!is_array($item) || !isset($item['RequestId'])) continue;
            $resp = is_array($item['Response'] ?? null) ? $item['Response'] : [];
            $entries[$item['RequestId']] = [
                'Code' => $resp['Code'] ?? $resp['Status'] ?? 0,
                'Body' => $resp['Body'] ?? $resp['Content'] ?? null,
            ];
        }
    }
    if (!$entries) {
        // Format lama (proxy aplikasi sebelumnya): kunci langsung di root
        // {req_0:{Status,Content}}; dipertahankan untuk server PI lama.
        foreach (array_keys($keys) as $key) {
            if (isset($data[$key])) {
                $r = is_array($data[$key]) ? $data[$key] : [];
                $resp = is_array($r['Response'] ?? null) ? $r['Response'] : [];
                $entries[$key] = [
                    'Code' => $r['Status'] ?? $resp['Code'] ?? 0,
                    'Body' => $r['Content'] ?? $resp['Body'] ?? null,
                ];
            }
        }
    }
    if (!$entries) return null;

    $results = [];
    foreach ($keys as $key => $path) {
        $r = $entries[$key] ?? null;
        if (!$r || ($r['Code'] ?? 0) != 200) {
            $results[] = ['piTag' => $path, 'value' => null, 'timestamp' => null, 'uom' => '', 'status' => 'Error', 'code' => 'E-511', 'error' => 'Batch status ' . ($r['Code'] ?? '?')];
        } else {
            $results[] = piNormalize($path, $r['Body'] ?? null);
        }
    }
    return $results;
}

$pdo = getDBConnection();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? ($_POST['action'] ?? '');

if (!isset($_SESSION['user'])) {
    piRespond(['status' => 'error', 'message' => 'Please sign in first.'], 401);
}
if (!piApproved()) {
    piRespond(['status' => 'error', 'message' => 'Access denied. Your account has not been approved yet.'], 403);
}

// Throttling: aksi yang menghubungi server PI dibatasi 10 permintaan per menit
// per pengguna. Klien menerima 429 + Retry-After dan kode E-512 (awalan pesan terdaftar
// di errorCodes.php; dulu E-104 tertulis langsung, bentrok dengan kode sesi ganda). Aksi test
// milik non-admin tidak dihitung karena akan ditolak 403 tanpa memanggil PI.
if (($action === 'test' && piIsAdmin()) || ($method === 'POST' && $action === 'batch')) {
    $piRetryAfter = piThrottleRetryAfter();
    if ($piRetryAfter !== null) {
        header('Retry-After: ' . $piRetryAfter);
        piRespond([
            'status' => 'error',
            'message' => 'Too many PI requests. Try again in ' . $piRetryAfter . ' seconds.',
        ], 429);
    }
}

// Semua aksi PI hanya membaca sesi. Lepas lock sebelum curl: permintaan PI bisa
// lambat dan tanpa ini polling sesi di tab lain ikut tertahan.
session_write_close();

try {
    // ---------- READ settings ----------
    if ($method === 'GET' && $action === 'settings') {
        $config = piConfig($pdo);
        // Detail koneksi (URL, akun, status password) hanya untuk admin.
        // Viewer/Tag cukup butuh interval polling dan batas stale.
        $data = [
            'pollInterval' => $config['pollInterval'],
            'staleMinutes' => $config['staleMinutes'],
        ];
        if (piIsAdmin()) {
            $data += [
                'baseUrl' => $config['baseUrl'],
                'username' => $config['username'],
                'hasPassword' => $config['password'] !== '',
                'passwordManagedByEnv' => getenv('ATLAS_PI_PASSWORD') !== false && getenv('ATLAS_PI_PASSWORD') !== '',
                'insecureTls' => $config['insecureTls'],
            ];
        }
        piRespond(['status' => 'success', 'data' => $data]);
    }

    // ---------- WRITE settings (admin) ----------
    if ($method === 'POST' && $action === 'settings') {
        if (!piIsAdmin()) {
            piRespond(['status' => 'error', 'message' => 'Only admins can change PI settings.'], 403);
        }

        $baseUrl = trim($_POST['base_url'] ?? '');
        if ($baseUrl !== '') {
            $baseParts = parse_url($baseUrl);
            $baseScheme = strtolower((string) ($baseParts['scheme'] ?? ''));
            if (!filter_var($baseUrl, FILTER_VALIDATE_URL) || !in_array($baseScheme, ['http', 'https'], true)) {
                piRespond(['status' => 'error', 'message' => 'Invalid base URL (must be a full URL with http:// or https://, e.g. https://server/piwebapi).'], 422);
            }
            if (isset($baseParts['user']) || isset($baseParts['pass'])) {
                piRespond(['status' => 'error', 'message' => 'The PI base URL cannot contain a username or password.'], 422);
            }
        }

        $poll = intval($_POST['poll_interval'] ?? 60);
        $poll = max(5, min(3600, $poll));

        $stale = intval($_POST['stale_minutes'] ?? 5);
        if ($stale < 1 || $stale > 10080) {
            piRespond(['status' => 'error', 'message' => 'The default stale limit must be 1..10080 minutes.'], 422);
        }

        $password = $_POST['password'] ?? '';
        $passwordChanged = $password !== '' && $password !== PI_PASS_PLACEHOLDER;
        if ($passwordChanged && getenv('ATLAS_PI_PASSWORD') !== false && getenv('ATLAS_PI_PASSWORD') !== '') {
            piRespond(['status' => 'error', 'message' => 'The PI password is managed through the ATLAS_PI_PASSWORD environment variable and cannot be changed here.'], 422);
        }

        // Semua kunci pengaturan + pembersihan cache WebId + log disimpan atomik:
        // gagal di tengah tidak meninggalkan konfigurasi setengah berubah.
        $pdo->beginTransaction();
        try {
            piSetSetting($pdo, 'pi_base_url', $baseUrl);
            piSetSetting($pdo, 'pi_username', trim($_POST['username'] ?? ''));
            if ($passwordChanged) {
                piSetSetting($pdo, 'pi_password', $password);
            }
            piSetSetting($pdo, 'pi_poll_interval', (string) $poll);
            piSetSetting($pdo, 'pi_stale_minutes', (string) $stale);
            piSetSetting($pdo, 'pi_insecure_tls', !empty($_POST['insecure_tls']) ? '1' : '0');

            // Konfigurasi berubah -> cache WebId tidak relevan lagi
            $pdo->exec('DELETE FROM pi_webids');

            activityLog($pdo, 'settings', 'settings.pi', 'Updated PI Historian settings.', [
                'base_url' => $baseUrl,
                'username' => trim($_POST['username'] ?? ''),
                'poll_interval' => $poll,
                'stale_minutes' => $stale,
                'insecure_tls' => !empty($_POST['insecure_tls']),
                'password_changed' => $passwordChanged,
            ], ['severity' => 'warning', 'entity' => 'pengaturan', 'entity_id' => 'pi']);

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        piRespond(['status' => 'success', 'message' => 'PI settings updated successfully.']);
    }

    // ---------- TEST connection (admin) ----------
    if ($action === 'test') {
        if (!piIsAdmin()) {
            piRespond(['status' => 'error', 'message' => 'Only admins can test the PI connection.'], 403);
        }
        $config = piConfig($pdo);
        piDeadlineStart();
        [$ok, $data] = piHttp('GET', $config['baseUrl'] . '/system/versions', $config);
        if (!$ok) {
            piCircuitRecordFailure($pdo);
            piRespond(['status' => 'error', 'message' => is_string($data) ? $data : 'Could not reach PI Web API.'], 502);
        }
        piCircuitRecordSuccess($pdo);
        piRespond([
            'status' => 'success',
            'message' => 'Connected! PI Web API v' . ($data['PIWEBAPIVersion'] ?? $data['PIWebAPI'] ?? '?')
                . ' on ' . ($data['MachineName'] ?? $data['PI Data Archive'] ?? '?'),
        ]);
    }

    // ---------- BATCH values ----------
    if ($method === 'POST' && $action === 'batch') {
        $payload = json_decode(file_get_contents('php://input'), true);
        if (!is_array($payload)) {
            piRespond(['status' => 'error', 'message' => 'Invalid JSON body.'], 422);
        }
        $pathsInput = $payload['paths'] ?? [];
        if (!is_array($pathsInput)) {
            piRespond(['status' => 'error', 'message' => 'Field paths must be an array.'], 422);
        }
        $paths = array_values(array_unique(array_filter(array_map(
            fn($p) => is_string($p) ? trim($p) : '',
            $pathsInput
        ))));

        if (count($paths) > 100) {
            piRespond(['status' => 'error', 'message' => 'At most 100 tags per batch request.'], 422);
        }

        // Non-admin hanya boleh membaca tag yang memang dipakai di aplikasi,
        // agar kredensial PI tidak bisa dipakai memindai tag lain.
        $denied = [];
        if (!piIsAdmin() && $paths) {
            $allowed = $pdo->query("SELECT DISTINCT pi_tag FROM tags WHERE pi_tag IS NOT NULL AND pi_tag <> ''")
                ->fetchAll(PDO::FETCH_COLUMN);
            $allowed = array_flip(array_map('strval', $allowed));
            $allowedPaths = [];
            foreach ($paths as $p) {
                if (isset($allowed[$p])) {
                    $allowedPaths[] = $p;
                } else {
                    $denied[] = ['piTag' => $p, 'value' => null, 'timestamp' => null, 'uom' => '',
                        'status' => 'Error', 'code' => 'E-102', 'error' => 'Tag not allowed.'];
                }
            }
            $paths = $allowedPaths;
        }

        if (!count($paths)) {
            piRespond(['status' => 'success', 'data' => $denied]);
        }

        $config = piConfig($pdo);
        if ($config['baseUrl'] === '') {
            piRespond(['status' => 'success', 'data' => array_merge($denied, array_map(
                fn($p) => ['piTag' => $p, 'value' => null, 'timestamp' => null, 'uom' => '', 'status' => 'Not Configured', 'code' => 'E-908', 'error' => 'PI not configured'],
                $paths
            ))]);
        }

        // Circuit breaker: jika PI server berulang kali gagal/timeout, hindari blocking worker
        if (piCircuitTripped($pdo)) {
            $until = (int) piSetting($pdo, 'pi_circuit_tripped_until', '0');
            $wait = max(1, $until - time());
            piRespond(['status' => 'success', 'data' => array_merge($denied, array_map(
                fn($p) => ['piTag' => $p, 'value' => null, 'timestamp' => null, 'uom' => '',
                    'status' => 'Error', 'code' => 'E-909',
                    'error' => "PI Web API is temporarily unreachable (circuit breaker active {$wait}s)"],
                $paths
            ))]);
        }

        piDeadlineStart();
        $admin = piIsAdmin();

        // 1. Resolve semua WebId: cache DB satu query, sisanya paralel.
        [$webIds, $resolveErrors] = piResolveWebIds($pdo, $paths, $config);

        $results = [];

        // 2. Satu request /batch untuk semua nilai
        if ($webIds) {
            $batchBody = [];
            $keys = [];
            $i = 0;
            foreach ($webIds as $path => $webId) {
                $key = 'req_' . $i++;
                $keys[$key] = $path;
                $batchBody[$key] = ['Method' => 'GET', 'Resource' => $config['baseUrl'] . '/streams/' . $webId . '/value'];
            }

            [$ok, $data, $batchStatus] = piHttp('POST', $config['baseUrl'] . '/batch', $config, $batchBody);
            if ($ok) {
                piCircuitRecordSuccess($pdo);
            } elseif ($batchStatus === 0) {
                piCircuitRecordFailure($pdo);
            }
            $parsed = $ok ? piParseBatchResponse($data, $keys) : null;
            if ($parsed !== null) {
                $results = array_merge($results, $parsed);
                piForgetMissingResults($pdo, $parsed);
            } elseif ($batchStatus === 404 || $batchStatus === 405 || ($ok && $parsed === null)) {
                // Endpoint /batch tidak tersedia atau formatnya tak dikenal
                // (server PI lama) -> fallback per-tag, tetap dibatasi anggaran waktu.
                $fallbackResults = [];
                foreach ($keys as $path) {
                    if (piDeadlineExceeded()) {
                        $fallbackResults[] = ['piTag' => $path, 'value' => null, 'timestamp' => null, 'uom' => '',
                            'status' => 'Error', 'code' => 'E-511', 'error' => piTimeoutMessage()];
                        continue;
                    }
                    [$vOk, $vData] = piHttp('GET', $config['baseUrl'] . '/streams/' . $webIds[$path] . '/value', $config);
                    $fallbackResults[] = $vOk
                        ? piNormalize($path, $vData)
                        : piNormalize($path, null) + ['code' => 'E-511', 'error' => $vData];
                }
                $results = array_merge($results, $fallbackResults);
                piForgetMissingResults($pdo, $fallbackResults);
            } else {
                // Kegagalan autentikasi/jaringan/server: fallback per-tag hanya
                // akan mengulang kegagalan yang sama dan memperpanjang request.
                $reason = is_string($data) ? $data : 'status ' . $batchStatus;
                foreach ($keys as $path) {
                    $results[] = ['piTag' => $path, 'value' => null, 'timestamp' => null, 'uom' => '',
                        'status' => 'Error', 'code' => 'E-511', 'error' => 'PI batch failed: ' . $reason];
                }
            }
        }

        foreach ($resolveErrors as $path => $message) {
            $results[] = ['piTag' => $path, 'value' => null, 'timestamp' => null, 'uom' => '', 'status' => 'Error', 'code' => 'E-511', 'error' => $message];
        }

        // Detail teknis (host, sertifikat, respons PI) hanya untuk admin.
        if (!$admin) {
            foreach ($results as &$row) {
                if (($row['code'] ?? '') === 'E-511') {
                    $row['error'] = 'PI value not available. Contact the administrator.';
                }
            }
            unset($row);
        }

        piRespond(['status' => 'success', 'data' => array_merge($results, $denied)]);
    }

    piRespond(['status' => 'error', 'message' => 'Unknown PI action.'], 405);

} catch (PDOException $e) {
    error_log('[piController] ' . $e->getMessage());
    piRespond(['status' => 'error', 'message' => 'A database error occurred.'], 500);
} catch (RuntimeException $e) {
    piRespond(['status' => 'error', 'message' => $e->getMessage()], 502);
}