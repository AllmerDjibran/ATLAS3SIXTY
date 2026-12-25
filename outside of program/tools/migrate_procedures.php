<?php
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../../app/Core/procedureSchema.php';
require_once __DIR__ . '/../../app/Core/databaseConnection.php';
$options = getopt('', ['db:', 'backup:']);
$db = $options['db'] ?? '';
$backup = $options['backup'] ?? '';
if (!is_string($db) || !preg_match('/\A[a-zA-Z0-9_]+\z/', $db) || !is_string($backup)
    || $backup === '' || file_exists($backup) || !is_dir(dirname($backup))) {
    fwrite(STDERR, "Gunakan --db=nama_database_mysql --backup=berkas-backup-baru.sql pada direktori yang sudah ada.\n");
    exit(1);
}
putenv('ATLAS_DB_NAME=' . $db);
$out = null;
try {
    $pdo = getDBConnection();
    $tables = $pdo->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")->fetchAll(PDO::FETCH_COLUMN);
    foreach (['procedures', 'procedure_runs'] as $table) {
        if (!in_array($table, $tables, true)) throw new RuntimeException('Database tidak memiliki tabel ' . $table);
    }
    $out = fopen($backup, 'x');
    if ($out === false) throw new RuntimeException('Backup tidak dapat dibuat.');
    $write = static function (string $sql) use ($out): void {
        if (fwrite($out, $sql) !== strlen($sql)) throw new RuntimeException('Penulisan backup tidak lengkap; migrasi dibatalkan.');
    };
    $write("-- Backup sebelum migrasi Prosedur; impor ke database kosong.\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\nSET @OLD_SQL_MODE=@@SQL_MODE;\nSET SQL_MODE='NO_AUTO_VALUE_ON_ZERO';\n");
    $pdo->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    $pdo->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    foreach ($tables as $table) {
        $quoted = '`' . str_replace('`', '``', $table) . '`';
        $ddl = $pdo->query("SHOW CREATE TABLE $quoted")->fetch(PDO::FETCH_NUM)[1];
        $write($ddl . ";\n");
        $stmt = $pdo->query("SELECT * FROM $quoted");
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $columns = array_map(static fn($name) => '`' . str_replace('`', '``', $name) . '`', array_keys($row));
            $values = array_map(static fn($value) => $value === null ? 'NULL' : "_utf8mb4 X'" . bin2hex(is_float($value) ? var_export($value, true) : (string) $value) . "'", array_values($row));
            $write("INSERT INTO $quoted (" . implode(',', $columns) . ') VALUES (' . implode(',', $values) . ");\n");
        }
    }
    $pdo->commit();
    $write("SET FOREIGN_KEY_CHECKS=1;\nSET SQL_MODE=@OLD_SQL_MODE;\n-- Backup selesai.\n");
    if (!fflush($out)) throw new RuntimeException('Backup tidak dapat diselesaikan; migrasi dibatalkan.');
    fclose($out);
    $out = null;
    // DDL MySQL melakukan implicit commit; backup diselesaikan sebelum ALTER TABLE.
    psMigrateSchema($pdo);
    fwrite(STDOUT, "Migrasi aditif selesai. Identitas dan snapshot historis tetap NULL; tidak ada pemetaan dari username.\n");
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    if (is_resource($out)) fclose($out);
    fwrite(STDERR, $e->getMessage() . "\n");
    exit(1);
}
