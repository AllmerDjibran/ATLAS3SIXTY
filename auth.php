<?php
// auth.php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
require_once __DIR__ . '/databaseConnection.php';
$pdo = getDBConnection();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    
    // Cek tipe aksi berdasarkan 'action_type'
    $action_type = $_POST['action_type'] ?? '';

    // 1. PROSES REGISTER
    if ($action_type === 'register') {
        $regUser = trim($_POST['regUser']);
        $regPass = trim($_POST['regPass']);
        $regPass2 = trim($_POST['regPass2']);

        if (!empty($regUser) && !empty($regPass) && !empty($regPass2)) {
            if ($regPass === $regPass2) {
                try {
                    $hashedPassword = password_hash($regPass, PASSWORD_DEFAULT);
                    
                    // Simpan user baru dengan status default 'pending'
                    $stmt = $pdo->prepare("INSERT INTO users (username, password, status) VALUES (:username, :password, 'pending')");
                    $stmt->execute([
                        ':username'   => $regUser,
                        ':password'   => $hashedPassword
                    ]);
                    
                    $_SESSION['reg_message'] = "<div class='alert sukses'>Pendaftaran berhasil disimpan! Menunggu persetujuan admin.</div>";
                } catch (PDOException $e) {
                    if ($e->getCode() == 23000) {
                        $_SESSION['reg_message'] = "<div class='alert error'>Username sudah terdaftar, gunakan yang lain.</div>";
                    } else {
                        $_SESSION['reg_message'] = "<div class='alert error'>Gagal menyimpan data: " . $e->getMessage() . "</div>";
                    }
                }
            } else {
                $_SESSION['reg_message'] = "<div class='alert error'>Password tidak sama</div>";
            }
        } else {
            $_SESSION['reg_message'] = "<div class='alert error'>Semua kolom wajib diisi!</div>";
        }
        
        header("Location: /");
        exit;

    // 2. PROSES LOGIN
    } else if ($action_type === 'login') {
        $inputUser = trim($_POST['inputUser']);
        $inputPass = trim($_POST['inputPass']);

        if (!empty($inputUser) && !empty($inputPass)) {
            $stmt = $pdo->prepare("SELECT * FROM users WHERE username = ?");
            $stmt->execute([$inputUser]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($user && password_verify($inputPass, $user['password'])) {
                $status = $user['status'] ?? 'pending';
                $_SESSION['user'] = $user['username'];
                $_SESSION['role'] = $user['role'];
                $_SESSION['status'] = $user['status'];
                
                // Hapus pesan error login sebelumnya jika ada
                unset($_SESSION['login_error']);
                header("Location: /"); // atau ke halaman dashboard
            } else {
                $_SESSION['login_error'] = "Username atau password salah!";
            }
        } else {
            $_SESSION['login_error'] = "Harap isi semua kolom!";
        }

        // Redirect kembali ke halaman login/index untuk menampilkan pesan error lewat session
        header("Location: /");
        exit();
    }
}

// Proses Logout
if (isset($_GET['logout'])) {
    session_destroy();
    header("Location: /");
    exit();
}

function checkUserLogin() {
    return isset($_SESSION['user']);
}
?>