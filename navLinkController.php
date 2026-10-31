<?php
require_once 'databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/sessionBootstrap.php';

header('Content-Type: application/json; charset=utf-8');

$pdo = getDBConnection();
$method = $_SERVER['REQUEST_METHOD'];

// Simbol arah yang diizinkan (harus sinkron dengan CHECK constraint kolom
// nav_links.symbol di databaseConnection.php)
$allowedSymbols = ['up', 'down', 'right', 'left', 'up-right', 'up-left', 'down-right', 'down-left'];

function nlCanRead() {
    return ($_SESSION['status'] ?? 'guest') === 'approved' && isset($_SESSION['user']);
}

function nlCanWrite() {
    return ($_SESSION['status'] ?? 'guest') === 'approved'
        && in_array($_SESSION['role'] ?? 'guest', ['admin', 'contributor'], true);
}

function nlDeny($message) {
    http_response_code(403);
    echo json_encode(['status' => 'error', 'message' => $message]);
    exit;
}

function sceneExists($pdo, $id) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM scenes WHERE id = ?");
    $stmt->execute([$id]);
    return $stmt->fetchColumn() > 0;
}

// Tangani berdasarkan jenis request (GET, POST, DELETE)
try {
    if (!nlCanRead()) {
        nlDeny('Akses ditolak. Silakan login dengan akun yang sudah disetujui.');
    }

    if ($method !== 'GET' && !nlCanWrite()) {
        nlDeny('Hanya admin dan contributor yang dapat mengubah nav link.');
    }

    if ($method === 'GET') {
        // READ SEMUA nav link lintas scene (untuk tabel Data Manager)
        if (!empty($_GET['all'])) {
            $stmt = $pdo->prepare("
                SELECT nl.*,
                       src.scene_id AS scene_code, src.title AS scene_title, src.area AS scene_area,
                       tgt.scene_id AS target_scene_name, tgt.title AS target_scene_title
                FROM nav_links nl
                JOIN scenes src ON nl.scene_id = src.id
                JOIN scenes tgt ON nl.target_scene_id = tgt.id
                ORDER BY nl.scene_id, nl.id
            ");
            $stmt->execute();
            echo json_encode(['status' => 'success', 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
            exit;
        }

        // READ: Mengambil semua nav link berdasarkan id scene saat ini
        $sceneId = isset($_GET['scene_id']) ? intval($_GET['scene_id']) : 0;
        
        if ($sceneId <= 0) {
            echo json_encode(['status' => 'error', 'message' => 'Scene ID tidak valid.']);
            exit;
        }

        $stmt = $pdo->prepare("
            SELECT nl.*, s.scene_id as target_scene_name, s.title as target_scene_title 
            FROM nav_links nl
            JOIN scenes s ON nl.target_scene_id = s.id
            WHERE nl.scene_id = ?
        ");
        $stmt->execute([$sceneId]);
        $navLinks = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['status' => 'success', 'data' => $navLinks]);
        exit;
    } 
    
    elseif ($method === 'POST') {
        // BULK UPDATE (Data Manager): body JSON {updates: [{id, ...fields}]}
        if (strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false) {
            $payload = json_decode(file_get_contents('php://input'), true);
            $updates = is_array($payload['updates'] ?? null) ? $payload['updates'] : [];
            if (!count($updates)) {
                echo json_encode(['status' => 'error', 'message' => 'Tidak ada perubahan untuk disimpan.']);
                exit;
            }

            $editable = ['target_scene_id', 'label', 'symbol', 'pitch', 'yaw', 'target_pitch', 'target_yaw'];
            $saved = 0;
            foreach ($updates as $u) {
                $linkId = intval($u['id'] ?? 0);
                if ($linkId <= 0) continue;

                $stmt = $pdo->prepare('SELECT scene_id FROM nav_links WHERE id = ?');
                $stmt->execute([$linkId]);
                $row = $stmt->fetch(PDO::FETCH_ASSOC);
                if (!$row) continue;

                $fields = [];
                $params = [];
                foreach ($editable as $col) {
                    if (!array_key_exists($col, $u)) continue;
                    $val = $u[$col];
                    if ($col === 'symbol') {
                        if (!in_array($val, $allowedSymbols, true)) continue 2;
                    } elseif ($col === 'pitch' || $col === 'yaw') {
                        $val = floatval($val);
                    } elseif ($col === 'target_pitch' || $col === 'target_yaw') {
                        $val = ($val === '' || $val === null) ? null : floatval($val);
                    } elseif ($col === 'target_scene_id') {
                        $val = intval($val);
                        if ($val <= 0 || $val === intval($row['scene_id']) || !sceneExists($pdo, $val)) continue 2;
                    } else {
                        $val = trim((string) $val);
                    }
                    $fields[] = "$col = ?";
                    $params[] = $val;
                }
                if (!$fields) continue;

                $params[] = $linkId;
                $stmt = $pdo->prepare('UPDATE nav_links SET ' . implode(', ', $fields) . ' WHERE id = ?');
                $stmt->execute($params);
                $saved += $stmt->rowCount() > 0 ? 1 : 0;
            }

            $out = $pdo->prepare("
                SELECT nl.*, tgt.title AS target_scene_title
                FROM nav_links nl JOIN scenes tgt ON nl.target_scene_id = tgt.id
                WHERE nl.id IN (" . implode(',', array_map(fn($u) => intval($u['id'] ?? 0), $updates)) . ")
            ");
            $out->execute();

            echo json_encode([
                'status' => 'success',
                'message' => "Nav link berhasil diperbarui ($saved baris).",
                'data' => $out->fetchAll(PDO::FETCH_ASSOC)
            ]);
            exit;
        }

        // CREATE / UPDATE: Berdasarkan ada atau tidaknya ID nav link
        $id = isset($_POST['nav_link_id']) ? intval($_POST['nav_link_id']) : 0;
        $sceneId = isset($_POST['scene_id']) ? intval($_POST['scene_id']) : 0;
        $targetSceneId = isset($_POST['target_scene_id']) ? intval($_POST['target_scene_id']) : 0;
        $label = trim($_POST['label'] ?? '');
        $symbol = trim($_POST['symbol'] ?? 'up');
        
        // Titik penempatan hotspot pada panorama asal
        $pitch = isset($_POST['pitch']) ? floatval($_POST['pitch']) : 0;
        $yaw = isset($_POST['yaw']) ? floatval($_POST['yaw']) : 0;
        
        // Arah pandang kedatangan (arrival view) pada scene tujuan
        $targetPitch = isset($_POST['target_pitch']) && $_POST['target_pitch'] !== '' ? floatval($_POST['target_pitch']) : null;
        $targetYaw = isset($_POST['target_yaw']) && $_POST['target_yaw'] !== '' ? floatval($_POST['target_yaw']) : null;

        // Validasi data wajib
        if ($sceneId <= 0 || $targetSceneId <= 0) {
            echo json_encode(['status' => 'error', 'message' => 'Scene asal dan Scene tujuan wajib diisi.']);
            exit;
        }

        if ($sceneId === $targetSceneId) {
            echo json_encode(['status' => 'error', 'message' => 'Scene tujuan tidak boleh sama dengan scene saat ini.']);
            exit;
        }

        if (!in_array($symbol, $allowedSymbols, true)) {
            echo json_encode(['status' => 'error', 'message' => 'Simbol arah tidak valid.']);
            exit;
        }

        if (!sceneExists($pdo, $sceneId)) {
            echo json_encode(['status' => 'error', 'message' => 'Scene asal tidak ditemukan (mungkin sudah dihapus).']);
            exit;
        }

        if (!sceneExists($pdo, $targetSceneId)) {
            echo json_encode(['status' => 'error', 'message' => 'Scene tujuan tidak ditemukan (mungkin sudah dihapus).']);
            exit;
        }

        if ($id > 0) {
            // UPDATE Nav Link
            $stmt = $pdo->prepare("
                UPDATE nav_links 
                SET target_scene_id = ?, label = ?, symbol = ?, pitch = ?, yaw = ?, target_pitch = ?, target_yaw = ?
                WHERE id = ? AND scene_id = ?
            ");
            $stmt->execute([$targetSceneId, $label, $symbol, $pitch, $yaw, $targetPitch, $targetYaw, $id, $sceneId]);

            if ($stmt->rowCount() === 0) {
                echo json_encode(['status' => 'error', 'message' => 'Nav link tidak ditemukan atau tidak ada perubahan yang disimpan.']);
                exit;
            }

            echo json_encode(['status' => 'success', 'message' => 'Nav link berhasil diperbarui.']);
        } else {
            // CREATE Nav Link Baru
            $stmt = $pdo->prepare("
                INSERT INTO nav_links (scene_id, target_scene_id, label, symbol, pitch, yaw, target_pitch, target_yaw)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([$sceneId, $targetSceneId, $label, $symbol, $pitch, $yaw, $targetPitch, $targetYaw]);

            echo json_encode(['status' => 'success', 'message' => 'Nav link berhasil ditambahkan.']);
        }
        exit;
    } 
    
    elseif ($method === 'DELETE') {
        // DESTROY: Menghapus nav link
        parse_str(file_get_contents("php://input"), $_DELETE);
        $id = isset($_DELETE['id']) ? intval($_DELETE['id']) : 0;

        if ($id <= 0) {
            echo json_encode(['status' => 'error', 'message' => 'ID Nav link tidak valid.']);
            exit;
        }

        $stmt = $pdo->prepare("DELETE FROM nav_links WHERE id = ?");
        $stmt->execute([$id]);

        if ($stmt->rowCount() === 0) {
            echo json_encode(['status' => 'error', 'message' => 'Nav link tidak ditemukan (mungkin sudah dihapus sebelumnya).']);
            exit;
        }

        echo json_encode(['status' => 'success', 'message' => 'Nav link berhasil dihapus.']);
        exit;
    }

    echo json_encode(['status' => 'error', 'message' => 'Metode request tidak didukung.']);

} catch (PDOException $e) {
    error_log('[navLinkController] ' . $e->getMessage());
    echo json_encode(['status' => 'error', 'message' => 'Terjadi kesalahan pada database.']);
}