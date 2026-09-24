<?php
// userManagement.php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
require_once __DIR__ . '/databaseConnection.php';
$pdo = getDBConnection();

// Pastikan hanya admin yang dapat mengakses file ini
if (!isset($_SESSION['user']) || ($_SESSION['role'] ?? '') !== 'admin') {
    header('Location: index.php');
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';

    try {
        switch ($action) {
            case 'add_user':
                $username = trim($_POST['username'] ?? '');
                $password = $_POST['password'] ?? '';
                $role     = $_POST['role'] ?? 'visitor';

                if ($username === '' || $password === '') {
                    throw new Exception('Username dan password wajib diisi.');
                }

                // Cek ketersediaan username
                $stmtCheck = $pdo->prepare("SELECT COUNT(*) FROM users WHERE username = ?");
                $stmtCheck->execute([$username]);
                if ($stmtCheck->fetchColumn() > 0) {
                    throw new Exception('Username sudah digunakan.');
                }

                $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
                $status = 'approved'; // Akun yang dibuat langsung oleh admin otomatis approved

                $stmtInsert = $pdo->prepare("INSERT INTO users (username, password, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, DATETIME('now'), DATETIME('now'))");
                $stmtInsert->execute([$username, $hashedPassword, $role, $status]);

                $_SESSION['admin_msg'] = "Berhasil: Akun '{$username}' berhasil ditambahkan.";
                break;

            case 'update_user':
                $id       = (int)($_POST['id'] ?? 0);
                $username = trim($_POST['username'] ?? '');
                $status   = $_POST['status'] ?? 'pending';
                $role     = $_POST['role'] ?? 'visitor';

                if ($id <= 0 || $username === '') {
                    throw new Exception('Data user tidak valid.');
                }

                // Cek apakah username bentrok dengan user lain
                $stmtCheck = $pdo->prepare("SELECT COUNT(*) FROM users WHERE username = ? AND id != ?");
                $stmtCheck->execute([$username, $id]);
                if ($stmtCheck->fetchColumn() > 0) {
                    throw new Exception('Username sudah digunakan oleh akun lain.');
                }

                $stmtUpdate = $pdo->prepare("UPDATE users SET username = ?, status = ?, role = ?, updated_at = DATETIME('now') WHERE id = ?");
                $stmtUpdate->execute([$username, $status, $role, $id]);

                $_SESSION['admin_msg'] = "Berhasil: Perubahan untuk akun '{$username}' berhasil disimpan.";
                break;

            case 'reset_password':
                $id          = (int)($_POST['id'] ?? 0);
                $newPassword = $_POST['new_password'] ?? '';

                if ($id <= 0 || $newPassword === '') {
                    throw new Exception('Password baru tidak boleh kosong.');
                }

                $hashedPassword = password_hash($newPassword, PASSWORD_DEFAULT);
                $stmtReset = $pdo->prepare("UPDATE users SET password = ?, updated_at = DATETIME('now') WHERE id = ?");
                $stmtReset->execute([$hashedPassword, $id]);

                $_SESSION['admin_msg'] = "Berhasil: Password akun berhasil direset.";
                break;

            case 'delete_user':
                $id = (int)($_POST['id'] ?? 0);

                if ($id <= 0) {
                    throw new Exception('ID user tidak valid.');
                }

                // Mencegah admin menghapus akunnya sendiri yang sedang aktif login
                if (isset($_SESSION['user_id']) && $_SESSION['user_id'] == $id) {
                    throw new Exception('Anda tidak dapat menghapus akun Anda sendiri.');
                }

                $stmtDelete = $pdo->prepare("DELETE FROM users WHERE id = ?");
                $stmtDelete->execute([$id]);

                $_SESSION['admin_msg'] = "Berhasil: Akun berhasil dihapus.";
                break;

            default:
                throw new Exception('Aksi tidak dikenali.');
        }
    } catch (Exception $e) {
        $_SESSION['admin_error'] = "Error: " . $e->getMessage();
    }

    // Kembalikan ke halaman index.php setelah proses selesai
    header('Location: index.php');
    exit;
} else {
    // Jika diakses langsung tanpa method POST
    header('Location: index.php');
    exit;
}