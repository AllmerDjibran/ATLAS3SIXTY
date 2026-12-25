<?php
// CLI-only lifecycle for schemas created by the API/e2e harness, never the live DB.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

function atlasTestDBName(): string {
    $name = (string) getenv('ATLAS_DB_NAME');
    if (!preg_match('/\Aatlas_test_[a-f0-9]{32}\z/D', $name)) {
        throw new RuntimeException('Refusing database name: expected atlas_test_<32 lowercase hex>.');
    }
    return $name;
}

function atlasTestDBConfig(): array {
    $env = static function (string $key, string $default): string {
        $value = getenv($key);
        return $value === false ? $default : $value;
    };
    $config = [
        'host' => $env('ATLAS_DB_HOST', '127.0.0.1'),
        'port' => $env('ATLAS_DB_PORT', '3306'),
        'user' => $env('ATLAS_DB_USER', 'root'),
        'password' => $env('ATLAS_DB_PASSWORD', ''),
    ];
    if ($config['host'] === '' || preg_match('/[;\x00-\x20]/', $config['host'])
        || !ctype_digit($config['port']) || (int) $config['port'] < 1 || (int) $config['port'] > 65535) {
        throw new RuntimeException('Invalid MySQL host/port; refusing a DSN override.');
    }
    return $config;
}

function atlasTestDBServerIdentity(): array {
    $config = atlasTestDBConfig();
    unset($config['password']);
    return $config;
}

function atlasTestDBOwnerFile(): string {
    $file = (string) getenv('ATLAS_TEST_DB_OWNER_FILE');
    if ($file === '' || !is_dir(dirname($file)) || is_link($file)) {
        throw new RuntimeException('ATLAS_TEST_DB_OWNER_FILE must be in the harness scratch directory.');
    }
    return $file;
}

function atlasTestDBPath(string $path): string {
    $real = realpath($path);
    if ($real === false) throw new RuntimeException("Path does not exist: $path");
    $real = str_replace('\\', '/', $real);
    return PHP_OS_FAMILY === 'Windows' ? strtolower($real) : $real;
}

function atlasTestDBScratchApp(string $app): string {
    $path = atlasTestDBPath($app);
    $repo = atlasTestDBPath(dirname(__DIR__, 3));
    $scratch = atlasTestDBPath(dirname(atlasTestDBOwnerFile()));
    if ($path === $repo || str_starts_with($path, $repo . '/')
        || $path !== $scratch . '/app' || !is_file($app . '/app/Core/databaseConnection.php')) {
        throw new RuntimeException('Only a scratch app outside the repository may be seeded.');
    }
    return $path;
}

function atlasTestDBOwned(?string $app = null): array {
    $name = atlasTestDBName(); // Reject live/empty names before connecting or reading metadata.
    $file = atlasTestDBOwnerFile();
    if (!is_file($file)) throw new RuntimeException('Missing test database ownership receipt.');
    $owner = json_decode((string) file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
    if (($owner['name'] ?? null) !== $name || ($owner['created'] ?? false) !== true
        || ($owner['server'] ?? null) !== atlasTestDBServerIdentity()
        || !isset($owner['app']) || ($app !== null && $owner['app'] !== atlasTestDBScratchApp($app))) {
        throw new RuntimeException('Test database ownership does not match this harness.');
    }
    return $owner;
}

function atlasTestDBConnect(bool $serverOnly = false): PDO {
    $name = atlasTestDBName();
    $config = atlasTestDBConfig();
    if (!in_array('mysql', PDO::getAvailableDrivers(), true)) {
        throw new RuntimeException('pdo_mysql is required; there is no database fallback.');
    }
    $dsn = 'mysql:host=' . $config['host'] . ';port=' . $config['port'] . ';charset=utf8mb4';
    if (!$serverOnly) $dsn .= ';dbname=' . $name;
    $pdo = new PDO($dsn, $config['user'], $config['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_STRINGIFY_FETCHES => false,
        PDO::ATTR_TIMEOUT => 5,
        PDO::MYSQL_ATTR_FOUND_ROWS => true,
        PDO::MYSQL_ATTR_MULTI_STATEMENTS => false,
    ]);
    $pdo->exec("SET time_zone = '+00:00'");
    return $pdo;
}

function atlasTestDBConnection(?string $app = null): PDO {
    atlasTestDBOwned($app);
    return atlasTestDBConnect();
}

function atlasTestDBCreate(string $app): void {
    $name = atlasTestDBName();
    $app = atlasTestDBScratchApp($app);
    $file = atlasTestDBOwnerFile();
    $handle = @fopen($file, 'x'); // An existing receipt must never be adopted/overwritten.
    if ($handle === false) throw new RuntimeException('Test database ownership receipt already exists.');
    @chmod($file, 0600);
    $created = false;
    try {
        $pdo = atlasTestDBConnect(true); // No default/live schema is selected.
        // Deliberately no IF NOT EXISTS: a collision is not ours and must never be dropped.
        $pdo->exec("CREATE DATABASE `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $created = true;
        $receipt = json_encode(['name' => $name, 'created' => true, 'server' => atlasTestDBServerIdentity(), 'app' => $app], JSON_THROW_ON_ERROR);
        if (fwrite($handle, $receipt) !== strlen($receipt) || !fflush($handle)) {
            throw new RuntimeException('Cannot persist test database ownership receipt.');
        }
    } catch (Throwable $e) {
        if ($created) {
            try { $pdo->exec("DROP DATABASE `$name`"); }
            catch (Throwable $cleanup) {
                fclose($handle);
                throw new RuntimeException("Cleanup failed for owned database $name; receipt retained at $file: " . $cleanup->getMessage(), 0, $e);
            }
        }
        fclose($handle);
        unlink($file);
        throw $e;
    }
    fclose($handle);
}

function atlasTestDBDrop(): void {
    $owner = atlasTestDBOwned();
    $pdo = atlasTestDBConnect(true);
    $pdo->exec('DROP DATABASE `' . $owner['name'] . '`');
    if (!unlink(atlasTestDBOwnerFile())) throw new RuntimeException('Cannot remove ownership receipt.');
}

function atlasTestDBIdentifier(string $name): string {
    if (!preg_match('/\A[a-z_][a-z0-9_]*\z/D', $name)) {
        throw new RuntimeException("Invalid fixture SQL identifier: $name");
    }
    return '`' . $name . '`';
}

function atlasTestDBInitialize(string $app): PDO {
    $pdo = atlasTestDBConnection($app);
    $sql = file_get_contents($app . '/database/schema_mysql.sql');
    if ($sql === false) throw new RuntimeException('Missing database/schema_mysql.sql in scratch app.');
    $statements = array_values(array_filter(array_map('trim', explode(';', $sql)), 'strlen'));
    if (count($statements) !== 21) throw new RuntimeException('Expected exactly 21 CREATE TABLE statements.');
    $expected = [];
    foreach ($statements as $statement) {
        if (!preg_match('/\ACREATE\s+TABLE\s+`?([a-z_][a-z0-9_]*)`?\s*\(/i', $statement, $match)) {
            throw new RuntimeException('Test schema must contain only unqualified CREATE TABLE statements.');
        }
        $expected[] = $match[1];
    }
    $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    if (!$tables) {
        foreach ($statements as $statement) $pdo->exec($statement);
    } else {
        sort($tables);
        sort($expected);
        if ($tables !== $expected) throw new RuntimeException('Unexpected tables in owned test schema.');
    }
    $settings = $pdo->prepare('INSERT INTO settings (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `key` = VALUES(`key`)');
    foreach (['pi_base_url' => '', 'pi_username' => '', 'pi_password' => '', 'pi_poll_interval' => '60', 'pi_insecure_tls' => '0', 'pi_stale_minutes' => '5'] as $key => $value) {
        $settings->execute([$key, $value]);
    }
    return $pdo;
}

function atlasTestDBReset(): void {
    $pdo = atlasTestDBConnection();
    // Remove test-created triggers too; otherwise fault-injection tests leak across resets.
    $triggers = $pdo->query('SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE()')->fetchAll(PDO::FETCH_COLUMN);
    foreach ($triggers as $trigger) $pdo->exec('DROP TRIGGER ' . atlasTestDBIdentifier($trigger));
    $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
    try {
        foreach ($tables as $table) $pdo->exec('TRUNCATE TABLE ' . atlasTestDBIdentifier($table));
    } finally {
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
    }
}

// Include this file from seed helpers or invoke: php mysql_test_database.php create|drop|reset|scalar [app|SQL].
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    try {
        switch ($argv[1] ?? '') {
            case 'create': atlasTestDBCreate($argv[2] ?? ''); break;
            case 'drop': atlasTestDBDrop(); break;
            case 'reset': atlasTestDBReset(); break;
            case 'scalar':
                $stmt = atlasTestDBConnection()->query($argv[2] ?? '');
                if ($stmt->columnCount() > 0) echo $stmt->fetchColumn();
                break;
            default: throw new RuntimeException('Usage: mysql_test_database.php create|drop|reset|scalar [app|SQL]');
        }
    } catch (Throwable $e) {
        fwrite(STDERR, 'MySQL test database: ' . $e->getMessage() . "\n");
        exit(1);
    }
}
