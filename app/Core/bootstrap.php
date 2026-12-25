<?php
// Bootstrap bersama: mendefinisikan akar aplikasi dan memuat berkas .env.
// Aman di-require berulang kali (require_once) oleh front controller, controller,
// maupun skrip CLI di outside of program/tools dan tests.
if (!defined('ATLAS_ROOT')) {
    define('ATLAS_ROOT', dirname(__DIR__, 2));
}

require_once __DIR__ . '/Env.php';
atlasLoadEnv(ATLAS_ROOT . '/.env');
