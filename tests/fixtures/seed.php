<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Seed akun uji pada database sementara (dipanggil tests/api.sh).
// Usage: ATLAS_DB_PATH=/path/db.sqlite php tests/fixtures/seed.php /path/app

$app = $argv[1] ?? '';
if ($app === '' || !is_file($app . '/databaseConnection.php')) {
    fwrite(STDERR, "Path aplikasi tidak valid.\n");
    exit(2);
}

require $app . '/databaseConnection.php';
$pdo = getDBConnection();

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