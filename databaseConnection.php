<?php
function getDBConnection() {
    try {
        $dbDir = __DIR__ . '/database';
        $dbFile = $dbDir . '/database.db';

        if (!is_dir($dbDir)) {
            mkdir($dbDir, 0777, true);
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

        return $pdo;
    } catch (PDOException $e) {
        if (!empty($_SERVER['HTTP_X_REQUESTED_WITH']) || strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false) {
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode(['status' => 'error', 'message' => 'Database Connection Failed: ' . $e->getMessage()]);
            exit;
        }
        throw $e;
    }
}