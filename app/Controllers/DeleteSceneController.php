<?php
error_reporting(E_ALL);
ini_set('display_errors', 0);
header('Content-Type: application/json; charset=utf-8');

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/uploadMaintenance.php';
require_once __DIR__ . '/../Core/activityLog.php';

// Menghapus scene juga menghapus file panoramanya, jadi wajib admin/contributor.
if (!isset($_SESSION['user'])) {
    jsonError('Please sign in first.', 401);
}
if (($_SESSION['status'] ?? 'guest') !== 'approved'
    || !in_array($_SESSION['role'] ?? 'guest', ['admin', 'contributor'], true)) {
    jsonError('Access denied. Only admins and contributors can delete scenes.', 403);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonError('Request method not supported.', 405);
}

try {
    require_once __DIR__ . '/../Core/databaseConnection.php';
    $pdo = getDBConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $id = filter_input(INPUT_POST, 'id', FILTER_VALIDATE_INT);

        if (!$id || $id <= 0) {
            throw new Exception("Invalid scene ID.");
        }

        // Ambil path file sebelum baris database dihapus.
        $stmtSelect = $pdo->prepare("SELECT panorama, scene_id, title FROM scenes WHERE id = ?");
        $stmtSelect->execute([$id]);
        $scene = $stmtSelect->fetch(PDO::FETCH_ASSOC);

        if (!$scene) {
            http_response_code(404);
            throw new Exception("Scene not found.");
        }

        // Lampiran observation ikut terhapus lewat CASCADE, tetapi file fisiknya
        // harus dikumpulkan dulu agar bisa dibersihkan setelah commit sukses.
        $stmtObs = $pdo->prepare("SELECT observation_id FROM observations WHERE scene_id = ?");
        $stmtObs->execute([$id]);
        $observationIds = $stmtObs->fetchAll(PDO::FETCH_COLUMN);

        $attachmentPaths = [];
        if ($observationIds) {
            $placeholders = implode(',', array_fill(0, count($observationIds), '?'));
            $stmtAtt = $pdo->prepare(
                "SELECT file_path FROM observation_attachments WHERE observation_id IN ($placeholders)"
            );
            $stmtAtt->execute($observationIds);
            $attachmentPaths = $stmtAtt->fetchAll(PDO::FETCH_COLUMN);
        }

        // URL eksternal tidak ikut dihapus dari penyimpanan lokal.
        $stmtDs = $pdo->prepare("SELECT datasheet_url FROM tags
                                 WHERE scene_id = ? AND datasheet_url IS NOT NULL AND datasheet_url <> ''");
        $stmtDs->execute([$id]);
        $datasheetPaths = $stmtDs->fetchAll(PDO::FETCH_COLUMN);

        // Hapus semua dependen lebih dulu, baru scene-nya. Urutan ini wajib karena
        // foreign key nav_links/tags/observations memakai NO ACTION.
        $pdo->beginTransaction();
        try {
            $pdo->prepare("DELETE FROM nav_links WHERE scene_id = ? OR target_scene_id = ?")->execute([$id, $id]);
            $pdo->prepare("DELETE FROM tags WHERE scene_id = ?")->execute([$id]);
            $pdo->prepare("DELETE FROM observations WHERE scene_id = ?")->execute([$id]);
            $pdo->prepare("DELETE FROM scenes WHERE id = ?")->execute([$id]);
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }

        // File baru dihapus setelah database benar-benar tersimpan, sehingga
        // kegagalan DELETE tidak lagi meninggalkan scene tanpa panorama.
        $paths = array_merge([(string) ($scene['panorama'] ?? '')], $attachmentPaths, $datasheetPaths);
        uploadDeleteUnreferencedMany($pdo, $paths);

        activityLog($pdo, 'scene', 'scene.delete',
            "Deleted scene '{$scene['scene_id']}' ({$scene['title']}) with its links, tags, and observations.",
            ['scene_id' => $scene['scene_id'], 'title' => $scene['title']], [
                'severity' => 'warning',
                'entity' => 'scene',
                'entity_id' => (string) $scene['scene_id'],
            ]);

        echo json_encode(atlasWithErrorCode([
            'status' => 'success',
            'message' => 'Scene deleted successfully.'
        ]));
        exit;
    }
} catch (PDOException $e) {
    error_log('[deleteScene] ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(atlasWithErrorCode([
        'status' => 'error',
        'message' => 'A database error occurred.'
    ]));
} catch (Exception $e) {
    $code = http_response_code();
    if ($code === 200) $code = 400;
    http_response_code($code);
    echo json_encode(atlasWithErrorCode([
        'status' => 'error',
        'message' => $e->getMessage()
    ]));
}
exit;
