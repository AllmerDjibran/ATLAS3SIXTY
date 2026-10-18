<?php
// ==========================================
// REPORT CONTROLLER (modul Reports ATLAS)
// GET  ?what=snippets|templates|groups|log|docs|email_config
// GET  ?action=download&name=&folder=  -> unduh dokumen (attachment, anti traversal)
// POST JSON {action: upsert_snippet|delete_snippet|upsert_template|delete_template|
//            upsert_group|delete_group|log|save_email_config|send_email|delete_doc}
// POST multipart {action:upload_doc, folder} + file 'file' -> unggah dokumen (admin)
// ==========================================
require_once __DIR__ . '/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/sessionBootstrap.php';

header('Content-Type: application/json; charset=utf-8');

// HTML sengaja tidak diizinkan: file .html bisa menjalankan script di origin aplikasi
const RP_DOC_EXT = ['pdf', 'csv', 'xlsx', 'txt', 'docx'];
const RP_DOC_MAX_BYTES = 20 * 1024 * 1024;
const RP_MIME = [
    'pdf'  => 'application/pdf',
    'csv'  => 'text/csv; charset=utf-8',
    'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'txt'  => 'text/plain; charset=utf-8',
    'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
];

function rpCanWrite() {
    return rpApproved() && in_array($_SESSION['role'] ?? 'guest', ['admin', 'contributor'], true);
}

function rpRespond($payload, $code = 200) {
    http_response_code($code);
    echo json_encode($payload);
    exit;
}

function rpApproved() {
    return ($_SESSION['status'] ?? 'guest') === 'approved' && isset($_SESSION['user']);
}

function rpIsAdmin() {
    return rpApproved() && ($_SESSION['role'] ?? '') === 'admin';
}

function rpJsonBody() {
    $body = json_decode(file_get_contents('php://input'), true);
    return is_array($body) ? $body : [];
}

function rpEnsureSchema(PDO $pdo) {
    $pdo->exec("CREATE TABLE IF NOT EXISTS rp_snippets (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS rp_templates (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS rp_groups (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS rp_report_log (id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT, report_title TEXT, recipients TEXT, file_name TEXT, user TEXT, timestamp TEXT)");
}

// Baris disimpan sebagai JSON penuh di kolom data; urutan = urutan insert (rowid)
function rpList(PDO $pdo, $table) {
    $rows = $pdo->query("SELECT data FROM $table ORDER BY rowid ASC")->fetchAll(PDO::FETCH_COLUMN);
    $out = [];
    foreach ($rows as $raw) {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) $out[] = $decoded;
    }
    return $out;
}

function rpEntityLabel($table) {
    return ['rp_snippets' => 'Snippet', 'rp_templates' => 'Template', 'rp_groups' => 'Grup laporan'][$table] ?? 'Data laporan';
}

function rpUpsert(PDO $pdo, $table) {
    $payload = rpJsonBody()['payload'] ?? null;
    if (!is_array($payload) || !isset($payload['id']) || trim((string) $payload['id']) === '') {
        rpRespond(['status' => 'error', 'message' => 'Payload tanpa id.'], 400);
    }
    $id = (string) $payload['id'];
    $check = $pdo->prepare("SELECT COUNT(*) FROM $table WHERE id = ?");
    $check->execute([$id]);
    $label = rpEntityLabel($table);
    $message = $check->fetchColumn() ? "$label berhasil diperbarui." : "$label berhasil ditambahkan.";

    $stmt = $pdo->prepare("INSERT INTO $table (id, data, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP");
    $stmt->execute([$id, json_encode($payload)]);
    rpRespond(['status' => 'success', 'message' => $message, 'data' => ['id' => $id]]);
}

function rpDelete(PDO $pdo, $table) {
    $payload = rpJsonBody()['payload'] ?? null;
    $id = is_array($payload) ? (string) ($payload['id'] ?? '') : '';
    if ($id === '') {
        rpRespond(['status' => 'error', 'message' => 'Id tidak valid.'], 400);
    }
    $stmt = $pdo->prepare("DELETE FROM $table WHERE id = ?");
    $stmt->execute([$id]);
    if ($stmt->rowCount() === 0) {
        rpRespond(['status' => 'error', 'message' => rpEntityLabel($table) . ' tidak ditemukan (mungkin sudah dihapus).'], 404);
    }
    rpRespond(['status' => 'success', 'message' => rpEntityLabel($table) . ' berhasil dihapus.', 'data' => ['id' => $id]]);
}

function rpSetting(PDO $pdo, $key, $default = '') {
    $stmt = $pdo->prepare('SELECT value FROM settings WHERE key = ?');
    $stmt->execute([$key]);
    $value = $stmt->fetchColumn();
    return $value === false || $value === null ? $default : $value;
}

function rpSetSetting(PDO $pdo, $key, $value) {
    $stmt = $pdo->prepare("INSERT INTO settings (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value");
    $stmt->execute([$key, $value]);
}

function rpReportsDir($make = true) {
    $dir = __DIR__ . '/data/reports';
    if ($make && !is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    return $dir;
}

function rpSanitizedName($name) {
    $clean = preg_replace('/[^A-Za-z0-9._-]/', '_', (string) $name);
    $clean = preg_replace('/\.{2,}/', '.', $clean);
    return trim($clean, '._-') ?: 'file';
}

function rpSanitizedFolder($folder) {
    $clean = basename(trim((string) $folder));
    $clean = preg_replace('/[^A-Za-z0-9 ._-]/', '_', $clean);
    $clean = preg_replace('/\s+/', ' ', $clean);
    return trim($clean, ' .-_');
}

// Path absolut aman: basename kedua bagian + realpath wajib di dalam data/reports
function rpSafeDocPath($name, $folder) {
    $base = realpath(rpReportsDir());
    if ($base === false) return false;
    $name = basename(trim((string) $name));
    $folder = trim((string) $folder) !== '' ? basename(trim((string) $folder)) : '';
    if ($name === '' || $name === '.' || $name === '..') return false;
    $parts = $folder !== '' ? [$base, $folder, $name] : [$base, $name];
    $real = realpath(implode(DIRECTORY_SEPARATOR, $parts));
    if ($real === false || strpos($real, $base . DIRECTORY_SEPARATOR) !== 0 || !is_file($real)) return false;
    return $real;
}

function rpDocs() {
    $base = realpath(rpReportsDir());
    if ($base === false) return [];
    $out = [];
    $skip = ['.', '..'];
    foreach (array_diff(scandir($base), $skip) as $entry) {
        $p1 = $base . DIRECTORY_SEPARATOR . $entry;
        if (is_file($p1)) {
            $out[] = ['name' => $entry, 'folder' => '', 'size' => filesize($p1), 'mtime' => filemtime($p1)];
        } elseif (is_dir($p1)) {
            foreach (array_diff(scandir($p1), $skip) as $f) {
                $p2 = $p1 . DIRECTORY_SEPARATOR . $f;
                if (is_file($p2)) {
                    $out[] = ['name' => $f, 'folder' => $entry, 'size' => filesize($p2), 'mtime' => filemtime($p2)];
                }
            }
        }
    }
    usort($out, fn($a, $b) => $b['mtime'] <=> $a['mtime']);
    return $out;
}

function rpDownload($name, $folder) {
    $real = rpSafeDocPath($name, $folder);
    if (!$real) {
        rpRespond(['status' => 'error', 'message' => 'Dokumen tidak ditemukan.'], 404);
    }
    $ext = strtolower(pathinfo($real, PATHINFO_EXTENSION));
    $mime = RP_MIME[$ext] ?? 'application/octet-stream';
    $ascii = preg_replace('/[^A-Za-z0-9._-]/', '_', basename($real));
    while (ob_get_level()) ob_end_clean();
    header('Content-Type: ' . $mime);
    header('Content-Disposition: attachment; filename="' . $ascii . '"; filename*=UTF-8\'\'' . rawurlencode(basename($real)));
    header('Content-Length: ' . filesize($real));
    header('X-Content-Type-Options: nosniff');
    readfile($real);
    exit;
}

function rpInsertLog(PDO $pdo, $action, $reportTitle, $recipients, $fileName) {
    $rec = is_array($recipients) ? implode(', ', $recipients) : (string) $recipients;
    $stmt = $pdo->prepare('INSERT INTO rp_report_log (action, report_title, recipients, file_name, user, timestamp)
        VALUES (?, ?, ?, ?, ?, ?)');
    $stmt->execute([
        (string) $action,
        (string) $reportTitle,
        preg_replace('/[\r\n]+/', ' ', $rec),
        (string) $fileName,
        $_SESSION['user'] ?? 'Unknown',
        gmdate('c')
    ]);
}

function rpSendEmail(PDO $pdo) {
    $body = rpJsonBody();
    $to = array_values(array_filter(array_map(
        fn($e) => preg_replace('/[\r\n]+/', '', trim((string) $e)),
        (array) ($body['to'] ?? [])
    )));
    $subject = preg_replace('/[\r\n]+/', ' ', (string) ($body['subject'] ?? 'ATLAS Report'));
    $html = (string) ($body['html'] ?? '');
    if (!$to) {
        rpRespond(['status' => 'error', 'message' => 'Tidak ada penerima email.'], 400);
    }

    $from = rpSetting($pdo, 'rp_smtp_from') ?: rpSetting($pdo, 'rp_smtp_user');
    if ($from === '') {
        rpRespond(['status' => 'error', 'message' => 'Alamat "From" belum dikonfigurasi — buka Email Setup (admin).'], 400);
    }

    $headers = 'From: ' . $from . "\r\n"
        . 'MIME-Version: 1.0' . "\r\n"
        . 'Content-Type: text/html; charset=UTF-8';

    $sent = @mail(implode(', ', $to), $subject, $html, $headers);
    rpInsertLog($pdo, 'email', $subject, $to, '');
    if (!$sent) {
        rpRespond(['status' => 'error', 'message' => 'mail() gagal — cek konfigurasi SMTP server PHP']);
    }
    rpRespond(['status' => 'success', 'message' => 'Email berhasil dikirim ke ' . count($to) . ' penerima.', 'data' => ['sent' => count($to)]]);
}

function rpSaveEmailConfig(PDO $pdo) {
    $cfg = rpJsonBody()['config'] ?? [];
    if (!is_array($cfg)) $cfg = [];
    rpSetSetting($pdo, 'rp_smtp_host', trim((string) ($cfg['smtp_host'] ?? '')));
    rpSetSetting($pdo, 'rp_smtp_port', (string) intval($cfg['smtp_port'] ?? 587));
    rpSetSetting($pdo, 'rp_smtp_user', trim((string) ($cfg['smtp_user'] ?? '')));
    rpSetSetting($pdo, 'rp_smtp_from', trim((string) ($cfg['smtp_from'] ?? '')));
    rpSetSetting($pdo, 'rp_use_tls', !array_key_exists('use_tls', $cfg) || $cfg['use_tls'] ? '1' : '0');
    $pass = (string) ($cfg['smtp_password'] ?? '');
    if ($pass !== '') {
        rpSetSetting($pdo, 'rp_smtp_password', $pass);
    }
    rpRespond(['status' => 'success', 'message' => 'Konfigurasi email berhasil diperbarui.']);
}

function rpDocLooksValid(string $tmp, string $ext): bool {
    $head = (string) @file_get_contents($tmp, false, null, 0, 8192);
    if ($head === '') return false;
    if ($ext === 'pdf') return str_starts_with($head, '%PDF-');
    if ($ext === 'docx' || $ext === 'xlsx') return str_starts_with($head, "PK\x03\x04");
    // csv / txt: teks murni — tanpa byte NUL dan harus UTF-8 yang valid
    return strpos($head, "\0") === false && mb_check_encoding($head, 'UTF-8');
}

function rpUploadDoc(PDO $pdo) {
    if (($_POST['action'] ?? '') !== 'upload_doc') {
        rpRespond(['status' => 'error', 'message' => 'Aksi POST tidak dikenal.'], 400);
    }
    if (!rpIsAdmin()) {
        rpRespond(['status' => 'error', 'message' => 'Hanya admin yang dapat mengunggah dokumen.'], 403);
    }
    $file = $_FILES['file'] ?? null;
    if (!$file || $file['error'] !== UPLOAD_ERR_OK) {
        rpRespond(['status' => 'error', 'message' => 'File tidak diterima (kode error ' . ($file['error'] ?? '-') . ').'], 400);
    }
    if ($file['size'] > RP_DOC_MAX_BYTES) {
        rpRespond(['status' => 'error', 'message' => 'Ukuran file maksimal 20 MB.'], 400);
    }
    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, RP_DOC_EXT, true)) {
        rpRespond(['status' => 'error', 'message' => 'Ekstensi tidak diizinkan: ' . htmlspecialchars($ext, ENT_QUOTES)], 400);
    }
    if (!rpDocLooksValid($file['tmp_name'], $ext)) {
        rpRespond(['status' => 'error', 'message' => 'Isi file tidak sesuai dengan ekstensinya.'], 400);
    }

    $folder = rpSanitizedFolder($_POST['folder'] ?? '');
    $name = rpSanitizedName($file['name']);
    // Prefix milidetik agar nama tidak bertabrakan
    $stored = (string) (int) (microtime(true) * 1000) . '_' . $name;

    $dir = rpReportsDir();
    if ($folder !== '') {
        $dir .= DIRECTORY_SEPARATOR . $folder;
        if (!is_dir($dir)) mkdir($dir, 0755, true);
    }
    if (!move_uploaded_file($file['tmp_name'], $dir . DIRECTORY_SEPARATOR . $stored)) {
        rpRespond(['status' => 'error', 'message' => 'Gagal menyimpan file.'], 500);
    }
    rpRespond(['status' => 'success', 'message' => 'Dokumen "' . $name . '" berhasil diunggah.', 'data' => ['name' => $stored, 'folder' => $folder]]);
}

$pdo = getDBConnection();
rpEnsureSchema($pdo);
$method = $_SERVER['REQUEST_METHOD'];

try {
    if ($method === 'GET') {
        if (!rpApproved()) {
            rpRespond(['status' => 'error', 'message' => 'Anda tidak punya akses ke Reports.'], 403);
        }

        if (($_GET['action'] ?? '') === 'download') {
            rpDownload($_GET['name'] ?? '', $_GET['folder'] ?? '');
        }

        $what = $_GET['what'] ?? '';
        switch ($what) {
            case 'snippets':
                rpRespond(['status' => 'success', 'data' => rpList($pdo, 'rp_snippets')]);
            case 'templates':
                rpRespond(['status' => 'success', 'data' => rpList($pdo, 'rp_templates')]);
            case 'groups':
                rpRespond(['status' => 'success', 'data' => rpList($pdo, 'rp_groups')]);
            case 'log':
                $rows = $pdo->query('SELECT * FROM rp_report_log ORDER BY id DESC LIMIT 200')->fetchAll(PDO::FETCH_ASSOC);
                // Alamat email penerima hanya untuk admin
                if (!rpIsAdmin()) {
                    $rows = array_map(function ($row) { unset($row['recipients']); return $row; }, $rows);
                }
                rpRespond(['status' => 'success', 'data' => $rows]);
            case 'docs':
                rpRespond(['status' => 'success', 'data' => rpDocs()]);
            case 'email_config':
                if (!rpIsAdmin()) {
                    rpRespond(['status' => 'error', 'message' => 'Hanya admin yang dapat melihat konfigurasi email.'], 403);
                }
                rpRespond(['status' => 'success', 'data' => [
                    'smtp_host'  => rpSetting($pdo, 'rp_smtp_host'),
                    'smtp_port'  => intval(rpSetting($pdo, 'rp_smtp_port', '587')),
                    'smtp_user'  => rpSetting($pdo, 'rp_smtp_user'),
                    'smtp_from'  => rpSetting($pdo, 'rp_smtp_from'),
                    'use_tls'    => rpSetting($pdo, 'rp_use_tls', '1') === '1',
                    'hasPassword' => rpSetting($pdo, 'rp_smtp_password') !== ''
                ]]);
            default:
                rpRespond(['status' => 'error', 'message' => 'Parameter what tidak dikenal.'], 400);
        }
    }

    if ($method === 'POST') {
        // Multipart hanya untuk upload dokumen
        if (strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') === false) {
            rpUploadDoc($pdo);
        }

        $body = rpJsonBody();
        $action = $body['action'] ?? '';

        $writeActions = [
            'upsert_snippet'  => ['rp_snippets', true],
            'delete_snippet'  => ['rp_snippets', true],
            'upsert_template' => ['rp_templates', true],
            'delete_template' => ['rp_templates', true],
            'upsert_group'    => ['rp_groups', true],
            'delete_group'    => ['rp_groups', true],
        ];
        if (isset($writeActions[$action])) {
            if (!rpIsAdmin()) {
                rpRespond(['status' => 'error', 'message' => 'Hanya admin yang dapat mengubah data Reports.'], 403);
            }
            [$table, $isUpsert] = $writeActions[$action];
            if ($isUpsert && strpos($action, 'upsert') === 0) {
                rpUpsert($pdo, $table);
            }
            rpDelete($pdo, $table);
        }

        switch ($action) {
            case 'log':
                if (!rpCanWrite()) {
                    rpRespond(['status' => 'error', 'message' => 'Hanya admin dan contributor yang dapat menulis log laporan.'], 403);
                }
                $entry = $body['entry'] ?? [];
                rpInsertLog($pdo, $entry['action'] ?? '', $entry['reportTitle'] ?? '', $entry['recipients'] ?? '', $entry['fileName'] ?? '');
                rpRespond(['status' => 'success', 'message' => 'Log laporan tersimpan.']);
            case 'delete_doc':
                if (!rpIsAdmin()) {
                    rpRespond(['status' => 'error', 'message' => 'Hanya admin yang dapat menghapus dokumen.'], 403);
                }
                $real = rpSafeDocPath($body['name'] ?? '', $body['folder'] ?? '');
                if (!$real || !unlink($real)) {
                    rpRespond(['status' => 'error', 'message' => 'Dokumen tidak ditemukan.'], 404);
                }
                rpRespond(['status' => 'success', 'message' => 'Dokumen berhasil dihapus.']);
            case 'save_email_config':
                if (!rpIsAdmin()) {
                    rpRespond(['status' => 'error', 'message' => 'Hanya admin yang dapat menyimpan konfigurasi email.'], 403);
                }
                rpSaveEmailConfig($pdo);
            case 'send_email':
                // Kirim email atas nama organisasi: hanya admin & contributor
                if (!rpCanWrite()) {
                    rpRespond(['status' => 'error', 'message' => 'Hanya admin dan contributor yang dapat mengirim email laporan.'], 403);
                }
                rpSendEmail($pdo);
        }

        rpRespond(['status' => 'error', 'message' => 'Aksi POST tidak dikenal.'], 400);
    }

    rpRespond(['status' => 'error', 'message' => 'Metode request tidak didukung.'], 405);

} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('[reportController] ' . $e->getMessage());
    rpRespond(['status' => 'error', 'message' => 'Terjadi kesalahan pada database.'], 500);
}
