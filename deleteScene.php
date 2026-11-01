<?php
error_reporting(E_ALL);
ini_set('display_errors', 0);
header('Content-Type: application/json; charset=utf-8');

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/sessionBootstrap.php';
require_once __DIR__ . '/uploadMaintenance.php';

// Menghapus scene juga menghapus file panoramanya, jadi wajib admin/contributor.
if (!isset($_SESSION['user'])) {
    jsonError('Silakan login terlebih dahulu.', 401);
}
if (($_SESSION['status'] ?? 'guest') !== 'approved'
    || !in_array($_SESSION['role'] ?? 'guest', ['admin', 'contributor'], true)) {
    jsonError('Akses ditolak. Hanya admin dan contributor yang dapat menghapus scene.', 403);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonError('Metode request tidak didukung.', 405);
}

// Hapus file hanya bila path relatifnya benar-benar berada di folder yang diizinkan.
function deleteSceneFile(string $relativePath, string $allowedDir): bool
{
    if ($relativePath === '') return false;

    $base = realpath(__DIR__ . '/' . $allowedDir);
    $real = realpath(__DIR__ . '/' . $relativePath);
    if ($base === false || $real === false || !is_file($real)
        || strpos($real, $base . DIRECTORY_SEPARATOR) !== 0) {
        return false;
    }

    if (!@unlink($real)) {
        error_log('[deleteScene] Gagal menghapus file: ' . $real);
        return false;
    }
    return true;
}

try {
    require_once __DIR__ . '/databaseConnection.php';
    $pdo = getDBConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $id = filter_input(INPUT_POST, 'id', FILTER_VALIDATE_INT);

        if (!$id || $id <= 0) {
            throw new Exception("ID Scene tidak valid.");
        }

        // Ambil path file sebelum baris database dihapus.
        $stmtSelect = $pdo->prepare("SELECT panorama FROM scenes WHERE id = ?");
        $stmtSelect->execute([$id]);
        $scene = $stmtSelect->fetch(PDO::FETCH_ASSOC);

        if (!$scene) {
            http_response_code(404);
            throw new Exception("Scene tidak ditemukan.");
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
        if (deleteSceneFile((string) ($scene['panorama'] ?? ''), 'uploads/panos')) {
            uploadLogEvent($pdo, 'delete', (string) $scene['panorama']);
        }
        foreach ($attachmentPaths as $path) {
            if (deleteSceneFile((string) $path, 'uploads/observations')) {
                uploadLogEvent($pdo, 'delete', (string) $path);
            }
        }

        echo json_encode([
            'status' => 'success',
            'message' => 'Scene berhasil dihapus.'
        ]);
        exit;
    }
} catch (PDOException $e) {
    error_log('[deleteScene] ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'message' => 'Terjadi kesalahan pada database.'
    ]);
} catch (Exception $e) {
    $code = http_response_code();
    if ($code === 200) $code = 400;
    http_response_code($code);
    echo json_encode([
        'status' => 'error',
        'message' => $e->getMessage()
    ]);
}
exit;
