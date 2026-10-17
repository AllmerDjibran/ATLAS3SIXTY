<?php
require_once __DIR__ . '/databaseConnection.php';
$pdo = getDBConnection();

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/sessionBootstrap.php';

header('Content-Type: application/json; charset=utf-8');

try {
    // Daftar scene hanya untuk akun yang sudah disetujui (semua role, termasuk visitor)
    if (($_SESSION['status'] ?? 'guest') !== 'approved' || !isset($_SESSION['user'])) {
        http_response_code(403);
        echo json_encode([
            'status' => 'error',
            'message' => 'Akses ditolak. Silakan login dengan akun yang sudah disetujui.'
        ]);
        exit;
    }

    $stmt =$pdo->query("SELECT * FROM scenes ORDER BY id DESC");
    $scenes =$stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        'status' => 'success',
        'data' => $scenes
    ]);
} catch (Exception $e) {
    error_log('[getScenes] ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'message' => 'Gagal memuat daftar scene.'
    ]);
}