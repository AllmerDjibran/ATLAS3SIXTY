<?php
// Pengaturan akun mandiri (semua peran): ubah nama pengguna, foto profil,
// dan kata sandi. Verifikasi kata sandi sekarang dilakukan sebelum formulir
// kata sandi baru ditampilkan; penyimpanan memverifikasi ulang.
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/activityLog.php';
require_once __DIR__ . '/../Core/uploadMaintenance.php';

function acctRespond(array $payload, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(atlasWithErrorCode($payload), JSON_UNESCAPED_UNICODE);
    exit;
}

function acctFail(string $message, int $status = 422): void {
    acctRespond(['status' => 'error', 'message' => $message], $status);
}

function acctUsernameError(string $username): ?string {
    if (mb_strlen($username) > 50 || preg_match('/[\x00-\x1F\x7F<>"\'&]/', $username)) {
        return 'Username can be at most 50 characters and cannot contain < > " \' &.';
    }
    return null;
}

if (!isset($_SESSION['user'])) {
    acctFail('Please sign in first.', 401);
}
if (($_SESSION['status'] ?? '') !== 'approved') {
    acctFail('Your account has not been approved yet.', 403);
}
$pdo = getDBConnection();
$userId = (int) ($_SESSION['user_id'] ?? 0);
if ($userId <= 0) {
    acctFail('Please sign in first.', 401);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
    session_write_close();
    $stmt = $pdo->prepare('SELECT username, role, avatar, created_at FROM users WHERE id = ?');
    $stmt->execute([$userId]);
    $data = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$data) {
        acctFail('Account not found.', 404);
    }
    acctRespond(['status' => 'success', 'data' => $data]);
}
if ($method !== 'POST') {
    acctFail('Request method not supported.', 405);
}

$action = $_POST['action'] ?? '';
$sessionName = (string) ($_SESSION['user'] ?? '');

try {
    switch ($action) {
        case 'verify_password': {
            $current = (string) ($_POST['current_password'] ?? '');
            if ($current === '') {
                acctFail('Current password is required.');
            }
            $stmt = $pdo->prepare('SELECT password FROM users WHERE id = ?');
            $stmt->execute([$userId]);
            $hash = $stmt->fetchColumn();
            if (!is_string($hash) || !password_verify($current, $hash)) {
                acctFail('Current password is incorrect.');
            }
            acctRespond(['status' => 'success', 'message' => 'Password matches.']);
        }

        case 'change_password': {
            $current = (string) ($_POST['current_password'] ?? '');
            $newPass = (string) ($_POST['new_password'] ?? '');
            $confirm = (string) ($_POST['confirm_password'] ?? '');

            $stmt = $pdo->prepare('SELECT username, password FROM users WHERE id = ?');
            $stmt->execute([$userId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row || !password_verify($current, (string) $row['password'])) {
                acctFail('Current password is incorrect.');
            }
            if ($newPass !== $confirm) {
                acctFail('New password and confirmation do not match.');
            }
            $passwordError = pv_passwordPolicyError((string) $row['username'], $newPass);
            if ($passwordError !== null) {
                acctFail($passwordError);
            }
            $hashed = password_hash($newPass, PASSWORD_DEFAULT);
            // Sesi yang sedang dipakai dipertahankan (token tidak diubah).
            // Ganti password dan log auditnya disimpan atomik.
            $pdo->beginTransaction();
            try {
                $pdo->prepare('UPDATE users SET password = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?')
                    ->execute([$hashed, $userId]);
                activityLog($pdo, 'account', 'account.password_change', 'Changed own account password.', [], [
                    'severity' => 'warning',
                    'entity' => 'akun',
                    'entity_id' => (string) $row['username'],
                ]);
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }
            acctRespond(['status' => 'success', 'message' => 'Password updated successfully.']);
        }

        case 'update_username': {
            $newName = trim((string) ($_POST['username'] ?? ''));
            if ($newName === '') {
                acctFail('Username is required.');
            }
            $nameError = acctUsernameError($newName);
            if ($nameError !== null) {
                acctFail($nameError);
            }
            $stmt = $pdo->prepare('SELECT COUNT(*) FROM users WHERE username COLLATE utf8mb4_unicode_ci = ? AND id != ?');
            $stmt->execute([$newName, $userId]);
            if ((int) $stmt->fetchColumn() > 0) {
                acctFail('Username is already used by another account.', 409);
            }
            $oldName = $sessionName;
            // Ganti username, pindah presence, dan log audit disimpan atomik:
            // gagal di tengah tidak meninggalkan nama baru dengan presence lama.
            $pdo->beginTransaction();
            try {
                $pdo->prepare('UPDATE users SET username = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?')
                    ->execute([$newName, $userId]);
                if ($oldName !== '' && $oldName !== $newName) {
                    // Kehadiran dikunci per nama akun; pindahkan agar statistik aktif tetap benar.
                    $pdo->prepare('DELETE FROM user_presence WHERE username = ?')->execute([$oldName]);
                    $pdo->prepare('INSERT INTO user_presence (username, last_seen) VALUES (?, UTC_TIMESTAMP())
                                   ON DUPLICATE KEY UPDATE last_seen = UTC_TIMESTAMP()')->execute([$newName]);
                }
                activityLog($pdo, 'account', 'account.update', "Changed username '$oldName' to '$newName'.", [
                    'before' => $oldName,
                    'after' => $newName,
                ], [
                    'entity' => 'akun',
                    'entity_id' => $newName,
                ]);
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }
            $_SESSION['user'] = $newName;
            acctRespond(['status' => 'success', 'message' => 'Username updated successfully.', 'username' => $newName]);
        }

        case 'upload_avatar': {
            $file = $_FILES['avatar'] ?? null;
            if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
                acctFail('No profile photo was uploaded.');
            }
            if ((int) $file['size'] > 2 * 1024 * 1024) {
                acctFail('Profile photos can be at most 2 MB.');
            }
            $ext = strtolower(pathinfo((string) $file['name'], PATHINFO_EXTENSION));
            if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true)) {
                acctFail('Profile photos must be JPG, PNG, or WEBP.');
            }
            $allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
            $info = @getimagesize($file['tmp_name']);
            $mimeByImage = $info['mime'] ?? '';
            if (!in_array($mimeByImage, $allowedTypes, true) || !uploadVerifyMime($file['tmp_name'], $allowedTypes)) {
                acctFail('Profile photo content does not match its format.');
            }
            if (uploadQuotaExceeded((int) $file['size'])) {
                acctFail('Upload storage is full. Delete old media or contact the administrator.', 413);
            }

            // Lepas kunci sesi selama menulis file; data sesi yang dibutuhkan sudah dibaca.
            session_write_close();
            $dir = ATLAS_ROOT . '/uploads/avatars/';
            if (!is_dir($dir) && !mkdir($dir, 0755, true)) {
                acctFail('Could not create the profile photo folder.', 500);
            }
            $name = 'av_' . $userId . '_' . bin2hex(random_bytes(8)) . '.' . ($ext === 'jpeg' ? 'jpg' : $ext);
            if (!move_uploaded_file($file['tmp_name'], $dir . $name)) {
                acctFail('Could not save the profile photo.', 500);
            }
            $relativePath = 'uploads/avatars/' . $name;

            $stmt = $pdo->prepare('SELECT avatar FROM users WHERE id = ?');
            $stmt->execute([$userId]);
            $oldAvatar = (string) ($stmt->fetchColumn() ?: '');
            $pdo->prepare('UPDATE users SET avatar = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?')
                ->execute([$relativePath, $userId]);
            if (preg_match('#^uploads/avatars/[A-Za-z0-9._-]+$#', $oldAvatar) && is_file(ATLAS_ROOT . '/' . $oldAvatar)) {
                @unlink(ATLAS_ROOT . '/' . $oldAvatar);
            }
            uploadLogEvent($pdo, 'upload', $relativePath, (int) $file['size']);
            activityLog($pdo, 'account', 'account.avatar', 'Updated profile photo.');
            acctRespond(['status' => 'success', 'message' => 'Profile photo updated successfully.', 'path' => $relativePath]);
        }

        case 'remove_avatar': {
            $stmt = $pdo->prepare('SELECT avatar FROM users WHERE id = ?');
            $stmt->execute([$userId]);
            $oldAvatar = (string) ($stmt->fetchColumn() ?: '');
            $pdo->prepare('UPDATE users SET avatar = NULL, updated_at = UTC_TIMESTAMP() WHERE id = ?')
                ->execute([$userId]);
            if (preg_match('#^uploads/avatars/[A-Za-z0-9._-]+$#', $oldAvatar) && is_file(ATLAS_ROOT . '/' . $oldAvatar)) {
                @unlink(ATLAS_ROOT . '/' . $oldAvatar);
            }
            activityLog($pdo, 'account', 'account.avatar', 'Removed profile photo.');
            acctRespond(['status' => 'success', 'message' => 'Profile photo removed.']);
        }

        default:
            acctFail('Unknown action.', 405);
    }
} catch (PDOException $e) {
    error_log('[accountController] ' . $e->getMessage());
    acctFail('A database error occurred.', 500);
}
