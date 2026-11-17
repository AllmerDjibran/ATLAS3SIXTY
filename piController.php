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

function piRespond($payload, $code = null) {
    httpRespond($payload, $code);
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
    // Hanya HTTP(S) yang boleh dipanggil curl; nilai lama tanpa skema diabaikan.
    if ($baseUrl !== '' && !in_array(strtolower((string) parse_url($baseUrl, PHP_URL_SCHEME)), ['http', 'https'], true)) {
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
        return [false, 'Ekstensi PHP curl tidak tersedia di server ini.', 0];
    }
    if ($config['baseUrl'] === '') {
        return [false, 'PI Web API base URL belum dikonfigurasi.', 0];
    }

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_CONNECTTIMEOUT => 15,
        CURLOPT_HTTPHEADER => ['Accept: application/json'],
        CURLOPT_SSL_VERIFYPEER => !$config['insecureTls'],
        CURLOPT_SSL_VERIFYHOST => $config['insecureTls'] ? 0 : 2,
        // Hanya HTTP(S): cegah file://, gopher://, dan skema lain lewat curl.
        CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
    ]);
    if ($config['username'] !== '') {
        // PI Web API umumnya memakai Windows Integrated Auth (Negotiate/NTLM);
        // biarkan curl tawar-menawar metode yang didukung server.
        curl_setopt($ch, CURLOPT_HTTPAUTH, CURLAUTH_BASIC | CURLAUTH_NTLM | CURLAUTH_GSSNEGOTIATE);
        curl_setopt($ch, CURLOPT_USERNAME, $config['username']);
        curl_setopt($ch, CURLOPT_PASSWORD, $config['password']);
    }
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json', 'Accept: application/json']);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    }

    $raw = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);

    if ($raw === false) {
        return [false, 'Gagal terhubung ke PI Web API: ' . $err, 0];
    }

    $decoded = json_decode($raw, true);
    if ($status < 200 || $status >= 300) {
        $detail = '';
        if (is_array($decoded)) {
            $detail = $decoded['error'] ?? $decoded['message'] ?? '';
        }
        if (!$detail) $detail = mb_substr(strip_tags((string) $raw), 0, 300);
        return [false, "PI Web API error $status" . ($detail ? ": $detail" : ''), $status];
    }
    if (!is_array($decoded)) {
        return [false, 'Respons PI Web API bukan JSON valid.', $status];
    }
    return [true, $decoded, $status];
}

/**
 * Normalize satu konten /streams/{webId}/value menjadi bentuk ringkas untuk frontend.
 */
function piNormalize($piTag, $content) {
    if (!is_array($content)) {
        return ['piTag' => $piTag, 'value' => null, 'timestamp' => null, 'uom' => '', 'status' => 'Error', 'code' => 'E-509', 'error' => 'Konten respons tidak valid'];
    }
    $value = $content['Value'] ?? null;
    if (isset($content['Good']) && $content['Good'] === false) {
        return ['piTag' => $piTag, 'value' => null, 'timestamp' => $content['Timestamp'] ?? null, 'uom' => '', 'status' => 'Error', 'code' => 'E-510', 'error' => 'Kualitas data buruk (Good=false)'];
    }
    $digital = (is_array($value) && isset($value['Name'])) ? $value['Name'] : null;
    return [
        'piTag' => $piTag,
        'value' => $digital !== null ? ['Name' => $digital, 'Value' => $value['Value'] ?? null] : $value,
        'timestamp' => $content['Timestamp'] ?? null,
        'uom' => $content['UnitsAbbreviation'] ?? '',
        'status' => $digital !== null ? $digital : 'Good',
        'error' => null,
    ];
}

/**
 * Ambil (atau buat cache) WebId untuk satu path tag.
 */
function piWebId(PDO $pdo, $path, $config) {
    $stmt = $pdo->prepare('SELECT webid FROM pi_webids WHERE path = ?');
    $stmt->execute([$path]);
    $webId = $stmt->fetchColumn();
    if ($webId) return $webId;

    // Endpoint resmi: /points/findbypath?path= (fallback ke /points?path= utk versi lama)
    $lastError = 'No WebId found for PI tag: ' . $path;
    foreach (['/points/findbypath?path=', '/points?path='] as $endpoint) {
        [$ok, $data] = piHttp('GET', $config['baseUrl'] . $endpoint . urlencode($path), $config);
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
            if (isset($item['RequestId'])) {
                $entries[$item['RequestId']] = $item['Response'] ?? null;
            }
        }
    } else {
        // format alternatif: kunci langsung di root {req_0:{Status,Content}}
        foreach (array_keys($keys) as $key) {
            if (isset($data[$key])) {
                $r = $data[$key];
                $entries[$key] = [
                    'Code' => $r['Status'] ?? $r['Response']['Code'] ?? 0,
                    'Body' => $r['Content'] ?? $r['Response']['Body'] ?? null,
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
    piRespond(['status' => 'error', 'message' => 'Silakan login terlebih dahulu.'], 401);
}
if (!piApproved()) {
    piRespond(['status' => 'error', 'message' => 'Akses ditolak. Akun Anda belum disetujui.'], 403);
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
            piRespond(['status' => 'error', 'message' => 'Hanya admin yang dapat mengubah pengaturan PI.'], 403);
        }

        $baseUrl = trim($_POST['base_url'] ?? '');
        if ($baseUrl !== '') {
            $baseScheme = strtolower((string) parse_url($baseUrl, PHP_URL_SCHEME));
            if (!filter_var($baseUrl, FILTER_VALIDATE_URL) || !in_array($baseScheme, ['http', 'https'], true)) {
                piRespond(['status' => 'error', 'message' => 'Base URL tidak valid (harus diawali http:// atau https://, mis. https://server/piwebapi).'], 422);
            }
        }

        $poll = intval($_POST['poll_interval'] ?? 60);
        $poll = max(5, min(3600, $poll));

        $stale = intval($_POST['stale_minutes'] ?? 5);
        if ($stale < 1 || $stale > 10080) {
            piRespond(['status' => 'error', 'message' => 'Batas stale default harus 1..10080 menit.'], 422);
        }

        piSetSetting($pdo, 'pi_base_url', $baseUrl);
        piSetSetting($pdo, 'pi_username', trim($_POST['username'] ?? ''));
        $password = $_POST['password'] ?? '';
        if ($password !== '' && $password !== PI_PASS_PLACEHOLDER) {
            if (getenv('ATLAS_PI_PASSWORD') !== false && getenv('ATLAS_PI_PASSWORD') !== '') {
                piRespond(['status' => 'error', 'message' => 'Password PI dikelola lewat environment ATLAS_PI_PASSWORD dan tidak dapat diubah dari sini.'], 422);
            }
            piSetSetting($pdo, 'pi_password', $password);
        }
        piSetSetting($pdo, 'pi_poll_interval', (string) $poll);
        piSetSetting($pdo, 'pi_stale_minutes', (string) $stale);
        piSetSetting($pdo, 'pi_insecure_tls', !empty($_POST['insecure_tls']) ? '1' : '0');

        // Konfigurasi berubah -> cache WebId tidak relevan lagi
        $pdo->exec('DELETE FROM pi_webids');

        activityLog($pdo, 'settings', 'settings.pi', 'Memperbarui pengaturan PI Historian.', [
            'base_url' => $baseUrl,
            'username' => trim($_POST['username'] ?? ''),
            'poll_interval' => $poll,
            'stale_minutes' => $stale,
            'insecure_tls' => !empty($_POST['insecure_tls']),
            'password_changed' => $password !== '' && $password !== PI_PASS_PLACEHOLDER,
        ], ['severity' => 'warning', 'entity' => 'pengaturan', 'entity_id' => 'pi']);

        piRespond(['status' => 'success', 'message' => 'Pengaturan PI berhasil diperbarui.']);
    }

    // ---------- TEST connection (admin) ----------
    if ($action === 'test') {
        if (!piIsAdmin()) {
            piRespond(['status' => 'error', 'message' => 'Hanya admin yang dapat menguji koneksi PI.'], 403);
        }
        $config = piConfig($pdo);
        [$ok, $data] = piHttp('GET', $config['baseUrl'] . '/system/versions', $config);
        if (!$ok) {
            piRespond(['status' => 'error', 'message' => is_string($data) ? $data : 'Gagal menghubungi PI Web API.'], 502);
        }
        piRespond([
            'status' => 'success',
            'message' => 'Terhubung! PI Web API v' . ($data['PIWEBAPIVersion'] ?? $data['PIWebAPI'] ?? '?')
                . ' on ' . ($data['MachineName'] ?? $data['PI Data Archive'] ?? '?'),
        ]);
    }

    // ---------- BATCH values ----------
    if ($method === 'POST' && $action === 'batch') {
        $payload = json_decode(file_get_contents('php://input'), true);
        if (!is_array($payload)) {
            piRespond(['status' => 'error', 'message' => 'Body JSON tidak valid.'], 422);
        }
        $pathsInput = $payload['paths'] ?? [];
        if (!is_array($pathsInput)) {
            piRespond(['status' => 'error', 'message' => 'Field paths harus berupa array.'], 422);
        }
        $paths = array_values(array_unique(array_filter(array_map(
            fn($p) => is_string($p) ? trim($p) : '',
            $pathsInput
        ))));

        if (count($paths) > 100) {
            piRespond(['status' => 'error', 'message' => 'Maksimal 100 tag per permintaan batch.'], 422);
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
                        'status' => 'Error', 'code' => 'E-102', 'error' => 'Tag tidak diizinkan.'];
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

        // 1. Resolve semua WebId (tercache di DB)
        $webIds = [];
        $resolveErrors = [];
        foreach ($paths as $path) {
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

            [$ok, $data] = piHttp('POST', $config['baseUrl'] . '/batch', $config, $batchBody);
            $parsed = $ok ? piParseBatchResponse($data, $keys) : null;
            if ($parsed !== null) {
                $results = array_merge($results, $parsed);
            } else {
                // Batch gagal / format tak dikenal -> fallback per-tag
                foreach ($keys as $path) {
                    [$vOk, $vData] = piHttp('GET', $config['baseUrl'] . '/streams/' . $webIds[$path] . '/value', $config);
                    $results[] = $vOk ? piNormalize($path, $vData) : piNormalize($path, null) + ['code' => 'E-511', 'error' => $vData];
                }
            }
        }

        foreach ($resolveErrors as $path => $message) {
            $results[] = ['piTag' => $path, 'value' => null, 'timestamp' => null, 'uom' => '', 'status' => 'Error', 'code' => 'E-511', 'error' => $message];
        }

        piRespond(['status' => 'success', 'data' => array_merge($results, $denied)]);
    }

    piRespond(['status' => 'error', 'message' => 'Aksi PI tidak dikenal.'], 405);

} catch (PDOException $e) {
    error_log('[piController] ' . $e->getMessage());
    piRespond(['status' => 'error', 'message' => 'Terjadi kesalahan pada database.'], 500);
} catch (RuntimeException $e) {
    piRespond(['status' => 'error', 'message' => $e->getMessage()], 502);
}
