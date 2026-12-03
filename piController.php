<?php
// ==========================================
// PI HISTORIAN CONTROLLER (AVEVA PI Web API, proxy sisi server)
// GET  action=settings            -> konfigurasi PI (tanpa password)
// POST action=settings            -> simpan konfigurasi (admin approved saja)
// GET  action=test                -> uji koneksi ke /system/versions
// POST action=batch  {paths:[..]} -> ambil nilai terkini banyak tag sekaligus
// ==========================================
require_once __DIR__ . '/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/sessionBootstrap.php';
require_once __DIR__ . '/activityLog.php';

header('Content-Type: application/json; charset=utf-8');

const PI_PASS_PLACEHOLDER = '••••••••';
// Batas total untuk satu permintaan batch/uji. Tanpa ini, cache WebId dingin
// atau server PI yang lambat dapat membuat satu request berjalan sangat lama.
const PI_REQUEST_BUDGET_SECONDS = 25;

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
        $timeout = $remaining === null ? 30 : max(1, (int) ceil(min(30, $remaining)));
        $connectTimeout = $remaining === null ? 15 : max(1, (int) ceil(min(15, $remaining)));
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

        piSetSetting($pdo, 'pi_base_url', $baseUrl);
        piSetSetting($pdo, 'pi_username', trim($_POST['username'] ?? ''));
        $password = $_POST['password'] ?? '';
        if ($password !== '' && $password !== PI_PASS_PLACEHOLDER) {
            if (getenv('ATLAS_PI_PASSWORD') !== false && getenv('ATLAS_PI_PASSWORD') !== '') {
                piRespond(['status' => 'error', 'message' => 'The PI password is managed through the ATLAS_PI_PASSWORD environment variable and cannot be changed here.'], 422);
            }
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
            'password_changed' => $password !== '' && $password !== PI_PASS_PLACEHOLDER,
        ], ['severity' => 'warning', 'entity' => 'pengaturan', 'entity_id' => 'pi']);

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

        // 1. Resolve semua WebId (tercache di DB)
        $webIds = [];
        $resolveErrors = [];
        foreach ($paths as $index => $path) {
            if (piDeadlineExceeded()) {
                foreach (array_slice($paths, $index) as $remainingPath) {
                    $resolveErrors[$remainingPath] = piTimeoutMessage();
                }
                break;
            }
            try {
                $webIds[$path] = piWebId($pdo, $path, $config);
            } catch (RuntimeException $e) {
                $resolveErrors[$path] = $e->getMessage();
            }
        }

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
