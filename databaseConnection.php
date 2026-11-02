<?php
function getDBConnection() {
    // Satu koneksi per request (skema tidak perlu dicek berulang kali)
    static $cached = null;
    if ($cached !== null) {
        return $cached;
    }

    try {
        // Lokasi DB bisa dipindah ke luar web root lewat env ATLAS_DB_PATH
        $dbFile = getenv('ATLAS_DB_PATH') ?: __DIR__ . '/database/database.db';
        $dbDir = dirname($dbFile);

        if (!is_dir($dbDir)) {
            mkdir($dbDir, 0755, true);
        }

        $pdo = new PDO("sqlite:" . $dbFile);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        // Aktifkan enforcement FK (SQLite default-nya OFF per koneksi)
        $pdo->exec('PRAGMA foreign_keys = ON');

        // Buat tabel users jika belum ada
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

        // Buat tabel scenes jika belum ada
        $pdo->exec("CREATE TABLE IF NOT EXISTS scenes (
            id INTEGER NOT NULL,
            scene_id TEXT NOT NULL,
            title TEXT NOT NULL,
            area TEXT,
            latitude REAL,
            longitude REAL,
            panorama TEXT NOT NULL,
            default_yaw REAL,
            default_pitch REAL,
            h_fov REAL,
            north_offset REAL,
            capture_date TEXT,
            PRIMARY KEY(id AUTOINCREMENT)
        )");

        // Buat tabel nav_links jika belum ada
        $pdo->exec("CREATE TABLE IF NOT EXISTS nav_links (
            id INTEGER NOT NULL,
            scene_id INTEGER NOT NULL,
            target_scene_id	INTEGER NOT NULL,
            label TEXT,
            symbol TEXT DEFAULT 'up' CHECK(symbol IN ('up', 'down', 'right', 'left', 'up-right', 'up-left', 'down-right', 'down-left')),
            pitch REAL,
            yaw	REAL,
            target_pitch INTEGER,
            target_yaw INTEGER,
            PRIMARY KEY(id AUTOINCREMENT),
            FOREIGN KEY(scene_id) REFERENCES scenes(id),
            FOREIGN KEY(target_scene_id) REFERENCES scenes(id)
        )");

        // Buat tabel observations jika belum ada
        $pdo->exec("CREATE TABLE IF NOT EXISTS observations (
            id INTEGER NOT NULL,
            observation_id TEXT NOT NULL UNIQUE,
            scene_id INTEGER NOT NULL,
            type TEXT DEFAULT 'Other' CHECK(type IN ('Asset Integrity Issue', 'Scaffolding', 'Access Control', 'Safety Hazard', 'Environmental', 'Corrosion', 'Leak / Spill', 'Equipment Damage', 'Housekeeping', 'Work Permit', 'Other')),
            status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'In Progress', 'Closed')),
            status_change_date TEXT NOT NULL,
            title TEXT NOT NULL,
            person_in_charge TEXT,
            due_date TEXT,
            detailed_description TEXT,
            pitch REAL NOT NULL,
            yaw REAL NOT NULL,
            created_by TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            title_or_description TEXT NOT NULL DEFAULT '',
            PRIMARY KEY(id AUTOINCREMENT),
            FOREIGN KEY(scene_id) REFERENCES scenes(id)
        )");

        // Buat tabel observation_attachements jika belum ada
        $pdo->exec("CREATE TABLE IF NOT EXISTS observation_attachments (
            id INTEGER NOT NULL,
            observation_id TEXT NOT NULL,
            file_path TEXT NOT NULL,
            file_size INTEGER,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY(id AUTOINCREMENT),
            FOREIGN KEY(observation_id) REFERENCES observations(observation_id) ON DELETE CASCADE
        )");

        // Riwayat perubahan status observation
        $pdo->exec("CREATE TABLE IF NOT EXISTS observation_status_history (
            id INTEGER NOT NULL,
            observation_id TEXT NOT NULL,
            status TEXT NOT NULL CHECK(status IN ('Open', 'In Progress', 'Closed')),
            changed_by TEXT,
            changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY(id AUTOINCREMENT),
            FOREIGN KEY(observation_id) REFERENCES observations(observation_id) ON DELETE CASCADE
        )");

        // Buat tabel tags (info tag / equipment tag di panorama) jika belum ada
        $pdo->exec("CREATE TABLE IF NOT EXISTS tags (
            id INTEGER NOT NULL,
            scene_id INTEGER NOT NULL,
            icon TEXT DEFAULT '📌',
            label TEXT NOT NULL,
            description TEXT,
            link TEXT,
            pitch REAL,
            yaw REAL,
            equipment_id TEXT,
            manufacturer TEXT,
            model TEXT,
            spec TEXT,
            location TEXT,
            install_date TEXT,
            datasheet_url TEXT,
            pi_tag TEXT,
            pi_unit TEXT,
            pi_var_name TEXT,
            pi_stale_minutes INTEGER,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY(id AUTOINCREMENT),
            FOREIGN KEY(scene_id) REFERENCES scenes(id)
        )");

        // Cache WebId PI Web API per path tag (hindari resolve berulang kali)
        $pdo->exec("CREATE TABLE IF NOT EXISTS pi_webids (
            path TEXT NOT NULL PRIMARY KEY,
            webid TEXT NOT NULL
        )");

        // Procedure simulator: skenario (steps/grading/timing/enrolled disimpan sebagai JSON)
        $pdo->exec("CREATE TABLE IF NOT EXISTS procedures (
            id TEXT NOT NULL PRIMARY KEY,
            title TEXT NOT NULL,
            description TEXT,
            steps TEXT NOT NULL,
            grading TEXT,
            timing TEXT,
            enrolled TEXT,
            created_by TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )");

        // Procedure simulator: hasil run (stepResults disimpan sebagai JSON)
        $pdo->exec("CREATE TABLE IF NOT EXISTS procedure_runs (
            id TEXT NOT NULL PRIMARY KEY,
            scenario_id TEXT,
            username TEXT,
            start_time TEXT,
            end_time TEXT,
            step_results TEXT,
            score INTEGER,
            passed INTEGER,
            timed_out INTEGER,
            out_of_order INTEGER,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )");

        // Reports: snippet / template / group disimpan per-baris sebagai JSON utuh
        $pdo->exec("CREATE TABLE IF NOT EXISTS rp_snippets (
            id TEXT NOT NULL PRIMARY KEY,
            data TEXT NOT NULL,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )");
        $pdo->exec("CREATE TABLE IF NOT EXISTS rp_templates (
            id TEXT NOT NULL PRIMARY KEY,
            data TEXT NOT NULL,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )");
        $pdo->exec("CREATE TABLE IF NOT EXISTS rp_groups (
            id TEXT NOT NULL PRIMARY KEY,
            data TEXT NOT NULL,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )");
        $pdo->exec("CREATE TABLE IF NOT EXISTS rp_report_log (
            id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
            action TEXT,
            report_title TEXT,
            recipients TEXT,
            file_name TEXT,
            user TEXT,
            timestamp TEXT
        )");

        // Jejak unggah/hapus file di uploads (panorama & media observation)
        $pdo->exec("CREATE TABLE IF NOT EXISTS upload_events (
            id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
            action TEXT NOT NULL,
            category TEXT,
            path TEXT NOT NULL,
            bytes INTEGER,
            username TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )");

        // Pengaturan aplikasi (mis. idle timeout)
        $pdo->exec("CREATE TABLE IF NOT EXISTS settings (
            key TEXT NOT NULL PRIMARY KEY,
            value TEXT NOT NULL
        )");
        $pdo->exec("INSERT OR IGNORE INTO settings (key, value) VALUES ('idle_minutes', '15')");
        $pdo->exec("INSERT OR IGNORE INTO settings (key, value) VALUES ('pi_base_url', '')");
        $pdo->exec("INSERT OR IGNORE INTO settings (key, value) VALUES ('pi_username', '')");
        $pdo->exec("INSERT OR IGNORE INTO settings (key, value) VALUES ('pi_password', '')");
        $pdo->exec("INSERT OR IGNORE INTO settings (key, value) VALUES ('pi_poll_interval', '60')");
        $pdo->exec("INSERT OR IGNORE INTO settings (key, value) VALUES ('pi_insecure_tls', '0')");
        $pdo->exec("INSERT OR IGNORE INTO settings (key, value) VALUES ('pi_stale_minutes', '5')");

        // Migrasi: kolom token sesi untuk guard login bersamaan (satu sesi aktif per user)
        $userCols = $pdo->query("PRAGMA table_info(users)")->fetchAll(PDO::FETCH_ASSOC);
        if (!in_array('session_token', array_column($userCols, 'name'), true)) {
            $pdo->exec("ALTER TABLE users ADD COLUMN session_token TEXT");
        }

        // Migrasi: ambang stale PI per tag (NULL = pakai ambang default di pengaturan PI)
        $tagCols = $pdo->query("PRAGMA table_info(tags)")->fetchAll(PDO::FETCH_ASSOC);
        if (!in_array('pi_stale_minutes', array_column($tagCols, 'name'), true)) {
            $pdo->exec("ALTER TABLE tags ADD COLUMN pi_stale_minutes INTEGER");
        }

        // Catatan login gagal (pembatasan brute-force di auth.php)
        $pdo->exec("CREATE TABLE IF NOT EXISTS login_attempts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL,
            ip TEXT NOT NULL,
            attempted_at INTEGER NOT NULL
        )");

        // Index untuk kolom yang sering dipakai filter/join. Idempoten agar aman
        // dijalankan ulang setiap koneksi pada database lama.
        $indexes = [
            'idx_nav_links_scene'   => 'CREATE INDEX IF NOT EXISTS idx_nav_links_scene ON nav_links(scene_id)',
            'idx_nav_links_target'  => 'CREATE INDEX IF NOT EXISTS idx_nav_links_target ON nav_links(target_scene_id)',
            'idx_tags_scene'        => 'CREATE INDEX IF NOT EXISTS idx_tags_scene ON tags(scene_id)',
            'idx_obs_scene'         => 'CREATE INDEX IF NOT EXISTS idx_obs_scene ON observations(scene_id)',
            'idx_obs_status'        => 'CREATE INDEX IF NOT EXISTS idx_obs_status ON observations(status)',
            'idx_obs_attach'        => 'CREATE INDEX IF NOT EXISTS idx_obs_attach ON observation_attachments(observation_id)',
            'idx_obs_history'       => 'CREATE INDEX IF NOT EXISTS idx_obs_history ON observation_status_history(observation_id)',
            'idx_login_ip'          => 'CREATE INDEX IF NOT EXISTS idx_login_ip ON login_attempts(ip, attempted_at)',
            'idx_login_user'        => 'CREATE INDEX IF NOT EXISTS idx_login_user ON login_attempts(username COLLATE NOCASE, attempted_at)',
            'idx_proc_runs_user'    => 'CREATE INDEX IF NOT EXISTS idx_proc_runs_user ON procedure_runs(username)',
            'idx_upload_events_time' => 'CREATE INDEX IF NOT EXISTS idx_upload_events_time ON upload_events(created_at)',
        ];
        foreach ($indexes as $sql) {
            try {
                $pdo->exec($sql);
            } catch (PDOException $e) {
                // Index bisa gagal pada DB lama yang datanya belum konsisten;
                // jangan gagalkan seluruh koneksi karena itu.
                error_log('[databaseConnection] Index dilewati: ' . $e->getMessage());
            }
        }

        // Migrasi: username unik (tanpa membedakan huruf besar/kecil). Index baru
        // bisa dibuat setelah username duplikat yang sudah ada dibereskan admin.
        $hasDuplicate = $pdo->query("SELECT 1 FROM users GROUP BY username COLLATE NOCASE HAVING COUNT(*) > 1 LIMIT 1")->fetchColumn();
        if (!$hasDuplicate) {
            $pdo->exec("CREATE UNIQUE INDEX IF NOT EXISTS ux_users_username ON users(username COLLATE NOCASE)");
        }

        $cached = $pdo;
        return $pdo;
    } catch (PDOException $e) {
        error_log('[databaseConnection] ' . $e->getMessage());
        if (!empty($_SERVER['HTTP_X_REQUESTED_WITH']) || strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false) {
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode(['status' => 'error', 'message' => 'Koneksi database gagal. Hubungi administrator.']);
            exit;
        }
        throw $e;
    }
}