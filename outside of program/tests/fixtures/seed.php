<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Seed akun uji pada skema MySQL milik harness (dipanggil tests/api.sh).
// Requires ATLAS_DB_NAME and ATLAS_TEST_DB_OWNER_FILE from mysql_test_database.php create.

$app = $argv[1] ?? '';
if ($app === '' || !is_file($app . '/app/Core/databaseConnection.php')) {
    fwrite(STDERR, "Path aplikasi tidak valid.\n");
    exit(2);
}

require_once __DIR__ . '/mysql_test_database.php';
$pdo = atlasTestDBInitialize($app);

$password = password_hash('TestPass#2026', PASSWORD_DEFAULT);
$users = [
    ['admin', 'admin', 'approved'],
    ['contributor', 'contributor', 'approved'],
    ['visitor', 'visitor', 'approved'],
    ['pending', 'visitor', 'pending'],
];

$stmt = $pdo->prepare('INSERT INTO users (username, password, role, status) VALUES (?, ?, ?, ?)');
foreach ($users as $user) {
    $stmt->execute([$user[0], $password, $user[1], $user[2]]);
}

echo "seeded " . count($users) . " users\n";