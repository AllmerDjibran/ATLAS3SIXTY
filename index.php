<?php
// ==========================================
// FRONT CONTROLLER — ATLAS 3SIXTY
// Semua permintaan PHP masuk ke sini: server bawaan PHP lewat router.php,
// Apache lewat .htaccess. URL lama (mis. /auth.php) dipetakan ke controller
// di app/Controllers lewat routes/web.php dan routes/api.php.
// ==========================================
define('ATLAS_ROOT', __DIR__);

require_once __DIR__ . '/app/Core/bootstrap.php';
require_once __DIR__ . '/app/Core/Router.php';

atlasDispatch();
