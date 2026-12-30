<?php
// Permintaan reset kata sandi dari layar Masuk (lupa kata sandi).
// GET: daftar permintaan terbuka untuk Admin. POST: tandai selesai atau
// buatkan kata sandi baru lalu tandai selesai.
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/activityLog.php';

function prrRespond(array $payload, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(atlasWithErrorCode($payload), JSON_UNESCAPED_UNICODE);
    exit;
}

function prrFail(string $message, int $status = 422): void {
    prrRespond(['status' => 'error', 'message' => $message], $status);
}

if (!isset($_SESSION['user'])) {
    prrFail('Please sign in first.', 401);
}
if (($_SESSION['role'] ?? '') !== 'admin' || ($_SESSION['status'] ?? '') !== 'approved') {
    prrFail('Access denied. Only admins can manage accounts.', 403);
}
$pdo = getDBConnection();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
    session_write_close();
    $stmt = $pdo->query("SELECT r.id, r.user_id, r.username, r.requested_at, u.role, u.avatar
                         FROM password_reset_requests r
                         LEFT JOIN users u ON u.id = r.user_id
                         WHERE r.handled_at IS NULL
                         ORDER BY r.requested_at ASC");
    prrRespond(['status' => 'success', 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
}
if ($method !== 'POST') {
    prrFail('Request method not supported.', 405);
}

$action = $_POST['action'] ?? '';
$id = (int) ($_POST['id'] ?? 0);
if ($id <= 0) {
    prrFail('Invalid request ID.');
}

// Satu permintaan per akun: cari lewat id permintaan, lalu pastikan masih terbuka.
$stmt = $pdo->prepare("SELECT r.id, r.user_id, r.username, u.role, u.password AS hash
                       FROM password_reset_requests r
                       LEFT JOIN users u ON u.id = r.user_id
                       WHERE r.id = ? AND r.handled_at IS NULL");
$stmt->execute([$id]);
$request = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$request) {
    prrFail('Reset request not found (it may have been handled already).', 404);
}

try {
    if ($action === 'done') {
        $pdo->prepare('UPDATE password_reset_requests SET handled_at = UTC_TIMESTAMP(), handled_by = ? WHERE id = ?')
            ->execute([(string) $_SESSION['user'], $id]);
        activityLog($pdo, 'account', 'account.password_request_done',
            "Marked password reset request for '{$request['username']}' as done.");
        prrRespond(['status' => 'success', 'message' => 'Request marked as done.']);
    }

    if ($action === 'reset_password') {
        $newPass = (string) ($_POST['new_password'] ?? '');
        if ((int) $request['user_id'] <= 0 || !is_string($request['hash'])) {
            prrFail('Account not found.', 404);
        }
        // Akun admin lain hanya boleh dihapus atau diubah perannya oleh admin ini.
        if (($request['role'] ?? '') === 'admin' && (int) $request['user_id'] !== (int) ($_SESSION['user_id'] ?? 0)) {
            prrFail('Admin accounts can only have their role changed or be deleted.', 403);
        }
        $passwordError = pv_passwordPolicyError((string) $request['username'], $newPass);
        if ($passwordError !== null) {
            prrFail($passwordError);
        }
        $hashed = password_hash($newPass, PASSWORD_DEFAULT);
        // Token baru mencabut sesi lama pemilik akun.
        $token = bin2hex(random_bytes(16));
        // BUG-01 FIX: Bungkus dua UPDATE dalam satu transaksi agar konsisten.
        // Jika UPDATE kedua gagal, password tidak terlanjur berubah.
        $pdo->beginTransaction();
        try {
            $pdo->prepare('UPDATE users SET password = ?, session_token = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?')
                ->execute([$hashed, $token, (int) $request['user_id']]);
            $pdo->prepare('UPDATE password_reset_requests SET handled_at = UTC_TIMESTAMP(), handled_by = ? WHERE id = ?')
                ->execute([(string) $_SESSION['user'], $id]);
            $pdo->commit();
        } catch (Throwable $txErr) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $txErr;
        }
        activityLog($pdo, 'account', 'account.password_reset',
            "Reset the password of account '{$request['username']}' from a forgot-password request.", [
                'target' => (string) $request['username'],
            ], [
                'severity' => 'warning',
                'entity' => 'akun',
                'entity_id' => (string) $request['username'],
            ]);
        prrRespond([
            'status' => 'success',
            'message' => 'Account password updated successfully.',
            'username' => $request['username'],
        ]);
    }

    prrFail('Unknown action.', 405);
} catch (PDOException $e) {
    error_log('[passwordResetController] ' . $e->getMessage());
    prrFail('A database error occurred.', 500);
}
