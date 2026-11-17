<?php
require_once __DIR__ . '/errorCodes.php';

function getDBConnection(): PDO {
    static $cached = null;
    if ($cached !== null) {
        return $cached;
    }

    try {
        $host = getenv('ATLAS_DB_HOST') ?: '127.0.0.1';
        $port = getenv('ATLAS_DB_PORT') ?: '3306';
        $name = getenv('ATLAS_DB_NAME') ?: 'atlas_3sixty';
        $user = getenv('ATLAS_DB_USER') ?: 'root';
        $password = getenv('ATLAS_DB_PASSWORD');
        $pdo = new PDO("mysql:host=$host;port=$port;dbname=$name;charset=utf8mb4", $user, $password === false ? '' : $password, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_STRINGIFY_FETCHES => false,
            PDO::ATTR_TIMEOUT => 5,
            PDO::MYSQL_ATTR_MULTI_STATEMENTS => false,
            // UPDATE tanpa perubahan tetap dihitung sebagai baris yang ditemukan.
            PDO::MYSQL_ATTR_FOUND_ROWS => true,
        ]);
        $pdo->exec("SET time_zone = '+00:00'");
        $pdo->exec('SET SESSION group_concat_max_len = 1048576');
        $cached = $pdo;
        return $pdo;
    } catch (PDOException $e) {
        error_log('[databaseConnection] ' . $e->getMessage());
        if (PHP_SAPI === 'cli') {
            throw $e;
        }
        http_response_code(500);
        $error = atlasWithErrorCode(['status' => 'error', 'message' => 'Koneksi database gagal. Hubungi administrator.']);
        if (!empty($_SERVER['HTTP_X_REQUESTED_WITH']) || strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false) {
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode($error);
        } else {
            header('Content-Type: text/plain; charset=utf-8');
            echo $error['message'];
        }
        exit;
    }
}
