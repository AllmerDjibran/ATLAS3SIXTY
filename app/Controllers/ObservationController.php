<?php
// ==========================================
// OBSERVATION CONTROLLER
// GET  [?scene_id=ID]        -> daftar observation + daftar tipe (semua user yang approved)
// GET  ?summary=1            -> jumlah total & belum selesai untuk lencana sidebar
// GET  ?id=ID                -> satu observation + riwayat status (untuk window detail)
// POST action=save|set_status|delete -> hanya admin & contributor yang approved
// ==========================================
require_once __DIR__ . '/../Core/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/uploadMaintenance.php';
require_once __DIR__ . '/../Core/activityLog.php';

header('Content-Type: application/json; charset=utf-8');

const OBS_STATUSES = ['Open', 'In Progress', 'Closed'];

// Tipe harus sama dengan CHECK(type) pada tabel observations di database/schema_mysql.sql.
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
const OBS_MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB
const OBS_MAX_MEDIA       = 5;
const OBS_VIDEO_EXTS      = ['mp4', 'webm', 'mov', 'm4v'];
const OBS_PHOTO_DIR       = 'uploads/observations/';

// Lampiran diagregasi sekali (satu pemindaian tabel), bukan tiga subquery
// berkorelasi per baris. Foto terbaru = path foto dengan id terbesar.
const OBS_MEDIA_JOIN = "LEFT JOIN (
        SELECT oa.observation_id,
               COUNT(*) AS media_count,
               GROUP_CONCAT(oa.file_path ORDER BY oa.id SEPARATOR 0x1f) AS media_paths,
               SUBSTRING_INDEX(GROUP_CONCAT(
                   CASE WHEN LOWER(oa.file_path) LIKE '%.jpg' OR LOWER(oa.file_path) LIKE '%.jpeg'
                          OR LOWER(oa.file_path) LIKE '%.png' OR LOWER(oa.file_path) LIKE '%.webp'
                        THEN oa.file_path END
                   ORDER BY oa.id DESC SEPARATOR 0x1f), 0x1f, 1) AS photo
        FROM observation_attachments oa
        GROUP BY oa.observation_id
    ) oa ON oa.observation_id = o.observation_id";

// Alias kolom dibuat agar frontend tetap memakai nama field form (pic, description, dst.)
const OBS_SELECT = "SELECT o.*,
        o.person_in_charge     AS pic,
        o.detailed_description AS description,
        o.status_change_date   AS status_changed_at,
        o.type                 AS type_name,
        s.scene_id             AS scene_code,
        s.title                AS scene_title,
        s.area                 AS scene_area,
        oa.photo, oa.media_count, oa.media_paths
    FROM observations o
    JOIN scenes s ON s.id = o.scene_id
    " . OBS_MEDIA_JOIN;

// Versi ringkas untuk tabel Data Manager: kolom yang tidak dipakai tabel
// (title_or_description, created_at/updated_at, created_by, duplikat alias)
// tidak dikirim. Nama field yang dipakai UI tetap sama.
const OBS_SELECT_COMPACT = "SELECT o.id, o.observation_id, o.scene_id, o.status, o.type,
        o.title, o.person_in_charge AS pic, o.due_date, o.found_at, o.pitch, o.yaw,
        o.detailed_description AS description,
        o.status_change_date   AS status_changed_at,
        s.scene_id             AS scene_code,
        s.title                AS scene_title,
        s.area                 AS scene_area,
        oa.photo, oa.media_count, oa.media_paths
    FROM observations o
    JOIN scenes s ON s.id = o.scene_id
    " . OBS_MEDIA_JOIN;

// Error karena input user (ditampilkan apa adanya ke user)
class ObsInputException extends Exception {}

// ---------- Helper umum ----------

function obsRespond($payload, $code = null) {
    httpRespond($payload, $code);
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
    $raw = (string) ($row['media_paths'] ?? '');
    unset($row['media_paths']);
    $row['media'] = $raw === '' ? [] : array_values(array_filter(explode(chr(31), $raw), 'strlen'));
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

// ---------- Media (foto/video, tabel observation_attachments) ----------

function obsMediaIsVideo($path) {
    return in_array(strtolower(pathinfo($path, PATHINFO_EXTENSION)), OBS_VIDEO_EXTS, true);
}

// Pengenalan video lewat header kontainer, dipakai saat fileinfo (finfo) tidak
// ada di server: webm = EBML, mp4/mov = box "ftyp" pada offset 4.
function obsLooksVideo(string $tmp, string $ext): bool {
    $head = (string) @file_get_contents($tmp, false, null, 0, 12);
    if ($head === '') return false;
    if ($ext === 'webm') return str_starts_with($head, "\x1A\x45\xDF\xA3");
    return strlen($head) >= 8 && substr($head, 4, 4) === 'ftyp';
}

function obsSaveMedia(array $file, PDO $pdo) {
    if ($file['error'] !== UPLOAD_ERR_OK) {
        throw new ObsInputException('Could not upload media (error code ' . $file['error'] . ').');
    }

    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    $info = @getimagesize($file['tmp_name']);

    if ($info !== false) {
        if ($file['size'] > OBS_MAX_PHOTO_BYTES) {
            throw new ObsInputException('Photos can be at most 8 MB.');
        }
        $extMap = [
            IMAGETYPE_JPEG => 'jpg',
            IMAGETYPE_PNG  => 'png',
            IMAGETYPE_WEBP => 'webp'
        ];
        if (!isset($extMap[$info[2]])) {
            throw new ObsInputException('Photos must be JPG, PNG, or WEBP.');
        }
        if (!uploadVerifyMime($file['tmp_name'], ['image/jpeg', 'image/png', 'image/webp'])) {
            throw new ObsInputException('Photo content type does not match its extension.');
        }
        $ext = $extMap[$info[2]];
    } else {
        // Bukan gambar: harus video dengan ekstensi & MIME yang diizinkan
        if (!in_array($ext, OBS_VIDEO_EXTS, true)) {
            throw new ObsInputException('Unsupported format. Photos: JPG/PNG/WEBP. Videos: MP4/WEBM/MOV.');
        }
        if ($file['size'] > OBS_MAX_VIDEO_BYTES) {
            throw new ObsInputException('Videos can be at most 25 MB.');
        }
        $mime = null;
        if (function_exists('finfo_open')) {
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            $mime = finfo_file($finfo, $file['tmp_name']);
            finfo_close($finfo);
        }
        if ($mime !== null) {
            if (strpos((string) $mime, 'video/') !== 0) {
                throw new ObsInputException('The file is not a valid video.');
            }
        } elseif (!obsLooksVideo($file['tmp_name'], $ext)) {
            // fileinfo tidak tersedia: tetap periksa header kontainer video
            throw new ObsInputException('The file is not a valid video.');
        }
    }

    if (uploadQuotaExceeded((int) $file['size'])) {
        throw new ObsInputException('Upload storage is full. Delete old media or contact the administrator.', 413);
    }

    $dir = ATLAS_ROOT . '/' . OBS_PHOTO_DIR;
    if (!is_dir($dir) && !mkdir($dir, 0755, true)) {
        throw new ObsInputException('Could not create the media upload folder.');
    }

    $name = 'obs_' . bin2hex(random_bytes(10)) . '.' . $ext;
    if (!move_uploaded_file($file['tmp_name'], $dir . $name)) {
        throw new ObsInputException('Could not save the uploaded media.');
    }

    $relativePath = OBS_PHOTO_DIR . $name;
    uploadLogEvent($pdo, 'upload', $relativePath, (int) $file['size']);
    return $relativePath;
}

// Path absolut file media bila benar-benar berada di dalam folder upload observation
// (mencegah path seperti uploads/observations/../../database/database.db), atau false.
function obsMediaRealPath($path) {
    if (!is_string($path) || strpos($path, OBS_PHOTO_DIR) !== 0) {
        return false;
    }
    $base = realpath(ATLAS_ROOT . '/' . OBS_PHOTO_DIR);
    $real = realpath(ATLAS_ROOT . '/' . $path);
    if ($base === false || $real === false || !is_file($real)
        || strpos($real, $base . DIRECTORY_SEPARATOR) !== 0) {
        return false;
    }
    return $real;
}

function obsDeletePhoto($path, PDO $pdo) {
    if (obsMediaRealPath($path) !== false) uploadDeleteUnreferenced($pdo, (string) $path);
}

// Samuaikan lampiran observation dengan daftar path final: hapus yang tidak
// ada di daftar, tambahkan yang baru. Dipanggil hanya saat form mengirim media.
function obsSyncAttachments(PDO $pdo, $observationId, array $finalPaths, $now) {
    $final = array_values(array_unique($finalPaths));
    if (count($final) > OBS_MAX_MEDIA) {
        throw new ObsInputException('At most ' . OBS_MAX_MEDIA . ' media per observation.');
    }

    foreach ($final as $p) {
        if (obsMediaRealPath($p) === false) {
            throw new ObsInputException('Invalid media: ' . basename($p));
        }
    }

    $stmt = $pdo->prepare('SELECT file_path FROM observation_attachments WHERE observation_id = ?');
    $stmt->execute([$observationId]);
    $current = $stmt->fetchAll(PDO::FETCH_COLUMN);

    $del = $pdo->prepare('DELETE FROM observation_attachments WHERE observation_id = ? AND file_path = ?');
    foreach (array_diff($current, $final) as $p) {
        $del->execute([$observationId, $p]);
    }

    $ins = $pdo->prepare('INSERT INTO observation_attachments
            (observation_id, file_path, file_size, created_at)
        VALUES (?, ?, ?, ?)');
    foreach (array_diff($final, $current) as $p) {
        $size = @filesize(ATLAS_ROOT . '/' . $p) ?: null;
        $ins->execute([$observationId, $p, $size, $now]);
    }
    return array_values(array_diff($current, $final));
}

// Daftar media (path + tipe + nama) untuk satu observation
function obsFetchMedia(PDO $pdo, $observationId) {
    $stmt = $pdo->prepare('SELECT file_path FROM observation_attachments WHERE observation_id = ? ORDER BY id');
    $stmt->execute([$observationId]);
    return array_map(function ($p) {
        return [
            'path' => $p,
            'name' => basename($p),
            'type' => obsMediaIsVideo($p) ? 'video' : 'image'
        ];
    }, $stmt->fetchAll(PDO::FETCH_COLUMN));
}

// ---------- Validasi input form ----------

function obsReadInput(PDO $pdo) {
    $title = trim($_POST['title'] ?? '');
    if ($title === '') {
        throw new ObsInputException('Title is required.');
    }
    if (strlen($title) > 200) {
        throw new ObsInputException('Title can be at most 200 characters.');
    }

    $description = trim($_POST['description'] ?? '');
    if (strlen($description) > 5000) {
        throw new ObsInputException('Description can be at most 5000 characters.');
    }

    // Scene
    $sceneId = (int)($_POST['scene_id'] ?? 0);
    $stmt = $pdo->prepare('SELECT id FROM scenes WHERE id = ?');
    $stmt->execute([$sceneId]);
    if (!$stmt->fetchColumn()) {
        throw new ObsInputException('Scene not found.', 404);
    }

    // Posisi marker
    $pitchRaw = $_POST['pitch'] ?? '';
    $yawRaw   = $_POST['yaw'] ?? '';
    if (!is_numeric($pitchRaw) || !is_numeric($yawRaw)) {
        throw new ObsInputException('The marker position (pitch/yaw) must be set from the viewer.');
    }
    $pitch = (float)$pitchRaw;
    $yaw   = (float)$yawRaw;
    if ($pitch < -90 || $pitch > 90) {
        throw new ObsInputException('Pitch must be between -90 and 90.');
    }
    $yaw = fmod(fmod($yaw, 360) + 360, 360);

    // Status
    $status = $_POST['status'] ?? 'Open';
    if (!in_array($status, OBS_STATUSES, true)) {
        throw new ObsInputException('Invalid status.');
    }

    // Tipe (opsional; harus salah satu CHECK(type) tabel observations)
    $type = trim($_POST['type'] ?? '');
    if ($type !== '' && !array_key_exists($type, OBS_TYPES)) {
        throw new ObsInputException('Unknown observation type.');
    }

    // PIC (opsional)
    $pic = trim($_POST['pic'] ?? '');
    if (strlen($pic) > 100) {
        throw new ObsInputException('PIC can be at most 100 characters.');
    }

    // Due date (opsional, format YYYY-MM-DD)
    $due = trim($_POST['due_date'] ?? '');
    if ($due !== '') {
        $d = DateTime::createFromFormat('Y-m-d', $due);
        if (!$d || $d->format('Y-m-d') !== $due) {
            throw new ObsInputException('Invalid due date format.');
        }
    } else {
        $due = null;
    }

    // Waktu temuan (opsional): UTC 'Y-m-d H:i:s', browser yang mengubah jam lokal ke UTC.
    // Kosong: data baru memakai waktu input, edit mempertahankan nilai lama.
    $found = trim($_POST['found_at'] ?? '');
    if ($found !== '') {
        $utc = new DateTimeZone('UTC');
        $f = DateTime::createFromFormat('!Y-m-d H:i:s', $found, $utc);
        if (!$f || $f->format('Y-m-d H:i:s') !== $found) {
            throw new ObsInputException('Invalid found date format.');
        }
        // Toleransi 5 menit untuk selisih jam PC pengguna dengan server.
        if ($f->getTimestamp() > time() + 300) {
            throw new ObsInputException('The found date cannot be in the future.');
        }
        if ($f < new DateTime('2000-01-01 00:00:00', $utc)) {
            throw new ObsInputException('The found date cannot be before 2000.');
        }
    } else {
        $found = null;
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
        'due_date'    => $due,
        'found_at'    => $found
    ];
}

// ---------- Aksi ----------

function obsTypeList() {
    $types = [];
    foreach (OBS_TYPES as $name => $color) {
        $types[] = ['name' => $name, 'color' => $color];
    }
    return $types;
}

function obsActionList(PDO $pdo) {
    $sceneId = (isset($_GET['scene_id']) && $_GET['scene_id'] !== '') ? (int)$_GET['scene_id'] : null;
    $compact = $sceneId === null && ($_GET['compact'] ?? '') === '1';

    $sql = $compact ? OBS_SELECT_COMPACT : OBS_SELECT;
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

    // Daftar seluruh observation bisa ratusan ribu baris. Kirim per baris agar
    // memori server tidak menampung seluruh payload sekaligus.
    if ($sceneId === null) {
        $rows = (function () use ($stmt) {
            while (($row = $stmt->fetch(PDO::FETCH_ASSOC)) !== false) {
                yield obsDecorate($row);
            }
        })();
        httpRespondRows(['status' => 'success'], $rows, [
            'types'    => obsTypeList(),
            'statuses' => OBS_STATUSES
        ]);
    }

    $rows = array_map('obsDecorate', $stmt->fetchAll(PDO::FETCH_ASSOC));

    obsRespond([
        'status'   => 'success',
        'data'     => $rows,
        'types'    => obsTypeList(),
        'statuses' => OBS_STATUSES
    ]);
}

// Hanya daftar tipe/status (tanpa baris observation). Dipakai frontend yang
// cuma butuh opsi form, agar tidak mengunduh seluruh observation.
function obsActionMeta() {
    obsRespond([
        'status'   => 'success',
        'types'    => obsTypeList(),
        'statuses' => OBS_STATUSES
    ]);
}

// Hitungan untuk lencana sidebar; menghindari mengirim seluruh daftar observation.
function obsActionSummary(PDO $pdo) {
    $row = $pdo->query("SELECT COUNT(*) AS total,
                               COALESCE(SUM(CASE WHEN status <> 'Closed' THEN 1 ELSE 0 END), 0) AS open
                        FROM observations")->fetch(PDO::FETCH_ASSOC);
    obsRespond([
        'status'   => 'success',
        'data'     => ['total' => (int)$row['total'], 'open' => (int)$row['open']],
        'types'    => obsTypeList(),
        'statuses' => OBS_STATUSES
    ]);
}

function obsActionDetail(PDO $pdo) {
    $id = (int)$_GET['id'];
    $row = obsFetchOne($pdo, $id);
    if (!$row) {
        throw new ObsInputException('Observation not found.', 404);
    }

    $row['media'] = obsFetchMedia($pdo, $row['observation_id']);

    obsRespond([
        'status'  => 'success',
        'data'    => $row,
        'history' => obsFetchHistory($pdo, $row['observation_id'])
    ]);
}

// Unggah satu file media (foto/video) sebelum save; mengembalikan path tersimpan
function obsActionUploadMedia(PDO $pdo) {
    // Bersihkan unggahan yang ditinggalkan (form dibatalkan) setelah 24 jam,
    // maksimal sekali per jam agar unggahan berikutnya tidak menunggu scan folder.
    if (uploadCleanupDue($pdo)) {
        try {
            uploadDeleteOrphanFiles($pdo, 86400);
        } catch (Throwable $e) {
            error_log('[observationController] Cleanup media gagal: ' . $e->getMessage());
        }
    }

    if (!isset($_FILES['file'])) {
        throw new ObsInputException('No file was uploaded.', 422);
    }
    $path = obsSaveMedia($_FILES['file'], $pdo);
    obsRespond(['status' => 'success', 'message' => 'Media uploaded successfully.', 'path' => $path]);
}

function obsActionSave(PDO $pdo) {
    $input = obsReadInput($pdo);
    $id = (int)($_POST['id'] ?? 0);
    $now = obsNowUtc();

    // Media dikirim dua tahap: file sudah diunggah lewat action=upload_media,
    // form save hanya mengirim daftar path final (media_paths[]) + flag sinkron.
    $removedMedia = [];
    $hasMediaSync = isset($_POST['has_media_field']);
    $mediaPaths = $_POST['media_paths'] ?? [];
    if (!is_array($mediaPaths)) {
        $mediaPaths = [];
    }
    $mediaPaths = array_values(array_filter(array_map('strval', $mediaPaths), function ($p) {
        return $p !== '';
    }));

    try {
        // Mode edit: ambil data lama
        $old = null;
        if ($id > 0) {
            $stmt = $pdo->prepare('SELECT * FROM observations WHERE id = ?');
            $stmt->execute([$id]);
            $old = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$old) {
                throw new ObsInputException('The observation to edit was not found.', 404);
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
                    found_at = COALESCE(:found_at, found_at),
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
                ':found_at'            => $input['found_at'],
                ':title_or_description' => $titleOrDesc,
                ':updated_at'          => $now,
                ':id'                  => $id
            ]);
            $observationId = $old['observation_id'];

            if ($statusChanged) {
                obsLogStatus($pdo, $observationId, $input['status'], $now);
            }

            if ($hasMediaSync) {
                $removedMedia = obsSyncAttachments($pdo, $observationId, $mediaPaths, $now);
            }
            $message = 'Observation updated successfully.';
        } else {
            $observationId = obsNewPublicId($pdo);

            $stmt = $pdo->prepare("INSERT INTO observations
                    (observation_id, scene_id, type, status, status_change_date, title,
                     person_in_charge, due_date, detailed_description, pitch, yaw,
                     created_by, created_at, found_at, updated_at, title_or_description)
                VALUES
                    (:observation_id, :scene_id, :type, :status, :status_change_date, :title,
                     :pic, :due_date, :description, :pitch, :yaw,
                     :created_by, :created_at, :found_at, :updated_at, :title_or_description)");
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
                ':found_at'             => $input['found_at'] ?? $now,
                ':updated_at'           => $now,
                ':title_or_description' => $titleOrDesc
            ]);
            $id = (int)$pdo->lastInsertId();

            obsLogStatus($pdo, $observationId, $input['status'], $now);

            if ($hasMediaSync && count($mediaPaths) > 0) {
                $removedMedia = obsSyncAttachments($pdo, $observationId, $mediaPaths, $now);
            }
            $message = 'Observation added successfully.';
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ($e instanceof ObsInputException) {
            throw $e;
        }
        error_log('[observationController] ' . $e->getMessage());
        obsRespond(['status' => 'error', 'message' => 'A server error occurred.'], 500);
    }

    foreach ($removedMedia as $path) obsDeletePhoto($path, $pdo);

    activityLog($pdo, 'observation', $old ? 'observation.update' : 'observation.create',
        ($old ? 'Updated' : 'Added') . " observation '{$input['title']}'.",
        [
            'title' => $input['title'],
            'scene_id' => $input['scene_id'],
            'type' => $input['type'],
            'status' => $input['status'],
            'pic' => $input['pic'],
        ], [
            'severity' => ($old && $old['status'] !== $input['status']) ? 'warning' : 'info',
            'entity' => 'temuan',
            'entity_id' => (string) $observationId,
        ]);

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
        throw new ObsInputException('Invalid status.');
    }

    $stmt = $pdo->prepare('SELECT status, observation_id FROM observations WHERE id = ?');
    $stmt->execute([$id]);
    $old = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$old) {
        throw new ObsInputException('Observation not found.', 404);
    }

    if ($old['status'] !== $status) {
        $now = obsNowUtc();
        // Status, riwayat status, dan log audit disimpan atomik.
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('UPDATE observations SET status = ?, status_change_date = ?, updated_at = ? WHERE id = ?');
            $stmt->execute([$status, $now, $now, $id]);
            obsLogStatus($pdo, $old['observation_id'], $status, $now);

            activityLog($pdo, 'observation', 'observation.status',
                "Changed status of observation '{$old['observation_id']}' to $status.",
                ['from' => $old['status'], 'to' => $status], [
                    'severity' => 'warning',
                    'entity' => 'temuan',
                    'entity_id' => (string) $old['observation_id'],
                ]);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
    }

    obsRespond([
        'status'  => 'success',
        'message' => 'Observation status updated successfully.',
        'data'    => obsFetchOne($pdo, $id)
    ]);
}

function obsActionDelete(PDO $pdo) {
    $id = (int)($_POST['id'] ?? 0);

    $stmt = $pdo->prepare('SELECT observation_id, title FROM observations WHERE id = ?');
    $stmt->execute([$id]);
    $deletedObs = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$deletedObs) {
        throw new ObsInputException('Observation not found.', 404);
    }
    $observationId = $deletedObs['observation_id'];

    // Ambil path foto sebelum barisnya dihapus (CASCADE menghapus barisan attachment)
    $stmt = $pdo->prepare('SELECT file_path FROM observation_attachments WHERE observation_id = ?');
    $stmt->execute([$observationId]);
    $photoPaths = $stmt->fetchAll(PDO::FETCH_COLUMN);

    $pdo->prepare('DELETE FROM observations WHERE id = ?')->execute([$id]);

    foreach ($photoPaths as $path) {
        obsDeletePhoto($path, $pdo);
    }

    activityLog($pdo, 'observation', 'observation.delete',
        "Deleted observation '{$deletedObs['title']}'.",
        ['title' => $deletedObs['title']], [
            'severity' => 'warning',
            'entity' => 'temuan',
            'entity_id' => (string) $observationId,
        ]);

    obsRespond([
        'status'  => 'success',
        'message' => 'Observation deleted successfully.'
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
        throw new ObsInputException('No changes to save.', 422);
    }
    if (count($updates) > 500) {
        throw new ObsInputException('At most 500 observations per bulk save.', 422);
    }

    $saved = 0;
    $savedIds = [];
    $now = obsNowUtc();

    // Ambil semua baris lama dalam beberapa query, bukan satu SELECT per baris.
    $oldById = [];
    $ids = array_values(array_unique(array_filter(array_map(
        fn($u) => (int) ($u['id'] ?? 0), $updates
    ), fn($id) => $id > 0)));
    foreach (array_chunk($ids, 400) as $chunk) {
        $in = implode(',', array_fill(0, count($chunk), '?'));
        $stmt = $pdo->prepare("SELECT * FROM observations WHERE id IN ($in)");
        $stmt->execute($chunk);
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $oldById[(int) $row['id']] = $row;
        }
    }

    $pdo->beginTransaction();
    $updateStmts = [];
    try {
        foreach ($updates as $u) {
            $id = (int)($u['id'] ?? 0);
            if ($id <= 0) continue;

            $old = $oldById[$id] ?? null;
            if (!$old) continue;

            $set = [];
            $params = [':id' => $id];

            if (array_key_exists('status', $u)) {
                if (!in_array($u['status'], OBS_STATUSES, true)) {
                    throw new ObsInputException('Invalid observation status.', 422);
                }
                if ($u['status'] !== $old['status']) {
                    $set[] = 'status = :status';
                    $params[':status'] = $u['status'];
                    $set[] = 'status_change_date = :scd';
                    $params[':scd'] = $now;
                }
            }
            if (array_key_exists('type', $u)) {
                $type = trim((string)$u['type']);
                if ($type === '') $type = 'Other';
                if (!array_key_exists($type, OBS_TYPES)) {
                    throw new ObsInputException('Unknown observation type.', 422);
                }
                $set[] = 'type = :type';
                $params[':type'] = $type;
            }
            foreach (['title', 'pic', 'due_date', 'description'] as $col) {
                if (!array_key_exists($col, $u)) continue;
                $val = trim((string)$u[$col]);
                if ($col === 'title') {
                    if ($val === '') throw new ObsInputException('Title is required.', 422);
                    if (strlen($val) > 200) throw new ObsInputException('Title can be at most 200 characters.', 422);
                }
                if ($col === 'description' && strlen($val) > 5000) {
                    throw new ObsInputException('Description can be at most 5000 characters.', 422);
                }
                if ($col === 'pic' && strlen($val) > 100) {
                    throw new ObsInputException('PIC can be at most 100 characters.', 422);
                }
                if ($col === 'due_date' && $val !== '') {
                    $d = DateTime::createFromFormat('Y-m-d', $val);
                    if (!$d || $d->format('Y-m-d') !== $val) {
                        throw new ObsInputException('Invalid due date format.', 422);
                    }
                }
                $dbCol = $col === 'description' ? 'detailed_description' : ($col === 'pic' ? 'person_in_charge' : $col);
                $set[] = "$dbCol = :$col";
                $params[":$col"] = $val !== '' ? $val : null;
            }
            foreach (['pitch', 'yaw'] as $col) {
                if (!array_key_exists($col, $u) || $u[$col] === '' || $u[$col] === null) continue;
                if (!is_numeric($u[$col])) {
                    throw new ObsInputException('Pitch/yaw position must be numbers.', 422);
                }
                $angle = (float)$u[$col];
                if ($col === 'pitch' && ($angle < -90 || $angle > 90)) {
                    throw new ObsInputException('Pitch must be between -90 and 90.', 422);
                }
                if ($col === 'yaw') $angle = fmod(fmod($angle, 360) + 360, 360);
                $set[] = "$col = :$col";
                $params[":$col"] = $angle;
            }

            if (!$set) continue;

            // kolom pencarian gabungan ikut disegarkan
            $newTitle = array_key_exists('title', $u) ? trim((string)$u['title']) : $old['title'];
            $newDesc  = array_key_exists('description', $u) ? trim((string)$u['description']) : ($old['detailed_description'] ?? '');
            $set[] = 'title_or_description = :tod';
            $params[':tod'] = $newTitle . ' ' . $newDesc;
            $set[] = 'updated_at = :upd';
            $params[':upd'] = $now;

            // Prepared statement dipakai ulang untuk bentuk UPDATE yang sama.
            $cacheKey = implode('|', array_keys($params));
            if (!isset($updateStmts[$cacheKey])) {
                $updateStmts[$cacheKey] = $pdo->prepare('UPDATE observations SET ' . implode(', ', $set) . ' WHERE id = :id');
            }
            $updateStmts[$cacheKey]->execute($params);
            $saved++;
            $savedIds[] = $id;

            if (isset($params[':status'])) {
                obsLogStatus($pdo, $old['observation_id'], $params[':status'], $now);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    activityLog($pdo, 'observation', 'observation.bulk_update',
        'Updated ' . atlasPlural($saved, 'observation', 'observations') . ' at once.',
        [
            'rows' => $saved,
            'ids' => array_slice(array_values(array_unique(array_filter(array_map(
                fn($id) => $oldById[$id]['observation_id'] ?? null,
                $savedIds
            )))), 0, 100),
        ], ['entity' => 'temuan']);

    // Ambil hasil akhir sekaligus, bukan satu query per baris.
    $rows = [];
    if ($savedIds) {
        $byId = [];
        foreach (array_chunk(array_values(array_unique($savedIds)), 400) as $chunk) {
            $in = implode(',', array_fill(0, count($chunk), '?'));
            $stmt = $pdo->prepare(OBS_SELECT . " WHERE o.id IN ($in)");
            $stmt->execute($chunk);
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $byId[(int) $row['id']] = obsDecorate($row);
            }
        }
        foreach ($savedIds as $id) {
            if (isset($byId[$id])) $rows[] = $byId[$id];
        }
    }

    obsRespond([
        'status'  => 'success',
        'message' => 'Observation updated successfully (' . atlasPlural($saved, 'row', 'rows') . ').',
        'data'    => $rows
    ]);
}

try {
    if (!isset($_SESSION['user'])) {
        obsRespond(['status' => 'error', 'message' => 'Please sign in first.'], 401);
    }

    if (!obsCanRead()) {
        obsRespond(['status' => 'error', 'message' => 'Access denied. Please sign in with an approved account.'], 403);
    }

    $pdo = getDBConnection();
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        // GET tidak menulis sesi; lepas lock agar request paralel tidak antre.
        session_write_close();

        if (isset($_GET['summary']) && $_GET['summary'] === '1') {
            obsActionSummary($pdo);
        }
        if (isset($_GET['meta']) && !in_array($_GET['meta'], ['', '0'], true)) {
            obsActionMeta();
        }
        if (isset($_GET['id']) && $_GET['id'] !== '') {
            obsActionDetail($pdo);
        }
        obsActionList($pdo);
    }

    if ($method === 'POST') {
        if (!isset($_SESSION['user'])) {
            obsRespond(['status' => 'error', 'message' => 'Please sign in first.'], 401);
        }
        if (!obsCanWrite()) {
            obsRespond(['status' => 'error', 'message' => 'Only admins and contributors can change observations.'], 403);
        }

        // Unggah media bisa lama; lepas lock sesi agar tab lain tidak tertahan.
        session_write_close();

        // Permintaan JSON (Data Manager bulk save)
        if (strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false) {
            $payload = json_decode(file_get_contents('php://input'), true) ?: [];
            if (($payload['action'] ?? '') === 'bulk_update') {
                obsActionBulkUpdate($pdo, $payload);
            }
            throw new ObsInputException('Unknown JSON action.', 405);
        }

        $action = $_POST['action'] ?? '';
        switch ($action) {
            case 'save':
                obsActionSave($pdo);
                break;
            case 'upload_media':
                obsActionUploadMedia($pdo);
                break;
            case 'set_status':
                obsActionSetStatus($pdo);
                break;
            case 'delete':
                obsActionDelete($pdo);
                break;
            default:
                throw new ObsInputException('Unknown action.', 405);
        }
    }

    obsRespond(['status' => 'error', 'message' => 'Request method not supported.'], 405);
} catch (ObsInputException $e) {
    $code = (int) $e->getCode();
    obsRespond(['status' => 'error', 'message' => $e->getMessage()], ($code >= 400 && $code <= 599) ? $code : 422);
} catch (Throwable $e) {
    error_log('[observationController] ' . $e->getMessage());
    obsRespond(['status' => 'error', 'message' => 'A server error occurred.'], 500);
}
