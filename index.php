<?php
include('databaseConnection.php');
include('auth.php');

$isLoggedIn = checkUserLogin();
$userRole = $_SESSION['role'] ?? 'guest';
$userStatus = $_SESSION['status'] ?? 'guest';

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
        <link rel="stylesheet" href="css/responsive.css">

        <!-- script.js untuk frontend & AJAX search -->
        <script src="js/frontend/utils.js"></script>
        <script src="js/frontend/pannellum-viewer.js"></script>
        <script src="js/frontend/viewer-minimap.js"></script>
        <script src="js/frontend/viewer-tag-search.js"></script>
        <script src="js/frontend/tab-management.js"></script>
        <script src="js/frontend/image-preview.js"></script>
        <script src="js/frontend/map-picker.js"></script>
        <script src="js/frontend/scene-management.js"></script>
        <script src="js/frontend/nav-link-management.js"></script>
        <script src="js/frontend/observation-management.js"></script>
        <script src="js/frontend/pi-historian.js"></script>
        <script src="js/frontend/tag-management.js"></script>
        <script src="js/frontend/data-manager.js"></script>
        <script src="js/frontend/procedure-sim.js"></script>
        <script src="js/frontend/reporting.js"></script>
        <script src="js/frontend/dashboard.js"></script>
        <script src="js/frontend/user-management.js"></script>
        <script src="js/frontend/session-idle.js"></script>
    </body>
</html>