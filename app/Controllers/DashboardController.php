<?php
// ==========================================
// DASHBOARD CONTROLLER (statistik agregat semua modul)
// GET -> JSON: KPI (scenes/tags/obs/active users/docs), ring status & role,
//      tags per scene, feed aktivitas
// Akses: semua user approved; blok user hanya untuk admin
// ==========================================
require_once __DIR__ . '/../Core/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/../Core/sessionBootstrap.php';

header('Content-Type: application/json; charset=utf-8');

function dashRespond($payload, $code = null) {
    httpRespond($payload, $code);
}

if (!isset($_SESSION['user'])) {
    dashRespond(['status' => 'error', 'message' => 'Please sign in first.'], 401);
}
if (($_SESSION['status'] ?? 'guest') !== 'approved') {
    dashRespond(['status' => 'error', 'message' => 'Your account has not been approved yet.'], 403);
}

$isAdmin = ($_SESSION['role'] ?? '') === 'admin';

// GET tidak menulis sesi; lepas lock agar request paralel tidak antre.
session_write_close();

try {
    $pdo = getDBConnection();

    $scalar = function ($sql, $args = []) use ($pdo) {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($args);
        return (int) $stmt->fetchColumn();
    };
    // Daftar {name, value} dari query GROUP BY
    $pairs = function ($sql, $args = []) use ($pdo) {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($args);
        $out = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $out[] = ['name' => (string) $row['name'], 'value' => (int) $row['value']];
        }
        return $out;
    };

    $sceneName = "COALESCE(NULLIF(TRIM(s.title), ''), s.scene_id)";

    // Tabel opsional: baru ada setelah fiturnya dipakai/diport. Daftar tabel
    // diambil sekali, bukan satu query information_schema per pemeriksaan.
    $existingTables = null;
    $tableExists = function ($name) use ($pdo, &$existingTables) {
        if ($existingTables === null) {
            $existingTables = [];
            foreach ($pdo->query('SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()') as $row) {
                $existingTables[strtolower((string) $row['table_name'])] = true;
            }
        }
        return isset($existingTables[strtolower($name)]);
    };

    // User dianggap aktif bila presence dalam 15 menit terakhir. Hanya akun approved
    // yang dihitung (akun pending juga menyentuh presence saat membuka layar tunggu),
    // supaya pembilang sejalan dengan penyebut 'users' di bawah.
    $activeMinutes = 15;
    $activeUsers = null;
    if ($tableExists('user_presence')) {
        $activeUsers = $scalar("SELECT COUNT(*) FROM user_presence p
                                JOIN users u ON u.username = p.username
                                WHERE u.status = 'approved'
                                  AND p.last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? MINUTE)",
                               [$activeMinutes]);
    }
    // Saved Documents = file di data/reports (dibuat modul Reports), kedalaman 2
    $savedDocuments = 0;
    $savedDocsFolders = [];
    $rpBase = realpath(ATLAS_ROOT . '/data/reports');
    if ($rpBase !== false) {
        $skip = ['.', '..'];
        $folderCounts = [];
        foreach (array_diff(scandir($rpBase), $skip) as $entry) {
            $p = $rpBase . DIRECTORY_SEPARATOR . $entry;
            if (is_file($p)) {
                $savedDocuments++;
                $folderCounts['(root)'] = ($folderCounts['(root)'] ?? 0) + 1;
            } elseif (is_dir($p)) {
                $n = count(array_filter(array_diff(scandir($p), $skip),
                    fn($f) => is_file($p . DIRECTORY_SEPARATOR . $f)));
                if ($n > 0) {
                    $savedDocuments += $n;
                    $folderCounts[$entry] = $n;
                }
            }
        }
        arsort($folderCounts);
        $savedDocsFolders = array_map(fn($k, $v) => ['name' => $k, 'value' => $v], array_keys($folderCounts), array_values($folderCounts));
    }

    // Statistik modul Procedures & Reports (tabel dibuat saat controller pertama dipakai)
    $scenarios = $tableExists('procedures') ? $scalar("SELECT COUNT(*) FROM procedures") : null;
    $simRuns = null;
    $avgSimScore = null;
    $passedRuns = null;
    $simRunsPerScenario = [];
    if ($tableExists('procedure_runs')) {
        $simRuns = $scalar("SELECT COUNT(*) FROM procedure_runs");
        $passedRuns = $scalar("SELECT COUNT(*) FROM procedure_runs WHERE passed = 1");
        $stmt = $pdo->query("SELECT AVG(score) FROM procedure_runs");
        $avg = $stmt->fetchColumn();
        $avgSimScore = $avg === null ? null : round((float) $avg);
        if ($tableExists('procedures')) {
            $simRunsPerScenario = $pairs("SELECT COALESCE(NULLIF(TRIM(p.title), ''), p.id) AS name, COUNT(r.id) AS value
                                         FROM procedures p LEFT JOIN procedure_runs r ON r.scenario_id = p.id
                                         GROUP BY p.id, p.title HAVING value > 0 ORDER BY value DESC, name ASC");
        }
    }
    $rpTemplates = $tableExists('rp_templates') ? $scalar("SELECT COUNT(*) FROM rp_templates") : null;
    $rpSnippets = $tableExists('rp_snippets') ? $scalar("SELECT COUNT(*) FROM rp_snippets") : null;

    $kpis = [
        'scenes'         => $scalar("SELECT COUNT(*) FROM scenes"),
        'scenesWithGps'  => $scalar("SELECT COUNT(*) FROM scenes WHERE latitude IS NOT NULL AND longitude IS NOT NULL
                                     AND NOT (latitude = 0 AND longitude = 0)"),
        'areas'          => $scalar("SELECT COUNT(DISTINCT TRIM(area)) FROM scenes WHERE area IS NOT NULL AND TRIM(area) <> ''"),
        'tags'           => $scalar("SELECT COUNT(*) FROM tags"),
        'tagScenes'      => $scalar("SELECT COUNT(DISTINCT scene_id) FROM tags"),
        'observations'   => $scalar("SELECT COUNT(*) FROM observations"),
        'openObs'        => $scalar("SELECT COUNT(*) FROM observations WHERE status = 'Open'"),
        'overdueObs'     => $scalar("SELECT COUNT(*) FROM observations WHERE status <> 'Closed' AND due_date IS NOT NULL AND DATE(NULLIF(due_date, '')) < UTC_DATE()"),
        'activeUsers'    => $activeUsers,
        'idleMinutes'    => $activeMinutes,
        'savedDocuments' => $savedDocuments,
        'scenarios'      => $scenarios,
        'simRuns'        => $simRuns,
        'avgSimScore'    => $avgSimScore,
        'passedRuns'     => $passedRuns,
        'rpTemplates'    => $rpTemplates,
        'rpSnippets'     => $rpSnippets,
        // Penyebut kartu Active users: akun approved saja (sama dengan "Approved accounts" di Users).
        'users'          => $isAdmin ? $scalar("SELECT COUNT(*) FROM users WHERE status = 'approved'") : null,
        'pendingUsers'   => $isAdmin ? $scalar("SELECT COUNT(*) FROM users WHERE status = 'pending'") : null,
    ];

    $obsStatuses = ['Open', 'In Progress', 'Closed'];
    $obsByStatusRaw = $pairs("SELECT status AS name, COUNT(*) AS value FROM observations GROUP BY status");
    $obsByStatus = array_map(function ($st) use ($obsByStatusRaw) {
        $hit = array_values(array_filter($obsByStatusRaw, fn ($r) => $r['name'] === $st));
        return ['name' => $st, 'value' => $hit ? $hit[0]['value'] : 0];
    }, $obsStatuses);

    $stats = [
        'kpis'          => $kpis,
        'obsByStatus'   => $obsByStatus,
        'simRunsPerScenario' => $simRunsPerScenario,
        'savedDocsFolders' => $savedDocsFolders,
        'tagsPerScene'  => $pairs("SELECT $sceneName AS name, COUNT(*) AS value
                                   FROM tags t JOIN scenes s ON s.id = t.scene_id
                                   GROUP BY t.scene_id, s.title, s.scene_id ORDER BY value DESC, name ASC LIMIT 8"),
        'usersByRole'   => $isAdmin ? $pairs("SELECT CASE
                                            WHEN status = 'pending' THEN 'Pending'
                                            WHEN role = 'admin' THEN 'Admin'
                                            WHEN role = 'contributor' THEN 'Contributor'
                                            ELSE 'Visitor' END AS name, COUNT(*) AS value
                                   FROM users GROUP BY name ORDER BY value DESC") : [],
        'activity'      => [],
    ];

    // ---- Feed aktivitas: gabung 3 sumber terbaru, urut desc, ambil 10 ----
    $activityRows = [];
    $stmt = $pdo->prepare("SELECT h.changed_at AS time,
                                  'status' AS kind,
                                  CONCAT(o.title, ' → ', CASE h.status
                                      WHEN 'Open' THEN 'Open'
                                      WHEN 'In Progress' THEN 'In progress'
                                      WHEN 'Closed' THEN 'Closed'
                                      ELSE h.status END) AS text
                           FROM observation_status_history h
                           JOIN observations o ON o.observation_id = h.observation_id
                           ORDER BY h.id DESC LIMIT 10");
    $stmt->execute();
    $activityRows = array_merge($activityRows, $stmt->fetchAll(PDO::FETCH_ASSOC));

    $stmt = $pdo->prepare("SELECT created_at AS time, 'obs' AS kind, CONCAT('New observation: ', title) AS text
                           FROM observations ORDER BY id DESC LIMIT 10");
    $stmt->execute();
    $activityRows = array_merge($activityRows, $stmt->fetchAll(PDO::FETCH_ASSOC));

    $stmt = $pdo->prepare("SELECT created_at AS time, 'tag' AS kind, CONCAT('New tag: ', label) AS text
                           FROM tags ORDER BY id DESC LIMIT 10");
    $stmt->execute();
    $activityRows = array_merge($activityRows, $stmt->fetchAll(PDO::FETCH_ASSOC));

    if ($tableExists('rp_report_log')) {
        $stmt = $pdo->prepare("SELECT timestamp AS time, 'rp' AS kind,
                                      CONCAT(CASE action WHEN 'email' THEN 'Report sent: ' WHEN 'print' THEN 'Report printed: '
                                      ELSE 'Report saved: ' END, report_title) AS text
                               FROM rp_report_log ORDER BY id DESC LIMIT 10");
        $stmt->execute();
        $activityRows = array_merge($activityRows, $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    // Feed berisi dua format: UTC naive dari tabel ATLAS dan ISO ber-zona dari
    // rp_report_log. "UTC" ditambahkan agar keduanya dibandingkan pada waktu yang sama.
    $toEpoch = fn ($value) => strtotime(str_contains((string) $value, 'T') ? $value : $value . ' UTC') ?: 0;
    usort($activityRows, fn ($a, $b) => $toEpoch($b['time']) <=> $toEpoch($a['time']));
    $stats['activity'] = array_slice($activityRows, 0, 10);

    dashRespond([
        'status'       => 'success',
        'canViewUsers' => $isAdmin,
        'generatedAt'  => gmdate('Y-m-d H:i:s'),
        'stats'        => $stats,
    ]);
} catch (Exception $e) {
    error_log('[dashboardController] ' . $e->getMessage());
    dashRespond(['status' => 'error', 'message' => 'Could not compile statistics.'], 500);
}
