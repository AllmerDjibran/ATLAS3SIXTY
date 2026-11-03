<?php
// ==========================================
// REPORT CONTROLLER (modul Reports ATLAS)
// GET  ?what=snippets|templates|groups|log|docs|email_config
// GET  ?action=download&name=&folder=  -> unduh dokumen (attachment, anti traversal)
// GET  ?action=share&token=            -> tautan publik PDF laporan email (tanpa login, ber-kedaluwarsa)
// POST JSON {action: upsert_snippet|delete_snippet|upsert_template|delete_template|
//            upsert_group|delete_group|log|save_email_config|send_email|delete_doc}
// POST multipart {action:upload_doc, folder} + file 'file' -> unggah dokumen (admin)
// POST multipart {action:save_report_pdf, folder, display_name} -> PDF siap-lampirkan + token unduh
// ==========================================
require_once __DIR__ . '/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/sessionBootstrap.php';

header('Content-Type: application/json; charset=utf-8');

// HTML sengaja tidak diizinkan: file .html bisa menjalankan script di origin aplikasi
const RP_DOC_EXT = ['pdf', 'csv', 'xlsx', 'txt', 'docx'];
const RP_DOC_MAX_BYTES = 20 * 1024 * 1024;
const RP_SHARE_DAYS = 30;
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

function rpRespond($payload, $code = null) {
    httpRespond($payload, $code);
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
    // Tabel Reports sudah dibuat oleh migrasi databaseConnection. Fungsi ini hanya
    // jaring pengaman untuk database lama; jangan jalankan DDL di setiap request.
    static $checked = false;
    if ($checked) return;
    $checked = true;
    if ($pdo->query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'rp_share' LIMIT 1")->fetchColumn()) {
        return;
    }
    $pdo->exec("CREATE TABLE IF NOT EXISTS rp_snippets (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS rp_templates (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS rp_groups (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS rp_report_log (id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT, report_title TEXT, recipients TEXT, file_name TEXT, user TEXT, timestamp TEXT)");
    // Tautan unduh untuk penerima email: token acak -> file PDF di data/reports, berlaku terbatas waktu
    $pdo->exec("CREATE TABLE IF NOT EXISTS rp_share (token TEXT PRIMARY KEY, file_name TEXT NOT NULL, folder TEXT NOT NULL DEFAULT '', created_by TEXT, created_at TEXT, expires_at TEXT)");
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

// ---------- Tautan unduh laporan (token acak, kedaluwarsa, hanya PDF di data/reports) ----------

// URL absolut aplikasi: override lewat setting rp_public_base, selain itu turunkan dari request
function rpBaseUrl(PDO $pdo): string {
    $override = rtrim(trim((string) rpSetting($pdo, 'rp_public_base')), '/');
    if ($override !== '') return $override . '/';
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    $host = preg_replace('/[^A-Za-z0-9.\-:]/', '', (string) ($_SERVER['HTTP_HOST'] ?? ''));
    if ($host === '') return '';
    $path = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/'));
    return ($https ? 'https' : 'http') . '://' . $host . rtrim($path, '/') . '/';
}

function rpShareCreate(PDO $pdo, string $stored, string $folder): string {
    // Bersihkan token lama sekalian agar tabel tidak tumbuh tanpa batas
    $pdo->prepare('DELETE FROM rp_share WHERE expires_at < ?')->execute([gmdate('c', time() - 86400)]);
    $token = bin2hex(random_bytes(16));
    $stmt = $pdo->prepare('INSERT INTO rp_share (token, file_name, folder, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)');
    $stmt->execute([$token, $stored, $folder, (string) ($_SESSION['user'] ?? 'Unknown'), gmdate('c'), gmdate('c', time() + RP_SHARE_DAYS * 86400)]);
    return $token;
}

function rpShareGet(PDO $pdo, string $token): ?array {
    if (!preg_match('/\A[a-f0-9]{32}\z/', $token)) return null;
    $stmt = $pdo->prepare('SELECT * FROM rp_share WHERE token = ?');
    $stmt->execute([$token]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row || strtotime((string) $row['expires_at']) < time()) return null;
    return $row;
}

function rpShareUrl(PDO $pdo, string $token): string {
    $base = rpBaseUrl($pdo);
    return $base === '' ? '' : $base . 'reportController.php?action=share&token=' . $token;
}

// Titik masuk tautan email: tanpa login (token = kredensial), disajikan inline agar bisa dibaca di browser
function rpServeShare(PDO $pdo) {
    $row = rpShareGet($pdo, (string) ($_GET['token'] ?? ''));
    if (!$row) {
        rpRespond(['status' => 'error', 'message' => 'Tautan unduh tidak valid atau sudah kedaluwarsa.'], 404);
    }
    $real = rpSafeDocPath((string) $row['file_name'], (string) $row['folder']);
    if (!$real || strtolower(pathinfo($real, PATHINFO_EXTENSION)) !== 'pdf') {
        rpRespond(['status' => 'error', 'message' => 'Dokumen tidak ditemukan.'], 404);
    }
    while (ob_get_level()) ob_end_clean();
    $ascii = preg_replace('/[^A-Za-z0-9._-]/', '_', basename($real));
    header('Content-Type: application/pdf');
    header('Content-Disposition: inline; filename="' . $ascii . '"');
    header('Content-Length: ' . filesize($real));
    header('X-Content-Type-Options: nosniff');
    header('Content-Security-Policy: default-src \'none\'; style-src \'unsafe-inline\'');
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
    if (count($to) > 50) {
        rpRespond(['status' => 'error', 'message' => 'Maksimal 50 penerima per email.'], 400);
    }
    $invalidTo = array_values(array_filter($to, fn($e) => !filter_var($e, FILTER_VALIDATE_EMAIL)));
    if ($invalidTo) {
        rpRespond(['status' => 'error', 'message' => 'Alamat email tidak valid: ' . $invalidTo[0]], 400);
    }

    $host = trim(rpSetting($pdo, 'rp_smtp_host'));
    $user = trim(rpSetting($pdo, 'rp_smtp_user'));
    $pass = rpSetting($pdo, 'rp_smtp_password');
    $port = intval(rpSetting($pdo, 'rp_smtp_port', '587')) ?: 587;
    $from = trim(rpSetting($pdo, 'rp_smtp_from')) ?: $user;
    $useTls = rpSetting($pdo, 'rp_use_tls', '1') === '1';

    if ($from === '') {
        rpRespond(['status' => 'error', 'message' => 'Alamat "From" belum dikonfigurasi — buka Email Setup (admin).'], 400);
    }

    // Lampiran hanya diterima bila benar-benar PDF di dalam data/reports (nama file dari klien, jadi divalidasi ulang)
    $attach = null;
    $req = $body['attachment'] ?? null;
    if (is_array($req) && !empty($req['name'])) {
        $real = rpSafeDocPath((string) $req['name'], (string) ($req['folder'] ?? ''));
        if ($real && strtolower(pathinfo($real, PATHINFO_EXTENSION)) === 'pdf' && filesize($real) <= RP_DOC_MAX_BYTES) {
            $attach = ['path' => $real, 'name' => rpSanitizedName((string) ($req['display_name'] ?? basename($real)))];
        }
    }

    $sent = false;
    $smtpError = '';

    if ($host === '') {
        // Tanpa host SMTP: fallback ke mail() bawaan PHP (perilaku lama)
        $headers = 'From: ' . $from . "\r\n" . 'MIME-Version: 1.0' . "\r\n";
        if ($attach) {
            $boundary = 'ATLAS' . bin2hex(random_bytes(8));
            $headers .= 'Content-Type: multipart/mixed; boundary="' . $boundary . '"' . "\r\n";
            $message = '--' . $boundary . "\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n" . $html . "\r\n"
                . '--' . $boundary . "\r\nContent-Type: application/pdf\r\nContent-Transfer-Encoding: base64\r\n"
                . 'Content-Disposition: attachment; filename="' . $attach['name'] . '"' . "\r\n\r\n"
                . chunk_split(base64_encode((string) file_get_contents($attach['path'])))
                . '--' . $boundary . "--\r\n";
        } else {
            $headers .= 'Content-Type: text/html; charset=UTF-8';
            $message = $html;
        }
        $sent = @mail(implode(', ', $to), $subject, $message, $headers);
        $smtpError = 'mail() gagal — isi SMTP Host di Email Setup (mis. smtp.gmail.com) agar kirim lewat SMTP.';
    } else {
        require_once __DIR__ . '/lib/phpmailer/src/Exception.php';
        require_once __DIR__ . '/lib/phpmailer/src/PHPMailer.php';
        require_once __DIR__ . '/lib/phpmailer/src/SMTP.php';

        $mail = new PHPMailer\PHPMailer\PHPMailer(true);
        try {
            $mail->isSMTP();
            $mail->Host       = $host;
            $mail->Port       = $port;
            $mail->SMTPAuth   = ($user !== '' && $pass !== '');
            $mail->Username   = $user;
            $mail->Password   = $pass;
            if ($port === 465) {
                $mail->SMTPSecure = PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS;
            } elseif ($useTls) {
                $mail->SMTPSecure = PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS;
            } else {
                $mail->SMTPSecure = '';
                $mail->SMTPAutoTLS = false;
            }
            $mail->CharSet = 'UTF-8';
            $mail->Timeout = 20;
            $mail->setFrom($from, 'ATLAS 3SIXTY');
            foreach ($to as $addr) $mail->addAddress($addr);
            $mail->isHTML(true);
            $mail->Subject = $subject;
            $mail->Body    = $html;
            if ($attach) {
                $mail->addAttachment($attach['path'], $attach['name']);
            }
            $mail->send();
            $sent = true;
        } catch (Throwable $e) {
            $smtpError = $mail->ErrorInfo !== '' ? $mail->ErrorInfo : $e->getMessage();
        }
    }

    rpInsertLog($pdo, 'email', $subject, $to, $attach ? $attach['name'] : '');
    if (!$sent) {
        // Gmail menolak password akun — harus App Password (lihat README bagian Email)
        $hint = stripos($smtpError, 'Username and Password not accepted') !== false
            ? ' — Gmail mewajibkan App Password (bukan password akun).' : '';
        rpRespond(['status' => 'error', 'message' => 'Email gagal dikirim: ' . preg_replace('/\s+/', ' ', $smtpError) . $hint], 502);
    }
    rpRespond(['status' => 'success', 'message' => 'Email berhasil dikirim ke ' . count($to) . ' penerima'
        . ($attach ? ' (dengan lampiran ' . $attach['name'] . ')' : '') . '.', 'data' => ['sent' => count($to)]]);
}

function rpSaveEmailConfig(PDO $pdo) {
    $cfg = rpJsonBody()['config'] ?? [];
    if (!is_array($cfg)) $cfg = [];

    $port = intval($cfg['smtp_port'] ?? 587);
    if ($port < 1 || $port > 65535) {
        rpRespond(['status' => 'error', 'message' => 'Port SMTP harus berada di antara 1 dan 65535.'], 422);
    }
    $from = trim((string) ($cfg['smtp_from'] ?? ''));
    if ($from !== '' && !filter_var($from, FILTER_VALIDATE_EMAIL)) {
        rpRespond(['status' => 'error', 'message' => 'Alamat "From" tidak valid.'], 422);
    }
    $publicBase = rtrim(trim((string) ($cfg['public_base'] ?? '')), '/');
    if ($publicBase !== '' && !filter_var($publicBase, FILTER_VALIDATE_URL)) {
        rpRespond(['status' => 'error', 'message' => 'Public base URL tidak valid (harus URL lengkap).'], 422);
    }

    rpSetSetting($pdo, 'rp_smtp_host', trim((string) ($cfg['smtp_host'] ?? '')));
    rpSetSetting($pdo, 'rp_smtp_port', (string) $port);
    rpSetSetting($pdo, 'rp_smtp_user', trim((string) ($cfg['smtp_user'] ?? '')));
    rpSetSetting($pdo, 'rp_smtp_from', $from);
    rpSetSetting($pdo, 'rp_use_tls', !array_key_exists('use_tls', $cfg) || $cfg['use_tls'] ? '1' : '0');
    // Basis URL publik untuk tautan unduh di email — kosong berarti ikuti host request saat ini
    rpSetSetting($pdo, 'rp_public_base', $publicBase);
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

// Validasi $_FILES['file'] sesuai kebijakan dokumen; rpRespond() keluar bila ada pelanggaran
function rpValidatedUpload(): array {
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
    return ['file' => $file, 'ext' => $ext, 'name' => rpSanitizedName($file['name'])];
}

// Simpan ke data/reports[/folder] dengan prefix waktu → nama file tersimpan
function rpStoreUpload(array $info, string $folder): string {
    $stored = (string) (int) (microtime(true) * 1000) . '_' . $info['name'];
    $dir = rpReportsDir();
    if ($folder !== '') {
        $dir .= DIRECTORY_SEPARATOR . $folder;
        if (!is_dir($dir)) mkdir($dir, 0755, true);
    }
    if (!move_uploaded_file($info['file']['tmp_name'], $dir . DIRECTORY_SEPARATOR . $stored)) {
        rpRespond(['status' => 'error', 'message' => 'Gagal menyimpan file.'], 500);
    }
    return $stored;
}

function rpUploadDoc(PDO $pdo) {
    if (($_POST['action'] ?? '') !== 'upload_doc') {
        rpRespond(['status' => 'error', 'message' => 'Aksi POST tidak dikenal.'], 400);
    }
    if (!rpIsAdmin()) {
        rpRespond(['status' => 'error', 'message' => 'Hanya admin yang dapat mengunggah dokumen.'], 403);
    }
    $info = rpValidatedUpload();
    $folder = rpSanitizedFolder($_POST['folder'] ?? '');
    $stored = rpStoreUpload($info, $folder);
    rpRespond(['status' => 'success', 'message' => 'Dokumen "' . $info['name'] . '" berhasil diunggah.', 'data' => ['name' => $stored, 'folder' => $folder]]);
}

// PDF laporan yang akan dilampirkan ke email: disimpan di server + diberi token unduh
function rpSaveReportPDF(PDO $pdo) {
    if (($_POST['action'] ?? '') !== 'save_report_pdf') {
        rpRespond(['status' => 'error', 'message' => 'Aksi POST tidak dikenal.'], 400);
    }
    $info = rpValidatedUpload();
    if ($info['ext'] !== 'pdf') {
        rpRespond(['status' => 'error', 'message' => 'Lampiran email harus berkas PDF.'], 400);
    }
    $folder = rpSanitizedFolder($_POST['folder'] ?? '');
    $stored = rpStoreUpload($info, $folder);
    $displayName = rpSanitizedName($_POST['display_name'] ?? $info['name']);
    $token = rpShareCreate($pdo, $stored, $folder);
    rpRespond(['status' => 'success', 'message' => 'PDF laporan siap dilampirkan.', 'data' => [
        'name' => $stored,
        'folder' => $folder,
        'display_name' => $displayName,
        'download_url' => rpShareUrl($pdo, $token),
        'expires' => gmdate('c', time() + RP_SHARE_DAYS * 86400)
    ]]);
}

$pdo = getDBConnection();
rpEnsureSchema($pdo);
$method = $_SERVER['REQUEST_METHOD'];

try {
    if ($method === 'GET') {
        // Semua GET Reports hanya membaca; lepas lock sesi agar tab lain tidak
        // menunggu saat dokumen/daftar laporan sedang dipindai.
        session_write_close();

        // Tautan share dibuka dari email: token acak berperan sebagai kredensial, jadi tidak butuh sesi login
        if (($_GET['action'] ?? '') === 'share') {
            rpServeShare($pdo);
        }

        if (!isset($_SESSION['user'])) {
            rpRespond(['status' => 'error', 'message' => 'Silakan login terlebih dahulu.'], 401);
        }
        if (!rpApproved()) {
            rpRespond(['status' => 'error', 'message' => 'Akun Anda belum disetujui.'], 403);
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
                    'public_base' => rpSetting($pdo, 'rp_public_base'),
                    'use_tls'    => rpSetting($pdo, 'rp_use_tls', '1') === '1',
                    'hasPassword' => rpSetting($pdo, 'rp_smtp_password') !== ''
                ]]);
            default:
                rpRespond(['status' => 'error', 'message' => 'Parameter what tidak dikenal.'], 400);
        }
    }

    if ($method === 'POST') {
        if (!isset($_SESSION['user'])) {
            rpRespond(['status' => 'error', 'message' => 'Silakan login terlebih dahulu.'], 401);
        }
        if (!rpApproved()) {
            rpRespond(['status' => 'error', 'message' => 'Akun Anda belum disetujui.'], 403);
        }

        // Multipart hanya untuk dokumen (unggah ke Library / PDF lampiran email)
        if (strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') === false) {
            if (($_POST['action'] ?? '') === 'save_report_pdf') {
                // Admin & contributor: PDF hasil report yang akan dilampirkan ke email
                if (!rpCanWrite()) {
                    rpRespond(['status' => 'error', 'message' => 'Hanya admin dan contributor yang dapat menyiapkan lampiran laporan.'], 403);
                }
                rpSaveReportPDF($pdo);
            }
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
                // Folder per-laporan ikut dibersihkan bila sudah kosong; rmdir gagal
                // (dan diabaikan) bila masih ada file lain atau bila ini folder dasar.
                $base = realpath(rpReportsDir());
                $dir  = dirname($real);
                if ($base !== false && $dir !== $base) {
                    @rmdir($dir);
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
