<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Mengisi database uji dari tests/fixtures/demo-data.json (data contoh prototipe).
// Usage: php tests/fixtures/seed_demo.php /path/scratch/app
// Requires ATLAS_DB_NAME and ATLAS_TEST_DB_OWNER_FILE from mysql_test_database.php create.
//
// Skema MySQL diimpor hanya pada database milik harness. Panorama kalibrasi
// dan datasheet contoh disalin ke uploads/ salinan itu, lalu path di database
// diarahkan ke uploads/ agar cocok dengan cara aplikasi menyajikan berkas.

$app = $argv[1] ?? '';
if ($app === '' || !is_file($app . '/app/Core/databaseConnection.php')) {
    fwrite(STDERR, "Path aplikasi tidak valid.\n");
    exit(2);
}

require_once __DIR__ . '/mysql_test_database.php';
// Validate ownership before reading fixtures or writing any upload files.
$pdo = atlasTestDBInitialize($app);

function atlasFindProtoDir(string $root): ?string {
    $candidates = ['outside of program/prototype', '.proto-review', '.prototype', 'prototype'];
    foreach ($candidates as $name) {
        if (is_file($root . '/' . $name . '/js/fake-server/seed.js')) return $root . '/' . $name;
    }
    foreach (scandir($root) ?: [] as $name) {
        if ($name === '.' || $name === '..') continue;
        if (is_file($root . '/' . $name . '/js/fake-server/seed.js')) return $root . '/' . $name;
    }
    return null;
}

// Salin berkas contoh prototipe ("prototype/assets/...") ke uploads/<folder>/
// dan kembalikan path relatif yang disimpan di database.
function atlasCopyUpload(string $stored, string $protoDir, string $app, string $folder): string {
    $relative = preg_replace('#^prototype/#', '', $stored);
    $src = $protoDir . '/' . $relative;
    if (!is_file($src)) {
        throw new RuntimeException("Berkas contoh tidak ditemukan: $src");
    }
    $destDir = $app . '/uploads/' . $folder;
    if (!is_dir($destDir) && !mkdir($destDir, 0755, true) && !is_dir($destDir)) {
        throw new RuntimeException("Gagal membuat folder $destDir");
    }
    $name = basename($src);
    if (!copy($src, $destDir . '/' . $name)) {
        throw new RuntimeException("Gagal menyalin $src");
    }
    return 'uploads/' . $folder . '/' . $name;
}

function atlasTableColumns(PDO $pdo, string $table): array {
    static $cache = [];
    if (!isset($cache[$table])) {
        $stmt = $pdo->prepare('SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION');
        $stmt->execute([$table]);
        $cache[$table] = $stmt->fetchAll(PDO::FETCH_COLUMN);
    }
    return $cache[$table];
}

function atlasInsert(PDO $pdo, string $table, array $row, bool $replace = false): void {
    $cols = array_values(array_intersect(array_keys($row), atlasTableColumns($pdo, $table)));
    if (!$cols) return;
    $sql = 'INSERT INTO ' . atlasTestDBIdentifier($table) . ' ('
        . implode(', ', array_map('atlasTestDBIdentifier', $cols)) . ') VALUES ('
        . implode(', ', array_fill(0, count($cols), '?')) . ')';
    if ($replace) {
        $sql .= ' ON DUPLICATE KEY UPDATE ' . implode(', ', array_map(
            fn($c) => atlasTestDBIdentifier($c) . ' = VALUES(' . atlasTestDBIdentifier($c) . ')', $cols
        ));
    }
    $pdo->prepare($sql)->execute(array_map(fn($c) => $row[$c], $cols));
}

$repoRoot = dirname(__DIR__, 3);
$protoDir = atlasFindProtoDir($repoRoot);
if ($protoDir === null) {
    fwrite(STDERR, "Folder prototipe tidak ditemukan.\n");
    exit(3);
}

$data = json_decode((string) file_get_contents(__DIR__ . '/demo-data.json'), true);
if (!is_array($data)) {
    fwrite(STDERR, "demo-data.json tidak valid.\n");
    exit(4);
}

$tables = 0;
$rows = 0;

$pdo->beginTransaction();
try {
    foreach ($data as $table => $list) {
        if (!is_array($list) || !$list) continue;
        if (!atlasTableColumns($pdo, $table)) {
            fwrite(STDERR, "Lewati tabel yang tidak ada di skema PHP: $table\n");
            continue;
        }
        foreach ($list as $row) {
            if (isset($row['password'])) {
                $row['password'] = password_hash((string) $row['password'], PASSWORD_DEFAULT);
            }
            if ($table === 'scenes' && !empty($row['panorama'])) {
                $row['panorama'] = atlasCopyUpload($row['panorama'], $protoDir, $app, 'panos');
            }
            if ($table === 'tags' && !empty($row['datasheet_url'])) {
                $row['datasheet_url'] = atlasCopyUpload($row['datasheet_url'], $protoDir, $app, 'datasheets');
            }
            atlasInsert($pdo, $table, $row, $table === 'settings');
            $rows++;
        }
        $tables++;
    }
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    fwrite(STDERR, 'Seed gagal: ' . $e->getMessage() . "\n");
    exit(5);
}

echo "seeded $tables tables, $rows rows\n";
