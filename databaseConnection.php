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

        // Buat tabel nav_links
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