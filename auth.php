<?php
// auth.php
// Kegagalan CSRF ditangani sendiri di bawah: form login/register perlu redirect, bukan JSON
define('PV_CSRF_MANUAL', true);
require_once __DIR__ . '/sessionBootstrap.php';
$pdo = getDBConnection();

// ---------- Pembatasan percobaan login (anti brute-force) ----------
const PV_LOGIN_WINDOW_SECONDS = 900;   // jendela 15 menit
const PV_LOGIN_MAX_PER_USER_IP = 5;    // gagal per username + IP
const PV_LOGIN_MAX_PER_IP = 20;        // gagal per IP (semua username)

function pv_clientIp(): string {
    return $_SERVER['REMOTE_ADDR'] ?? '';
}

function pv_loginLocked(PDO $pdo, string $username): bool {
    $since = time() - PV_LOGIN_WINDOW_SECONDS;
    $pdo->prepare('DELETE FROM login_attempts WHERE attempted_at < ?')->execute([$since]);
    $stmt = $pdo->prepare('SELECT
            SUM(CASE WHEN username = :u COLLATE NOCASE THEN 1 ELSE 0 END),
            COUNT(*)
        FROM login_attempts WHERE ip = :ip AND attempted_at >= :since');
    $stmt->execute([':u' => $username, ':ip' => pv_clientIp(), ':since' => $since]);
    [$perUser, $perIp] = $stmt->fetch(PDO::FETCH_NUM);
    return (int) $perUser >= PV_LOGIN_MAX_PER_USER_IP || (int) $perIp >= PV_LOGIN_MAX_PER_IP;
}

function pv_recordLoginFailure(PDO $pdo, string $username): void {
    $pdo->prepare('INSERT INTO login_attempts (username, ip, attempted_at) VALUES (?, ?, ?)')
        ->execute([$username, pv_clientIp(), time()]);
}

function pv_clearLoginFailures(PDO $pdo, string $username): void {
    $pdo->prepare('DELETE FROM login_attempts WHERE username = ? COLLATE NOCASE AND ip = ?')
        ->execute([$username, pv_clientIp()]);
}

// ---------- Sesi: idle timeout & guard login bersamaan ----------

function pv_idleMinutes(PDO $pdo): int {
    try {
        $stmt = $pdo->prepare("SELECT value FROM settings WHERE key = 'idle_minutes'");
        $stmt->execute();
        $v = (int) $stmt->fetchColumn();
        return $v > 0 ? $v : 15;
    } catch (Exception $e) {
        return 15;
    }
}

function pv_jsonOut(array $payload): void {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload);
    exit;
}

// ---------- Kehadiran user (untuk statistik "active users" di dashboard) ----------
// Baris di-refresh setiap ada aktivitas; dianggap aktif bila last_seen masih
// dalam jendela idle timeout. Kegagalan tabel ini tidak boleh mengganggu auth.

function pv_touchPresence(PDO $pdo): void {
    if (!isset($_SESSION['user'])) return;
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS user_presence (username TEXT PRIMARY KEY, last_seen TEXT NOT NULL)");
        // last_seen disimpan UTC (sama seperti tabel lain); 'now' = UTC di SQLite
        $stmt = $pdo->prepare("INSERT INTO user_presence (username, last_seen)
                               VALUES (:u, datetime('now'))
                               ON CONFLICT(username) DO UPDATE SET last_seen = datetime('now')");
        $stmt->execute([':u' => $_SESSION['user']]);
    } catch (Exception $e) {
        // presence bersifat best-effort, abaikan error
    }
}

function pv_clearPresence(PDO $pdo): void {
    if (!isset($_SESSION['user'])) return;
    try {
        $stmt = $pdo->prepare("DELETE FROM user_presence WHERE username = ?");
        $stmt->execute([$_SESSION['user']]);
    } catch (Exception $e) {
        // sama, best-effort
    }
}

/** Path cookie mengikuti folder aplikasi, agar cocok saat di-host di subfolder */
function pv_cookiePath(): string {
    $dir = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/'));
    return rtrim($dir, '/') ?: '/';
}

/**
 * Alasan sesi berakhir dikirim lewat cookie sekali-pakai, bukan parameter URL,
 * supaya alamat halaman selalu bersih (index.php tanpa ?...).
 */
function pv_flashLogoutReason(string $reason): void {
    $value = in_array($reason, ['idle', 'concurrent'], true) ? $reason : '';
    setcookie('pv_logout_reason', $value, [
        'expires'  => $value === '' ? time() - 3600 : time() + 30,
        'path'     => pv_cookiePath(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/** Matikan sesi saat ini dan beri tahu alasannya ke halaman login */
function pv_endSession(string $reason): void {
    pv_flashLogoutReason($reason);
    pv_clearPresence(getDBConnection());
    // Untuk 'concurrent', token di DB milik sesi yang baru — jangan dihapus
    if (isset($_SESSION['user']) && $reason !== 'concurrent') {
        $stmt = getDBConnection()->prepare("UPDATE users SET session_token = NULL WHERE username = ?");
        $stmt->execute([$_SESSION['user']]);
    }
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
}

/**
 * Cek status sesi. Return:
 *  ['valid'=>true, 'remainingSeconds'=>int] | ['valid'=>false,'reason'=>'nouser'|'idle'|'concurrent']
 */
function pv_sessionState(PDO $pdo): array {
    if (!isset($_SESSION['user'])) {
        return ['valid' => false, 'reason' => 'nouser'];
    }

    $idleSeconds = pv_idleMinutes($pdo) * 60;
    $last = (int) ($_SESSION['last_activity'] ?? 0);
    $remaining = $last > 0 ? ($idleSeconds - (time() - $last)) : $idleSeconds;

    if ($last > 0 && time() - $last > $idleSeconds) {
        return ['valid' => false, 'reason' => 'idle'];
    }

    // Token sesi harus masih sama dengan token di DB → login di perangkat lain menendang sesi ini
    if (!empty($_SESSION['token'])) {
        $stmt = $pdo->prepare("SELECT session_token FROM users WHERE username = ?");
        $stmt->execute([$_SESSION['user']]);
        $dbToken = $stmt->fetchColumn();
        if ($dbToken === false) {
            // Akun sudah dihapus
            return ['valid' => false, 'reason' => 'nouser'];
        }
        if ($dbToken !== null && $dbToken !== $_SESSION['token']) {
            return ['valid' => false, 'reason' => 'concurrent'];
        }
    }

    return ['valid' => true, 'remainingSeconds' => max(0, $remaining)];
}

// Endpoint JSON: pengecekan berkala dari JS (session-idle.js)
if (isset($_GET['action']) && $_GET['action'] === 'session_check') {
    $state = pv_sessionState($pdo);
    if (!$state['valid'] && isset($_SESSION['user'])) {
        pv_endSession($state['reason'] ?? 'idle');
    }
    pv_jsonOut($state + ['idleMinutes' => pv_idleMinutes($pdo)]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    
    // Cek tipe aksi berdasarkan 'action_type'
    $action_type = $_POST['action_type'] ?? '';

    // Token CSRF wajib untuk semua aksi POST
    if (!pv_csrfValid($_POST['csrf'] ?? null)) {
        if ($action_type === 'login') {
            $_SESSION['login_error'] = 'Sesi formulir kedaluwarsa, silakan coba lagi.';
            header('Location: index.php');
            exit;
        }
        if ($action_type === 'register') {
            $_SESSION['reg_message'] = "<div class='alert error'>Sesi formulir kedaluwarsa, silakan coba lagi.</div>";
            header('Location: index.php');
            exit;
        }
        pv_csrfReject();
    }

    // Aktivitas user dari JS: perpanjang last_activity
    if ($action_type === 'session_activity') {
        if (isset($_SESSION['user'])) {
            $_SESSION['last_activity'] = time();
            pv_touchPresence($pdo);
            pv_jsonOut(['ok' => true]);
        }
        pv_jsonOut(['ok' => false, 'reason' => 'nouser']);
    }

    // Admin: atur menit idle timeout
    if ($action_type === 'set_idle_minutes') {
        if (($_SESSION['role'] ?? '') !== 'admin' || ($_SESSION['status'] ?? '') !== 'approved') {
            http_response_code(403);
            pv_jsonOut(['status' => 'error', 'message' => 'Hanya admin yang dapat mengubah pengaturan ini.']);
        }
        $val = (int) ($_POST['idle_minutes'] ?? 0);
        if ($val < 1 || $val > 720) {
            http_response_code(422);
            pv_jsonOut(['status' => 'error', 'message' => 'Masukkan jumlah menit antara 1 - 720.']);
        }
        $stmt = $pdo->prepare("INSERT INTO settings (key, value) VALUES ('idle_minutes', :v)
                               ON CONFLICT(key) DO UPDATE SET value = :v");
        $stmt->execute([':v' => (string) $val]);
        pv_jsonOut(['status' => 'success', 'message' => "Pengaturan idle berhasil diperbarui ({$val} menit).", 'idleMinutes' => $val]);
    }

    // 1. PROSES REGISTER
    if ($action_type === 'register') {
        $regUser = trim($_POST['regUser'] ?? '');
        $regPass = trim($_POST['regPass'] ?? '');
        $regPass2 = trim($_POST['regPass2'] ?? '');

        if (!empty($regUser) && !empty($regPass) && !empty($regPass2)) {
            $passwordError = pv_passwordPolicyError($regUser, $regPass);
            $stmtCheck = $pdo->prepare("SELECT COUNT(*) FROM users WHERE username = ? COLLATE NOCASE");
            $stmtCheck->execute([$regUser]);

            if (mb_strlen($regUser) > 50 || preg_match('/[\x00-\x1F\x7F<>"\'&]/', $regUser)) {
                $_SESSION['reg_message'] = "<div class='alert error'>Username maksimal 50 karakter dan tidak boleh mengandung karakter &lt; &gt; &quot; &#039; &amp;.</div>";
            } elseif ($stmtCheck->fetchColumn() > 0) {
                $_SESSION['reg_message'] = "<div class='alert error'>Username sudah terdaftar, gunakan yang lain.</div>";
            } elseif ($passwordError !== null) {
                $_SESSION['reg_message'] = "<div class='alert error'>" . htmlspecialchars($passwordError, ENT_QUOTES) . "</div>";
            } elseif ($regPass === $regPass2) {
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
                        error_log('[auth register] ' . $e->getMessage());
                        $_SESSION['reg_message'] = "<div class='alert error'>Gagal menyimpan data. Silakan coba lagi.</div>";
                    }
                }
            } else {
                $_SESSION['reg_message'] = "<div class='alert error'>Password tidak sama</div>";
            }
        } else {
            $_SESSION['reg_message'] = "<div class='alert error'>Semua kolom wajib diisi!</div>";
        }
        
        header("Location: index.php");
        exit;

    // 2. PROSES LOGIN
    } else if ($action_type === 'login') {
        $inputUser = trim($_POST['inputUser'] ?? '');
        $inputPass = trim($_POST['inputPass'] ?? '');

        if (!empty($inputUser) && !empty($inputPass) && pv_loginLocked($pdo, $inputUser)) {
            $_SESSION['login_error'] = "Terlalu banyak percobaan login gagal. Coba lagi dalam 15 menit.";
        } elseif (!empty($inputUser) && !empty($inputPass)) {
            $stmt = $pdo->prepare("SELECT * FROM users WHERE username = ? ORDER BY id LIMIT 1");
            $stmt->execute([$inputUser]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($user && password_verify($inputPass, $user['password'])) {
                pv_clearLoginFailures($pdo, $inputUser);

                // Token baru menendang sesi lama (satu sesi aktif per user, lintas browser)
                $token = bin2hex(random_bytes(16));
                $stmt = $pdo->prepare("UPDATE users SET session_token = :token WHERE id = :id");
                $stmt->execute([':token' => $token, ':id' => $user['id']]);

                session_regenerate_id(true);
                // Token CSRF baru untuk sesi yang baru login
                unset($_SESSION['csrf']);
                pv_csrfToken();
                $_SESSION['user_id'] = (int) $user['id'];
                $_SESSION['user'] = $user['username'];
                $_SESSION['role'] = $user['role'];
                $_SESSION['status'] = $user['status'];
                $_SESSION['token'] = $token;
                $_SESSION['last_activity'] = time();
                
                // Hapus pesan error login sebelumnya jika ada
                unset($_SESSION['login_error']);
                header("Location: index.php");
                exit;
            } else {
                pv_recordLoginFailure($pdo, $inputUser);
                $_SESSION['login_error'] = "Username atau password salah!";
            }
        } else {
            $_SESSION['login_error'] = "Harap isi semua kolom!";
        }

        // Redirect kembali ke halaman login/index untuk menampilkan pesan error lewat session
        header("Location: index.php");
        exit();
    }
}

// Proses Logout (wajib membawa token CSRF agar tidak bisa dipicu dari situs lain)
if (isset($_GET['logout'])) {
    if (pv_csrfValid($_GET['csrf'] ?? null)) {
        pv_endSession('manual');
    }
    header("Location: index.php");
    exit();
}

function checkUserLogin() {
    return isset($_SESSION['user']);
}

// ---------- Guard untuk seluruh page load ----------
// Sesi kedaluwarsa (idle / ditendang login lain) → paksa logout lalu redirect
if (isset($_SESSION['user'])) {
    $pv_state = pv_sessionState($pdo);
    if (!$pv_state['valid']) {
        pv_endSession($pv_state['reason'] ?? 'idle');
        header('Location: index.php');
        exit;
    }
    // Setiap navigasi halaman dihitung sebagai aktivitas
    $_SESSION['last_activity'] = time();
    pv_touchPresence($pdo);
}
?>