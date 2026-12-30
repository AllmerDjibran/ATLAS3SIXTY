<?php
// Controller halaman utama: menyiapkan data sesi dan versi aset, lalu merender views/home.php.
require_once __DIR__ . '/../Core/databaseConnection.php';
// AuthController memuat fungsi sesi bersama dan penjaga sesi untuk setiap page load.
require_once __DIR__ . '/AuthController.php';
require_once ATLAS_ROOT . '/views/partials/icons.php';

$isLoggedIn = checkUserLogin();
$userRole = $_SESSION['role'] ?? 'guest';
$userStatus = $_SESSION['status'] ?? 'guest';
$isApproved = $isLoggedIn && $userStatus === 'approved';
$isEditor = $isApproved && in_array($userRole, ['admin', 'contributor'], true);
$isAdmin = $isApproved && $userRole === 'admin';

// Aset statis dikirim dengan Cache-Control 30 hari, jadi URL harus berubah tiap file
// berubah — kalau tidak, klien tetap memakai JS/CSS lama setelah deploy.
function pv_asset(string $path): string
{
    $mtime = @filemtime(ATLAS_PUBLIC . '/' . ltrim($path, '/'));
    return $path . ($mtime ? '?v=' . $mtime : '');
}

// Library berat dan modul halaman dimuat on-demand oleh bridge.js; versinya tetap
// dibawa agar cache 30 hari tidak menyajikan file lama setelah file diperbarui.
$pvLibAssetVersions = [];
$pvLazyAssets = array_merge(
    ['lib/pannellum.js', 'lib/leaflet.js', 'lib/jspdf.umd.min.js'],
    array_map(fn ($file) => 'js/atlas/' . basename($file), glob(ATLAS_PUBLIC . '/js/atlas/*.js') ?: [])
);
foreach ($pvLazyAssets as $pvLibAsset) {
    $mtime = @filemtime(ATLAS_PUBLIC . '/' . $pvLibAsset);
    if ($mtime) $pvLibAssetVersions[$pvLibAsset] = $mtime;
}

// Habiskan cookie alasan logout (sekali pakai) — nilainya masih bisa dibaca partial ini
if (!empty($_COOKIE['pv_logout_reason'])) {
    setcookie('pv_logout_reason', '', ['expires' => time() - 3600, 'path' => pv_cookiePath()]);
}

$pvSessionJson = json_encode([
    'id'       => (int) ($_SESSION['user_id'] ?? 0),
    'username' => (string) ($_SESSION['user'] ?? ''),
    'role'     => (string) $userRole,
    'status'   => (string) $userStatus,
], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);

require ATLAS_ROOT . '/views/home.php';
