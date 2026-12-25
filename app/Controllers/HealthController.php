<?php
// ==========================================
// HEALTH CHECK ENDPOINT
// Memeriksa kesiapan sistem (Database, Penyimpanan, Ekstensi)
// Dapat diakses Load Balancer & Monitoring tanpa otentikasi (GET/HEAD)
// ==========================================
header('Content-Type: application/json; charset=utf-8');
header_remove('X-Powered-By');
header('Cache-Control: no-cache, no-store, must-revalidate');

if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'HTTP method not allowed.']);
    exit;
}

$checks = [];
$isHealthy = true;

// 1. Ekstensi PHP penting
$requiredExtensions = ['pdo_mysql', 'curl', 'zlib'];
$missingExtensions = [];
foreach ($requiredExtensions as $ext) {
    if (!extension_loaded($ext)) {
        $missingExtensions[] = $ext;
    }
}
$checks['extensions'] = [
    'ok' => empty($missingExtensions),
    'missing' => $missingExtensions
];
if (!empty($missingExtensions)) {
    $isHealthy = false;
}

// 2. Akses folder penyimpanan
$storageDirs = [
    'uploads' => ATLAS_ROOT . '/uploads',
    'reports' => ATLAS_ROOT . '/data/reports'
];
$storageChecks = [];
foreach ($storageDirs as $name => $path) {
    $writable = is_dir($path) && is_writable($path);
    $storageChecks[$name] = [
        'exists' => is_dir($path),
        'writable' => $writable,
        'free_space_mb' => is_dir($path) ? round(@disk_free_space($path) / (1024 * 1024), 2) : 0
    ];
    if (!$writable) {
        $isHealthy = false;
    }
}
$checks['storage'] = $storageChecks;

// 3. Database connectivity
require_once __DIR__ . '/../Core/databaseConnection.php';
try {
    $pdo = getDBConnection();
    $stmt = $pdo->query('SELECT 1');
    $dbOk = $stmt && $stmt->fetchColumn() === 1;
    $checks['database'] = [
        'ok' => $dbOk,
        'message' => $dbOk ? 'Connected' : 'Query returned unexpected result'
    ];
    if (!$dbOk) {
        $isHealthy = false;
    }
} catch (Exception $e) {
    $isHealthy = false;
    $checks['database'] = [
        'ok' => false,
        'message' => 'Database connection failed'
    ];
}

$responseCode = $isHealthy ? 200 : 503;
http_response_code($responseCode);

echo json_encode([
    'status' => $isHealthy ? 'healthy' : 'degraded',
    'timestamp' => gmdate('Y-m-d\TH:i:s\Z'),
    'app' => 'ATLAS 3SIXTY',
    'php_version' => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION,
    'checks' => $checks
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
