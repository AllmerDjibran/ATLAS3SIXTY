<?php
require_once __DIR__ . '/../Core/databaseConnection.php';
$pdo = getDBConnection();

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/../Core/sessionBootstrap.php';

header('Content-Type: application/json; charset=utf-8');

try {
    // Daftar scene hanya untuk akun yang sudah disetujui (semua role, termasuk visitor)
    if (!isset($_SESSION['user'])) {
        jsonError('Please sign in first.', 401);
    }
    if (($_SESSION['status'] ?? 'guest') !== 'approved') {
        jsonError('Access denied. Your account has not been approved yet.', 403);
    }
    if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
        jsonError('Request method not supported.', 405);
    }

    // GET tidak menulis sesi; lepas lock agar request paralel tidak antre.
    session_write_close();

    // ?fields=list: hanya kolom untuk daftar dan filter (id, kode, judul, area), dipakai halaman
    // Equipment tags. Tanpa parameter tetap semua kolom seperti sebelumnya.
    $columns = (($_GET['fields'] ?? '') === 'list') ? 'id, scene_id, title, area' : '*';
    $stmt =$pdo->query("SELECT $columns FROM scenes ORDER BY id DESC");
    $scenes =$stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        'status' => 'success',
        'data' => $scenes
    ]);
} catch (Exception $e) {
    error_log('[getScenes] ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(atlasWithErrorCode([
        'status' => 'error',
        'message' => 'Could not load the scene list.'
    ]));
}