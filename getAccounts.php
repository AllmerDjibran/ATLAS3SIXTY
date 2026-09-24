<?php
// getAccounts.php
// Matikan error notice agar tidak merusak format JSON
error_reporting(E_ALL & ~E_NOTICE & ~E_WARNING);
ini_set('display_errors', '0');

ob_start();

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

if (!isset($pdo)) {
    require_once __DIR__ . '/databaseConnection.php';
    $pdo = getDBConnection();
}

$limit = 10;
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
    if ($search !== '') {
        $sql = "SELECT * FROM users WHERE username LIKE ? ORDER BY 
                created_at ASC,
                CASE status
                    WHEN 'pending' THEN 1
                    WHEN 'approved' THEN 2
                    WHEN 'rejected' THEN 3
                END ASC
                LIMIT $limit OFFSET $offset";
        $stmt = $pdo->prepare($sql);
        $stmt->execute(["%$search%"]);
    } else {
        $sql = "SELECT * FROM users ORDER BY 
                created_at ASC,
                CASE status
                    WHEN 'pending' THEN 1
                    WHEN 'approved' THEN 2
                    WHEN 'rejected' THEN 3
                END ASC
                LIMIT $limit OFFSET $offset";
        $stmt = $pdo->query($sql);
    }
    $users = $stmt->fetchAll(PDO::FETCH_ASSOC);

} catch (Exception $e) {
    $users = [];
    $totalPages = 1;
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
        $htmlRows .= "<td>" . $no++ . "</td>";
        
        // Kolom Username dengan Tombol Pensil & Input Tersembunyi untuk Edit
        $htmlRows .= "<td>";
        $htmlRows .= "<form method='POST' action='userManagement.php' id='form-user-{$userId}'>";
        $htmlRows .= "<input type='hidden' name='action' value='update_user'>";
        $htmlRows .= "<input type='hidden' name='id' value='{$userId}'>";
        $htmlRows .= "<input type='text' name='username' value='{$usernameVal}' style='width: 110px; padding: 2px;' required>";
        $htmlRows .= "</td>";

        // Kolom Status (Dropdown)
        $htmlRows .= "<td>";
        $htmlRows .= "<select name='status' style='padding: 3px;'>";
        $htmlRows .= "<option value='pending' " . ($currentStatus == 'pending' ? 'selected' : '') . ">Pending</option>";
        $htmlRows .= "<option value='approved' " . ($currentStatus == 'approved' ? 'selected' : '') . ">Approved</option>";
        $htmlRows .= "<option value='rejected' " . ($currentStatus == 'rejected' ? 'selected' : '') . ">Rejected</option>";
        $htmlRows .= "</select>";
        $htmlRows .= "</td>";
        
        // Kolom Role (Dropdown)
        $htmlRows .= "<td>";
        $htmlRows .= "<select name='role' style='padding: 3px;'>";
        $htmlRows .= "<option value='admin' " . ($currentRole == 'admin' ? 'selected' : '') . ">Admin</option>";
        $htmlRows .= "<option value='contributor' " . ($currentRole == 'contributor' ? 'selected' : '') . ">Contributor</option>";
        $htmlRows .= "<option value='visitor' " . ($currentRole == 'visitor' ? 'selected' : '') . ">Visitor</option>";
        $htmlRows .= "</select>";
        $htmlRows .= "</td>";

        $htmlRows .= "<td>" . htmlspecialchars($user['created_at'] ?? '') . "</td>";
        $htmlRows .= "<td>" . htmlspecialchars($user['updated_at'] ?? '') . "</td>";

        // Kolom Aksi (3 Tombol)
        $htmlRows .= "<td>";
        $htmlRows .= "<button type='submit' style='background:#007bff; color:white; border:none; padding:4px 8px; border-radius:3px; cursor:pointer; margin-right:4px;'>Simpan</button>";
        $htmlRows .= "</form>"; // Tutup form update_user di sini

        // Tombol Reset Password (bisa pakai form terpisah kecil)
        $htmlRows .= "<form method='POST' action='userManagement.php' style='display:inline;' onsubmit='
            let newPass = prompt(\"Masukkan password baru untuk user {$usernameVal}:\");
            if (newPass === null) return false; // Jika admin klik Cancel
            if (newPass.trim() === \"\") {
                alert(\"Password baru tidak boleh kosong!\");
                return false;
            }
            this.querySelector(\"input[name=new_password]\").value = newPass;
            return confirm(\"Simpan password baru untuk user {$usernameVal}?\");
        '>";
        $htmlRows .= "<input type='hidden' name='action' value='reset_password'>";
        $htmlRows .= "<input type='hidden' name='id' value='{$userId}'>";
        $htmlRows .= "<input type='hidden' name='new_password' value=''>"; // Nilai akan diisi oleh JS prompt
        $htmlRows .= "<button type='submit' style='background:#ffc107; color:black; border:none; padding:4px 8px; border-radius:3px; cursor:pointer; margin-right:4px;'>Reset Pass</button>";
        $htmlRows .= "</form>";

        // Tombol Hapus Akun
        $htmlRows .= "<form method='POST' action='userManagement.php' style='display:inline;' onsubmit='return confirm(\"Hapus akun {$usernameVal}?\");'>";
        $htmlRows .= "<input type='hidden' name='action' value='delete_user'>";
        $htmlRows .= "<input type='hidden' name='id' value='{$userId}'>";
        $htmlRows .= "<button type='submit' style='background:#dc3545; color:white; border:none; padding:4px 8px; border-radius:3px; cursor:pointer;'>Hapus</button>";
        $htmlRows .= "</form>";

        $htmlRows .= "</td>";
        $htmlRows .= "</tr>";
    }
} else {
    $htmlRows = "<tr><td colspan='7' style='text-align: center;'>Tidak ada data ditemukan.</td></tr>";
}

// 4. Render Navigasi Paginasi
if ($totalPages > 1) {
    $htmlPagination .= "<p>Halaman {$page} dari {$totalPages}</p><div>";
    if ($page > 1) {
        $prev = $page - 1;
        $htmlPagination .= "<a href='#' onclick='fetchData($prev, \"" . htmlspecialchars($search, ENT_QUOTES) . "\"); return false;'>« Sebelumnya</a> ";
    }
    for ($i = 1; $i <= $totalPages; $i++) {
        $activeStyle = ($i == $page) ? 'font-weight: bold; text-decoration: underline;' : '';
        $htmlPagination .= "<a href='#' onclick='fetchData($i, \"" . htmlspecialchars($search, ENT_QUOTES) . "\"); return false;' style='margin: 0 5px; $activeStyle'>$i</a>";
    }
    if ($page < $totalPages) {
        $next = $page + 1;
        $htmlPagination .= " <a href='#' onclick='fetchData($next, \"" . htmlspecialchars($search, ENT_QUOTES) . "\"); return false;'>Berikutnya »</a>";
    }
    $htmlPagination .= "</div>";
} else {
    $htmlPagination .= "<p>Halaman 1 dari 1</p>";
}

// Bersihkan semua output buffer sebelumnya agar bersih dari spasi/error/tag HTML liar
ob_end_clean();

// Jika request dipanggil via AJAX/Fetch, kembalikan murni JSON
if (isset($_GET['ajax']) && $_GET['ajax'] == 'true') {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['htmlRows' => $htmlRows, 'htmlPagination' => $htmlPagination]);
    exit;
}

// Jika dimuat langsung oleh index.php pertama kali
echo $htmlRows;
$initialPagination = $htmlPagination;
?>