<?php
include('databaseConnection.php');
include('auth.php');

$isLoggedIn = checkUserLogin();
$userRole = $_SESSION['role'] ?? 'guest';
$userStatus = $_SESSION['status'] ?? 'guest';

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
?>

<!DOCTYPE html>
<html lang="en">
    <head>
        <?php include('partials/head.php'); ?>
    </head>

    <body>
        <!-- login and register -->
        <?php include('partials/loginAndRegisterPage.php'); ?>

        <!-- halaman setelah login -->

        <!-- halaman untuk user yang pending dan rejected -->
        <?php include('partials/pendingOrRejectedAccountPage.php'); ?>

        <!-- Navbar Utama -->
        <?php include('partials/navbar.php'); ?>

        <!-- Viewer -->
        <?php include('partials/viewer360Page.php'); ?>

        <!-- Config -->
        <?php include('partials/configPage.php'); ?>

        <!-- Data Manager (gabungan Nav Links + Tag Editor + Observations) -->
        <?php include('partials/dataManagerPage.php'); ?>

        <!-- Reports -->
        <?php include('partials/reportPage.php'); ?>

        <!-- Procedures -->
        <?php include('partials/procedurePage.php'); ?>

        <!-- Dashboard -->
        <?php include('partials/dashboardPage.php'); ?>

        <!-- User Management. bisa diakses oleh admin saja -->
        <?php include('partials/userManagementPage.php'); ?>

        <!-- Lightbox media observation (overlay global: dipakai Viewer & Data Manager) -->
        <div id="obsLightbox" class="hidden">
            <button type="button" id="obsLightboxClose" title="Tutup">✕</button>
            <img id="obsLightboxImg" class="hidden" alt="">
            <video id="obsLightboxVideo" class="hidden" controls></video>
        </div>

        <!-- Layer responsive: harus paling akhir karena procedures.css & reports.css di-link di dalam partial -->
        <link rel="stylesheet" href="<?= pv_asset('css/responsive.css') ?>">

        <!-- Library viewer dimuat di akhir body agar tidak menahan render awal;
             urutannya tetap sebelum modul frontend yang memakainya. -->
        <script src="<?= pv_asset('lib/pannellum.js') ?>"></script>
        <script src="<?= pv_asset('lib/leaflet.js') ?>"></script>

        <!-- script.js untuk frontend & AJAX search -->
        <script src="<?= pv_asset('js/frontend/utils.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/pannellum-viewer.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/viewer-minimap.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/viewer-tag-search.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/tab-management.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/image-preview.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/map-picker.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/scene-management.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/nav-link-management.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/observation-management.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/pi-historian.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/tag-management.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/data-manager.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/procedure-sim.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/reporting.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/dashboard.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/user-management.js') ?>"></script>
        <script src="<?= pv_asset('js/frontend/session-idle.js') ?>"></script>
    </body>
</html>