<?php
require_once __DIR__ . '/errorCodes.php';

// Isian koneksi database (gaya template conn.php). Ubah nilai di bawah ini bila
// server MySQL berbeda. Variabel lingkungan ATLAS_DB_* yang diisi tetap menimpa
// nilai di sini, jadi produksi dapat memakai kredensial dari environment.
function dbConfig(): array {
    return [
        'db_host' => '127.0.0.1',
        'db_port' => '3306',
        'db_user' => 'root',
        'db_pass' => '',
        'db_name' => 'atlas_3sixty',
    ];
}

// Isian dbConfig() setelah ditimpa variabel lingkungan ATLAS_DB_* yang diisi.
function dbResolvedConfig(): array {
    $config = dbConfig();
    $password = getenv('ATLAS_DB_PASSWORD');
    return [
        'db_host' => getenv('ATLAS_DB_HOST') ?: $config['db_host'],
        'db_port' => getenv('ATLAS_DB_PORT') ?: $config['db_port'],
        'db_user' => getenv('ATLAS_DB_USER') ?: $config['db_user'],
        'db_pass' => $password === false ? $config['db_pass'] : $password,
        'db_name' => getenv('ATLAS_DB_NAME') ?: $config['db_name'],
    ];
}

function getDBConnection(): PDO {
    static $cached = null;
    if ($cached !== null) {
        return $cached;
    }

    try {
        $config = dbResolvedConfig();
        $host = $config['db_host'];
        $port = $config['db_port'];
        $name = $config['db_name'];
        $user = $config['db_user'];
        $password = $config['db_pass'];

        $appEnv = strtolower((string) (getenv('APP_ENV') ?: (getenv('ATLAS_ENV') ?: 'development')));
        if ($appEnv === 'production' && ($password === '' || strtolower($user) === 'root')) {
            throw new RuntimeException('The production environment requires a non-root database account with a password in the ATLAS_DB_* environment variables.');
        }

        // Port kosong berarti pakai port bawaan klien MySQL (3306), bukan DSN
        // dengan "port=" kosong yang perilakunya bergantung versi klien.
        $dsn = "mysql:host=$host;dbname=$name;charset=utf8mb4";
        if ($port !== '') {
            $dsn = "mysql:host=$host;port=$port;dbname=$name;charset=utf8mb4";
        }

        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_STRINGIFY_FETCHES => false,
            PDO::ATTR_TIMEOUT => 5,
            PDO::MYSQL_ATTR_MULTI_STATEMENTS => false,
            // UPDATE tanpa perubahan tetap dihitung sebagai baris yang ditemukan.
            PDO::MYSQL_ATTR_FOUND_ROWS => true,
        ];

        // Dukungan enkripsi transit SSL/TLS untuk koneksi ke server MySQL enterprise/remote
        $sslCa = getenv('ATLAS_DB_SSL_CA');
        if ($sslCa !== false && $sslCa !== '' && file_exists($sslCa)) {
            $options[PDO::MYSQL_ATTR_SSL_CA] = $sslCa;
            $verifyCert = getenv('ATLAS_DB_SSL_VERIFY');
            if ($verifyCert === '0' || strtolower((string) $verifyCert) === 'false') {
                $options[PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = false;
            } else {
                $options[PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = true;
            }
        }
        $sslCert = getenv('ATLAS_DB_SSL_CERT');
        $sslKey = getenv('ATLAS_DB_SSL_KEY');
        if ($sslCert !== false && $sslCert !== '' && file_exists($sslCert)) {
            $options[PDO::MYSQL_ATTR_SSL_CERT] = $sslCert;
        }
        if ($sslKey !== false && $sslKey !== '' && file_exists($sslKey)) {
            $options[PDO::MYSQL_ATTR_SSL_KEY] = $sslKey;
        }

        $pdo = new PDO($dsn, $user, $password, $options);
        $pdo->exec("SET time_zone = '+00:00'");
        $pdo->exec('SET SESSION group_concat_max_len = 1048576');
        $cached = $pdo;
        return $pdo;
    } catch (PDOException $e) {
        $cleanMsg = preg_replace('/password=\S+/i', 'password=***', $e->getMessage());
        error_log('[databaseConnection] ' . $cleanMsg);
        if (PHP_SAPI === 'cli') {
            throw $e;
        }
        http_response_code(500);
        $error = atlasWithErrorCode(['status' => 'error', 'message' => 'Database connection failed. Contact the administrator.']);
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
