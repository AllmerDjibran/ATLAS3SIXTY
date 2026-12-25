<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Audit file uploads yang tidak direferensikan database.
//
//   php tools/audit_uploads.php                 -> laporan saja (dry-run)
//   php tools/audit_uploads.php --delete        -> hapus semua orphan
//   php tools/audit_uploads.php --delete --older-than=24h
//
// Env: ATLAS_DB_HOST/PORT/NAME/USER/PASSWORD (sama dengan aplikasi).

require_once __DIR__ . '/../../app/Core/uploadMaintenance.php';

$delete = false;
$olderThan = 0;

foreach (array_slice($argv, 1) as $arg) {
    if ($arg === '--delete') {
        $delete = true;
        continue;
    }
    if ($arg === '--help' || $arg === '-h') {
        echo "Usage: php tools/audit_uploads.php [--delete] [--older-than=24h]\n";
        exit(0);
    }
    if (preg_match('/^--older-than=(\d+)([smhd]?)$/', $arg, $m)) {
        $multipliers = ['s' => 1, 'm' => 60, 'h' => 3600, 'd' => 86400, '' => 1];
        $olderThan = (int) $m[1] * $multipliers[$m[2]];
        continue;
    }
    fwrite(STDERR, "Argumen tidak dikenal: $arg\n");
    exit(2);
}

function uploadFormatBytes(int $bytes): string
{
    $units = ['B', 'KB', 'MB', 'GB'];
    $value = (float) $bytes;
    $unit = 0;
    while ($value >= 1024 && $unit < count($units) - 1) {
        $value /= 1024;
        $unit++;
    }
    return ($unit === 0 ? (string) (int) $value : number_format($value, 1)) . ' ' . $units[$unit];
}

try {
    $pdo = getDBConnection();
    $refs = uploadReferencedPaths($pdo);
    $orphans = uploadOrphanFiles($pdo, $olderThan);
    $totalBytes = array_sum(array_column($orphans, 'size'));

    echo "Audit uploads\n";
    echo '  Database        : ' . $pdo->query('SELECT DATABASE()')->fetchColumn() . "\n";
    echo '  File terpakai   : ' . count($refs) . "\n";
    echo '  Orphan          : ' . count($orphans) . ' (' . uploadFormatBytes($totalBytes) . ")\n";
    if ($olderThan > 0) {
        echo '  Batas umur      : ' . $olderThan . " detik\n";
    }
    echo '  Total uploads   : ' . uploadFormatBytes(uploadStorageBytes()) . "\n";

    foreach ($orphans as $orphan) {
        echo '  - ' . $orphan['path'] . ' (' . uploadFormatBytes($orphan['size'])
            . ', ' . gmdate('Y-m-d H:i:s', $orphan['mtime']) . " UTC)\n";
    }

    if ($delete && count($orphans) > 0) {
        $deleted = uploadDeleteOrphanFiles($pdo, $olderThan);
        $freed = array_sum(array_column($deleted, 'size'));
        echo 'Dihapus: ' . count($deleted) . ' file (' . uploadFormatBytes($freed) . ")\n";
    } elseif ($delete) {
        echo "Tidak ada file orphan untuk dihapus.\n";
    } else {
        echo "Mode laporan saja. Tambahkan --delete untuk menghapus.\n";
    }
} catch (Throwable $e) {
    fwrite(STDERR, 'Gagal audit: ' . $e->getMessage() . "\n");
    exit(1);
}