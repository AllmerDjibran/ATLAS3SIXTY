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
require_once __DIR__ . '/../Core/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/activityLog.php';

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

function rpList(PDO $pdo, $table) {
    $rows = $pdo->query("SELECT data FROM $table ORDER BY id ASC")->fetchAll(PDO::FETCH_COLUMN);
    $out = [];
    foreach ($rows as $raw) {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) $out[] = $decoded;
    }
    return $out;
}

function rpEntityLabel($table) {
    return ['rp_snippets' => 'Report section', 'rp_templates' => 'Template', 'rp_groups' => 'Report group'][$table] ?? 'Report data';
}

function rpUpsert(PDO $pdo, $table) {
    $payload = rpJsonBody()['payload'] ?? null;
    if (!is_array($payload) || !isset($payload['id']) || trim((string) $payload['id']) === '') {
        rpRespond(['status' => 'error', 'message' => 'Payload has no id.'], 400);
    }
    $id = (string) $payload['id'];
    $check = $pdo->prepare("SELECT data FROM $table WHERE id = ?");
    $check->execute([$id]);
    $existing = $check->fetchColumn();
    if ($table === 'rp_groups') {
        $old = $existing !== false ? json_decode($existing, true) : null;
        $oldAll = is_array($old) && (($old['scope'] ?? null) === 'all'
            || (!isset($old['scope']) && isset($old['sceneIds']) && $old['sceneIds'] === []));
        if (!isset($payload['sceneIds']) || !is_array($payload['sceneIds'])) {
            rpRespond(['status' => 'error', 'message' => 'Scene scope must be stated.'], 422);
        }
        foreach ($payload['sceneIds'] as $sceneId) {
            if (!is_scalar($sceneId) || !preg_match('/\A[1-9][0-9]*\z/', (string) $sceneId)) {
                rpRespond(['status' => 'error', 'message' => 'Invalid scene ID.'], 422);
            }
        }
        $payload['sceneIds'] = array_values(array_unique(array_map('strval', $payload['sceneIds'])));
        // Legacy all-scene groups remain all; an empty selection must never broaden a restricted group.
        $scope = $payload['scope'] ?? ($oldAll && !$payload['sceneIds'] ? 'all' : 'selected');
        if (!in_array($scope, ['all', 'selected'], true) || ($scope === 'selected' && !$payload['sceneIds'])
            || ($scope === 'all' && $payload['sceneIds'])) {
            rpRespond(['status' => 'error', 'message' => 'Choose scenes or explicitly select all scenes.'], 422);
        }
        if ($scope === 'all' && !$oldAll && ($payload['confirmScopeAll'] ?? false) !== true) {
            rpRespond(['status' => 'error', 'message' => 'Confirmation is required to extend the scope to all scenes.'], 422);
        }
        $payload['scope'] = $scope;
        unset($payload['confirmScopeAll']);
    }
    $label = rpEntityLabel($table);
    $message = $existing !== false ? "$label updated successfully." : "$label added successfully.";

    if ($table === 'rp_templates') {
        try {
            $stmt = $pdo->prepare("INSERT INTO rp_templates (id, data, previous_data, version, updated_at)
                VALUES (?, ?, NULL, 1, CURRENT_TIMESTAMP)
                ON DUPLICATE KEY UPDATE previous_data = data, version = version + 1, data = VALUES(data), updated_at = CURRENT_TIMESTAMP");
            $stmt->execute([$id, json_encode($payload)]);
        } catch (PDOException $e) {
            $stmt = $pdo->prepare("INSERT INTO $table (id, data, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
                ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = CURRENT_TIMESTAMP");
            $stmt->execute([$id, json_encode($payload)]);
        }
    } else {
        $stmt = $pdo->prepare("INSERT INTO $table (id, data, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
            ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = CURRENT_TIMESTAMP");
        $stmt->execute([$id, json_encode($payload)]);
    }

    activityLog($pdo, 'report', $existing !== false ? 'report.update' : 'report.create',
        $message, ['kind' => rpEntityLabel($table), 'id' => $id], [
            'entity' => 'laporan',
            'entity_id' => $id,
        ]);
    rpRespond(['status' => 'success', 'message' => $message, 'data' => ['id' => $id]]);
}

// Bagian yang dihapus juga dikeluarkan dari daftar snippetIds semua template.
function rpStripSnippetFromTemplates(PDO $pdo, string $snippetId): void {
    $stmt = $pdo->query('SELECT id, data FROM rp_templates FOR UPDATE');
    $upd = $pdo->prepare('UPDATE rp_templates SET data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $data = json_decode((string) $row['data'], true);
        if (!is_array($data) || !isset($data['snippetIds']) || !is_array($data['snippetIds'])) continue;
        $kept = array_values(array_filter($data['snippetIds'], fn ($id) => (string) $id !== $snippetId));
        if (count($kept) === count($data['snippetIds'])) continue;
        $data['snippetIds'] = $kept;
        $upd->execute([json_encode($data), $row['id']]);
    }
}

function rpDelete(PDO $pdo, $table) {
    $payload = rpJsonBody()['payload'] ?? null;
    $id = is_array($payload) ? (string) ($payload['id'] ?? '') : '';
    if ($id === '') {
        rpRespond(['status' => 'error', 'message' => 'Invalid ID.'], 400);
    }
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare("DELETE FROM $table WHERE id = ?");
        $stmt->execute([$id]);
        $missing = $stmt->rowCount() === 0;
        if ($missing) {
            $pdo->rollBack();
        } else {
            if ($table === 'rp_snippets') rpStripSnippetFromTemplates($pdo, $id);
            $pdo->commit();
        }
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    if ($missing) {
        rpRespond(['status' => 'error', 'message' => rpEntityLabel($table) . ' not found (it may have been deleted).'], 404);
    }
    activityLog($pdo, 'report', 'report.delete',
        rpEntityLabel($table) . ' dihapus.', ['kind' => rpEntityLabel($table), 'id' => $id], [
            'severity' => 'warning',
            'entity' => 'laporan',
            'entity_id' => $id,
        ]);
    rpRespond(['status' => 'success', 'message' => rpEntityLabel($table) . ' deleted successfully.', 'data' => ['id' => $id]]);
}

function rpSetting(PDO $pdo, $key, $default = '') {
    $stmt = $pdo->prepare('SELECT value FROM settings WHERE `key` = ?');
    $stmt->execute([$key]);
    $value = $stmt->fetchColumn();
    return $value === false || $value === null ? $default : $value;
}

function rpSetSetting(PDO $pdo, $key, $value) {
    $stmt = $pdo->prepare("INSERT INTO settings (`key`, value) VALUES (?, ?)
        ON DUPLICATE KEY UPDATE value = VALUES(value)");
    $stmt->execute([$key, $value]);
}

// Password SMTP dari environment menang atas nilai database agar kredensial
// tidak harus disimpan sebagai teks biasa di tabel settings.
function rpSmtpPassword(PDO $pdo) {
    $env = getenv('ATLAS_SMTP_PASSWORD');
    if ($env !== false && $env !== '') {
        return $env;
    }
    return rpSetting($pdo, 'rp_smtp_password');
}

function rpReportsDir($make = true) {
    $dir = ATLAS_ROOT . '/data/reports';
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

function rpDocs(PDO $pdo) {
    $base = realpath(rpReportsDir());
    if ($base === false) return [];
    $metadata = $pdo->query("SELECT `key`, value FROM settings WHERE BINARY LEFT(`key`, 12) = 'rp_doc_meta:'")->fetchAll(PDO::FETCH_KEY_PAIR);
    $out = [];
    $skip = ['.', '..'];
    // path dipakai kartu Pustaka untuk mengunduh lewat endpoint ber-sesi.
    // Nama simpanan berawalan <epoch_ms>_ (lihat rpStoreUpload); buang saat ditampilkan.
    $entryOut = function ($name, $folder, $full) use ($metadata) {
        $meta = json_decode($metadata['rp_doc_meta:' . $folder . '/' . $name] ?? 'null', true);
        return [
            'created_by'   => $meta['created_by'] ?? null,
            'created_at'   => $meta['created_at'] ?? null,
            'name'         => $name,
            'display_name' => preg_replace('/^\d{10,}_/', '', $name),
            'folder'       => $folder,
            'size'         => filesize($full),
            'mtime'        => filemtime($full),
            'path'         => 'reportController.php?action=download&name=' . rawurlencode($name) . '&folder=' . rawurlencode($folder),
        ];
    };
    foreach (array_diff(scandir($base), $skip) as $entry) {
        $p1 = $base . DIRECTORY_SEPARATOR . $entry;
        if (is_file($p1)) {
            $out[] = $entryOut($entry, '', $p1);
        } elseif (is_dir($p1)) {
            foreach (array_diff(scandir($p1), $skip) as $f) {
                $p2 = $p1 . DIRECTORY_SEPARATOR . $f;
                if (is_file($p2)) {
                    $out[] = $entryOut($f, $entry, $p2);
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
        rpRespond(['status' => 'error', 'message' => 'Document not found.'], 404);
    }
    $ext = strtolower(pathinfo($real, PATHINFO_EXTENSION));
    $mime = RP_MIME[$ext] ?? 'application/octet-stream';
    $ascii = preg_replace('/[^A-Za-z0-9._-]/', '_', basename($real));
    activityLog(getDBConnection(), 'report', 'report.doc_download',
        'Downloaded document "' . basename($real) . '" from the Document library.',
        ['name' => basename($real), 'folder' => (string) $folder], [
            'entity' => 'laporan',
            'entity_id' => basename($real),
        ]);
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
        rpRespond(['status' => 'error', 'message' => 'The download link is invalid or has expired.'], 404);
    }
    $real = rpSafeDocPath((string) $row['file_name'], (string) $row['folder']);
    if (!$real || strtolower(pathinfo($real, PATHINFO_EXTENSION)) !== 'pdf') {
        rpRespond(['status' => 'error', 'message' => 'Document not found.'], 404);
    }
    activityLog($pdo, 'report', 'report.share_download',
        'Downloaded a report PDF through an email link.',
        ['name' => (string) $row['file_name'], 'folder' => (string) $row['folder']], [
            'username' => '',
            'role' => '',
            'entity' => 'laporan',
            'entity_id' => (string) $row['file_name'],
        ]);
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
        rpRespond(['status' => 'error', 'message' => 'No email recipients.'], 400);
    }
    if (count($to) > 50) {
        rpRespond(['status' => 'error', 'message' => 'At most 50 recipients per email.'], 400);
    }
    $invalidTo = array_values(array_filter($to, fn($e) => !filter_var($e, FILTER_VALIDATE_EMAIL)));
    if ($invalidTo) {
        rpRespond(['status' => 'error', 'message' => 'Invalid email address: ' . $invalidTo[0]], 400);
    }

    $host = trim(rpSetting($pdo, 'rp_smtp_host'));
    $user = trim(rpSetting($pdo, 'rp_smtp_user'));
    $pass = rpSmtpPassword($pdo);
    $port = intval(rpSetting($pdo, 'rp_smtp_port', '587')) ?: 587;
    $from = trim(rpSetting($pdo, 'rp_smtp_from')) ?: $user;
    $useTls = rpSetting($pdo, 'rp_use_tls', '1') === '1';

    if ($from === '') {
        rpRespond(['status' => 'error', 'message' => 'The "From" address is not configured — open Email Setup (admin).'], 400);
    }

    // Lampiran hanya diterima bila benar-benar PDF di dalam data/reports (nama file dari klien, jadi divalidasi ulang)
    $attach = null;
    $req = $body['attachment'] ?? null;
    if ($req !== null) {
        if (!is_array($req) || !is_string($req['name'] ?? null) || $req['name'] === ''
            || (isset($req['folder']) && !is_string($req['folder']))
            || (isset($req['display_name']) && !is_string($req['display_name']))) {
            rpRespond(['status' => 'error', 'message' => 'Invalid attachment. Email not sent.'], 422);
        }
        $real = rpSafeDocPath($req['name'], $req['folder'] ?? '');
        if (!$real || strtolower(pathinfo($real, PATHINFO_EXTENSION)) !== 'pdf'
            || filesize($real) > RP_DOC_MAX_BYTES || !rpDocLooksValid($real, 'pdf')) {
            rpRespond(['status' => 'error', 'message' => 'PDF attachment not found or invalid. Email not sent.'], 422);
        }
        $attach = ['path' => $real, 'name' => rpSanitizedName($req['display_name'] ?? basename($real))];
    }

    if (count($to) > 10 && function_exists('set_time_limit')) {
        @set_time_limit(120);
    }

    $sent = false;
    $smtpError = '';
    $successfulRecipients = [];
    $failedRecipients = [];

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
        if ($sent) {
            $successfulRecipients = $to;
        } else {
            $failedRecipients = $to;
            $smtpError = 'mail() failed — fill in SMTP Host in Email Setup (e.g. smtp.gmail.com) to send through SMTP.';
        }
    } else {
        require_once ATLAS_ROOT . '/lib/phpmailer/src/Exception.php';
        require_once ATLAS_ROOT . '/lib/phpmailer/src/PHPMailer.php';
        require_once ATLAS_ROOT . '/lib/phpmailer/src/SMTP.php';

        $chunks = array_chunk($to, 5);
        $lastError = '';

        foreach ($chunks as $chunk) {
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
                $mail->setFrom($from, 'Atlas 3Sixty');
                foreach ($chunk as $addr) $mail->addAddress($addr);
                $mail->isHTML(true);
                $mail->Subject = $subject;
                $mail->Body    = $html;
                if ($attach) {
                    $mail->addAttachment($attach['path'], $attach['name']);
                }
                $mail->send();
                foreach ($chunk as $addr) $successfulRecipients[] = $addr;
            } catch (Throwable $e) {
                $lastError = $mail->ErrorInfo !== '' ? $mail->ErrorInfo : $e->getMessage();
                foreach ($chunk as $addr) $failedRecipients[] = $addr;
            }
        }

        $sent = !empty($successfulRecipients);
        $smtpError = $lastError;
    }

    $successCount = count($successfulRecipients);
    $failCount = count($failedRecipients);

    rpInsertLog($pdo, $sent ? 'email' : 'email_failed', $subject, $to, $attach ? $attach['name'] : '');
    activityLog($pdo, 'report', $sent ? 'report.email' : 'report.email_failed',
        $sent
            ? 'Sent report email "' . $subject . '" to ' . atlasPlural($successCount, 'recipient', 'recipients') . ($failCount > 0 ? " ($failCount failed)" : "") . '.'
            : 'Sending report email "' . $subject . '" failed.',
        [
            'subject' => $subject,
            'recipients' => array_slice($to, 0, 10),
            'recipient_count' => count($to),
            'successful_count' => $successCount,
            'failed_count' => $failCount,
            'attachment' => $attach ? $attach['name'] : null,
            'error' => $sent ? ($failCount > 0 ? $smtpError : null) : $smtpError,
        ], [
            'severity' => $sent ? ($failCount > 0 ? 'warning' : 'info') : 'warning',
            'entity' => 'laporan',
        ]);
    if (!$sent) {
        // Gmail menolak password akun — harus App Password (lihat README bagian Email)
        $hint = stripos($smtpError, 'Username and Password not accepted') !== false
            ? ' — Gmail requires an App Password (not the account password).' : '';
        rpRespond(['status' => 'error', 'message' => 'Email could not be sent: ' . preg_replace('/\s+/', ' ', $smtpError) . $hint], 502);
    }
    $statusMsg = 'Email sent successfully to ' . atlasPlural($successCount, 'recipient', 'recipients')
        . ($failCount > 0 ? ' (' . atlasPlural($failCount, 'recipient', 'recipients') . ' failed)' : '')
        . ($attach ? ' (with attachment ' . $attach['name'] . ')' : '') . '.';
    rpRespond(['status' => 'success', 'message' => $statusMsg, 'data' => ['sent' => $successCount, 'failed' => $failCount]]);
}

function rpSaveEmailConfig(PDO $pdo) {
    $cfg = rpJsonBody()['config'] ?? [];
    if (!is_array($cfg)) $cfg = [];

    $port = intval($cfg['smtp_port'] ?? 587);
    if ($port < 1 || $port > 65535) {
        rpRespond(['status' => 'error', 'message' => 'SMTP port must be between 1 and 65535.'], 422);
    }
    $from = trim((string) ($cfg['smtp_from'] ?? ''));
    if ($from !== '' && !filter_var($from, FILTER_VALIDATE_EMAIL)) {
        rpRespond(['status' => 'error', 'message' => 'Invalid "From" address.'], 422);
    }
    $publicBase = array_key_exists('public_base', $cfg)
        ? rtrim(trim((string) $cfg['public_base']), '/') : rpSetting($pdo, 'rp_public_base');
    if ($publicBase !== '' && (!filter_var($publicBase, FILTER_VALIDATE_URL)
        || !in_array(strtolower((string) parse_url($publicBase, PHP_URL_SCHEME)), ['http', 'https'], true))) {
        rpRespond(['status' => 'error', 'message' => 'Invalid public base URL (must be a full URL).'], 422);
    }

    rpSetSetting($pdo, 'rp_smtp_host', trim((string) ($cfg['smtp_host'] ?? '')));
    rpSetSetting($pdo, 'rp_smtp_port', (string) $port);
    rpSetSetting($pdo, 'rp_smtp_user', trim((string) ($cfg['smtp_user'] ?? '')));
    rpSetSetting($pdo, 'rp_smtp_from', $from);
    rpSetSetting($pdo, 'rp_use_tls', !array_key_exists('use_tls', $cfg) || $cfg['use_tls'] ? '1' : '0');
    // Basis URL publik untuk tautan unduh di email — kosong berarti ikuti host request saat ini
    rpSetSetting($pdo, 'rp_public_base', $publicBase);
    $pass = (string) ($cfg['smtp_password'] ?? '');
    $envManaged = getenv('ATLAS_SMTP_PASSWORD') !== false && getenv('ATLAS_SMTP_PASSWORD') !== '';
    if ($pass !== '' && $envManaged) {
        rpRespond(['status' => 'error', 'message' => 'The SMTP password is managed through the ATLAS_SMTP_PASSWORD environment variable and cannot be changed here.'], 422);
    }
    if ($pass !== '') {
        rpSetSetting($pdo, 'rp_smtp_password', $pass);
    }
    activityLog($pdo, 'settings', 'settings.email', 'Updated the report email configuration.', [
        'smtp_host' => trim((string) ($cfg['smtp_host'] ?? '')),
        'smtp_port' => $port,
        'smtp_from' => $from,
        'use_tls' => !array_key_exists('use_tls', $cfg) || $cfg['use_tls'],
        'password_changed' => $pass !== '',
    ], ['severity' => 'warning', 'entity' => 'pengaturan', 'entity_id' => 'email']);
    rpRespond(['status' => 'success', 'message' => 'Email configuration updated successfully.']);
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
        rpRespond(['status' => 'error', 'message' => 'File not accepted (error code ' . ($file['error'] ?? '-') . ').'], 400);
    }
    if ($file['size'] > RP_DOC_MAX_BYTES) {
        rpRespond(['status' => 'error', 'message' => 'Files can be at most 20 MB.'], 400);
    }
    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, RP_DOC_EXT, true)) {
        rpRespond(['status' => 'error', 'message' => 'Extension not allowed: ' . htmlspecialchars($ext, ENT_QUOTES)], 400);
    }
    if (!rpDocLooksValid($file['tmp_name'], $ext)) {
        rpRespond(['status' => 'error', 'message' => 'File content does not match its extension.'], 400);
    }
    return ['file' => $file, 'ext' => $ext, 'name' => rpSanitizedName($file['name'])];
}

// Simpan ke data/reports[/folder] dengan prefix waktu → nama file tersimpan
function rpStoreUpload(PDO $pdo, array $info, string $folder): string {
    $stored = (string) (int) (microtime(true) * 1000) . '_' . $info['name'];
    $dir = rpReportsDir();
    if ($folder !== '') {
        $dir .= DIRECTORY_SEPARATOR . $folder;
        if (!is_dir($dir)) mkdir($dir, 0755, true);
    }
    if (!move_uploaded_file($info['file']['tmp_name'], $dir . DIRECTORY_SEPARATOR . $stored)) {
        rpRespond(['status' => 'error', 'message' => 'Could not save the file.'], 500);
    }
    try {
        rpSetSetting($pdo, 'rp_doc_meta:' . $folder . '/' . $stored, json_encode([
            'created_by' => $_SESSION['user'], 'created_at' => gmdate('c'),
        ]));
    } catch (PDOException $e) {
        @unlink($dir . DIRECTORY_SEPARATOR . $stored);
        throw $e;
    }
    return $stored;
}

function rpUploadDoc(PDO $pdo) {
    if (($_POST['action'] ?? '') !== 'upload_doc') {
        rpRespond(['status' => 'error', 'message' => 'Unknown POST action.'], 400);
    }
    if (!rpIsAdmin()) {
        rpRespond(['status' => 'error', 'message' => 'Only admins can upload documents.'], 403);
    }
    $info = rpValidatedUpload();
    $folder = rpSanitizedFolder($_POST['folder'] ?? '');
    $stored = rpStoreUpload($pdo, $info, $folder);
    activityLog($pdo, 'report', 'report.doc_upload',
        'Uploaded document "' . $info['name'] . '" to the Document library.', [
            'name' => $stored,
            'folder' => $folder,
            'bytes' => (int) ($info['file']['size'] ?? 0),
        ], ['entity' => 'laporan', 'entity_id' => $stored]);
    rpRespond(['status' => 'success', 'message' => 'Document "' . $info['name'] . '" uploaded successfully.', 'data' => ['name' => $stored, 'folder' => $folder]]);
}

// PDF laporan yang akan dilampirkan ke email: disimpan di server + diberi token unduh
function rpSaveReportPDF(PDO $pdo) {
    if (($_POST['action'] ?? '') !== 'save_report_pdf') {
        rpRespond(['status' => 'error', 'message' => 'Unknown POST action.'], 400);
    }
    $info = rpValidatedUpload();
    if ($info['ext'] !== 'pdf') {
        rpRespond(['status' => 'error', 'message' => 'Email attachments must be PDF files.'], 400);
    }
    $folder = rpSanitizedFolder($_POST['folder'] ?? '');
    $stored = rpStoreUpload($pdo, $info, $folder);
    $displayName = rpSanitizedName($_POST['display_name'] ?? $info['name']);
    $token = rpShareCreate($pdo, $stored, $folder);
    activityLog($pdo, 'report', 'report.pdf_prepare',
        'Prepared report PDF "' . $displayName . '" as an email attachment.', [
            'name' => $stored,
            'folder' => $folder,
            'bytes' => (int) ($info['file']['size'] ?? 0),
        ], ['entity' => 'laporan', 'entity_id' => $stored]);
    rpRespond(['status' => 'success', 'message' => 'Report PDF ready to attach.', 'data' => [
        'name' => $stored,
        'folder' => $folder,
        'display_name' => $displayName,
        'download_url' => rpShareUrl($pdo, $token),
        'expires' => gmdate('c', time() + RP_SHARE_DAYS * 86400)
    ]]);
}

$pdo = getDBConnection();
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
            rpRespond(['status' => 'error', 'message' => 'Please sign in first.'], 401);
        }
        if (!rpApproved()) {
            rpRespond(['status' => 'error', 'message' => 'Your account has not been approved yet.'], 403);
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
                rpRespond(['status' => 'success', 'data' => rpDocs($pdo)]);
            case 'email_config':
                if (!rpIsAdmin()) {
                    rpRespond(['status' => 'error', 'message' => 'Only admins can view the email configuration.'], 403);
                }
                rpRespond(['status' => 'success', 'data' => [
                    'smtp_host'  => rpSetting($pdo, 'rp_smtp_host'),
                    'smtp_port'  => intval(rpSetting($pdo, 'rp_smtp_port', '587')),
                    'smtp_user'  => rpSetting($pdo, 'rp_smtp_user'),
                    'smtp_from'  => rpSetting($pdo, 'rp_smtp_from'),
                    'public_base' => rpSetting($pdo, 'rp_public_base'),
                    'use_tls'    => rpSetting($pdo, 'rp_use_tls', '1') === '1',
                    'hasPassword' => rpSmtpPassword($pdo) !== '',
                    'passwordManagedByEnv' => getenv('ATLAS_SMTP_PASSWORD') !== false && getenv('ATLAS_SMTP_PASSWORD') !== ''
                ]]);
            default:
                rpRespond(['status' => 'error', 'message' => 'Unknown "what" parameter.'], 400);
        }
    }

    if ($method === 'POST') {
        if (!isset($_SESSION['user'])) {
            rpRespond(['status' => 'error', 'message' => 'Please sign in first.'], 401);
        }
        if (!rpApproved()) {
            rpRespond(['status' => 'error', 'message' => 'Your account has not been approved yet.'], 403);
        }

        // Kirim email dan unggah PDF bisa lama; lepas lock sesi sebelum proses.
        session_write_close();

        // Multipart hanya untuk dokumen (unggah ke Library / PDF lampiran email)
        if (strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') === false) {
            if (($_POST['action'] ?? '') === 'save_report_pdf') {
                // Admin & contributor: PDF hasil report yang akan dilampirkan ke email
                if (!rpCanWrite()) {
                    rpRespond(['status' => 'error', 'message' => 'Only admins and contributors can prepare report attachments.'], 403);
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
                rpRespond(['status' => 'error', 'message' => 'Only admins can change Reports data.'], 403);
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
                    rpRespond(['status' => 'error', 'message' => 'Only admins and contributors can write report logs.'], 403);
                }
                $entry = $body['entry'] ?? [];
                if (!is_array($entry) || !in_array($entry['action'] ?? '', ['save', 'print'], true)) {
                    rpRespond(['status' => 'error', 'message' => 'Invalid log action. Email status is recorded by the server.'], 422);
                }
                rpInsertLog($pdo, $entry['action'], $entry['reportTitle'] ?? '', $entry['recipients'] ?? '', $entry['fileName'] ?? '');
                activityLog($pdo, 'report', 'report.' . $entry['action'],
                    ($entry['action'] === 'print' ? 'Printed' : 'Saved') . ' report "' . (string) ($entry['reportTitle'] ?? '') . '".',
                    ['file' => $entry['fileName'] ?? null], ['entity' => 'laporan']);
                rpRespond(['status' => 'success', 'message' => 'Report log saved.']);
            case 'delete_doc':
                if (!rpIsAdmin()) {
                    rpRespond(['status' => 'error', 'message' => 'Only admins can delete documents.'], 403);
                }
                $real = rpSafeDocPath($body['name'] ?? '', $body['folder'] ?? '');
                if (!$real || !unlink($real)) {
                    rpRespond(['status' => 'error', 'message' => 'Document not found.'], 404);
                }
                // Folder per-laporan ikut dibersihkan bila sudah kosong; rmdir gagal
                // (dan diabaikan) bila masih ada file lain atau bila ini folder dasar.
                $base = realpath(rpReportsDir());
                $dir  = dirname($real);
                $folder = $dir === $base ? '' : basename($dir);
                $pdo->prepare('DELETE FROM settings WHERE `key` = ?')->execute(['rp_doc_meta:' . $folder . '/' . basename($real)]);
                if ($base !== false && $dir !== $base) {
                    @rmdir($dir);
                }
                activityLog($pdo, 'report', 'report.doc_delete',
                    'Deleted document "' . basename($real) . '" from the Document library.',
                    ['name' => basename($real), 'folder' => $folder], [
                        'severity' => 'warning',
                        'entity' => 'laporan',
                        'entity_id' => basename($real),
                    ]);
                rpRespond(['status' => 'success', 'message' => 'Document deleted successfully.']);
            case 'save_email_config':
                if (!rpIsAdmin()) {
                    rpRespond(['status' => 'error', 'message' => 'Only admins can save the email configuration.'], 403);
                }
                rpSaveEmailConfig($pdo);
            case 'send_email':
                // Kirim email atas nama organisasi: hanya admin & contributor
                if (!rpCanWrite()) {
                    rpRespond(['status' => 'error', 'message' => 'Only admins and contributors can send report emails.'], 403);
                }
                rpSendEmail($pdo);
        }

        rpRespond(['status' => 'error', 'message' => 'Unknown POST action.'], 400);
    }

    rpRespond(['status' => 'error', 'message' => 'Request method not supported.'], 405);

} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('[reportController] ' . $e->getMessage());
    rpRespond(['status' => 'error', 'message' => 'A database error occurred.'], 500);
}
