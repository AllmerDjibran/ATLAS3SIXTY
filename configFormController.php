<?php
// Panggil koneksi database terpusat
require_once __DIR__ . '/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/sessionBootstrap.php';

// Menyimpan scene (termasuk upload panorama) hanya untuk admin/contributor.
if (($_SESSION['status'] ?? 'guest') !== 'approved'
    || !isset($_SESSION['user'])
    || !in_array($_SESSION['role'] ?? 'guest', ['admin', 'contributor'], true)) {
    header('Content-Type: application/json; charset=utf-8');
    http_response_code(403);
    echo json_encode([
        'status' => 'error',
        'message' => 'Akses ditolak. Hanya admin dan contributor yang dapat menyimpan scene.'
    ]);
    exit;
}

$pdo = getDBConnection();

try {
    // Pastikan request menggunakan metode POST
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        
        // Ambil ID tersembunyi jika ada (menandakan mode Edit/Update)
        $editId = $_POST['id'] ?? null;
        $panoramaPath = null;

        // --- Tangani Upload File Panorama ---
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
            $fileExtension = $imageInfo[2] === IMAGETYPE_PNG ? 'png' : ($fileExtension === 'jpeg' ? 'jpeg' : 'jpg');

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
            $panoramaPath = 'uploads/panos/' . $newFileName;

        } else {
            // Jika tidak ada file baru yang diupload
            if (!empty($editId)) {
                // Mode Edit: Ambil path panorama lama dari database
                $stmtOld = $pdo->prepare("SELECT panorama FROM scenes WHERE id = ?");
                $stmtOld->execute([$editId]);
                $oldData = $stmtOld->fetch(PDO::FETCH_ASSOC);
                
                if ($oldData) {
                    $panoramaPath = $oldData['panorama'];
                } else {
                    throw new Exception("Data scene yang akan diedit tidak ditemukan.");
                }
            } else {
                // Mode Tambah Baru: File wajib ada
                throw new Exception("File panorama wajib diupload dan tidak boleh error.");
            }
        }

        // --- Ambil dan Sanitasi Input Form Lainnya ---
        $sceneId      = trim($_POST['sceneId'] ?? '');
        $area         = trim($_POST['area'] ?? null);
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
        if (empty($sceneId)) {
            throw new Exception("Scene ID wajib diisi.");
        }

        if ($latitude === null || $longitude === null) {
            throw new Exception("Latitude dan Longitude wajib diisi.");
        }

        // --- Eksekusi Database (INSERT atau UPDATE) ---
        if (!empty($editId)) {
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

            $message = 'Scene berhasil ditambahkan.';
        }

        // Berikan respon sukses berformat JSON
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'status' => 'success',
            'message' => $message,
            'scene_id' => $sceneId,
            'id' => !empty($editId) ? (int) $editId : (int) $pdo->lastInsertId()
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
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'status' => 'error',
        'message' => $e->getMessage()
    ]);
    exit;
}