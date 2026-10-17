<?php
// userManagement.php
require_once __DIR__ . '/sessionBootstrap.php';
$pdo = getDBConnection();

const UM_ROLES = ['admin', 'contributor', 'visitor'];
const UM_STATUSES = ['pending', 'approved', 'rejected'];

// Pastikan hanya admin yang sudah approved yang dapat mengakses file ini
if (!isset($_SESSION['user']) || ($_SESSION['role'] ?? '') !== 'admin' || ($_SESSION['status'] ?? '') !== 'approved') {
    http_response_code(403);
    header('Content-Type: application/json');
    echo json_encode(['status' => 'error', 'message' => 'Akses ditolak. Silakan login terlebih dahulu.']);
    exit;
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
                    throw new Exception('Username dan password wajib diisi.');
                }
                if (!in_array($role, UM_ROLES, true)) {
                    throw new Exception('Role tidak valid.');
                }
                $passwordError = pv_passwordPolicyError($username, $password);
                if ($passwordError !== null) {
                    throw new Exception($passwordError);
                }

                $stmtCheck = $pdo->prepare("SELECT COUNT(*) FROM users WHERE username = ? COLLATE NOCASE");
                $stmtCheck->execute([$username]);
                if ($stmtCheck->fetchColumn() > 0) {
                    throw new Exception('Username sudah digunakan.');
                }

                $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
                $status = 'approved';

                $stmtInsert = $pdo->prepare("INSERT INTO users (username, password, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, DATETIME('now'), DATETIME('now'))");
                $stmtInsert->execute([$username, $hashedPassword, $role, $status]);

                echo json_encode(['status' => 'success', 'message' => "Akun '{$username}' berhasil ditambahkan."]);
                exit;

            case 'update_user':
                $id       = (int)($_POST['id'] ?? 0);
                $username = trim($_POST['username'] ?? '');
                $status   = $_POST['status'] ?? 'pending';
                $role     = $_POST['role'] ?? 'visitor';

                if ($id <= 0 || $username === '') {
                    throw new Exception('Data tidak valid.');
                }
                if (!in_array($role, UM_ROLES, true) || !in_array($status, UM_STATUSES, true)) {
                    throw new Exception('Role atau status tidak valid.');
                }

                // Cek apakah username sudah dipakai user lain
                $stmtCheck = $pdo->prepare("SELECT COUNT(*) FROM users WHERE username = ? COLLATE NOCASE AND id != ?");
                $stmtCheck->execute([$username, $id]);
                if ($stmtCheck->fetchColumn() > 0) {
                    throw new Exception('Username sudah digunakan oleh akun lain.');
                }

                $stmtUpdate = $pdo->prepare("UPDATE users SET username = ?, status = ?, role = ?, updated_at = DATETIME('now') WHERE id = ?");
                $stmtUpdate->execute([$username, $status, $role, $id]);

                echo json_encode(['status' => 'success', 'message' => "Akun berhasil diperbarui."]);
                exit;

            case 'reset_password':
                $id       = (int)($_POST['id'] ?? 0);
                $newPass  = $_POST['new_password'] ?? '';

                if ($id <= 0 || trim($newPass) === '') {
                    throw new Exception('ID atau password baru tidak valid.');
                }
                $stmtName = $pdo->prepare("SELECT username FROM users WHERE id = ?");
                $stmtName->execute([$id]);
                $targetUsername = $stmtName->fetchColumn();
                if ($targetUsername === false) {
                    throw new Exception('Akun tidak ditemukan.');
                }
                $passwordError = pv_passwordPolicyError((string) $targetUsername, $newPass);
                if ($passwordError !== null) {
                    throw new Exception($passwordError);
                }

                $hashedPassword = password_hash($newPass, PASSWORD_DEFAULT);
                $stmtReset = $pdo->prepare("UPDATE users SET password = ?, updated_at = DATETIME('now') WHERE id = ?");
                $stmtReset->execute([$hashedPassword, $id]);

                echo json_encode(['status' => 'success', 'message' => "Password akun berhasil diperbarui."]);
                exit;

            case 'delete_user':
                $id = (int)($_POST['id'] ?? 0);

                if ($id <= 0) {
                    throw new Exception('ID user tidak valid.');
                }

                // Jangan biarkan admin menghapus akunnya sendiri yang sedang aktif
                if ($id == ($_SESSION['user_id'] ?? 0)) {
                    throw new Exception('Anda tidak dapat menghapus akun Anda sendiri.');
                }

                $stmtDelete = $pdo->prepare("DELETE FROM users WHERE id = ?");
                $stmtDelete->execute([$id]);

                echo json_encode(['status' => 'success', 'message' => "Akun berhasil dihapus."]);
                exit;

            default:
                throw new Exception('Aksi tidak dikenali.');
        }
    } catch (PDOException $e) {
        error_log('[userManagement] ' . $e->getMessage());
        echo json_encode(['status' => 'error', 'message' => 'Terjadi kesalahan pada database.']);
        exit;
    } catch (Exception $e) {
        // Exception biasa = pesan validasi yang memang ditujukan ke user
        echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
        exit;
    }
} else {
    header('Location: index.php');
    exit;
}