<?php
// Rute endpoint aplikasi. Format: path URL => nama berkas di app/Controllers.
// Path lama dipertahankan agar JS, form, dan tes tetap memakai URL yang sama.
return [
    '/accountController.php'       => 'AccountController.php',
    '/activityLogController.php'   => 'ActivityLogController.php',
    '/auth.php'                    => 'AuthController.php',
    '/configFormController.php'    => 'ConfigFormController.php',
    '/dashboardController.php'     => 'DashboardController.php',
    '/deleteScene.php'             => 'DeleteSceneController.php',
    '/getAccounts.php'             => 'GetAccountsController.php',
    '/getScenes.php'               => 'GetScenesController.php',
    '/health.php'                  => 'HealthController.php',
    '/helpManual.php'              => 'HelpManualController.php',
    '/navLinkController.php'       => 'NavLinkController.php',
    '/observationController.php'   => 'ObservationController.php',
    '/passwordResetController.php' => 'PasswordResetController.php',
    '/piController.php'            => 'PiController.php',
    '/proceduresController.php'    => 'ProceduresController.php',
    '/reportController.php'        => 'ReportController.php',
    '/serveUpload.php'             => 'ServeUploadController.php',
    '/tagController.php'           => 'TagController.php',
    '/userManagement.php'          => 'UserManagementController.php',
];
