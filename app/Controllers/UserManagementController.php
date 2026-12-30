<?php
// userManagement.php
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/activityLog.php';
$pdo = getDBConnection();

const UM_ROLES = ['admin', 'contributor', 'visitor'];
const UM_STATUSES = ['pending', 'approved', 'rejected'];

// Username mengikuti aturan pendaftaran: maksimal 50 karakter, tanpa karakter kontrol
// atau karakter yang bermasalah di HTML (& < > " ').
function umUsernameError(string $username): ?string {
    if (mb_strlen($username) > 50 || preg_match('/[\x00-\x1F\x7F<>"\'&]/', $username)) {
        return 'Username can be at most 50 characters and cannot contain < > " \' &.';
    }
    return null;
}

// Cegah akun admin aktif terakhir diturunkan/dihapus (aplikasi tanpa admin).
function umAssertAdminRemains(PDO $pdo, int $targetId): void {
    $stmt = $pdo->prepare('SELECT role, status FROM users WHERE id = ?');
    $stmt->execute([$targetId]);
    $target = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$target || $target['role'] !== 'admin' || $target['status'] !== 'approved') {
        return;
    }
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM users WHERE role = 'admin' AND status = 'approved' AND id != ?");
    $stmt->execute([$targetId]);
    if ((int) $stmt->fetchColumn() === 0) {
        throw new Exception('Cannot demote or delete the last active admin.', 409);
    }
}

// Pastikan hanya admin yang sudah approved yang dapat mengakses file ini
if (!isset($_SESSION['user'])) {
    jsonError('Please sign in first.', 401);
}
if (($_SESSION['role'] ?? '') !== 'admin' || ($_SESSION['status'] ?? '') !== 'approved') {
    jsonError('Access denied. Only admins can manage accounts.', 403);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    header('Content-Type: application/json');

    try {
        switch ($action) {
            case 'add_user':
                $username = trim($_POST['username'] ?? '');
                $password = $_POST['password'] ?? '';
                $role     = $_POST['role'] ?? 'visitor';

                if ($username === '' || $password === '') {
                    throw new Exception('Username and password are required.', 422);
                }
                $usernameError = umUsernameError($username);
                if ($usernameError !== null) {
                    throw new Exception($usernameError, 422);
                }
                if (!in_array($role, UM_ROLES, true)) {
                    throw new Exception('Invalid role.', 422);
                }
                $passwordError = pv_passwordPolicyError($username, $password);
                if ($passwordError !== null) {
                    throw new Exception($passwordError, 422);
                }

                $stmtCheck = $pdo->prepare("SELECT COUNT(*) FROM users WHERE username COLLATE utf8mb4_unicode_ci = ?");
                $stmtCheck->execute([$username]);
                if ($stmtCheck->fetchColumn() > 0) {
                    throw new Exception('Username is already taken.', 409);
                }

                $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
                $status = 'approved';

                // Akun dan log auditnya disimpan atomik.
                $pdo->beginTransaction();
                try {
                    $stmtInsert = $pdo->prepare("INSERT INTO users (username, password, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())");
                    $stmtInsert->execute([$username, $hashedPassword, $role, $status]);

                    activityLog($pdo, 'account', 'account.add',
                        "Added account '$username' with role $role.",
                        ['role' => $role, 'status' => $status], [
                            'entity' => 'akun',
                            'entity_id' => $username,
                        ]);

                    $pdo->commit();
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    throw $e;
                }

                // BUG-02 FIX: Gunakan atlasWithErrorCode agar response konsisten
                header('Content-Type: application/json; charset=utf-8');
                echo json_encode(atlasWithErrorCode(['status' => 'success', 'message' => "User '{$username}' added successfully."]));
                exit;

            case 'update_user':
                $id       = (int)($_POST['id'] ?? 0);
                $username = trim($_POST['username'] ?? '');
                $status   = $_POST['status'] ?? 'pending';
                $role     = $_POST['role'] ?? 'visitor';

                if ($id <= 0 || $username === '') {
                    throw new Exception('Invalid data.', 422);
                }
                $usernameError = umUsernameError($username);
                if ($usernameError !== null) {
                    throw new Exception($usernameError, 422);
                }
                if (!in_array($role, UM_ROLES, true) || !in_array($status, UM_STATUSES, true)) {
                    throw new Exception('Invalid role or status.', 422);
                }

                // Menurunkan role/status admin harus menyisakan admin aktif lain.
                if ($role !== 'admin' || $status !== 'approved') {
                    umAssertAdminRemains($pdo, $id);
                }

                // Cegah admin mengunci dirinya sendiri dengan menurunkan role/status.
                if ($id === (int) ($_SESSION['user_id'] ?? 0)) {
                    $stmtSelf = $pdo->prepare('SELECT role, status FROM users WHERE id = ?');
                    $stmtSelf->execute([$id]);
                    $self = $stmtSelf->fetch(PDO::FETCH_ASSOC);
                    if ($self && ($self['role'] !== $role || $self['status'] !== $status)) {
                        throw new Exception('You cannot change the role or status of your own account.', 409);
                    }
                }

                // Cek apakah username sudah dipakai user lain
                $stmtCheck = $pdo->prepare("SELECT COUNT(*) FROM users WHERE username COLLATE utf8mb4_unicode_ci = ? AND id != ?");
                $stmtCheck->execute([$username, $id]);
                if ($stmtCheck->fetchColumn() > 0) {
                    throw new Exception('Username is already used by another account.', 409);
                }

                $stmtBefore = $pdo->prepare('SELECT username, role, status FROM users WHERE id = ?');
                $stmtBefore->execute([$id]);
                $before = $stmtBefore->fetch(PDO::FETCH_ASSOC) ?: null;

                // Akun admin lain tidak boleh diubah datanya; hanya perannya atau hapus akun.
                if ($before && $before['role'] === 'admin' && $id !== (int) ($_SESSION['user_id'] ?? 0)
                    && ($username !== $before['username'] || $status !== $before['status'])) {
                    throw new Exception('Admin accounts can only have their role changed or be deleted.', 403);
                }

                // Perubahan akun dan log auditnya disimpan atomik.
                $pdo->beginTransaction();
                try {
                    $stmtUpdate = $pdo->prepare("UPDATE users SET username = ?, status = ?, role = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?");
                    $stmtUpdate->execute([$username, $status, $role, $id]);
                    if ($stmtUpdate->rowCount() === 0) {
                        throw new Exception('Account not found.', 404);
                    }

                    $changedRole = $before && ($before['role'] !== $role || $before['status'] !== $status);
                    activityLog($pdo, 'account', 'account.update',
                        "Updated account '$username' (role $role, status $status).",
                        [
                            'before' => $before ? ['username' => $before['username'], 'role' => $before['role'], 'status' => $before['status']] : null,
                            'after' => ['username' => $username, 'role' => $role, 'status' => $status],
                        ], [
                            'severity' => $changedRole ? 'warning' : 'info',
                            'entity' => 'akun',
                            'entity_id' => $username,
                        ]);

                    $pdo->commit();
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    throw $e;
                }

                echo json_encode(atlasWithErrorCode(['status' => 'success', 'message' => "User updated successfully."]));
                exit;

            case 'reset_password':
                $id       = (int)($_POST['id'] ?? 0);
                $newPass  = $_POST['new_password'] ?? '';

                if ($id <= 0 || trim($newPass) === '') {
                    throw new Exception('Invalid ID or new password.', 422);
                }
                $stmtName = $pdo->prepare("SELECT username, role FROM users WHERE id = ?");
                $stmtName->execute([$id]);
                $target = $stmtName->fetch(PDO::FETCH_ASSOC);
                if (!$target) {
                    throw new Exception('Account not found.', 404);
                }
                $targetUsername = $target['username'];

                // Kata sandi akun admin lain bukan data yang boleh diubah admin lain.
                if ($target['role'] === 'admin' && $id !== (int) ($_SESSION['user_id'] ?? 0)) {
                    throw new Exception('Admin accounts can only have their role changed or be deleted.', 403);
                }
                $passwordError = pv_passwordPolicyError((string) $targetUsername, $newPass);
                if ($passwordError !== null) {
                    throw new Exception($passwordError, 422);
                }

                $hashedPassword = password_hash($newPass, PASSWORD_DEFAULT);
                // Reset password user lain mencabut sesinya (token berubah).
                // Reset password sendiri mempertahankan sesi yang sedang dipakai.
                $newToken = bin2hex(random_bytes(16));
                if ($id === (int) ($_SESSION['user_id'] ?? 0) && !empty($_SESSION['token'])) {
                    $newToken = (string) $_SESSION['token'];
                }
                // Reset password dan log auditnya disimpan atomik.
                $pdo->beginTransaction();
                try {
                    $stmtReset = $pdo->prepare("UPDATE users SET password = ?, session_token = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?");
                    $stmtReset->execute([$hashedPassword, $newToken, $id]);

                    activityLog($pdo, 'account', 'account.password_reset',
                        "Reset the password of account '$targetUsername'.", [
                            'target' => (string) $targetUsername,
                        ], [
                            'severity' => 'warning',
                            'entity' => 'akun',
                            'entity_id' => (string) $targetUsername,
                        ]);

                    $pdo->commit();
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    throw $e;
                }

                // BUG-02 FIX: Gunakan atlasWithErrorCode agar response konsisten
                header('Content-Type: application/json; charset=utf-8');
                echo json_encode(atlasWithErrorCode(['status' => 'success', 'message' => "User password updated successfully."]));
                exit;

            case 'delete_user':
                $id = (int)($_POST['id'] ?? 0);

                if ($id <= 0) {
                    throw new Exception('Invalid user ID.', 422);
                }

                // Jangan biarkan admin menghapus akunnya sendiri yang sedang aktif
                if ($id == ($_SESSION['user_id'] ?? 0)) {
                    throw new Exception('You cannot delete your own account.', 409);
                }

                $stmtUser = $pdo->prepare("SELECT username FROM users WHERE id = ?");
                $stmtUser->execute([$id]);
                $username = $stmtUser->fetchColumn();
                if ($username === false) {
                    throw new Exception('Account not found.', 404);
                }

                umAssertAdminRemains($pdo, $id);

                // Hapus akun, presence, dan log audit dalam satu transaksi agar
                // tidak ada presence yatim atau akun tanpa log bila gagal di tengah.
                $pdo->beginTransaction();
                try {
                    $stmtDelete = $pdo->prepare("DELETE FROM users WHERE id = ?");
                    $stmtDelete->execute([$id]);
                    // Baris presence tanpa akun tidak boleh dihitung "aktif" di dashboard.
                    $pdo->prepare("DELETE FROM user_presence WHERE username = ?")->execute([(string) $username]);

                    activityLog($pdo, 'account', 'account.delete',
                        "Deleted account '$username'.", [
                            'target' => (string) $username,
                        ], [
                            'severity' => 'warning',
                            'entity' => 'akun',
                            'entity_id' => (string) $username,
                        ]);

                    $pdo->commit();
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    throw $e;
                }

                echo json_encode(atlasWithErrorCode(['status' => 'success', 'message' => "User deleted successfully."]));
                exit;

            default:
                throw new Exception('Unknown action.', 405);
        }
    } catch (PDOException $e) {
        error_log('[userManagement] ' . $e->getMessage());
        jsonError('A database error occurred.', 500);
    } catch (Exception $e) {
        // Exception biasa = pesan validasi yang memang ditujukan ke user
        $code = (int) $e->getCode();
        jsonError($e->getMessage(), ($code >= 400 && $code <= 599) ? $code : 422);
    }
} else {
    header('Location: index.php');
    exit;
}