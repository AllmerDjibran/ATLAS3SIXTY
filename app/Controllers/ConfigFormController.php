<?php
// Panggil koneksi database terpusat
require_once __DIR__ . '/../Core/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/uploadMaintenance.php';
require_once __DIR__ . '/../Core/activityLog.php';

// Menyimpan scene (termasuk upload panorama) hanya untuk admin/contributor.
if (!isset($_SESSION['user'])) {
    jsonError('Please sign in first.', 401);
}
if (($_SESSION['status'] ?? 'guest') !== 'approved'
    || !in_array($_SESSION['role'] ?? 'guest', ['admin', 'contributor'], true)) {
    jsonError('Access denied. Only admins and contributors can save scenes.', 403);
}

$pdo = getDBConnection();

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonError('Request method not supported.', 405);
    }

    // Unggah panorama besar bisa lama; lepas lock sesi sebelum menyentuh berkas.
    session_write_close();

    // Bersihkan panorama orphan yang sudah lebih dari 24 jam (maksimal sekali per jam).
    if (uploadCleanupDue($pdo)) {
        try {
            uploadDeleteOrphanFiles($pdo, 86400);
        } catch (Throwable $e) {
            error_log('[configFormController] Cleanup panorama gagal: ' . $e->getMessage());
        }
    }

    // Ambil ID tersembunyi jika ada (menandakan mode Edit/Update)
    $rawEditId    = $_POST['id'] ?? null;
    $editId       = ($rawEditId !== null && $rawEditId !== '') ? (int) $rawEditId : 0;

    // --- Ambil dan Sanitasi Input Form Lainnya ---
    // Validasi non-file dilakukan SEBELUM file dipindahkan agar percobaan
    // simpan yang gagal tidak meninggalkan panorama orphan.
    $sceneId      = trim((string) ($_POST['sceneId'] ?? ''));
    $area         = trim((string) ($_POST['area'] ?? ''));
    // Judul boleh diisi sendiri; kosong = ikut Scene ID (perilaku lama).
    $title        = trim((string) ($_POST['title'] ?? ''));
    if ($title === '') $title = $sceneId;

    $numField = function (string $key) {
        $raw = trim((string) ($_POST[$key] ?? ''));
        if ($raw === '') return null;
        if (!is_numeric($raw)) {
            throw new Exception("Value $key must be a number.", 422);
        }
        return (float) $raw;
    };

    $latitude     = $numField('latitude');
    $longitude    = $numField('longitude');
    $defaultYaw   = $numField('default_yaw');
    $defaultPitch = $numField('default_pitch');
    $hfov         = $numField('hfov');
    $northOffset  = $numField('cfgNorthOffset');

    $captureDate = trim((string) ($_POST['captureDateTime'] ?? ''));
    if ($captureDate !== '') {
        $captureDate = str_replace(' ', 'T', $captureDate);
        $parsedDate = DateTime::createFromFormat('Y-m-d\TH:i', $captureDate)
            ?: DateTime::createFromFormat('Y-m-d\TH:i:s', $captureDate)
            ?: DateTime::createFromFormat('Y-m-d', $captureDate);
        if ($parsedDate === false) {
            throw new Exception("Invalid capture date format.", 422);
        }
    } else {
        $captureDate = null;
    }

    // Validasi Field Wajib
    if ($sceneId === '') {
        throw new Exception("Scene ID is required.");
    }

    // ID scene harus unik tanpa membedakan huruf besar/kecil.
    $dupe = $pdo->prepare('SELECT id FROM scenes WHERE scene_id COLLATE utf8mb4_unicode_ci = ? AND id <> ? LIMIT 1');
    $dupe->execute([$sceneId, $editId]);
    if ($dupe->fetch()) {
        throw new Exception("Scene ID \"$sceneId\" is already used by another scene.", 422);
    }

    // Koordinat boleh kosong (scene tanpa GPS); hanya nilai yang diisi yang divalidasi.
    if ($latitude !== null && ($latitude < -90 || $latitude > 90)) {
        throw new Exception("Latitude must be between -90 and 90.", 422);
    }
    if ($longitude !== null && ($longitude < -180 || $longitude > 180)) {
        throw new Exception("Longitude must be between -180 and 180.", 422);
    }
    if ($defaultPitch !== null && ($defaultPitch < -90 || $defaultPitch > 90)) {
        throw new Exception("Default pitch must be between -90 and 90.", 422);
    }
    if ($hfov !== null && ($hfov <= 0 || $hfov > 360)) {
        throw new Exception("HFOV must be between 1 and 360 degrees.", 422);
    }
    if ($northOffset !== null && ($northOffset < 0 || $northOffset >= 360)) {
        throw new Exception("North offset must be between 0 and 359 degrees.", 422);
    }

        // --- Mode Edit: Pastikan scene ada dan simpan path panorama lama ---
        $oldPanorama = null;
        if ($editId > 0) {
            $stmtOld = $pdo->prepare("SELECT panorama FROM scenes WHERE id = ?");
            $stmtOld->execute([$editId]);
            $oldData = $stmtOld->fetch(PDO::FETCH_ASSOC);

            if (!$oldData) {
                throw new Exception("Scene not found.", 404);
            }

            $oldPanorama = $oldData['panorama'];
        }

        // --- Tangani Upload File Panorama ---
        $panoramaPath    = $oldPanorama;
        $newPanoramaPath = null;

        $uploadError = $_FILES['panoramaUpload']['error'] ?? UPLOAD_ERR_NO_FILE;
        if (!in_array($uploadError, [UPLOAD_ERR_OK, UPLOAD_ERR_NO_FILE], true)) {
            throw new Exception('Panorama upload failed (code ' . (int) $uploadError . '). No changes were saved.', 422);
        }
        if ($uploadError === UPLOAD_ERR_OK) {
            $fileTmpPath = $_FILES['panoramaUpload']['tmp_name'];
            $fileName = $_FILES['panoramaUpload']['name'];
            $fileExtension = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));

            // Validasi Ekstensi File
            $allowedExtensions = ['jpg', 'jpeg', 'png'];
            if (!in_array($fileExtension, $allowedExtensions)) {
                throw new Exception("Invalid file format. Only JPG, JPEG, and PNG are allowed.");
            }

            // Validasi ukuran & isi file: harus benar-benar gambar JPEG/PNG
            if ($_FILES['panoramaUpload']['size'] > 50 * 1024 * 1024) {
                throw new Exception("Panorama files can be at most 50 MB.");
            }
            $imageInfo = @getimagesize($fileTmpPath);
            if ($imageInfo === false || !in_array($imageInfo[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) {
                throw new Exception("The file is not a valid JPG/PNG image.");
            }
            if (!uploadVerifyMime($fileTmpPath, ['image/jpeg', 'image/png'])) {
                throw new Exception("File content type does not match (must be JPG/PNG).");
            }
            $fileExtension = $imageInfo[2] === IMAGETYPE_PNG ? 'png' : ($fileExtension === 'jpeg' ? 'jpeg' : 'jpg');

            if (uploadQuotaExceeded((int) $_FILES['panoramaUpload']['size'])) {
                throw new Exception("Upload storage is full. Delete old panoramas or contact the administrator.", 413);
            }

            // Nama acak: uniqid() berbasis waktu mudah ditebak. 80 bit acak membuat
            // URL panorama tidak dapat dienumerasi.
            $newFileName = 'pano_' . bin2hex(random_bytes(10)) . '.' . $fileExtension;
            $uploadFileDir = ATLAS_ROOT . '/uploads/panos/'; 

            if (!is_dir($uploadFileDir)) {
                mkdir($uploadFileDir, 0755, true);
            }

            $dest_path = $uploadFileDir . $newFileName;
            if (!move_uploaded_file($fileTmpPath, $dest_path)) {
                throw new Exception("Could not move the uploaded file.");
            }

            // Relative path file baru
            $newPanoramaPath = 'uploads/panos/' . $newFileName;
            $panoramaPath    = $newPanoramaPath;
        } elseif ($editId <= 0) {
            // Mode Tambah Baru: File wajib ada
            throw new Exception("A panorama file is required and must upload without errors.");
        }

        // --- Eksekusi Database (INSERT atau UPDATE) ---
        $savedId = $editId;

        try {
            $pdo->beginTransaction();

            if ($editId > 0) {
                // Query UPDATE untuk mode Edit
                $sql = "UPDATE scenes SET 
                            scene_id = :scene_id, 
                            title = :title, 
                            area = :area, 
                            latitude = :latitude,
                            longitude = :longitude,
                            panorama = :panorama, 
                            default_yaw = :default_yaw, 
                            default_pitch = :default_pitch, 
                            h_fov = :h_fov, 
                            north_offset = :north_offset, 
                            capture_date = :capture_date 
                        WHERE id = :id";

                $stmt = $pdo->prepare($sql);
                $stmt->execute([
                    ':scene_id'     => $sceneId,
                    ':title'        => $title,
                    ':area'         => (!empty($area) ? $area : null),
                    ':latitude'     => $latitude,
                    ':longitude'    => $longitude,
                    ':panorama'     => $panoramaPath,
                    ':default_yaw'  => $defaultYaw,
                    ':default_pitch'=> $defaultPitch,
                    ':h_fov'        => $hfov,
                    ':north_offset' => $northOffset,
                    ':capture_date' => (!empty($captureDate) ? $captureDate : null),
                    ':id'           => $editId
                ]);

                if ($stmt->rowCount() === 0) {
                    throw new Exception('Scene could not be updated.');
                }

                $message = 'Scene updated successfully.';
            } else {
                // Query INSERT untuk mode Tambah Baru
                $sql = "INSERT INTO scenes (scene_id, title, area, latitude, longitude, panorama, default_yaw, default_pitch, h_fov, north_offset, capture_date) 
                        VALUES (:scene_id, :title, :area, :latitude, :longitude, :panorama, :default_yaw, :default_pitch, :h_fov, :north_offset, :capture_date)";

                $stmt = $pdo->prepare($sql);
                $stmt->execute([
                    ':scene_id'     => $sceneId,
                    ':title'        => $title,
                    ':area'         => (!empty($area) ? $area : null),
                    ':latitude'     => $latitude,
                    ':longitude'    => $longitude,
                    ':panorama'     => $panoramaPath,
                    ':default_yaw'  => $defaultYaw,
                    ':default_pitch'=> $defaultPitch,
                    ':h_fov'        => $hfov,
                    ':north_offset' => $northOffset,
                    ':capture_date' => (!empty($captureDate) ? $captureDate : null)
                ]);

                $savedId = (int) $pdo->lastInsertId();
                $message = 'Scene added successfully.';
            }

            $saved = $pdo->prepare('SELECT * FROM scenes WHERE id = ?');
            $saved->execute([$savedId]);
            $savedScene = $saved->fetch(PDO::FETCH_ASSOC);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if ($newPanoramaPath !== null) {
                uploadDeleteUnreferenced($pdo, $newPanoramaPath);
            }
            // Balapan dua penyimpanan bisa lolos pemeriksaan awal; index unik
            // database menangkapnya sebagai duplicate key (MySQL 1062).
            if ($e instanceof PDOException && (int) ($e->errorInfo[1] ?? 0) === 1062) {
                throw new Exception("Scene ID \"$sceneId\" is already used by another scene.", 422);
            }
            throw $e;
        }

        // File lama dihapus hanya setelah perubahan database berhasil.
        if ($newPanoramaPath !== null && $oldPanorama && $oldPanorama !== $newPanoramaPath) {
            uploadDeleteUnreferenced($pdo, $oldPanorama);
        }

        if ($newPanoramaPath !== null) {
            uploadLogEvent($pdo, 'upload', $newPanoramaPath, (int) $_FILES['panoramaUpload']['size']);
        }

        activityLog($pdo, 'scene', $editId > 0 ? 'scene.update' : 'scene.create', $message, [
            'scene_id' => $sceneId,
            'title' => $title,
            'area' => $area ?: null,
            'panorama_changed' => $newPanoramaPath !== null,
        ], [
            'entity' => 'scene',
            'entity_id' => $sceneId,
        ]);

        // Berikan respon sukses berformat JSON
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'status' => 'success',
            'message' => $message,
            'scene_id' => $sceneId,
            'id' => $savedId,
            'data' => $savedScene
        ]);
        exit;
} catch (PDOException $e) {
    error_log('[configFormController] ' . $e->getMessage());
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(atlasWithErrorCode([
        'status' => 'error',
        'message' => 'A database error occurred.'
    ]));
    exit;
} catch (Exception $e) {
    // Tangani error dan kembalikan JSON
    $status = (int) $e->getCode();
    if ($status < 400 || $status > 599) {
        $status = 400;
    }

    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(atlasWithErrorCode([
        'status' => 'error',
        'message' => $e->getMessage()
    ]));
    exit;
}