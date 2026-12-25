<?php
// ==========================================
// TAG CONTROLLER (Info Tag / Equipment Tag)
// GET  ?scene_id=ID      -> daftar tag milik satu scene
// GET  ?all=1            -> daftar semua tag + judul scene (untuk Tag Editor)
// POST                   -> create/update satu tag (admin & contributor approved)
// POST action=bulk_update (JSON) -> simpan banyak edit sekaligus (Tag Editor)
// DELETE id=...          -> hapus tag (admin & contributor approved)
// ==========================================
require_once __DIR__ . '/../Core/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/uploadMaintenance.php';
require_once __DIR__ . '/../Core/activityLog.php';

header('Content-Type: application/json; charset=utf-8');

const TAG_SELECT = "SELECT t.*, s.scene_id AS scene_code, s.title AS scene_title
    FROM tags t
    JOIN scenes s ON s.id = t.scene_id";

function tagRespond($payload, $code = null) {
    httpRespond($payload, $code);
}

function tagCanRead() {
    return ($_SESSION['status'] ?? 'guest') === 'approved' && isset($_SESSION['user']);
}

function tagCanWrite() {
    return ($_SESSION['status'] ?? 'guest') === 'approved'
        && in_array($_SESSION['role'] ?? 'guest', ['admin', 'contributor'], true);
}

function sceneExists(PDO $pdo, $id) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM scenes WHERE id = ?");
    $stmt->execute([$id]);
    return $stmt->fetchColumn() > 0;
}

// Ambil satu field teks dari POST, trim; string kosong disimpan sebagai NULL agar rapi
function tagField($key, $maxLength = null) {
    $value = trim($_POST[$key] ?? '');
    if ($value === '') return null;
    if ($maxLength !== null) $value = mb_substr($value, 0, $maxLength);
    return $value;
}

// URL untuk link/datasheet: hanya http(s):// atau path relatif. Skema lain
// (javascript:, data:, dst.) dan karakter kontrol ditolak. Aturan sama dengan
// atlasSafeUrl() di js/atlas/utils.js. Return nilai asli, null, atau false (ditolak).
function tagSafeUrl($value) {
    if ($value === null || $value === '') return null;
    if (preg_match('/[\x00-\x1F\x7F]/', $value)) return false;
    if (preg_match('#^https?://#i', $value)) return $value;
    $head = substr($value, 0, strcspn($value, '/?#'));
    return strpos($head, ':') === false ? $value : false;
}

const TAG_URL_ERROR = 'Link and datasheet must be http:// or https:// addresses.';

// Pitch wajib -90..90, yaw dinormalisasi ke 0..360 (sama dengan observation).
// Return false bila nilai tidak valid; null bila kosong dan allowNull=true.
function tagAngle($value, bool $isPitch, bool $allowNull = false) {
    if ($value === null || $value === '') {
        return $allowNull ? null : false;
    }
    if (!is_numeric($value)) return false;
    $angle = (float) $value;
    if ($isPitch && ($angle < -90 || $angle > 90)) return false;
    if (!$isPitch) $angle = fmod(fmod($angle, 360) + 360, 360);
    return $angle;
}

// Ambang stale PI per tag (menit). Kosong = null (pakai default global),
// false bila bukan angka atau di luar 1..10080 menit (7 hari).
function tagStaleMinutes($value) {
    if ($value === null || trim((string) $value) === '') return null;
    if (!is_numeric($value)) return false;
    $minutes = (int) $value;
    if ($minutes < 1 || $minutes > 10080) return false;
    return $minutes;
}

$pdo = getDBConnection();
$method = $_SERVER['REQUEST_METHOD'];

try {
    if ($method === 'GET') {
        if (!isset($_SESSION['user'])) {
            tagRespond(['status' => 'error', 'message' => 'Please sign in first.'], 401);
        }
        if (!tagCanRead()) {
            tagRespond(['status' => 'error', 'message' => 'You do not have access to read tags.'], 403);
        }

        // GET tidak menulis sesi; lepas lock agar request paralel tidak antre.
        session_write_close();

        if (isset($_GET['all']) && $_GET['all'] === '1') {
            // Tag Editor bisa memuat puluhan ribu tag; stream per baris agar
            // memori tidak menampung seluruh payload sekaligus.
            $stmt = $pdo->query(TAG_SELECT . ' ORDER BY t.scene_id, t.id');
            $stmt->setFetchMode(PDO::FETCH_ASSOC);
            httpRespondRows(['status' => 'success'], $stmt);
        }

        $sceneId = isset($_GET['scene_id']) ? intval($_GET['scene_id']) : 0;
        if ($sceneId <= 0) {
            tagRespond(['status' => 'error', 'message' => 'Invalid scene ID.'], 422);
        }

        $stmt = $pdo->prepare(TAG_SELECT . ' WHERE t.scene_id = :scene_id ORDER BY t.id');
        $stmt->execute([':scene_id' => $sceneId]);
        tagRespond(['status' => 'success', 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    }

    if ($method === 'POST') {
        if (!isset($_SESSION['user'])) {
            tagRespond(['status' => 'error', 'message' => 'Please sign in first.'], 401);
        }
        if (!tagCanWrite()) {
            tagRespond(['status' => 'error', 'message' => 'Only admins/contributors can change tags.'], 403);
        }

        // Unggah datasheet bisa lama; lepas lock sesi agar tab lain tidak tertahan.
        session_write_close();

        // --- Unggah datasheet PDF (dipanggil sebelum save tag) ---
        if (($_POST['action'] ?? '') === 'upload_datasheet') {
            $file = $_FILES['datasheet'] ?? null;
            if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
                tagRespond(['status' => 'error', 'message' => 'No datasheet file was uploaded.'], 422);
            }
            if ($file['size'] > 20 * 1024 * 1024) {
                tagRespond(['status' => 'error', 'message' => 'Datasheets can be at most 20 MB.'], 422);
            }
            if (strtolower(pathinfo($file['name'], PATHINFO_EXTENSION)) !== 'pdf') {
                tagRespond(['status' => 'error', 'message' => 'The datasheet must be a PDF file.'], 422);
            }
            if (substr((string) @file_get_contents($file['tmp_name'], false, null, 0, 5), 0, 5) !== '%PDF-') {
                tagRespond(['status' => 'error', 'message' => 'The file is not a valid PDF.'], 422);
            }
            if (!uploadVerifyMime($file['tmp_name'], ['application/pdf'])) {
                tagRespond(['status' => 'error', 'message' => 'File content type does not match (must be PDF).'], 422);
            }
            if (uploadQuotaExceeded((int) $file['size'])) {
                tagRespond(['status' => 'error', 'message' => 'Upload storage is full. Delete old media or contact the administrator.'], 413);
            }
            $dir = ATLAS_ROOT . '/uploads/datasheets/';
            if (!is_dir($dir) && !mkdir($dir, 0755, true)) {
                tagRespond(['status' => 'error', 'message' => 'Could not create the datasheet folder.'], 500);
            }
            $name = 'ds_' . bin2hex(random_bytes(10)) . '.pdf';
            if (!move_uploaded_file($file['tmp_name'], $dir . $name)) {
                tagRespond(['status' => 'error', 'message' => 'Could not save the datasheet.'], 500);
            }
            $relativePath = 'uploads/datasheets/' . $name;
            uploadLogEvent($pdo, 'upload', $relativePath, (int) $file['size']);
            tagRespond(['status' => 'success', 'message' => 'Datasheet uploaded successfully.', 'path' => $relativePath]);
        }

        // --- Bulk update dari Tag Editor (body JSON) ---
        if (strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false) {
            $payload = json_decode(file_get_contents('php://input'), true);
            $updates = $payload['updates'] ?? [];
            if (!is_array($updates) || !count($updates)) {
                tagRespond(['status' => 'error', 'message' => 'No changes to save.'], 422);
            }
            if (count($updates) > 500) {
                tagRespond(['status' => 'error', 'message' => 'At most 500 tags per bulk save.'], 422);
            }

            $editable = ['icon', 'label', 'description', 'link', 'pitch', 'yaw', 'equipment_id',
                'manufacturer', 'model', 'spec', 'location', 'install_date', 'datasheet_url',
                'pi_tag', 'pi_unit', 'pi_var_name', 'pi_stale_minutes'];

            $saved = 0;
            $oldDatasheets = [];
            $pdo->beginTransaction();
            foreach ($updates as $patch) {
                $id = intval($patch['id'] ?? 0);
                if ($id <= 0) continue;

                $sets = [];
                $params = [];
                foreach ($editable as $field) {
                    if (!array_key_exists($field, $patch)) continue;
                    $value = $patch[$field];
                    if (in_array($field, ['pitch', 'yaw'], true)) {
                        $value = tagAngle($value, $field === 'pitch', true);
                        if ($value === false) {
                            $pdo->rollBack();
                            tagRespond(['status' => 'error', 'message' => 'Pitch must be -90..90 and yaw must be a number.'], 422);
                        }
                    } elseif ($field === 'pi_stale_minutes') {
                        $value = tagStaleMinutes($value);
                        if ($value === false) {
                            $pdo->rollBack();
                            tagRespond(['status' => 'error', 'message' => 'PI stale limit must be 1..10080 minutes or left empty.'], 422);
                        }
                    } else {
                        $value = trim((string) ($value ?? ''));
                        $value = $value === '' ? null : $value;
                        if (in_array($field, ['link', 'datasheet_url'], true) && tagSafeUrl($value) === false) {
                            $pdo->rollBack();
                            tagRespond(['status' => 'error', 'message' => TAG_URL_ERROR], 422);
                        }
                    }
                    $sets[] = "$field = :$field";
                    $params[":$field"] = $value;
                }
                if (!$sets) continue;

                if (array_key_exists('datasheet_url', $patch)) {
                    $old = $pdo->prepare('SELECT datasheet_url FROM tags WHERE id = ?');
                    $old->execute([$id]);
                    $oldDatasheets[] = (string) $old->fetchColumn();
                }
                $params[':id'] = $id;
                $params[':now'] = gmdate('Y-m-d H:i:s');
                $stmt = $pdo->prepare('UPDATE tags SET ' . implode(', ', $sets) . ", updated_at = :now WHERE id = :id");
                $stmt->execute($params);
                $saved += $stmt->rowCount();
            }
            $pdo->commit();
            uploadDeleteUnreferencedMany($pdo, $oldDatasheets);

            activityLog($pdo, 'tag', 'tag.bulk_update', 'Updated ' . atlasPlural($saved, 'equipment tag', 'equipment tags') . ' at once.', [
                'rows' => $saved,
                'ids' => array_slice(array_filter(array_map(fn($p) => (int) ($p['id'] ?? 0), $updates)), 0, 100),
            ], ['entity' => 'tag']);

            // Kembalikan data terbaru agar frontend sinkron
            $ids = array_filter(array_map(fn($p) => intval($p['id'] ?? 0), $updates));
            $fresh = [];
            if ($ids) {
                $in = implode(',', array_fill(0, count($ids), '?'));
                $stmt = $pdo->prepare(TAG_SELECT . " WHERE t.id IN ($in)");
                $stmt->execute(array_values($ids));
                $fresh = $stmt->fetchAll(PDO::FETCH_ASSOC);
            }

            tagRespond(['status' => 'success', 'message' => 'Tag updated successfully (' . atlasPlural($saved, 'row', 'rows') . ').', 'saved' => $saved, 'data' => $fresh]);
        }

        // --- Create / Update tunggal ---
        $id = isset($_POST['tag_id']) ? intval($_POST['tag_id']) : 0;
        $sceneId = isset($_POST['scene_id']) ? intval($_POST['scene_id']) : 0;
        $label = tagField('label', 200);
        $pitch = tagAngle($_POST['pitch'] ?? null, true);
        $yaw = tagAngle($_POST['yaw'] ?? null, false);

        if ($sceneId <= 0) {
            tagRespond(['status' => 'error', 'message' => 'Invalid scene.'], 422);
        }
        if ($label === null) {
            tagRespond(['status' => 'error', 'message' => 'Tag label is required.'], 422);
        }
        if ($pitch === false || $yaw === false) {
            tagRespond(['status' => 'error', 'message' => 'Pitch must be -90..90 and yaw must be a number.'], 422);
        }
        if ($pitch === null || $yaw === null) {
            tagRespond(['status' => 'error', 'message' => 'Pitch/yaw position not set. Set the tag position from the viewer first.'], 422);
        }
        if (!sceneExists($pdo, $sceneId)) {
            tagRespond(['status' => 'error', 'message' => 'Scene not found (it may have been deleted).'], 404);
        }

        $staleMinutes = tagStaleMinutes($_POST['pi_stale_minutes'] ?? null);
        if ($staleMinutes === false) {
            tagRespond(['status' => 'error', 'message' => 'PI stale limit must be 1..10080 minutes or left empty.'], 422);
        }

        $fields = [
            'icon' => tagField('icon') ?? '📌',
            'description' => tagField('description'),
            'link' => tagField('link'),
            'equipment_id' => tagField('equipment_id'),
            'manufacturer' => tagField('manufacturer'),
            'model' => tagField('model'),
            'spec' => tagField('spec'),
            'location' => tagField('location'),
            'install_date' => tagField('install_date'),
            'datasheet_url' => tagField('datasheet_url'),
            'pi_tag' => tagField('pi_tag'),
            'pi_unit' => tagField('pi_unit'),
            'pi_var_name' => tagField('pi_var_name'),
            'pi_stale_minutes' => $staleMinutes,
        ];

        if (tagSafeUrl($fields['link']) === false || tagSafeUrl($fields['datasheet_url']) === false) {
            tagRespond(['status' => 'error', 'message' => TAG_URL_ERROR], 422);
        }

        $now = gmdate('Y-m-d H:i:s');

        if ($id > 0) {
            $old = $pdo->prepare('SELECT datasheet_url FROM tags WHERE id = ?');
            $old->execute([$id]);
            $oldDatasheet = (string) $old->fetchColumn();
            $sets = ['scene_id = :scene_id', 'label = :label', 'pitch = :pitch', 'yaw = :yaw', 'updated_at = :now'];
            $params = [':scene_id' => $sceneId, ':label' => $label, ':pitch' => $pitch, ':yaw' => $yaw, ':now' => $now, ':id' => $id];
            foreach ($fields as $col => $val) {
                $sets[] = "$col = :$col";
                $params[":$col"] = $val;
            }
            $stmt = $pdo->prepare('UPDATE tags SET ' . implode(', ', $sets) . ' WHERE id = :id');
            $stmt->execute($params);

            if ($stmt->rowCount() === 0) {
                $check = $pdo->prepare('SELECT scene_id FROM tags WHERE id = ?');
                $check->execute([$id]);
                if (!$check->fetch()) {
                    tagRespond(['status' => 'error', 'message' => 'Tag not found (it may have been deleted).'], 404);
                }
            }
            uploadDeleteUnreferenced($pdo, $oldDatasheet);
            activityLog($pdo, 'tag', 'tag.update', "Memperbarui tag '$label'.", [
                'label' => $label,
                'scene_id' => $sceneId,
            ], ['entity' => 'tag', 'entity_id' => (string) $id]);
            tagRespond(['status' => 'success', 'message' => 'Tag updated successfully.']);
        } else {
            $cols = array_merge(['scene_id', 'label', 'pitch', 'yaw'], array_keys($fields));
            $placeholders = array_map(fn($c) => ":$c", $cols);
            $params = [':scene_id' => $sceneId, ':label' => $label, ':pitch' => $pitch, ':yaw' => $yaw];
            foreach ($fields as $col => $val) $params[":$col"] = $val;

            $stmt = $pdo->prepare('INSERT INTO tags (' . implode(', ', $cols) . ') VALUES (' . implode(', ', $placeholders) . ')');
            $stmt->execute($params);
            $newId = (int) $pdo->lastInsertId();
            activityLog($pdo, 'tag', 'tag.create', "Menambahkan tag '$label'.", [
                'label' => $label,
                'scene_id' => $sceneId,
            ], ['entity' => 'tag', 'entity_id' => (string) $newId]);
            tagRespond(['status' => 'success', 'message' => 'Tag added successfully.', 'id' => $newId]);
        }
    }

    if ($method === 'DELETE') {
        if (!isset($_SESSION['user'])) {
            tagRespond(['status' => 'error', 'message' => 'Please sign in first.'], 401);
        }
        if (!tagCanWrite()) {
            tagRespond(['status' => 'error', 'message' => 'Only admins/contributors can delete tags.'], 403);
        }

        parse_str(file_get_contents('php://input'), $_DELETE);
        $id = isset($_DELETE['id']) ? intval($_DELETE['id']) : 0;
        if ($id <= 0) {
            tagRespond(['status' => 'error', 'message' => 'Invalid tag ID.'], 422);
        }

        $old = $pdo->prepare('SELECT datasheet_url, label, scene_id FROM tags WHERE id = ?');
        $old->execute([$id]);
        $deleted = $old->fetch(PDO::FETCH_ASSOC) ?: null;
        $oldDatasheet = (string) ($deleted['datasheet_url'] ?? '');
        $stmt = $pdo->prepare('DELETE FROM tags WHERE id = ?');
        $stmt->execute([$id]);
        if ($stmt->rowCount() === 0) {
            tagRespond(['status' => 'error', 'message' => 'Tag not found (it may have already been deleted).'], 404);
        }
        uploadDeleteUnreferenced($pdo, $oldDatasheet);
        activityLog($pdo, 'tag', 'tag.delete', "Deleted tag '{$deleted['label']}'.", [
            'label' => $deleted['label'] ?? null,
            'scene_id' => $deleted['scene_id'] ?? null,
        ], ['severity' => 'warning', 'entity' => 'tag', 'entity_id' => (string) $id]);
        tagRespond(['status' => 'success', 'message' => 'Tag deleted successfully.']);
    }

    tagRespond(['status' => 'error', 'message' => 'Request method not supported.'], 405);

} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('[tagController] ' . $e->getMessage());
    tagRespond(['status' => 'error', 'message' => 'A database error occurred.'], 500);
}
