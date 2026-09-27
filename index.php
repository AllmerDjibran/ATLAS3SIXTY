<?php
include('databaseConnection.php');
include('auth.php');

$isLoggedIn = checkUserLogin();
$userRole = $_SESSION['role'] ?? 'guest';
$userStatus = $_SESSION['status'] ?? 'guest';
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

        <!-- Tag Editor -->
        <div id="panelTagEditor" class="<?php echo ((($userRole === 'admin') || ($userRole === 'contributor')) && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
            Tag Editor
        </div>

        <!-- Observations -->
        <div id="panelObservations" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
            Observations
        </div>

        <!-- Reports -->
        <div id="panelReports" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
            Reports
        </div>

        <!-- Procedures -->
        <div id="panelProcedures" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
            Procedures
        </div>

        <!-- Dashboard -->
        <div id="panelDashboard" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">
            Dashboard
        </div>

        <!-- User Management. bisa diakses oleh admin saja -->
        <?php include('partials/userManagementPage.php'); ?>

        <!-- script.js untuk frontend & AJAX search -->
        <script src="js/frontend/utils.js"></script>
        <script src="js/frontend/pannellum-viewer.js"></script>
        <script src="js/frontend/viewer-minimap.js"></script>
        <script src="js/frontend/tab-management.js"></script>
        <script src="js/frontend/image-preview.js"></script>
        <script src="js/frontend/map-picker.js"></script>
        <script src="js/frontend/scene-management.js"></script>
        <script src="js/frontend/nav-link-management.js"></script>
        <script src="js/frontend/user-management.js"></script>
    </body>
</html>