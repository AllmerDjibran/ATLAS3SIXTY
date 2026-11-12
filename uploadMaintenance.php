<?php
// Audit dan pembersihan file uploads yang tidak lagi direferensikan database.
// Hanya menyentuh folder panorama, lampiran, dan datasheet di uploads.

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
        'panos'        => __DIR__ . '/uploads/panos',
        'observations' => __DIR__ . '/uploads/observations',
        'datasheets'   => __DIR__ . '/uploads/datasheets',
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
        $stmt = $pdo->prepare("SELECT value FROM settings WHERE key = 'last_orphan_cleanup'");
        $stmt->execute();
        $last = (int) $stmt->fetchColumn();
        if ($last > 0 && $now - $last < $minIntervalSeconds) {
            return false;
        }
        $stmt = $pdo->prepare("INSERT INTO settings (key, value) VALUES ('last_orphan_cleanup', :v)
            ON CONFLICT(key) DO UPDATE SET value = :v");
        $stmt->execute([':v' => (string) $now]);
        return true;
    } catch (Throwable $e) {
        return true;
    }
}

/** Verifikasi tipe MIME sebenarnya. True bila fileinfo tidak tersedia (validasi lain tetap berlaku). */
function uploadVerifyMime(string $tmpPath, array $allowedMimes): bool
{
    if (!function_exists('finfo_open')) {
        return true;
    }
    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    if ($finfo === false) {
        return true;
    }
    $mime = finfo_file($finfo, $tmpPath);
    finfo_close($finfo);
    return in_array(strtolower((string) $mime), $allowedMimes, true);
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
    return $refs;
}

function uploadDeleteUnreferenced(PDO $pdo, string $path): bool
{
    if ($pdo->inTransaction() || preg_match('#^(?:[a-z][a-z0-9+.-]*:|[/\\\\])#i', $path)) return false;
    $real = realpath(__DIR__ . '/' . $path);
    if ($real === false || !is_file($real)) return false;
    $allowed = false;
    foreach (uploadRootDirs() as $dir) {
        $base = realpath($dir);
        if ($base !== false && strpos($real, $base . DIRECTORY_SEPARATOR) === 0) $allowed = true;
    }
    if (!$allowed) return false;
    foreach (uploadReferencedPaths($pdo) as $ref => $_) {
        if (uploadNormalizePath($path) === $ref || realpath(__DIR__ . '/' . $ref) === $real) return false;
    }
    $bytes = filesize($real);
    if (!@unlink($real)) {
        error_log('[uploadMaintenance] Gagal menghapus file: ' . $path);
        return false;
    }
    uploadLogEvent($pdo, 'delete', $path, $bytes);
    return true;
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
    $deleted = [];

    foreach (uploadOrphanFiles($pdo, $olderThanSeconds) as $orphan) {
        if (uploadDeleteUnreferenced($pdo, $orphan['path'])) {
            $deleted[] = $orphan;
        }
    }

    return $deleted;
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
    if ($incomingBytes <= 0) {
        return false;
    }
    return uploadStorageBytes() + $incomingBytes > uploadQuotaBytes();
}