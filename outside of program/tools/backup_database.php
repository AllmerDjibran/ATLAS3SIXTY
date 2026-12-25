<?php
// ==========================================
// OTOMASI BACKUP & ROTASI DATABASE ATLAS 3SIXTY
// CLI Only: php "outside of program/tools/backup_database.php" [--retention=30] [--no-compress]
// Kompatibel dengan Windows Task Scheduler & Linux Cron
// ==========================================
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    echo "Hanya dapat dijalankan via CLI.\n";
    exit(1);
}

require_once __DIR__ . '/../../app/Core/databaseConnection.php';

$retentionDays = 30;
$compress = extension_loaded('zlib');
$customDir = null;

foreach (array_slice($argv, 1) as $arg) {
    if ($arg === '--help' || $arg === '-h') {
        echo "Otomasi Backup Database ATLAS 3SIXTY\n";
        echo "Penggunaan: php \"outside of program/tools/backup_database.php\" [opsi]\n";
        echo "Opsi:\n";
        echo "  --retention=<hari>  Jumlah hari penyimpanan file cadangan (default: 30)\n";
        echo "  --no-compress       Simpan sebagai file teks .sql mentah (tanpa gzip)\n";
        echo "  --dir=<path>        Direktori target cadangan (default: data/backups)\n";
        echo "  --help, -h          Tampilkan bantuan ini\n";
        exit(0);
    }
    if (preg_match('/^--retention=(\d+)$/', $arg, $m)) {
        $retentionDays = max(1, (int) $m[1]);
        continue;
    }
    if ($arg === '--no-compress') {
        $compress = false;
        continue;
    }
    if (preg_match('/^--dir=(.+)$/', $arg, $m)) {
        $customDir = trim($m[1]);
        continue;
    }
    fwrite(STDERR, "Peringatan: Argumen tidak dikenal '$arg' diabaikan.\n");
}

$startTime = microtime(true);
$backupDir = $customDir ? $customDir : (__DIR__ . '/../../data/backups');

if (!is_dir($backupDir)) {
    if (!@mkdir($backupDir, 0750, true) && !is_dir($backupDir)) {
        fwrite(STDERR, "Gagal membuat direktori cadangan: $backupDir\n");
        exit(1);
    }
}

// Pastikan akses langsung via web ditolak di folder backups
$htaccess = $backupDir . '/.htaccess';
if (!file_exists($htaccess)) {
    @file_put_contents($htaccess, "Require all denied\nDeny from all\n");
}

$timestamp = gmdate('Y-m-d_His');
$baseFilename = "atlas_3sixty_backup_{$timestamp}";
$rawSqlFile = $backupDir . '/' . $baseFilename . '.sql';

echo "=== MEMULAI CADANGAN DATABASE ATLAS 3SIXTY ===\n";
echo "Waktu       : " . gmdate('Y-m-d H:i:s') . " UTC\n";
echo "Folder      : $backupDir\n";
echo "Retensi     : $retentionDays hari\n";

$cfg = dbResolvedConfig();
$host = $cfg['db_host'];
$port = $cfg['db_port'] ?: '3306';
$user = $cfg['db_user'];
$pass = $cfg['db_pass'];
$dbName = $cfg['db_name'];

$dumpSuccess = false;
$dumpMethod = 'pdo';

// Coba gunakan mysqldump terlebih dahulu bila binary tersedia di sistem
$mysqldumpBin = 'mysqldump';
$whichCheck = (stripos(PHP_OS, 'WIN') === 0) ? 'where mysqldump 2>NUL' : 'which mysqldump 2>/dev/null';
$binExists = trim((string) @shell_exec($whichCheck));

if ($binExists !== '') {
    echo "Menggunakan utilitas native mysqldump...\n";
    $env = $_ENV;
    $env['MYSQL_PWD'] = $pass;

    $cmd = [
        'mysqldump',
        '--host=' . $host,
        '--port=' . $port,
        '--user=' . $user,
        '--single-transaction',
        '--quick',
        '--hex-blob',
        '--skip-lock-tables',
        '--default-character-set=utf8mb4',
        $dbName
    ];

    $procCmd = implode(' ', array_map(function ($part) {
        return (strpos($part, ' ') !== false) ? '"' . addcslashes($part, '"') . '"' : $part;
    }, $cmd));

    $descriptors = [
        0 => ['pipe', 'r'],
        1 => ['file', $rawSqlFile, 'w'],
        2 => ['pipe', 'w']
    ];

    $proc = @proc_open($procCmd, $descriptors, $pipes, null, $env);
    if (is_resource($proc)) {
        fclose($pipes[0]);
        $errOut = stream_get_contents($pipes[2]);
        fclose($pipes[2]);
        $exitCode = proc_close($proc);
        if ($exitCode === 0 && file_exists($rawSqlFile) && filesize($rawSqlFile) > 0) {
            $dumpSuccess = true;
            $dumpMethod = 'mysqldump';
        } else {
            echo "mysqldump mengembalikan kode exit $exitCode: " . trim($errOut) . "\n";
            echo "Beralih ke dumper mandiri PDO...\n";
        }
    }
}

// Fallback: Generator Dump Mandiri berbasis PDO (100% Zero-Dependency)
if (!$dumpSuccess) {
    echo "Melakukan dump menggunakan PDO database connection...\n";
    try {
        $pdo = getDBConnection();
        $fp = fopen($rawSqlFile, 'w');
        if (!$fp) {
            throw new RuntimeException("Tidak dapat membuka file $rawSqlFile untuk penulisan.");
        }

        fwrite($fp, "-- ATLAS 3SIXTY Database Backup\n");
        fwrite($fp, "-- Dibuat pada: " . gmdate('Y-m-d H:i:s') . " UTC\n");
        fwrite($fp, "-- Host: $host:$port  Database: $dbName\n\n");
        fwrite($fp, "SET NAMES utf8mb4;\n");
        fwrite($fp, "SET FOREIGN_KEY_CHECKS = 0;\n");
        fwrite($fp, "SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';\n\n");

        $tablesStmt = $pdo->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
        $tables = $tablesStmt->fetchAll(PDO::FETCH_NUM);

        foreach ($tables as $tRow) {
            $table = $tRow[0];
            fwrite($fp, "-- --------------------------------------------------------\n");
            fwrite($fp, "-- Struktur tabel `$table`\n");
            fwrite($fp, "-- --------------------------------------------------------\n");
            fwrite($fp, "DROP TABLE IF EXISTS `$table`;\n");

            $createStmt = $pdo->query("SHOW CREATE TABLE `$table`");
            $createRow = $createStmt->fetch(PDO::FETCH_ASSOC);
            $createSql = $createRow['Create Table'] ?? '';
            fwrite($fp, $createSql . ";\n\n");

            fwrite($fp, "-- Data tabel `$table`\n");
            $rowsStmt = $pdo->query("SELECT * FROM `$table`");
            $rowsChunk = [];
            $chunkSize = 100;

            while ($row = $rowsStmt->fetch(PDO::FETCH_ASSOC)) {
                $vals = [];
                foreach ($row as $k => $v) {
                    if ($v === null) {
                        $vals[] = 'NULL';
                    } elseif (is_int($v) || is_float($v)) {
                        $vals[] = (string) $v;
                    } else {
                        $vals[] = $pdo->quote((string) $v);
                    }
                }
                $rowsChunk[] = '(' . implode(', ', $vals) . ')';
                if (count($rowsChunk) >= $chunkSize) {
                    fwrite($fp, "INSERT INTO `$table` VALUES\n  " . implode(",\n  ", $rowsChunk) . ";\n");
                    $rowsChunk = [];
                }
            }
            if (!empty($rowsChunk)) {
                fwrite($fp, "INSERT INTO `$table` VALUES\n  " . implode(",\n  ", $rowsChunk) . ";\n");
            }
            fwrite($fp, "\n");
        }

        fwrite($fp, "SET FOREIGN_KEY_CHECKS = 1;\n");
        fwrite($fp, "-- Cadangan selesai.\n");
        fclose($fp);
        $dumpSuccess = true;
    } catch (Throwable $e) {
        fwrite(STDERR, "Gagal membuat cadangan via PDO: " . $e->getMessage() . "\n");
        if (file_exists($rawSqlFile)) @unlink($rawSqlFile);
        exit(1);
    }
}

$finalFile = $rawSqlFile;

// Kompresi Gzip bila diizinkan
if ($compress && extension_loaded('zlib')) {
    echo "Mengompresi file cadangan dengan gzip...\n";
    $gzFile = $rawSqlFile . '.gz';
    $fpIn = fopen($rawSqlFile, 'rb');
    $fpOut = gzopen($gzFile, 'wb9');
    if ($fpIn && $fpOut) {
        while (!feof($fpIn)) {
            gzwrite($fpOut, fread($fpIn, 1024 * 512));
        }
        fclose($fpIn);
        gzclose($fpOut);
        @unlink($rawSqlFile);
        $finalFile = $gzFile;
    } else {
        if ($fpIn) fclose($fpIn);
        if ($fpOut) gzclose($fpOut);
        echo "Gagal mengompresi; mempertahankan file .sql mentah.\n";
    }
}

$fileSizeMb = round(filesize($finalFile) / (1024 * 1024), 2);
echo "Cadangan berhasil dibuat:\n";
echo "  File : " . basename($finalFile) . "\n";
echo "  Ukuran: " . ($fileSizeMb > 0 ? $fileSizeMb . " MB" : round(filesize($finalFile) / 1024, 1) . " KB") . "\n";
echo "  Metode: $dumpMethod\n";

// Rotasi cadangan lama (> retentionDays)
echo "\nMemeriksa rotasi file cadangan lama (> {$retentionDays} hari)...\n";
$now = time();
$pruneCount = 0;
$scanned = glob($backupDir . '/atlas_3sixty_backup_*.sql*');
if (is_array($scanned)) {
    foreach ($scanned as $oldFile) {
        if ($oldFile === $finalFile) continue;
        $mtime = filemtime($oldFile);
        $ageDays = ($now - $mtime) / 86400;
        if ($ageDays > $retentionDays) {
            echo "  Menghapus cadangan kedaluwarsa: " . basename($oldFile) . " (usia: " . round($ageDays, 1) . " hari)\n";
            @unlink($oldFile);
            $pruneCount++;
        }
    }
}
echo "Rotasi selesai. {$pruneCount} file cadangan lama dihapus.\n";

$elapsed = round(microtime(true) - $startTime, 2);
echo "Selesai dalam {$elapsed} detik. [SUKSES]\n";
exit(0);
