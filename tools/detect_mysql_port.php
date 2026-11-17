<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Mencari port MySQL/MariaDB pada satu host dengan mencoba beberapa port.
//
//   php tools/detect_mysql_port.php
//   php tools/detect_mysql_port.php --host=192.168.1.10 --ports=3306,3307
//   php tools/detect_mysql_port.php --timeout=2
//   php tools/detect_mysql_port.php --save           (tulis port ke databaseConnection.php)
//   php tools/detect_mysql_port.php --save=3307      (pilih port bila beberapa menjawab)
//
// Hanya host yang diberikan, bukan rentang jaringan. Kredensial dibaca dari
// dbConfig()/env ATLAS_DB_*, dan pemeriksaan hanya menjalankan SELECT VERSION().

require_once __DIR__ . '/../databaseConnection.php';

$config = dbResolvedConfig();
$host = (string) $config['db_host'];
$ports = ['3306', '3307', '3308'];
$timeout = 1;
$save = false;

foreach (array_slice($argv, 1) as $arg) {
    if ($arg === '--help' || $arg === '-h') {
        echo "Usage: php tools/detect_mysql_port.php [--host=alamat] [--ports=3306,3307] [--timeout=detik] [--save[=port]]\n";
        exit(0);
    }
    if (preg_match('/^--host=(.+)$/', $arg, $m)) {
        $host = trim($m[1]);
        continue;
    }
    if (preg_match('/^--ports=(.+)$/', $arg, $m)) {
        $ports = array_values(array_unique(array_map('trim', explode(',', $m[1]))));
        continue;
    }
    if (preg_match('/^--timeout=(\d+)$/', $arg, $m)) {
        $timeout = max(1, (int) $m[1]);
        continue;
    }
    if ($arg === '--save') {
        $save = 'auto';
        continue;
    }
    if (preg_match('/^--save=(\d{1,5})$/', $arg, $m)) {
        $save = (int) $m[1];
        if ($save < 1 || $save > 65535) {
            fwrite(STDERR, "Port untuk --save harus 1-65535.\n");
            exit(2);
        }
        continue;
    }
    fwrite(STDERR, "Argumen tidak dikenal: $arg\n");
    exit(2);
}

$targets = [];
foreach ($ports as $port) {
    if (preg_match('/^\d{1,5}$/', $port) && (int) $port >= 1 && (int) $port <= 65535) {
        $targets[] = (int) $port;
    }
}
if ($host === '' || count($targets) === 0) {
    fwrite(STDERR, "Host dan daftar port wajib valid. Contoh: --host=127.0.0.1 --ports=3306,3307\n");
    exit(2);
}
if (count($targets) > 64) {
    fwrite(STDERR, "Maksimal 64 port per pemanggilan.\n");
    exit(2);
}

function detectFirstLine(string $text): string
{
    $line = strtok($text, "\n");
    return $line === false ? $text : $line;
}

// Menulis nilai 'db_port' di dbConfig() pada databaseConnection.php.
function saveDetectedPort(int $port): string
{
    $target = dirname(__DIR__) . '/databaseConnection.php';
    $source = @file_get_contents($target);
    if ($source === false) {
        throw new RuntimeException('Tidak dapat membaca ' . $target);
    }
    $pattern = "/('db_port'\\s*=>\\s*)(?:'[^']*'|\"[^\"]*\")/";
    if (preg_match_all($pattern, $source, $matches) !== 1) {
        throw new RuntimeException("Baris 'db_port' tidak ditemukan tepat satu kali di " . $target . '; ubah manual.');
    }
    $updated = preg_replace_callback($pattern, static function (array $m) use ($port): string {
        return $m[1] . "'" . $port . "'";
    }, $source, 1);
    if (!is_string($updated)) {
        throw new RuntimeException('Gagal menyusun isi ' . $target);
    }
    if ($updated === $source || file_put_contents($target, $updated, LOCK_EX) !== false) {
        return $target;
    }
    throw new RuntimeException('Gagal menulis ' . $target);
}

echo "Cek port MySQL pada $host\n";
echo '  User     : ' . $config['db_user'] . "\n";
echo '  Database : ' . $config['db_name'] . " (tidak dipilih saat cek)\n";
echo '  Timeout  : ' . $timeout . " detik/port\n";
if (DIRECTORY_SEPARATOR === '/' && strcasecmp($host, 'localhost') === 0) {
    // Di Linux, PDO memakai socket Unix untuk host "localhost" dan mengabaikan
    // port, sehingga setiap port akan tampak menjawab.
    echo "  Catatan  : host \"localhost\" dapat memakai socket Unix; pakai 127.0.0.1 agar port TCP benar-benar diuji.\n";
}
echo "\n";

$found = [];
foreach ($targets as $port) {
    $start = microtime(true);
    try {
        $probe = new PDO("mysql:host=$host;port=$port;charset=utf8mb4", $config['db_user'], $config['db_pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_TIMEOUT => $timeout,
        ]);
        $version = $probe->query('SELECT VERSION()')->fetchColumn();
        $probe = null;
        printf("  %-6d MySQL menjawab (%s, %.0f ms)\n", $port, $version, (microtime(true) - $start) * 1000);
        $found[] = $port;
    } catch (PDOException $e) {
        // 1045 (akses ditolak) dan 1049 (database tidak ada) berarti server MySQL
        // memang ada di port itu; hanya kredensial/nama database yang tidak cocok.
        $driverCode = (int) ($e->errorInfo[1] ?? 0);
        $answered = in_array($driverCode, [1045, 1049], true);
        if ($answered) {
            printf("  %-6d MySQL menjawab, tetapi ditolak: %s\n", $port, detectFirstLine($e->getMessage()));
            $found[] = $port;
        } else {
            printf("  %-6d tidak ada layanan MySQL (%.0f ms)\n", $port, (microtime(true) - $start) * 1000);
        }
    }
}

if (count($found) > 0) {
    echo "\nPort yang menjawab: " . implode(', ', $found) . "\n";
    if ($save === false) {
        echo "Isi 'db_port' pada dbConfig() di databaseConnection.php dengan port tersebut";
        echo count($found) > 1 ? " (beberapa port aktif; pilih yang dipakai aplikasi), atau jalankan ulang dengan --save.\n" : ", atau jalankan ulang dengan --save.\n";
        exit(0);
    }
    if ($save === 'auto' && count($found) > 1) {
        fwrite(STDERR, "Beberapa port menjawab; pilih satu dengan --save=<port>.\n");
        exit(2);
    }
    $port = $save === 'auto' ? $found[0] : $save;
    if (!in_array($port, $found, true)) {
        fwrite(STDERR, "Port $port tidak termasuk yang menjawab (" . implode(', ', $found) . ").\n");
        exit(2);
    }
    $envPort = getenv('ATLAS_DB_PORT');
    if ($envPort !== false && $envPort !== '') {
        fwrite(STDERR, "Peringatan: ATLAS_DB_PORT=$envPort akan menimpa nilai tersimpan.\n");
    }
    try {
        $file = saveDetectedPort($port);
        echo "Tersimpan: $file (db_port=$port)\n";
        echo "db_host, db_user, db_pass, dan db_name tetap diisi di dbConfig().\n";
    } catch (RuntimeException $e) {
        fwrite(STDERR, $e->getMessage() . "\n");
        exit(1);
    }
    exit(0);
}

echo "\nTidak ada port yang menjawab. Periksa host, firewall, dan apakah layanan MySQL/MariaDB menyala.\n";
exit(1);
