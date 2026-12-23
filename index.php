<?php
include('databaseConnection.php');
include('auth.php');
include('partials/icons.php');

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
    $mtime = @filemtime(__DIR__ . '/' . ltrim($path, '/'));
    return $path . ($mtime ? '?v=' . $mtime : '');
}

// Library berat dan modul halaman dimuat on-demand oleh bridge.js; versinya tetap
// dibawa agar cache 30 hari tidak menyajikan file lama setelah file diperbarui.
$pvLibAssetVersions = [];
$pvLazyAssets = array_merge(
    ['lib/pannellum.js', 'lib/leaflet.js', 'lib/jspdf.umd.min.js'],
    array_map(fn ($file) => 'js/atlas/' . basename($file), glob(__DIR__ . '/js/atlas/*.js') ?: [])
);
foreach ($pvLazyAssets as $pvLibAsset) {
    $mtime = @filemtime(__DIR__ . '/' . $pvLibAsset);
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
?>

<!DOCTYPE html>
<html lang="en">
    <head>
        <?php include('partials/head.php'); ?>
        <?php if ($isLoggedIn): ?>
        <script nonce="<?= pv_cspNonce() ?>">
            // Tab yang ditutup saat koneksi terputus: sesi diakhiri dari server
            // sebelum aplikasi tampil lagi, jadi pengguna harus masuk ulang.
            try {
                if (localStorage.getItem('atlas.relogin')) {
                    var m = document.querySelector('meta[name="csrf-token"]');
                    location.replace('auth.php?logout=true&reason=offline&csrf=' + encodeURIComponent(m ? m.content : ''));
                }
            } catch (e) {}
        </script>
        <?php endif; ?>
    </head>

    <body class="<?php echo $isApproved ? 'app-shell-body' : ''; ?>">
        <?php if (!$isLoggedIn): ?>
        <!-- Tamu: layar Masuk / Minta akses -->
        <?php include('partials/loginAndRegisterPage.php'); ?>
        <?php elseif (!$isApproved): ?>
        <!-- Akun pending/ditolak: halaman tunggu tanpa bingkai aplikasi -->
        <?php include('partials/pendingOrRejectedAccountPage.php'); ?>
        <?php else: ?>
        <!-- Tautan lompat ke konten: hanya tampil saat difokus. Diklik lewat delegasi di
             router.js (fokus ke #appSheet) supaya hash rute tidak berubah. -->
        <a class="skip-link" href="#appSheet">Skip to main content</a>
        <!-- Bingkai aplikasi: sidebar + bar atas mengelilingi lembar kerja -->
        <div class="app" id="appShell">
            <?php include('partials/navbar.php'); ?>
            <main class="sheet" id="appSheet" tabindex="-1"></main>
        </div>
        <?php endif; ?>

        <script nonce="<?= pv_cspNonce() ?>">window.ATLAS_SESSION = <?php echo $pvSessionJson; ?>;</script>
        <script nonce="<?= pv_cspNonce() ?>">window.ATLAS_ASSET_V = <?php echo json_encode($pvLibAssetVersions, JSON_UNESCAPED_SLASHES); ?>;</script>

        <!-- Ikon outline + jembatan API: dipakai layar masuk (tombol sandi) maupun aplikasi -->
        <script src="<?= pv_asset('js/frontend/icons.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/bridge.js') ?>"></script>

        <?php if (!$isApproved): ?>
        <?php if (!$isLoggedIn): ?>
        <script src="<?= pv_asset('js/atlas/utils.js') ?>"></script>
        <?php endif; ?>
        <script src="<?= pv_asset('js/frontend/session-idle.js') ?>"></script>
        <?php else: ?>
        <script src="<?= pv_asset('js/atlas/utils.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/router.js') ?>"></script>

        <!-- Inti yang dipakai lintas halaman saat boot (lencana, pencarian cepat,
             dan antrean Viewer). -->
        <script src="<?= pv_asset('js/atlas/viewer.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/charts.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/dashboard-page.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/observations-page.js') ?>"></script>

        <!-- Pannellum, Leaflet, jsPDF, dan modul per rute dimuat saat
             halaman yang membutuhkannya dibuka (atlasEnsureLib/atlasEnsurePage di
             bridge.js), bukan saat startup. -->

        <script src="<?= pv_asset('js/frontend/session-idle.js') ?>"></script>
        <?php endif; ?>
    </body>
</html>
