<?php
// Panggil koneksi database terpusat
require_once __DIR__ . '/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/sessionBootstrap.php';
require_once __DIR__ . '/uploadMaintenance.php';

// Menyimpan scene (termasuk upload panorama) hanya untuk admin/contributor.
if (!isset($_SESSION['user'])) {
    jsonError('Silakan login terlebih dahulu.', 401);
}
if (($_SESSION['status'] ?? 'guest') !== 'approved'
    || !in_array($_SESSION['role'] ?? 'guest', ['admin', 'contributor'], true)) {
    jsonError('Akses ditolak. Hanya admin dan contributor yang dapat menyimpan scene.', 403);
}

$pdo = getDBConnection();

// Bersihkan panorama orphan yang sudah lebih dari 24 jam (mis. simpan yang gagal).
try {
    uploadDeleteOrphanFiles($pdo, 86400);
} catch (Throwable $e) {
    error_log('[configFormController] Cleanup panorama gagal: ' . $e->getMessage());
}

// Hapus panorama hanya jika path-nya benar-benar berada di uploads/panos.
function cfgDeletePanoramaFile(?string $relativePath): bool
{
    if ($relativePath === null || $relativePath === '') {
        return false;
    }

    $base = realpath(__DIR__ . '/uploads/panos');
    $target = realpath(__DIR__ . '/' . $relativePath);
    if ($base === false || $target === false) {
        return false;
    }

    $prefix = rtrim($base, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
    if (strpos($target, $prefix) !== 0) {
        error_log('[configFormController] Tolak hapus di luar uploads/panos: ' . $relativePath);
        return false;
    }

    if (!@unlink($target)) {
        error_log('[configFormController] Gagal menghapus panorama: ' . $relativePath);
        return false;
    }
    return true;
}

try {
    // Pastikan request menggunakan metode POST
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        
        // Ambil ID tersembunyi jika ada (menandakan mode Edit/Update)
        $rawEditId    = $_POST['id'] ?? null;
        $editId       = ($rawEditId !== null && $rawEditId !== '') ? (int) $rawEditId : 0;

        // --- Ambil dan Sanitasi Input Form Lainnya ---
        // Validasi non-file dilakukan SEBELUM file dipindahkan agar percobaan
        // simpan yang gagal tidak meninggalkan panorama orphan.
        $sceneId      = trim((string) ($_POST['sceneId'] ?? ''));
        $area         = trim((string) ($_POST['area'] ?? ''));
        $title        = $sceneId; 
        
        // Ambil data Latitude dan Longitude
        $latitude     = isset($_POST['latitude']) && $_POST['latitude'] !== '' ? (float)$_POST['latitude'] : null;
        $longitude    = isset($_POST['longitude']) && $_POST['longitude'] !== '' ? (float)$_POST['longitude'] : null;

        $captureDate  = $_POST['captureDateTime'] ?? null;
        $defaultYaw   = isset($_POST['default_yaw']) && $_POST['default_yaw'] !== '' ? (float)$_POST['default_yaw'] : null;
        $defaultPitch = isset($_POST['default_pitch']) && $_POST['default_pitch'] !== '' ? (float)$_POST['default_pitch'] : null;
        $hfov         = isset($_POST['hfov']) && $_POST['hfov'] !== '' ? (float)$_POST['hfov'] : null;
        $northOffset  = isset($_POST['cfgNorthOffset']) && $_POST['cfgNorthOffset'] !== '' ? (float)$_POST['cfgNorthOffset'] : null;

        // Validasi Field Wajib
        if ($sceneId === '') {
            throw new Exception("Scene ID wajib diisi.");
        }

        if ($latitude === null || $longitude === null) {
            throw new Exception("Latitude dan Longitude wajib diisi.");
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

        if (isset($_FILES['panoramaUpload']) && $_FILES['panoramaUpload']['error'] === UPLOAD_ERR_OK) {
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

            // Buat nama file unik untuk menghindari tabrakan
            $newFileName = uniqid('pano_', true) . '.' . $fileExtension;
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

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if ($newPanoramaPath !== null) {
                cfgDeletePanoramaFile($newPanoramaPath);
            }
            throw $e;
        }

        // File lama dihapus hanya setelah perubahan database berhasil.
        if ($newPanoramaPath !== null && $oldPanorama && $oldPanorama !== $newPanoramaPath) {
            if (cfgDeletePanoramaFile($oldPanorama)) {
                uploadLogEvent($pdo, 'delete', $oldPanorama);
            }
        }

        if ($newPanoramaPath !== null) {
            uploadLogEvent($pdo, 'upload', $newPanoramaPath, (int) $_FILES['panoramaUpload']['size']);
        }

        // Berikan respon sukses berformat JSON
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'status' => 'success',
            'message' => $message,
            'scene_id' => $sceneId,
            'id' => $savedId
        ]);
        exit;
    }

} catch (PDOException $e) {
    error_log('[configFormController] ' . $e->getMessage());
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'status' => 'error',
        'message' => 'Terjadi kesalahan pada database.'
    ]);
    exit;
} catch (Exception $e) {
    // Tangani error dan kembalikan JSON
    $status = (int) $e->getCode();
    if ($status < 400 || $status > 599) {
        $status = 400;
    }

    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'status' => 'error',
        'message' => $e->getMessage()
    ]);
    exit;
}