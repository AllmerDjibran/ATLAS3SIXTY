<?php
// ==========================================
// OBSERVATION CONTROLLER
// GET  [?scene_id=ID]        -> daftar observation + daftar tipe (semua user yang approved)
// GET  ?id=ID                -> satu observation + riwayat status (untuk window detail)
// POST action=save|set_status|delete -> hanya admin & contributor yang approved
// ==========================================
require_once __DIR__ . '/databaseConnection.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

header('Content-Type: application/json; charset=utf-8');

const OBS_STATUSES = ['Open', 'In Progress', 'Closed'];

// Tipe harus sama dengan CHECK(type) pada tabel observations di databaseConnection.php
const OBS_TYPES = [
    'Asset Integrity Issue' => '#b9791f',
    'Scaffolding'           => '#5b8db8',
    'Access Control'        => '#7b8b96',
    'Safety Hazard'         => '#c0392b',
    'Environmental'         => '#2e8b57',
    'Corrosion'             => '#8d6e63',
    'Leak / Spill'          => '#00838f',
    'Equipment Damage'      => '#6a5acd',
    'Housekeeping'          => '#43a047',
    'Work Permit'           => '#f39c12',
    'Other'                 => '#9e9e9e'
];

const OBS_MAX_PHOTO_BYTES = 8 * 1024 * 1024; // 8 MB
const OBS_PHOTO_DIR       = 'uploads/observations/';

// Alias kolom dibuat agar frontend tetap memakai nama field form (pic, description, dst.)
const OBS_SELECT = "SELECT o.*,
        o.person_in_charge     AS pic,
        o.detailed_description AS description,
        o.status_change_date   AS status_changed_at,
        o.type                 AS type_name,
        s.scene_id             AS scene_code,
        s.area                 AS scene_area,
        (SELECT oa.file_path FROM observation_attachments oa
          WHERE oa.observation_id = o.observation_id
          ORDER BY oa.id DESC LIMIT 1) AS photo
    FROM observations o
    JOIN scenes s ON s.id = o.scene_id";

// Error karena input user (ditampilkan apa adanya ke user)
class ObsInputException extends Exception {}

// ---------- Helper umum ----------

function obsRespond($payload, $code = 200) {
    http_response_code($code);
    echo json_encode($payload);
    exit;
}

function obsRole() {
    return $_SESSION['role'] ?? 'guest';
}

function obsApproved() {
    return ($_SESSION['status'] ?? 'guest') === 'approved';
}

function obsCanRead() {
    return obsApproved() && obsRole() !== 'guest';
}

function obsCanWrite() {
    return obsApproved() && in_array(obsRole(), ['admin', 'contributor'], true);
}

function obsNowUtc() {
    return gmdate('Y-m-d H:i:s');
}

function obsCurrentUser() {
    return $_SESSION['user'] ?? null;
}

function obsDecorate(array $row) {
    $row['type_color'] = OBS_TYPES[$row['type'] ?? ''] ?? null;
    return $row;
}

function obsFetchOne(PDO $pdo, $id) {
    $stmt = $pdo->prepare(OBS_SELECT . ' WHERE o.id = :id');
    $stmt->execute([':id' => $id]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    return $row ? obsDecorate($row) : false;
}

function obsFetchHistory(PDO $pdo, $observationId) {
    $stmt = $pdo->prepare('SELECT status, changed_by, changed_at
        FROM observation_status_history WHERE observation_id = :oid ORDER BY id ASC');
    $stmt->execute([':oid' => $observationId]);
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}

function obsNewPublicId(PDO $pdo) {
    do {
        $candidate = 'OBS-' . gmdate('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
        $stmt = $pdo->prepare('SELECT 1 FROM observations WHERE observation_id = ?');
        $stmt->execute([$candidate]);
    } while ($stmt->fetchColumn());
    return $candidate;
}

function obsLogStatus(PDO $pdo, $observationId, $status, $changedAt) {
    $stmt = $pdo->prepare('INSERT INTO observation_status_history
            (observation_id, status, changed_by, changed_at)
        VALUES (?, ?, ?, ?)');
    $stmt->execute([$observationId, $status, obsCurrentUser(), $changedAt]);
}

// ---------- Foto (tabel observation_attachments) ----------

function obsSavePhoto(array $file) {
    if ($file['error'] !== UPLOAD_ERR_OK) {
        throw new ObsInputException('Gagal mengunggah foto (kode error ' . $file['error'] . ').');
    }
    if ($file['size'] > OBS_MAX_PHOTO_BYTES) {
        throw new ObsInputException('Ukuran foto maksimal 8 MB.');
    }

    $info = @getimagesize($file['tmp_name']);
    if ($info === false) {
        throw new ObsInputException('File yang diunggah bukan gambar yang valid.');
    }

    $extMap = [
        IMAGETYPE_JPEG => 'jpg',
        IMAGETYPE_PNG  => 'png',
        IMAGETYPE_WEBP => 'webp'
    ];
    if (!isset($extMap[$info[2]])) {
        throw new ObsInputException('Format foto harus JPG, PNG, atau WEBP.');
    }

    $dir = __DIR__ . '/' . OBS_PHOTO_DIR;
    if (!is_dir($dir) && !mkdir($dir, 0755, true)) {
        throw new ObsInputException('Gagal membuat folder upload foto.');
    }

    $name = 'obs_' . bin2hex(random_bytes(10)) . '.' . $extMap[$info[2]];
    if (!move_uploaded_file($file['tmp_name'], $dir . $name)) {
        throw new ObsInputException('Gagal menyimpan foto yang diunggah.');
    }

    return OBS_PHOTO_DIR . $name;
}

function obsDeletePhoto($path) {
    if (!$path || strpos($path, OBS_PHOTO_DIR) !== 0) {
        return;
    }
    $full = __DIR__ . '/' . OBS_PHOTO_DIR . basename($path);
    if (is_file($full)) {
        @unlink($full);
    }
}

// Ganti seluruh lampiran milik satu observation dengan satu foto baru (atau kosongkan).
function obsReplaceAttachments(PDO $pdo, $observationId, $newPath, $newSize, $now) {
    $stmt = $pdo->prepare('SELECT file_path FROM observation_attachments WHERE observation_id = ?');
    $stmt->execute([$observationId]);
    foreach ($stmt->fetchAll(PDO::FETCH_COLUMN) as $oldPath) {
        obsDeletePhoto($oldPath);
    }

    $pdo->prepare('DELETE FROM observation_attachments WHERE observation_id = ?')
        ->execute([$observationId]);

    if ($newPath !== null) {
        $pdo->prepare('INSERT INTO observation_attachments
                (observation_id, file_path, file_size, created_at)
            VALUES (?, ?, ?, ?)')
            ->execute([$observationId, $newPath, $newSize, $now]);
    }
}

// ---------- Validasi input form ----------

function obsReadInput(PDO $pdo) {
    $title = trim($_POST['title'] ?? '');
    if ($title === '') {
        throw new ObsInputException('Judul wajib diisi.');
    }
    if (strlen($title) > 200) {
        throw new ObsInputException('Judul maksimal 200 karakter.');
    }

    $description = trim($_POST['description'] ?? '');
    if (strlen($description) > 5000) {
        throw new ObsInputException('Deskripsi maksimal 5000 karakter.');
    }

    // Scene
    $sceneId = (int)($_POST['scene_id'] ?? 0);
    $stmt = $pdo->prepare('SELECT id FROM scenes WHERE id = ?');
    $stmt->execute([$sceneId]);
    if (!$stmt->fetchColumn()) {
        throw new ObsInputException('Scene tidak ditemukan.');
    }

    // Posisi marker
    $pitchRaw = $_POST['pitch'] ?? '';
    $yawRaw   = $_POST['yaw'] ?? '';
    if (!is_numeric($pitchRaw) || !is_numeric($yawRaw)) {
        throw new ObsInputException('Posisi marker (pitch/yaw) wajib ditentukan dari viewer.');
    }
    $pitch = (float)$pitchRaw;
    $yaw   = (float)$yawRaw;
    if ($pitch < -90 || $pitch > 90) {
        throw new ObsInputException('Pitch harus berada di antara -90 dan 90.');
    }
    $yaw = fmod(fmod($yaw, 360) + 360, 360);

    // Status
    $status = $_POST['status'] ?? 'Open';
    if (!in_array($status, OBS_STATUSES, true)) {
        throw new ObsInputException('Status tidak valid.');
    }

    // Tipe (opsional; harus salah satu CHECK(type) tabel observations)
    $type = trim($_POST['type'] ?? '');
    if ($type !== '' && !array_key_exists($type, OBS_TYPES)) {
        throw new ObsInputException('Tipe observation tidak dikenal.');
    }

    // PIC (opsional)
    $pic = trim($_POST['pic'] ?? '');
    if (strlen($pic) > 100) {
        throw new ObsInputException('PIC maksimal 100 karakter.');
    }

    // Due date (opsional, format YYYY-MM-DD)
    $due = trim($_POST['due_date'] ?? '');
    if ($due !== '') {
        $d = DateTime::createFromFormat('Y-m-d', $due);
        if (!$d || $d->format('Y-m-d') !== $due) {
            throw new ObsInputException('Format due date tidak valid.');
        }
    } else {
        $due = null;
    }

    return [
        'scene_id'    => $sceneId,
        'type'        => ($type !== '' ? $type : null),
        'title'       => $title,
        'description' => ($description !== '' ? $description : null),
        'pitch'       => $pitch,
        'yaw'         => $yaw,
        'status'      => $status,
        'pic'         => ($pic !== '' ? $pic : null),
        'due_date'    => $due
    ];
}

// ---------- Aksi ----------

function obsActionList(PDO $pdo) {
    $sceneId = (isset($_GET['scene_id']) && $_GET['scene_id'] !== '') ? (int)$_GET['scene_id'] : null;

    $sql = OBS_SELECT;
    $params = [];
    if ($sceneId !== null) {
        $sql .= ' WHERE o.scene_id = :scene_id';
        $params[':scene_id'] = $sceneId;
    }
    // Open/In Progress dulu, lalu yang due date-nya paling dekat, lalu yang terbaru
    $sql .= " ORDER BY CASE WHEN o.status = 'Closed' THEN 1 ELSE 0 END,
                     (o.due_date IS NULL), o.due_date ASC, o.id DESC";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = array_map('obsDecorate', $stmt->fetchAll(PDO::FETCH_ASSOC));

    $types = [];
    foreach (OBS_TYPES as $name => $color) {
        $types[] = ['name' => $name, 'color' => $color];
    }

    obsRespond([
        'status'   => 'success',
        'data'     => $rows,
        'types'    => $types,
        'statuses' => OBS_STATUSES
    ]);
}

function obsActionDetail(PDO $pdo) {
    $id = (int)$_GET['id'];
    $row = obsFetchOne($pdo, $id);
    if (!$row) {
        throw new ObsInputException('Observation tidak ditemukan.');
    }

    obsRespond([
        'status'  => 'success',
        'data'    => $row,
        'history' => obsFetchHistory($pdo, $row['observation_id'])
    ]);
}

function obsActionSave(PDO $pdo) {
    $input = obsReadInput($pdo);
    $id = (int)($_POST['id'] ?? 0);
    $now = obsNowUtc();

    $hasNewPhoto = isset($_FILES['photo']) && $_FILES['photo']['error'] !== UPLOAD_ERR_NO_FILE;
    $removePhoto = ($_POST['remove_photo'] ?? '') === '1';

    $newPhotoPath = null;
    $newPhotoSize = null;
    if ($hasNewPhoto) {
        $newPhotoPath = obsSavePhoto($_FILES['photo']);
        $newPhotoSize = (int)$_FILES['photo']['size'];
    }

    try {
        // Mode edit: ambil data lama
        $old = null;
        if ($id > 0) {
            $stmt = $pdo->prepare('SELECT * FROM observations WHERE id = ?');
            $stmt->execute([$id]);
            $old = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$old) {
                throw new ObsInputException('Observation yang akan diedit tidak ditemukan.');
            }
        }

        $pdo->beginTransaction();

        $titleOrDesc = $input['title'] . ' ' . ($input['description'] ?? '');

        if ($old) {
            $statusChanged = $old['status'] !== $input['status'];
            $statusChangedAt = $statusChanged ? $now : ($old['status_change_date'] ?: $now);

            $stmt = $pdo->prepare("UPDATE observations SET
                    scene_id = :scene_id, type = :type, title = :title,
                    detailed_description = :description, pitch = :pitch, yaw = :yaw,
                    status = :status, status_change_date = :status_changed_at,
                    person_in_charge = :pic, due_date = :due_date,
                    title_or_description = :title_or_description, updated_at = :updated_at
                WHERE id = :id");
            $stmt->execute([
                ':scene_id'            => $input['scene_id'],
                ':type'                => $input['type'],
                ':title'               => $input['title'],
                ':description'         => $input['description'],
                ':pitch'               => $input['pitch'],
                ':yaw'                 => $input['yaw'],
                ':status'              => $input['status'],
                ':status_changed_at'   => $statusChangedAt,
                ':pic'                 => $input['pic'],
                ':due_date'            => $input['due_date'],
                ':title_or_description' => $titleOrDesc,
                ':updated_at'          => $now,
                ':id'                  => $id
            ]);
            $observationId = $old['observation_id'];

            if ($statusChanged) {
                obsLogStatus($pdo, $observationId, $input['status'], $now);
            }

            if ($hasNewPhoto || $removePhoto) {
                obsReplaceAttachments($pdo, $observationId,
                    $hasNewPhoto ? $newPhotoPath : null,
                    $hasNewPhoto ? $newPhotoSize : null,
                    $now);
            }
            $message = 'Observation berhasil diperbarui!';
        } else {
            $observationId = obsNewPublicId($pdo);

            $stmt = $pdo->prepare("INSERT INTO observations
                    (observation_id, scene_id, type, status, status_change_date, title,
                     person_in_charge, due_date, detailed_description, pitch, yaw,
                     created_by, created_at, updated_at, title_or_description)
                VALUES
                    (:observation_id, :scene_id, :type, :status, :status_change_date, :title,
                     :pic, :due_date, :description, :pitch, :yaw,
                     :created_by, :created_at, :updated_at, :title_or_description)");
            $stmt->execute([
                ':observation_id'       => $observationId,
                ':scene_id'             => $input['scene_id'],
                ':type'                 => $input['type'],
                ':status'               => $input['status'],
                ':status_change_date'   => $now,
                ':title'                => $input['title'],
                ':pic'                  => $input['pic'],
                ':due_date'             => $input['due_date'],
                ':description'          => $input['description'],
                ':pitch'                => $input['pitch'],
                ':yaw'                  => $input['yaw'],
                ':created_by'           => obsCurrentUser(),
                ':created_at'           => $now,
                ':updated_at'           => $now,
                ':title_or_description' => $titleOrDesc
            ]);
            $id = (int)$pdo->lastInsertId();

            obsLogStatus($pdo, $observationId, $input['status'], $now);

            if ($newPhotoPath !== null) {
                $pdo->prepare('INSERT INTO observation_attachments
                        (observation_id, file_path, file_size, created_at)
                    VALUES (?, ?, ?, ?)')
                    ->execute([$observationId, $newPhotoPath, $newPhotoSize, $now]);
            }
            $message = 'Observation berhasil disimpan!';
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        // Database gagal: buang foto baru agar tidak jadi file yatim
        obsDeletePhoto($newPhotoPath);
        if ($e instanceof ObsInputException) {
            throw $e;
        }
        error_log('[observationController] ' . $e->getMessage());
        obsRespond(['status' => 'error', 'message' => 'Terjadi kesalahan pada server.'], 500);
    }

    obsRespond([
        'status'  => 'success',
        'message' => $message,
        'data'    => obsFetchOne($pdo, $id)
    ]);
}

function obsActionSetStatus(PDO $pdo) {
    $id = (int)($_POST['id'] ?? 0);
    $status = $_POST['status'] ?? '';
    if (!in_array($status, OBS_STATUSES, true)) {
        throw new ObsInputException('Status tidak valid.');
    }

    $stmt = $pdo->prepare('SELECT status, observation_id FROM observations WHERE id = ?');
    $stmt->execute([$id]);
    $old = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$old) {
        throw new ObsInputException('Observation tidak ditemukan.');
    }

    if ($old['status'] !== $status) {
        $now = obsNowUtc();
        $stmt = $pdo->prepare('UPDATE observations SET status = ?, status_change_date = ?, updated_at = ? WHERE id = ?');
        $stmt->execute([$status, $now, $now, $id]);
        obsLogStatus($pdo, $old['observation_id'], $status, $now);
    }

    obsRespond([
        'status'  => 'success',
        'message' => 'Status diperbarui.',
        'data'    => obsFetchOne($pdo, $id)
    ]);
}

function obsActionDelete(PDO $pdo) {
    $id = (int)($_POST['id'] ?? 0);

    $stmt = $pdo->prepare('SELECT observation_id FROM observations WHERE id = ?');
    $stmt->execute([$id]);
    $observationId = $stmt->fetchColumn();
    if ($observationId === false) {
        throw new ObsInputException('Observation tidak ditemukan.');
    }

    // Ambil path foto sebelum barisnya dihapus (CASCADE menghapus barisan attachment)
    $stmt = $pdo->prepare('SELECT file_path FROM observation_attachments WHERE observation_id = ?');
    $stmt->execute([$observationId]);
    $photoPaths = $stmt->fetchAll(PDO::FETCH_COLUMN);

    $pdo->prepare('DELETE FROM observations WHERE id = ?')->execute([$id]);

    foreach ($photoPaths as $path) {
        obsDeletePhoto($path);
    }

    obsRespond([
        'status'  => 'success',
        'message' => 'Observation berhasil dihapus.'
    ]);
}

// ---------- Router ----------

/**
 * BULK UPDATE (Data Manager): {updates: [{id, type?, status?, title?, pic?, due_date?, description?, pitch?, yaw?}]}
 * Perubahan status otomatis dicatat ke observation_status_history.
 */
function obsActionBulkUpdate(PDO $pdo, array $payload) {
    $updates = is_array($payload['updates'] ?? null) ? $payload['updates'] : [];
    if (!count($updates)) {
        throw new ObsInputException('Tidak ada perubahan untuk disimpan.');
    }

    $saved = 0;
    $savedIds = [];
    $now = obsNowUtc();

    foreach ($updates as $u) {
        $id = (int)($u['id'] ?? 0);
        if ($id <= 0) continue;

        $stmt = $pdo->prepare('SELECT * FROM observations WHERE id = ?');
        $stmt->execute([$id]);
        $old = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$old) continue;

        $set = [];
        $params = [':id' => $id];

        if (array_key_exists('status', $u) && in_array($u['status'], OBS_STATUSES, true) && $u['status'] !== $old['status']) {
            $set[] = 'status = :status';
            $params[':status'] = $u['status'];
            $set[] = 'status_change_date = :scd';
            $params[':scd'] = $now;
        }
        if (array_key_exists('type', $u)) {
            $type = trim((string)$u['type']);
            if ($type === '' || array_key_exists($type, OBS_TYPES)) {
                $set[] = 'type = :type';
                $params[':type'] = $type !== '' ? $type : 'Other';
            }
        }
        foreach (['title', 'pic', 'due_date', 'description'] as $col) {
            if (!array_key_exists($col, $u)) continue;
            $val = trim((string)$u[$col]);
            if ($col === 'title' && $val === '') continue; // title wajib terisi
            $dbCol = $col === 'description' ? 'detailed_description' : ($col === 'pic' ? 'person_in_charge' : $col);
            $set[] = "$dbCol = :$col";
            $params[":$col"] = $val !== '' ? $val : null;
        }
        foreach (['pitch', 'yaw'] as $col) {
            if (!array_key_exists($col, $u) || $u[$col] === '' || $u[$col] === null) continue;
            $set[] = "$col = :$col";
            $params[":$col"] = floatval($u[$col]);
        }

        if (!$set) continue;

        // kolom pencarian gabungan ikut disegarkan
        $newTitle = array_key_exists('title', $u) && trim((string)$u['title']) !== '' ? trim((string)$u['title']) : $old['title'];
        $newDesc  = array_key_exists('description', $u) ? trim((string)$u['description']) : ($old['detailed_description'] ?? '');
        $set[] = 'title_or_description = :tod';
        $params[':tod'] = $newTitle . ' ' . $newDesc;
        $set[] = 'updated_at = :upd';
        $params[':upd'] = $now;

        $pdo->prepare('UPDATE observations SET ' . implode(', ', $set) . ' WHERE id = :id')->execute($params);
        $saved++;
        $savedIds[] = $id;

        if (isset($params[':status'])) {
            obsLogStatus($pdo, $old['observation_id'], $params[':status'], $now);
        }
    }

    $rows = array_map('obsDecorate', array_values(array_filter(array_map(
        fn($id) => obsFetchOne($pdo, $id), $savedIds
    ))));

    obsRespond([
        'status'  => 'success',
        'message' => "$saved observation tersimpan.",
        'data'    => $rows
    ]);
}

try {
    if (!obsCanRead()) {
        obsRespond(['status' => 'error', 'message' => 'Akses ditolak. Silakan login dengan akun yang sudah disetujui.'], 403);
    }

    $pdo = getDBConnection();
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        if (isset($_GET['id']) && $_GET['id'] !== '') {
            obsActionDetail($pdo);
        }
        obsActionList($pdo);
    }

    if ($method === 'POST') {
        if (!obsCanWrite()) {
            obsRespond(['status' => 'error', 'message' => 'Hanya admin dan contributor yang dapat mengubah observation.'], 403);
        }

        // Permintaan JSON (Data Manager bulk save)
        if (strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false) {
            $payload = json_decode(file_get_contents('php://input'), true) ?: [];
            if (($payload['action'] ?? '') === 'bulk_update') {
                obsActionBulkUpdate($pdo, $payload);
            }
            throw new ObsInputException('Aksi JSON tidak dikenal.');
        }

        $action = $_POST['action'] ?? '';
        switch ($action) {
            case 'save':
                obsActionSave($pdo);
                break;
            case 'set_status':
                obsActionSetStatus($pdo);
                break;
            case 'delete':
                obsActionDelete($pdo);
                break;
            default:
                throw new ObsInputException('Aksi tidak dikenal.');
        }
    }

    obsRespond(['status' => 'error', 'message' => 'Metode request tidak didukung.'], 405);
} catch (ObsInputException $e) {
    obsRespond(['status' => 'error', 'message' => $e->getMessage()], 400);
} catch (Throwable $e) {
    error_log('[observationController] ' . $e->getMessage());
    obsRespond(['status' => 'error', 'message' => 'Terjadi kesalahan pada server.'], 500);
}
