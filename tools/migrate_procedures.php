<?php
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../procedureSchema.php';
$options = getopt('', ['db:', 'backup:']);
$db = $options['db'] ?? '';
$backup = $options['backup'] ?? '';
if (!is_string($db) || !is_string($backup) || !is_file($db) || $backup === '' || file_exists($backup) || !is_dir(dirname($backup))) {
    fwrite(STDERR, "Gunakan --db=database-yang-ada --backup=berkas-backup-baru pada direktori yang sudah ada.\n");
    exit(1);
}
try {
    $pdo = new PDO('sqlite:' . realpath($db), null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $pdo->exec('PRAGMA busy_timeout = 5000');
    foreach (['procedures', 'procedure_runs'] as $table) {
        if (!$pdo->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='$table'")->fetchColumn()) {
            throw new RuntimeException('Database tidak memiliki tabel ' . $table);
        }
    }
    $pdo->exec('VACUUM INTO ' . $pdo->quote($backup));
    $pdo->exec('BEGIN IMMEDIATE');
    psMigrateSchema($pdo);
    $pdo->exec('COMMIT');
    fwrite(STDOUT, "Migrasi aditif selesai. Identitas dan snapshot historis tetap NULL; tidak ada pemetaan dari username.\n");
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->exec('ROLLBACK');
    fwrite(STDERR, $e->getMessage() . "\n");
    exit(1);
}
