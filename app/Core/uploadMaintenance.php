<?php
// Audit dan pembersihan file uploads yang tidak lagi direferensikan database.
// Hanya menyentuh folder panorama, lampiran, datasheet, dan foto profil di uploads.

require_once __DIR__ . '/databaseConnection.php';

function uploadNormalizePath(string $path): string
{
    $path = str_replace('\\', '/', trim($path));
    while (strpos($path, '//') !== false) {
        $path = str_replace('//', '/', $path);
    }
    return ltrim($path, '/');
}

function uploadRootDirs(): array
{
    return [
        'panos'        => ATLAS_ROOT . '/uploads/panos',
        'observations' => ATLAS_ROOT . '/uploads/observations',
        'datasheets'   => ATLAS_ROOT . '/uploads/datasheets',
        'avatars'      => ATLAS_ROOT . '/uploads/avatars',
    ];
}

function uploadCategoryForPath(string $path): ?string
{
    $path = uploadNormalizePath($path);
    if (strpos($path, 'uploads/panos/') === 0) {
        return 'panorama';
    }
    if (strpos($path, 'uploads/observations/') === 0) {
        return 'observation_media';
    }
    if (strpos($path, 'uploads/datasheets/') === 0) return 'datasheet';
    if (strpos($path, 'uploads/avatars/') === 0) return 'avatar';
    return null;
}

/**
 * Catat unggah/hapus file ke tabel upload_events. Kegagalan pencatatan tidak
 * boleh menggagalkan operasi utama.
 */
function uploadLogEvent(PDO $pdo, string $action, string $path, ?int $bytes = null, ?string $username = null): void
{
    try {
        $stmt = $pdo->prepare('INSERT INTO upload_events (action, category, path, bytes, username)
            VALUES (:action, :category, :path, :bytes, :username)');
        $stmt->execute([
            ':action'   => $action,
            ':category' => uploadCategoryForPath($path),
            ':path'     => uploadNormalizePath($path),
            ':bytes'    => $bytes,
            ':username' => $username ?? ($_SESSION['user'] ?? null),
        ]);
    } catch (Throwable $e) {
        error_log('[uploadMaintenance] Gagal mencatat upload event: ' . $e->getMessage());
    }
}

/**
 * Pembersihan orphan tidak perlu dijalankan pada setiap unggahan; scan seluruh
 * folder uploads cukup sekali per jam. Penanda disimpan di tabel settings.
 */
function uploadCleanupDue(PDO $pdo, int $minIntervalSeconds = 3600): bool
{
    $now = time();
    try {
        $stmt = $pdo->prepare("SELECT value FROM settings WHERE `key` = 'last_orphan_cleanup'");
        $stmt->execute();
        $last = (int) $stmt->fetchColumn();
        if ($last > 0 && $now - $last < $minIntervalSeconds) {
            return false;
        }
        $stmt = $pdo->prepare("INSERT INTO settings (`key`, value) VALUES ('last_orphan_cleanup', :v)
            ON DUPLICATE KEY UPDATE value = VALUES(value)");
        $stmt->execute([':v' => (string) $now]);
        return true;
    } catch (Throwable $e) {
        return true;
    }
}

/**
 * Verifikasi tipe MIME sebenarnya. Gagal-tertutup: bila tidak ada alat pengenal
 * MIME sama sekali, unggahan ditolak karena ekstensi saja mudah dipalsukan.
 */
function uploadVerifyMime(string $tmpPath, array $allowedMimes): bool
{
    $mime = '';
    if (function_exists('finfo_open')) {
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        if ($finfo !== false) {
            $mime = (string) finfo_file($finfo, $tmpPath);
            finfo_close($finfo);
        }
    }
    if ($mime === '' && function_exists('mime_content_type')) {
        $mime = (string) mime_content_type($tmpPath);
    }
    if ($mime === '') {
        return false;
    }
    return in_array(strtolower($mime), $allowedMimes, true);
}

function uploadReferencedPaths(PDO $pdo): array
{
    $refs = [];

    $stmt = $pdo->query("SELECT panorama FROM scenes WHERE panorama IS NOT NULL AND panorama <> ''");
    foreach ($stmt as $row) {
        $refs[uploadNormalizePath((string) $row['panorama'])] = true;
    }

    $stmt = $pdo->query("SELECT file_path FROM observation_attachments WHERE file_path IS NOT NULL AND file_path <> ''");
    foreach ($stmt as $row) {
        $refs[uploadNormalizePath((string) $row['file_path'])] = true;
    }

    $stmt = $pdo->query("SELECT datasheet_url FROM tags WHERE datasheet_url IS NOT NULL AND datasheet_url <> ''");
    foreach ($stmt as $row) {
        $refs[uploadNormalizePath((string) $row['datasheet_url'])] = true;
    }

    $stmt = $pdo->query("SELECT avatar FROM users WHERE avatar IS NOT NULL AND avatar <> ''");
    foreach ($stmt as $row) {
        $refs[uploadNormalizePath((string) $row['avatar'])] = true;
    }
    return $refs;
}

/**
 * Hapus banyak file sekaligus dengan satu pemindaian referensi. Daftar referensi
 * dibaca sekali agar pembersihan ratusan lampiran tidak menjadi O(n²).
 * Mengembalikan daftar path yang benar-benar terhapus.
 */
function uploadDeleteUnreferencedMany(PDO $pdo, array $paths): array
{
    $deleted = [];
    if ($pdo->inTransaction()) return $deleted;

    $refs = uploadReferencedPaths($pdo);
    $refReal = [];
    foreach ($refs as $ref => $_) {
        $real = realpath(ATLAS_ROOT . '/' . $ref);
        if ($real !== false) $refReal[$real] = true;
    }

    $roots = [];
    foreach (uploadRootDirs() as $dir) {
        $base = realpath($dir);
        if ($base !== false) $roots[] = $base . DIRECTORY_SEPARATOR;
    }

    foreach (array_unique($paths) as $path) {
        $path = (string) $path;
        if ($path === '' || preg_match('#^(?:[a-z][a-z0-9+.-]*:|[/\\\\])#i', $path)) continue;
        $real = realpath(ATLAS_ROOT . '/' . $path);
        if ($real === false || !is_file($real)) continue;

        $allowed = false;
        foreach ($roots as $base) {
            if (strpos($real, $base) === 0) { $allowed = true; break; }
        }
        if (!$allowed) continue;

        if (isset($refs[uploadNormalizePath($path)]) || isset($refReal[$real])) continue;

        $bytes = filesize($real);
        if (!@unlink($real)) {
            error_log('[uploadMaintenance] Gagal menghapus file: ' . $path);
            continue;
        }
        uploadLogEvent($pdo, 'delete', $path, $bytes);
        $deleted[] = $path;
    }

    return $deleted;
}

function uploadDeleteUnreferenced(PDO $pdo, string $path): bool
{
    return uploadDeleteUnreferencedMany($pdo, [$path]) !== [];
}

// Daftar file lokal tanpa referensi panorama, lampiran, atau datasheet.
function uploadOrphanFiles(PDO $pdo, int $olderThanSeconds = 0, ?int $now = null): array
{
    $now = $now ?? time();
    $refs = uploadReferencedPaths($pdo);
    $orphans = [];

    foreach (uploadRootDirs() as $category => $dir) {
        if (!is_dir($dir)) {
            continue;
        }

        foreach (new DirectoryIterator($dir) as $file) {
            if (!$file->isFile() || $file->isDot()) {
                continue;
            }

            $relative = 'uploads/' . $category . '/' . $file->getFilename();
            if (isset($refs[$relative])) {
                continue;
            }

            $mtime = $file->getMTime();
            if ($olderThanSeconds > 0 && ($now - $mtime) < $olderThanSeconds) {
                continue;
            }

            $orphans[] = [
                'path'     => $relative,
                'absolute' => $file->getPathname(),
                'size'     => $file->getSize(),
                'mtime'    => $mtime,
                'category' => $category,
            ];
        }
    }

    usort($orphans, fn($a, $b) => strcmp($a['path'], $b['path']));
    return $orphans;
}

function uploadDeleteOrphanFiles(PDO $pdo, int $olderThanSeconds = 0): array
{
    $orphans = uploadOrphanFiles($pdo, $olderThanSeconds);
    $deletedPaths = array_flip(uploadDeleteUnreferencedMany($pdo, array_column($orphans, 'path')));
    return array_values(array_filter($orphans, fn($o) => isset($deletedPaths[$o['path']])));
}

function uploadStorageBytes(): int
{
    $total = 0;

    foreach (uploadRootDirs() as $dir) {
        if (!is_dir($dir)) {
            continue;
        }
        foreach (new DirectoryIterator($dir) as $file) {
            if ($file->isFile() && !$file->isDot()) {
                $total += $file->getSize();
            }
        }
    }

    return $total;
}

function uploadQuotaBytes(): int
{
    $mb = (int) (getenv('ATLAS_UPLOAD_QUOTA_MB') ?: 2048);
    if ($mb <= 0) {
        $mb = 2048;
    }
    return $mb * 1024 * 1024;
}

function uploadQuotaExceeded(int $incomingBytes): bool
{
    static $used = null;
    if ($incomingBytes <= 0) {
        return false;
    }
    if ($used === null) {
        $used = uploadStorageBytes();
    }
    if ($used + $incomingBytes > uploadQuotaBytes()) {
        return true;
    }
    // Anggap file tersimpan agar beberapa unggahan dalam satu request tetap
    // dihitung walau folder belum dipindai ulang (arah aman: bisa overestimasi).
    $used += $incomingBytes;
    return false;
}