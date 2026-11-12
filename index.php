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
<html lang="id">
    <head>
        <?php include('partials/head.php'); ?>
    </head>

    <body class="<?php echo $isApproved ? 'app-shell-body' : ''; ?>">
        <?php if (!$isLoggedIn): ?>
        <!-- Tamu: layar Masuk / Minta akses -->
        <?php include('partials/loginAndRegisterPage.php'); ?>
        <?php elseif (!$isApproved): ?>
        <!-- Akun pending/ditolak: halaman tunggu tanpa bingkai aplikasi -->
        <?php include('partials/pendingOrRejectedAccountPage.php'); ?>
        <?php else: ?>
        <!-- Bingkai aplikasi: sidebar + bar atas mengelilingi lembar kerja -->
        <div class="app" id="appShell">
            <?php include('partials/navbar.php'); ?>
            <main class="sheet" id="appSheet" tabindex="-1"></main>
        </div>
        <?php endif; ?>

        <script>window.ATLAS_SESSION = <?php echo $pvSessionJson; ?>;</script>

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
        <script src="<?= pv_asset('js/atlas/map.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/router.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/horizon.js') ?>"></script>

        <!-- Library viewer & laporan dimuat di akhir body agar tidak menahan render awal -->
        <script src="<?= pv_asset('lib/pannellum.js') ?>"></script>
        <script src="<?= pv_asset('lib/leaflet.js') ?>"></script>
        <script src="<?= pv_asset('lib/html2canvas.min.js') ?>"></script>
        <script src="<?= pv_asset('lib/jspdf.umd.min.js') ?>"></script>

        <script src="<?= pv_asset('js/atlas/pano-cache.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/viewer.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/entity-forms.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/viewer-edit.js') ?>"></script>

        <?php if ($isEditor): ?>
        <!-- Penyuntingan data lapangan hanya untuk admin & kontributor -->
        <script src="<?= pv_asset('js/atlas/exif.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/scene-page.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/tags-page.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/links-page.js') ?>"></script>
        <?php endif; ?>

        <script src="<?= pv_asset('js/atlas/charts.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/dashboard-page.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/observations-page.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/procedure-score.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/procedures-page.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/procedure-run.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/reports-page.js') ?>"></script>

        <?php if ($isAdmin): ?>
        <!-- Manajemen akun & pengaturan integrasi khusus admin -->
        <script src="<?= pv_asset('js/atlas/users-page.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/settings-page.js') ?>"></script>
        <?php endif; ?>

        <script src="<?= pv_asset('js/frontend/session-idle.js') ?>"></script>
        <?php endif; ?>
    </body>
</html>
