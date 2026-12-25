<?php
// auth.php
// Kegagalan CSRF ditangani sendiri di bawah: form login/register perlu redirect, bukan JSON
define('PV_CSRF_MANUAL', true);
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/activityLog.php';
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
            SUM(CASE WHEN username COLLATE utf8mb4_unicode_ci = :u THEN 1 ELSE 0 END),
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
    $pdo->prepare('DELETE FROM login_attempts WHERE username COLLATE utf8mb4_unicode_ci = ? AND ip = ?')
        ->execute([$username, pv_clientIp()]);
}

// ---------- Sesi: guard login bersamaan ----------

function pv_jsonOut(array $payload): void {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(atlasWithErrorCode($payload));
    exit;
}

// ---------- Kehadiran user (untuk statistik "active users" di dashboard) ----------
// Baris di-refresh setiap ada aktivitas; dianggap aktif bila last_seen masih
// dalam 15 menit terakhir. Kegagalan tabel ini tidak boleh mengganggu auth.

function pv_touchPresence(PDO $pdo): void {
    if (!isset($_SESSION['user'])) return;
    try {
        $stmt = $pdo->prepare("INSERT INTO user_presence (username, last_seen)
                               VALUES (:u, UTC_TIMESTAMP())
                               ON DUPLICATE KEY UPDATE last_seen = UTC_TIMESTAMP()");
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
    $value = in_array($reason, ['concurrent', 'offline'], true) ? $reason : '';
    setcookie('pv_logout_reason', $value, [
        'expires'  => $value === '' ? time() - 3600 : time() + 30,
        'path'     => pv_cookiePath(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/** Matikan sesi saat ini dan beri tahu alasannya ke halaman login */
function pv_endSession(string $reason): void {
    $pvEndUser = (string) ($_SESSION['user'] ?? '');
    $pvEndUserId = (int) ($_SESSION['user_id'] ?? 0);
    $pvEndRole = (string) ($_SESSION['role'] ?? '');
    if ($pvEndUser !== '' && $reason === 'concurrent') {
        activityLog(getDBConnection(), 'auth', 'session.force_end',
            'Session ended because the account signed in on another device.',
            ['reason' => $reason], [
                'severity' => 'warning',
                'username' => $pvEndUser,
                'user_id' => $pvEndUserId,
                'role' => $pvEndRole,
                'entity' => 'akun',
                'entity_id' => $pvEndUser,
            ]);
    }
    pv_flashLogoutReason($reason);
    // Logout sesi lama tidak boleh mencabut token/kehadiran sesi yang lebih baru.
    if (isset($_SESSION['user']) && !empty($_SESSION['token']) && $reason !== 'concurrent') {
        $stmt = getDBConnection()->prepare('UPDATE users SET session_token = NULL
            WHERE id = ? AND session_token = ?');
        $stmt->execute([$_SESSION['user_id'] ?? 0, $_SESSION['token']]);
        if ($stmt->rowCount() > 0) {
            pv_clearPresence(getDBConnection());
        }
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
 *  ['valid'=>true] | ['valid'=>false,'reason'=>'nouser'|'concurrent']
 * Sesi tidak berakhir karena idle; hanya login ulang di perangkat lain atau
 * akun yang dihapus yang mengakhirinya.
 */
function pv_sessionState(PDO $pdo): array {
    if (!isset($_SESSION['user'])) {
        return ['valid' => false, 'reason' => 'nouser'];
    }

    // Token sesi harus masih sama dengan token di DB → login di perangkat lain menendang sesi ini
    $stmt = $pdo->prepare('SELECT session_token FROM users WHERE id = ?');
    $stmt->execute([$_SESSION['user_id'] ?? 0]);
    $dbToken = $stmt->fetchColumn();
    if ($dbToken === false) return ['valid' => false, 'reason' => 'nouser'];
    if (!pv_sessionTokenMatches($dbToken, $_SESSION['token'] ?? null)) {
        return ['valid' => false, 'reason' => 'concurrent'];
    }

    return ['valid' => true];
}

// Endpoint JSON: pengecekan berkala dari JS (session-idle.js)
if (isset($_GET['action']) && $_GET['action'] === 'session_check') {
    $state = pv_sessionState($pdo);
    if (!$state['valid'] && isset($_SESSION['user'])) {
        pv_endSession($state['reason'] ?? 'concurrent');
    }
    pv_jsonOut($state);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    
    // Cek tipe aksi berdasarkan 'action_type'
    $action_type = $_POST['action_type'] ?? '';

    // Token CSRF wajib untuk semua aksi POST
    if (!pv_csrfValid($_POST['csrf'] ?? null)) {
        if ($action_type === 'login') {
            $_SESSION['login_error'] = 'Form session expired, please try again. (Code E-106)';
            header('Location: index.php');
            exit;
        }
        if ($action_type === 'register') {
            $_SESSION['reg_message'] = "<div class='alert error'>Form session expired, please try again. (Code E-106)</div>";
            header('Location: index.php');
            exit;
        }
        if ($action_type === 'reset_request') {
            $_SESSION['reset_error'] = 'Form session expired, please try again. (Code E-106)';
            header('Location: index.php?mode=reset');
            exit;
        }
        pv_csrfReject();
    }

    // Heartbeat aktivitas user dari JS: perbarui statistik kehadiran
    if ($action_type === 'session_activity') {
        if (pv_sessionState($pdo)['valid']) {
            pv_touchPresence($pdo);
            pv_jsonOut(['ok' => true]);
        }
        pv_jsonOut(['ok' => false, 'reason' => 'nouser']);
    }

    // 1. PROSES REGISTER
    if ($action_type === 'register') {
        $regUser = trim($_POST['regUser'] ?? '');
        $regPass = trim($_POST['regPass'] ?? '');
        $regPass2 = trim($_POST['regPass2'] ?? '');

        if (!empty($regUser) && !empty($regPass) && !empty($regPass2)) {
            $passwordError = pv_passwordPolicyError($regUser, $regPass);
            $stmtCheck = $pdo->prepare("SELECT COUNT(*) FROM users WHERE username COLLATE utf8mb4_unicode_ci = ?");
            $stmtCheck->execute([$regUser]);

            if (mb_strlen($regUser) > 50 || preg_match('/[\x00-\x1F\x7F<>"\'&]/', $regUser)) {
                $_SESSION['reg_message'] = "<div class='alert error'>Username can be at most 50 characters and cannot contain &lt; &gt; &quot; &#039; &amp;. (Code E-110)</div>";
            } elseif ($stmtCheck->fetchColumn() > 0) {
                $_SESSION['reg_message'] = "<div class='alert error'>Username is already registered; choose another one. (Code E-111)</div>";
            } elseif ($passwordError !== null) {
                $_SESSION['reg_message'] = "<div class='alert error'>" . htmlspecialchars($passwordError, ENT_QUOTES) . " (Code E-112)</div>";
            } elseif ($regPass === $regPass2) {
                try {
                    $hashedPassword = password_hash($regPass, PASSWORD_DEFAULT);

                    // Simpan user baru dengan status default 'pending'
                    $stmt = $pdo->prepare("INSERT INTO users (username, password, status) VALUES (:username, :password, 'pending')");
                    $stmt->execute([
                        ':username'   => $regUser,
                        ':password'   => $hashedPassword
                    ]);

                    activityLog($pdo, 'auth', 'user.register',
                        "New account registration '$regUser' is pending approval.",
                        ['username' => $regUser, 'status' => 'pending'], [
                            'username' => $regUser,
                            'role' => '',
                            'entity' => 'akun',
                            'entity_id' => $regUser,
                        ]);

                    $_SESSION['reg_message'] = "<div class='alert sukses'>Registration saved successfully! Waiting for admin approval.</div>";
                } catch (PDOException $e) {
                    if ($e->getCode() == 23000) {
                        $_SESSION['reg_message'] = "<div class='alert error'>Username is already registered; choose another one. (Code E-111)</div>";
                    } else {
                        error_log('[auth register] ' . $e->getMessage());
                        $_SESSION['reg_message'] = "<div class='alert error'>Could not save the data. Please try again. (Code E-116)</div>";
                    }
                }
            } else {
                $_SESSION['reg_message'] = "<div class='alert error'>Passwords do not match. (Code E-113)</div>";
            }
        } else {
            $_SESSION['reg_message'] = "<div class='alert error'>All fields are required! (Code E-114)</div>";
        }
        
        header("Location: index.php");
        exit;

    // 1b. PERMINTAAN RESET KATA SANDI (lupa kata sandi)
    } else if ($action_type === 'reset_request') {
        $resetUser = trim($_POST['resetUser'] ?? '');
        if ($resetUser === '') {
            $_SESSION['reset_error'] = 'Username is required. (Code E-109)';
            header('Location: index.php?mode=reset');
            exit;
        }
        // Jawaban selalu sama supaya daftar akun tidak bisa diperiksa dari layar masuk.
        $stmt = $pdo->prepare("SELECT id, username, role FROM users WHERE username COLLATE utf8mb4_unicode_ci = ? ORDER BY id LIMIT 1");
        $stmt->execute([$resetUser]);
        $resetAccount = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($resetAccount) {
            // Permintaan berulang dalam 10 menit tidak memperbarui waktu maupun
            // menambah log, agar formulir publik ini tidak bisa membanjiri audit.
            $stmt = $pdo->prepare("SELECT id FROM password_reset_requests
                           WHERE user_id = ? AND handled_at IS NULL
                             AND requested_at >= UTC_TIMESTAMP() - INTERVAL 10 MINUTE");
            $stmt->execute([(int) $resetAccount['id']]);
            if ($stmt->fetchColumn() === false) {
                $stmt = $pdo->prepare("INSERT INTO password_reset_requests (user_id, username, requested_at)
                               VALUES (?, ?, UTC_TIMESTAMP())
                               ON DUPLICATE KEY UPDATE username = VALUES(username),
                                   requested_at = VALUES(requested_at),
                                   handled_at = NULL, handled_by = NULL");
                $stmt->execute([(int) $resetAccount['id'], (string) $resetAccount['username']]);
                activityLog($pdo, 'auth', 'auth.password_reset_request',
                    "Password reset request for account '{$resetAccount['username']}'.",
                    ['username' => $resetAccount['username']], [
                        'severity' => 'warning',
                        'username' => $resetAccount['username'],
                        'role' => $resetAccount['role'],
                        'entity' => 'akun',
                        'entity_id' => $resetAccount['username'],
                    ]);
            }
        }
        $_SESSION['reset_message'] = 'Request sent. An admin will set a new password and share it with you.';
        header('Location: index.php?mode=reset');
        exit;

    // 2. PROSES LOGIN
    } else if ($action_type === 'login') {
        $inputUser = trim($_POST['inputUser'] ?? '');
        $inputPass = trim($_POST['inputPass'] ?? '');

        if (!empty($inputUser) && !empty($inputPass) && pv_loginLocked($pdo, $inputUser)) {
            activityLog($pdo, 'auth', 'login.blocked',
                "Sign-in for account '$inputUser' temporarily blocked after too many failures.",
                ['username' => $inputUser, 'window_minutes' => 15], [
                    'severity' => 'warning',
                    'username' => $inputUser,
                    'role' => '',
                    'entity' => 'akun',
                    'entity_id' => $inputUser,
                ]);
            $_SESSION['login_error'] = "Too many failed sign-in attempts. Try again in 15 minutes. (Code E-107)";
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
                // Token CSRF baru untuk sesi yang baru login; hitungan throttle
                // mulai dari nol untuk sesi login yang baru.
                unset($_SESSION['csrf']);
                unset($_SESSION['rate']);
                pv_csrfToken();
                $_SESSION['user_id'] = (int) $user['id'];
                $_SESSION['user'] = $user['username'];
                $_SESSION['role'] = $user['role'];
                $_SESSION['status'] = $user['status'];
                $_SESSION['avatar'] = (string) ($user['avatar'] ?? '');
                $_SESSION['token'] = $token;
                
                // Hapus pesan error login sebelumnya jika ada
                unset($_SESSION['login_error']);
                activityLog($pdo, 'auth', 'login.success', 'Signed in to the app.');
                header("Location: index.php");
                exit;
            } else {
                pv_recordLoginFailure($pdo, $inputUser);
                activityLog($pdo, 'auth', 'login.fail',
                    "Failed sign-in attempt for account '$inputUser'.",
                    ['username' => $inputUser, 'reason' => 'kredensial_salah'], [
                        'severity' => 'warning',
                        'username' => $inputUser,
                        'role' => '',
                        'entity' => 'akun',
                        'entity_id' => $inputUser,
                    ]);
                $_SESSION['login_error'] = "Incorrect username or password! (Code E-108)";
            }
        } else {
            $_SESSION['login_error'] = "Please fill in all fields! (Code E-109)";
        }

        // Redirect kembali ke halaman login/index untuk menampilkan pesan error lewat session
        header("Location: index.php");
        exit();
    }
}

// Proses Logout (wajib membawa token CSRF agar tidak bisa dipicu dari situs lain)
if (isset($_GET['logout'])) {
    if (pv_csrfValid($_GET['csrf'] ?? null)) {
        // reason=offline dipakai JS saat koneksi terputus, agar halaman masuk
        // bisa memberi tahu pengguna mengapa sesinya berakhir.
        $pvLogoutReason = ($_GET['reason'] ?? '') === 'offline' ? 'offline' : 'manual';
        if (isset($_SESSION['user'])) {
            activityLog($pdo, 'auth', 'logout',
                $pvLogoutReason === 'offline' ? 'Signed out because the connection was lost.' : 'Signed out of the app.',
                ['reason' => $pvLogoutReason], ['severity' => $pvLogoutReason === 'offline' ? 'warning' : 'info']);
        }
        pv_endSession($pvLogoutReason);
    }
    header("Location: index.php");
    exit();
}

function checkUserLogin() {
    return isset($_SESSION['user']);
}

// ---------- Guard untuk seluruh page load ----------
// Sesi tidak valid (ditendang login lain / akun dihapus) → paksa logout lalu redirect
if (isset($_SESSION['user'])) {
    $pv_state = pv_sessionState($pdo);
    if (!$pv_state['valid']) {
        pv_endSession($pv_state['reason'] ?? 'concurrent');
        header('Location: index.php');
        exit;
    }
    // Setiap navigasi halaman dihitung sebagai aktivitas kehadiran
    pv_touchPresence($pdo);
}
?>