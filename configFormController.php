<?php
// Panggil koneksi database terpusat
require_once __DIR__ . '/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/sessionBootstrap.php';
require_once __DIR__ . '/uploadMaintenance.php';
require_once __DIR__ . '/activityLog.php';

// Menyimpan scene (termasuk upload panorama) hanya untuk admin/contributor.
if (!isset($_SESSION['user'])) {
    jsonError('Silakan login terlebih dahulu.', 401);
}
if (($_SESSION['status'] ?? 'guest') !== 'approved'
    || !in_array($_SESSION['role'] ?? 'guest', ['admin', 'contributor'], true)) {
    jsonError('Akses ditolak. Hanya admin dan contributor yang dapat menyimpan scene.', 403);
}

$pdo = getDBConnection();

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonError('Metode request tidak didukung.', 405);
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
            throw new Exception("Nilai $key harus berupa angka.", 422);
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
            throw new Exception("Format tanggal capture tidak valid.", 422);
        }
    } else {
        $captureDate = null;
    }

    // Validasi Field Wajib
    if ($sceneId === '') {
        throw new Exception("Scene ID wajib diisi.");
    }

    // ID scene harus unik tanpa membedakan huruf besar/kecil.
    $dupe = $pdo->prepare('SELECT id FROM scenes WHERE scene_id COLLATE utf8mb4_unicode_ci = ? AND id <> ? LIMIT 1');
    $dupe->execute([$sceneId, $editId]);
    if ($dupe->fetch()) {
        throw new Exception("ID scene \"$sceneId\" sudah dipakai scene lain.", 422);
    }

    // Koordinat boleh kosong (scene tanpa GPS); hanya nilai yang diisi yang divalidasi.
    if ($latitude !== null && ($latitude < -90 || $latitude > 90)) {
        throw new Exception("Latitude harus berada di antara -90 dan 90.", 422);
    }
    if ($longitude !== null && ($longitude < -180 || $longitude > 180)) {
        throw new Exception("Longitude harus berada di antara -180 dan 180.", 422);
    }
    if ($defaultPitch !== null && ($defaultPitch < -90 || $defaultPitch > 90)) {
        throw new Exception("Default pitch harus berada di antara -90 dan 90.", 422);
    }
    if ($hfov !== null && ($hfov <= 0 || $hfov > 360)) {
        throw new Exception("HFOV harus berada di antara 1 dan 360 derajat.", 422);
    }
    if ($northOffset !== null && ($northOffset < 0 || $northOffset >= 360)) {
        throw new Exception("Offset utara harus berada di antara 0 dan 359 derajat.", 422);
    }

        // --- Mode Edit: Pastikan scene ada dan simpan path panorama lama ---
        $oldPanorama = null;
        if ($editId > 0) {
            $stmtOld = $pdo->prepare("SELECT panorama FROM scenes WHERE id = ?");
            $stmtOld->execute([$editId]);
            $oldData = $stmtOld->fetch(PDO::FETCH_ASSOC);

            if (!$oldData) {
                throw new Exception("Scene tidak ditemukan.", 404);
            }

            $oldPanorama = $oldData['panorama'];
        }

        // --- Tangani Upload File Panorama ---
        $panoramaPath    = $oldPanorama;
        $newPanoramaPath = null;

        $uploadError = $_FILES['panoramaUpload']['error'] ?? UPLOAD_ERR_NO_FILE;
        if (!in_array($uploadError, [UPLOAD_ERR_OK, UPLOAD_ERR_NO_FILE], true)) {
            throw new Exception('Unggah panorama gagal (kode ' . (int) $uploadError . '). Tidak ada perubahan yang disimpan.', 422);
        }
        if ($uploadError === UPLOAD_ERR_OK) {
            $fileTmpPath = $_FILES['panoramaUpload']['tmp_name'];
            $fileName = $_FILES['panoramaUpload']['name'];
            $fileExtension = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));

            // Validasi Ekstensi File
            $allowedExtensions = ['jpg', 'jpeg', 'png'];
            if (!in_array($fileExtension, $allowedExtensions)) {
                throw new Exception("Format file tidak valid. Hanya diizinkan JPG, JPEG, dan PNG.");
            }

            // Validasi ukuran & isi file: harus benar-benar gambar JPEG/PNG
            if ($_FILES['panoramaUpload']['size'] > 50 * 1024 * 1024) {
                throw new Exception("Ukuran file panorama maksimal 50 MB.");
            }
            $imageInfo = @getimagesize($fileTmpPath);
            if ($imageInfo === false || !in_array($imageInfo[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) {
                throw new Exception("File bukan gambar JPG/PNG yang valid.");
            }
            if (!uploadVerifyMime($fileTmpPath, ['image/jpeg', 'image/png'])) {
                throw new Exception("Tipe konten file tidak sesuai (harus JPG/PNG).");
            }
            $fileExtension = $imageInfo[2] === IMAGETYPE_PNG ? 'png' : ($fileExtension === 'jpeg' ? 'jpeg' : 'jpg');

            if (uploadQuotaExceeded((int) $_FILES['panoramaUpload']['size'])) {
                throw new Exception("Penyimpanan upload penuh. Hapus panorama lama atau hubungi administrator.", 413);
            }

            // Nama acak: uniqid() berbasis waktu mudah ditebak. 80 bit acak membuat
            // URL panorama tidak dapat dienumerasi.
            $newFileName = 'pano_' . bin2hex(random_bytes(10)) . '.' . $fileExtension;
            $uploadFileDir = __DIR__ . '/uploads/panos/'; 

            if (!is_dir($uploadFileDir)) {
                mkdir($uploadFileDir, 0755, true);
            }

            $dest_path = $uploadFileDir . $newFileName;
            if (!move_uploaded_file($fileTmpPath, $dest_path)) {
                throw new Exception("Gagal memindahkan file yang diupload.");
            }

            // Relative path file baru
            $newPanoramaPath = 'uploads/panos/' . $newFileName;
            $panoramaPath    = $newPanoramaPath;
        } elseif ($editId <= 0) {
            // Mode Tambah Baru: File wajib ada
            throw new Exception("File panorama wajib diupload dan tidak boleh error.");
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
                    throw new Exception('Scene gagal diperbarui.');
                }

                $message = 'Scene berhasil diperbarui.';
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
                $message = 'Scene berhasil ditambahkan.';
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
                throw new Exception("ID scene \"$sceneId\" sudah dipakai scene lain.", 422);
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
        'message' => 'Terjadi kesalahan pada database.'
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