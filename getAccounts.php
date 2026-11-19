<?php
// getAccounts.php
// Matikan error notice agar tidak merusak format JSON
error_reporting(E_ALL & ~E_NOTICE & ~E_WARNING);
ini_set('display_errors', '0');

require_once __DIR__ . '/sessionBootstrap.php';
require_once __DIR__ . '/partials/icons.php';

// Negosiasi JSON berlaku sama untuk respons sukses dan penolakan akses.
$asJson = ($_GET['format'] ?? '') === 'json';
$wantsJson = $asJson || isset($_GET['ajax']);

// Daftar akun hanya untuk admin yang approved
if (!isset($_SESSION['user'])) {
    if ($wantsJson) {
        jsonError('Silakan login terlebih dahulu.', 401);
    }
    return; // di-include oleh halaman: jangan render apa pun
}
if (($_SESSION['role'] ?? '') !== 'admin' || ($_SESSION['status'] ?? '') !== 'approved') {
    if ($wantsJson) {
        jsonError('Akses ditolak.', 403);
    }
    return; // di-include oleh halaman: jangan render apa pun
}

ob_start();

// Endpoint JSON hanya membaca. Lepaskan kunci sesi agar permintaan lain tidak
// menunggu selama daftar akun diproses.
if ($wantsJson) {
    session_write_close();
}

if (!isset($pdo)) {
    $pdo = getDBConnection();
}

// format=json dipakai layar Pengguna versi baru: seluruh akun sekaligus,
// tanpa paginasi HTML. Tampilan lama tetap memakai 10 baris per halaman.
$asJson = ($_GET['format'] ?? '') === 'json';
$limit = $asJson ? 100000 : 10;
$page = isset($_GET['page']) ? (int)$_GET['page'] : 1;
$page = max($page, 1);
$offset = ($page - 1) * $limit;
$search = trim($_GET['search_username'] ?? '');

$htmlRows = '';
$htmlPagination = '';

try {
    // 1. Hitung total data berdasarkan pencarian
    if ($search !== '') {
        $stmtCount = $pdo->prepare("SELECT COUNT(*) FROM users WHERE username LIKE ?");
        $stmtCount->execute(["%$search%"]);
    } else {
        $stmtCount = $pdo->query("SELECT COUNT(*) FROM users");
    }
    $totalData = $stmtCount->fetchColumn();
    $totalPages = ceil($totalData / $limit);
    if ($totalPages == 0) $totalPages = 1;
    if ($page > $totalPages) {
        $page = $totalPages;
        $offset = ($page - 1) * $limit;
    }

    // 2. Ambil data dengan LIMIT, OFFSET, dan pengurutan status
    // Kolom dipilih eksplisit agar hash password tidak pernah ikut dibaca/dikirim.
    // last_seen (UTC) dipakai layar Pengguna versi baru untuk kolom "terakhir aktif".
    $cols = 'u.id, u.username, u.role, u.status, u.avatar, u.created_at, u.updated_at, p.last_seen';
    $order = "ORDER BY u.created_at ASC,
                CASE u.status
                    WHEN 'pending' THEN 1
                    WHEN 'approved' THEN 2
                    WHEN 'rejected' THEN 3
                END ASC
                LIMIT $limit OFFSET $offset";
    if ($search !== '') {
        $sql = "SELECT $cols FROM users u
                LEFT JOIN user_presence p ON p.username = u.username
                WHERE u.username LIKE ? $order";
        $stmt = $pdo->prepare($sql);
        $stmt->execute(["%$search%"]);
    } else {
        $sql = "SELECT $cols FROM users u
                LEFT JOIN user_presence p ON p.username = u.username
                $order";
        $stmt = $pdo->query($sql);
    }
    $users = $stmt->fetchAll(PDO::FETCH_ASSOC);

} catch (Exception $e) {
    error_log('[getAccounts] ' . $e->getMessage());
    if ($wantsJson) {
        ob_end_clean();
        jsonError('Daftar akun tidak bisa dimuat. Coba lagi.', 500);
    }
    $users = [];
    $totalPages = 1;
}

// Balasan JSON untuk layar Pengguna versi baru (tanpa hash password).
if ($asJson) {
    ob_end_clean();
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['status' => 'success', 'data' => $users], JSON_UNESCAPED_UNICODE);
    exit;
}

// 3. Render Baris Tabel (HTML Rows)
$no = $offset + 1;
if (count($users) > 0) {
    foreach ($users as $user) {
        $userId = $user['id'] ?? 0;
        $usernameVal = htmlspecialchars($user['username'] ?? '', ENT_QUOTES);
        $currentStatus = $user['status'] ?? 'pending';
        $currentRole = $user['role'] ?? 'user';
        
        $htmlRows .= "<tr data-userid='{$userId}'>";
        $htmlRows .= "<td data-label='No' class='acct-no'>" . $no++ . "</td>";

        // Kolom Username
        $htmlRows .= "<td data-label='Username'>";
        $htmlRows .= "<input type='text' class='acct-input' id='input-username-{$userId}' value='{$usernameVal}' required>";
        $htmlRows .= "</td>";

        // Kolom Status (Dropdown)
        $htmlRows .= "<td data-label='Status'>";
        $htmlRows .= "<select class='acct-select' id='input-status-{$userId}'>";
        $htmlRows .= "<option value='pending' " . ($currentStatus == 'pending' ? 'selected' : '') . ">Pending</option>";
        $htmlRows .= "<option value='approved' " . ($currentStatus == 'approved' ? 'selected' : '') . ">Approved</option>";
        $htmlRows .= "<option value='rejected' " . ($currentStatus == 'rejected' ? 'selected' : '') . ">Rejected</option>";
        $htmlRows .= "</select>";
        $htmlRows .= "</td>";

        // Kolom Role (Dropdown)
        $htmlRows .= "<td data-label='Role'>";
        $htmlRows .= "<select class='acct-select' id='input-role-{$userId}'>";
        $htmlRows .= "<option value='admin' " . ($currentRole == 'admin' ? 'selected' : '') . ">Admin</option>";
        $htmlRows .= "<option value='contributor' " . ($currentRole == 'contributor' ? 'selected' : '') . ">Contributor</option>";
        $htmlRows .= "<option value='visitor' " . ($currentRole == 'visitor' ? 'selected' : '') . ">Visitor</option>";
        $htmlRows .= "</select>";
        $htmlRows .= "</td>";

        // Kolom waktu: UTC dari basis data, ditampilkan sebagai waktu lokal oleh JS
        $htmlRows .= "<td data-label='Dibuat' class='acct-date' data-utc='" . htmlspecialchars($user['created_at'] ?? '', ENT_QUOTES) . "'>" . htmlspecialchars($user['created_at'] ?? '', ENT_QUOTES) . "</td>";
        $htmlRows .= "<td data-label='Diubah' class='acct-date' data-utc='" . htmlspecialchars($user['updated_at'] ?? '', ENT_QUOTES) . "'>" . htmlspecialchars($user['updated_at'] ?? '', ENT_QUOTES) . "</td>";

        // Kolom Aksi (Tombol Simpan, Reset Pass, Hapus menggunakan class pemicu JS)
        $htmlRows .= "<td data-label='Aksi' class='acct-actions'>";
        $htmlRows .= "<button type='button' class='acct-btn acct-btn-save btnUpdateUser' data-id='{$userId}'>" . pv_icon('save', 14) . " Simpan</button>";
        $htmlRows .= "<button type='button' class='acct-btn acct-btn-reset btnResetPass' data-id='{$userId}' data-username='{$usernameVal}'>" . pv_icon('refresh', 14) . " Reset Pass</button>";
        $htmlRows .= "<button type='button' class='acct-btn acct-btn-del btnDeleteUser' data-id='{$userId}'>" . pv_icon('trash', 14) . " Hapus</button>";
        $htmlRows .= "</td>";
        $htmlRows .= "</tr>";
    }
} else {
    $htmlRows = "<tr><td colspan='7' class='acct-empty'>Tidak ada data ditemukan.</td></tr>";
}

// 4. Render Navigasi Paginasi
// Tanpa JS inline: tombol hanya membawa data-page, klik ditangani user-management.js
// (kata kunci pencarian diambil dari input #searchUsername, bukan dari HTML ini)
if ($totalPages > 1) {
    $htmlPagination .= "<p class='page-info'>Halaman {$page} dari {$totalPages}</p><div class='page-btns'>";
    if ($page > 1) {
        $prev = $page - 1;
        $htmlPagination .= "<a href='#' class='pg-link' data-page='{$prev}'>« Sebelumnya</a> ";
    }
    for ($i = 1; $i <= $totalPages; $i++) {
        $activeClass = ($i == $page) ? ' active' : '';
        $htmlPagination .= "<a href='#' class='pg-link{$activeClass}' data-page='{$i}'>$i</a>";
    }
    if ($page < $totalPages) {
        $next = $page + 1;
        $htmlPagination .= " <a href='#' class='pg-link' data-page='{$next}'>Berikutnya »</a>";
    }
    $htmlPagination .= "</div>";
} else {
    $htmlPagination .= "<p class='page-info'>Halaman 1 dari 1</p>";
}

// Bersihkan semua output buffer sebelumnya agar bersih dari spasi/error/tag HTML liar
ob_end_clean();

// Jika request dipanggil via AJAX/Fetch, kembalikan murni JSON
if (in_array($_GET['ajax'] ?? '', ['1', 'true'], true)) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['status' => 'success', 'htmlRows' => $htmlRows, 'htmlPagination' => $htmlPagination]);
    exit;
}

// Jika dimuat langsung oleh index.php pertama kali
echo $htmlRows;
$initialPagination = $htmlPagination;
?>