<?php
error_reporting(E_ALL);
ini_set('display_errors', 0);
header('Content-Type: application/json; charset=utf-8');

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/sessionBootstrap.php';

// Menghapus scene juga menghapus file panoramanya, jadi wajib admin/contributor.
if (($_SESSION['status'] ?? 'guest') !== 'approved'
    || !isset($_SESSION['user'])
    || !in_array($_SESSION['role'] ?? 'guest', ['admin', 'contributor'], true)) {
    http_response_code(403);
    echo json_encode([
        'status' => 'error',
        'message' => 'Akses ditolak. Hanya admin dan contributor yang dapat menghapus scene.'
    ]);
    exit;
}

try {
    require_once __DIR__ . '/databaseConnection.php';
    $pdo = getDBConnection();
    
    if (function_exists('getDBConnection')) {
        $pdo = getDBConnection();
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $id = $_POST['id'] ?? null;

        if (empty($id)) {
            throw new Exception("ID Scene tidak valid.");
        }

        // Ambil path file panorama untuk dihapus dari server
        $stmtSelect = $pdo->prepare("SELECT panorama FROM scenes WHERE id = ?");
        $stmtSelect->execute([$id]);
        $scene = $stmtSelect->fetch(PDO::FETCH_ASSOC);

        if ($scene && !empty($scene['panorama'])) {
            $filePath = __DIR__ . '/' . $scene['panorama'];
            if (file_exists($filePath)) {
                @unlink($filePath); // Hapus file fisik jika ada
            }
        }

        // Hapus data dari database
        $stmtDelete = $pdo->prepare("DELETE FROM scenes WHERE id = ?");
        $stmtDelete->execute([$id]);

        // Hapus juga semua nav link yang terkait dengan scene ini, baik sebagai
        // scene asal maupun sebagai scene tujuan, agar tidak ada data nav_links
        // yang menjadi "orphan"/menunjuk ke scene yang sudah tidak ada.
        $stmtDeleteLinks = $pdo->prepare("DELETE FROM nav_links WHERE scene_id = ? OR target_scene_id = ?");
        $stmtDeleteLinks->execute([$id, $id]);

        // Hapus juga tag milik scene ini agar tidak menjadi data yatim
        $stmtDeleteTags = $pdo->prepare("DELETE FROM tags WHERE scene_id = ?");
        $stmtDeleteTags->execute([$id]);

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
    http_response_code(400);
    echo json_encode([
        'status' => 'error',
        'message' => $e->getMessage()
    ]);
}
exit;