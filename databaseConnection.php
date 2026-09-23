<?php
try {
    // Path ke file database SQLite Anda
    $dbDir = __DIR__ . '/database';
    $dbFile = $dbDir . '/database.db';

    // Pastikan folder database ada
    if (!is_dir($dbDir)) {
        mkdir($dbDir, 0777, true);
    }

    // Membuat instance PDO
    $pdo = new PDO("sqlite:" . $dbFile);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    // Membuat tabel Users
    $pdo->exec("CREATE TABLE IF NOT EXISTS users (
        id INTEGER,
        username TEXT NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'visitor' CHECK(role IN ('admin', 'contributor', 'visitor')),
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(id AUTOINCREMENT)
    )");

} catch (PDOException $e) {
    // Jika diakses via AJAX/JSON, jangan cetak HTML error mentah
    if (!empty($_SERVER['HTTP_X_REQUESTED_WITH']) || strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['status' => 'error', 'message' => 'Database Connection Failed: ' . $e->getMessage()]);
        exit;
    }
    
    $pesan = "Connection failed: " . $e->getMessage();
    echo "<script>console.error(" . json_encode($pesan) . ");</script>";
}
?>