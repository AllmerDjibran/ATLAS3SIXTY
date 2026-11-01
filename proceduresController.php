<?php
// ==========================================
// PROCEDURES CONTROLLER (Procedure Simulator)
// GET  ?what=scenarios -> daftar skenario (non-admin: hanya yang enrolled/milik sendiri)
// GET  ?what=runs      -> daftar hasil simulasi (admin: semua, lainnya: milik sendiri)
// GET  ?what=users     -> daftar user approved (admin only)
// POST JSON            -> action=save_scenario|save_run|delete_scenario|delete_run
// ==========================================
require_once __DIR__ . '/databaseConnection.php';

// Sesi + CSRF + sinkron role/status user (lihat sessionBootstrap.php)
require_once __DIR__ . '/sessionBootstrap.php';

header('Content-Type: application/json; charset=utf-8');

function psRespond($payload, $code = null) {
    httpRespond($payload, $code);
}

function psCanUse() {
    return ($_SESSION['status'] ?? 'guest') === 'approved' && isset($_SESSION['user']);
}

function psIsAdmin() {
    return psCanUse() && ($_SESSION['role'] ?? 'guest') === 'admin';
}

function psJsonCol($value, $default = null) {
    if ($value === null || $value === '') return $default;
    $decoded = json_decode($value, true);
    return $decoded === null ? $default : $decoded;
}

function psEncodeJson($value) {
    if ($value === null || $value === [] || $value === '') return null;
    return json_encode($value);
}

function psScenarioRow($row) {
    return [
        'id' => $row['id'],
        'title' => $row['title'],
        'description' => $row['description'],
        'steps' => psJsonCol($row['steps'] ?? null, []),
        'grading' => psJsonCol($row['grading'] ?? null, null),
        'timing' => psJsonCol($row['timing'] ?? null, null),
        'enrolled' => psJsonCol($row['enrolled'] ?? null, []),
        'createdBy' => $row['created_by'] ?? null,
        'createdAt' => $row['created_at'] ?? null,
    ];
}

function psRunRow($row) {
    return [
        'id' => $row['id'],
        'scenarioId' => $row['scenario_id'],
        'username' => $row['username'],
        'startTime' => $row['start_time'],
        'endTime' => $row['end_time'],
        'stepResults' => psJsonCol($row['step_results'] ?? null, []),
        'score' => intval($row['score'] ?? 0),
        'passed' => ((int) ($row['passed'] ?? 0)) === 1,
        'timedOut' => ((int) ($row['timed_out'] ?? 0)) === 1,
        'outOfOrder' => intval($row['out_of_order'] ?? 0),
        'createdAt' => $row['created_at'] ?? null,
    ];
}

$pdo = getDBConnection();
$method = $_SERVER['REQUEST_METHOD'];

try {
    if (!isset($_SESSION['user'])) {
        psRespond(['status' => 'error', 'message' => 'Silakan login terlebih dahulu.'], 401);
    }
    if (!psCanUse()) {
        psRespond(['status' => 'error', 'message' => 'Anda tidak punya akses ke modul procedures.'], 403);
    }
    $user = $_SESSION['user'];

    if ($method === 'GET') {
        $what = $_GET['what'] ?? '';

        if ($what === 'scenarios') {
            $rows = $pdo->query('SELECT * FROM procedures ORDER BY created_at DESC')->fetchAll(PDO::FETCH_ASSOC);
            $out = [];
            foreach ($rows as $row) {
                $sc = psScenarioRow($row);
                if (!psIsAdmin()) {
                    $enrolled = is_array($sc['enrolled']) ? $sc['enrolled'] : [];
                    if ($enrolled && !in_array($user, $enrolled, true) && $sc['createdBy'] !== $user) continue;
                }
                $out[] = $sc;
            }
            psRespond(['status' => 'success', 'data' => $out]);
        }

        if ($what === 'runs') {
            if (psIsAdmin()) {
                $rows = $pdo->query('SELECT * FROM procedure_runs ORDER BY created_at DESC')->fetchAll(PDO::FETCH_ASSOC);
            } else {
                $stmt = $pdo->prepare('SELECT * FROM procedure_runs WHERE username = :u ORDER BY created_at DESC');
                $stmt->execute([':u' => $user]);
                $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            }
            psRespond(['status' => 'success', 'data' => array_map('psRunRow', $rows)]);
        }

        if ($what === 'users') {
            if (!psIsAdmin()) {
                psRespond(['status' => 'error', 'message' => 'Hanya admin yang dapat melihat daftar user.'], 403);
            }
            $stmt = $pdo->query("SELECT username FROM users WHERE status = 'approved' ORDER BY username");
            $out = array_map(fn($r) => ['username' => $r['username']], $stmt->fetchAll(PDO::FETCH_ASSOC));
            psRespond(['status' => 'success', 'data' => $out]);
        }

        psRespond(['status' => 'error', 'message' => 'Parameter what tidak dikenal.'], 422);
    }

    if ($method === 'POST') {
        $payload = json_decode(file_get_contents('php://input'), true);
        if (!is_array($payload)) {
            psRespond(['status' => 'error', 'message' => 'Body JSON tidak valid.'], 422);
        }
        $action = $payload['action'] ?? '';

        if ($action === 'save_scenario') {
            if (!psIsAdmin()) {
                psRespond(['status' => 'error', 'message' => 'Hanya admin yang dapat menyimpan skenario.'], 403);
            }
            $sc = $payload['scenario'] ?? null;
            if (!is_array($sc)) {
                psRespond(['status' => 'error', 'message' => 'Data skenario tidak dikirim.'], 422);
            }
            $id = trim((string) ($sc['id'] ?? ''));
            $title = trim((string) ($sc['title'] ?? ''));
            if ($id === '' || $title === '') {
                psRespond(['status' => 'error', 'message' => 'ID dan judul skenario wajib diisi.'], 422);
            }
            $description = trim((string) ($sc['description'] ?? ''));
            $steps = $sc['steps'] ?? [];
            if (!is_array($steps)) $steps = [];

            $check = $pdo->prepare('SELECT COUNT(*) FROM procedures WHERE id = ?');
            $check->execute([$id]);
            $scenarioMessage = $check->fetchColumn() ? 'Skenario berhasil diperbarui.' : 'Skenario berhasil ditambahkan.';

            $stmt = $pdo->prepare('INSERT INTO procedures (id, title, description, steps, grading, timing, enrolled, created_by)
                VALUES (:id, :title, :description, :steps, :grading, :timing, :enrolled, :created_by)
                ON CONFLICT(id) DO UPDATE SET title = excluded.title, description = excluded.description,
                    steps = excluded.steps, grading = excluded.grading, timing = excluded.timing,
                    enrolled = excluded.enrolled');
            $stmt->execute([
                ':id' => $id,
                ':title' => $title,
                ':description' => $description === '' ? null : $description,
                ':steps' => psEncodeJson($steps) ?? '[]',
                ':grading' => psEncodeJson($sc['grading'] ?? null),
                ':timing' => psEncodeJson($sc['timing'] ?? null),
                ':enrolled' => psEncodeJson(is_array($sc['enrolled'] ?? null) ? $sc['enrolled'] : []),
                ':created_by' => $user,
            ]);
            psRespond(['status' => 'success', 'message' => $scenarioMessage, 'data' => ['id' => $id]]);
        }

        if ($action === 'save_run') {
            $run = $payload['run'] ?? null;
            if (!is_array($run)) {
                psRespond(['status' => 'error', 'message' => 'Data run tidak dikirim.'], 422);
            }
            $id = trim((string) ($run['id'] ?? ''));
            $scenarioId = trim((string) ($run['scenarioId'] ?? ''));
            if ($id === '' || $scenarioId === '') {
                psRespond(['status' => 'error', 'message' => 'ID run dan skenario wajib diisi.'], 422);
            }
            $checkScenario = $pdo->prepare('SELECT 1 FROM procedures WHERE id = ?');
            $checkScenario->execute([$scenarioId]);
            if (!$checkScenario->fetchColumn()) {
                psRespond(['status' => 'error', 'message' => 'Skenario tidak ditemukan.'], 404);
            }
            $score = intval($run['score'] ?? 0);
            if ($score < 0 || $score > 100) {
                psRespond(['status' => 'error', 'message' => 'Skor harus berada di antara 0 dan 100.'], 422);
            }
            $outOfOrder = intval($run['outOfOrder'] ?? 0);
            if ($outOfOrder < 0) {
                psRespond(['status' => 'error', 'message' => 'Jumlah langkah tidak berurutan tidak valid.'], 422);
            }
            $stepResults = psEncodeJson(is_array($run['stepResults'] ?? null) ? $run['stepResults'] : []);
            $endTime = ($run['endTime'] ?? '') === '' ? null : (string) $run['endTime'];

            // Run milik user lain tidak boleh ditimpa
            $check = $pdo->prepare('SELECT username FROM procedure_runs WHERE id = ?');
            $check->execute([$id]);
            $owner = $check->fetchColumn();
            if ($owner !== false && $owner !== $user) {
                psRespond(['status' => 'error', 'message' => 'Hasil simulasi ini milik user lain.'], 403);
            }
            $runMessage = $owner !== false ? 'Hasil simulasi berhasil diperbarui.' : 'Hasil simulasi berhasil disimpan.';

            $stmt = $pdo->prepare('INSERT INTO procedure_runs (id, scenario_id, username, start_time, end_time, step_results, score, passed, timed_out, out_of_order)
                VALUES (:id, :scenario_id, :username, :start_time, :end_time, :step_results, :score, :passed, :timed_out, :out_of_order)
                ON CONFLICT(id) DO UPDATE SET end_time = excluded.end_time, step_results = excluded.step_results,
                    score = excluded.score, passed = excluded.passed, timed_out = excluded.timed_out,
                    out_of_order = excluded.out_of_order
                WHERE procedure_runs.username = excluded.username');
            $stmt->execute([
                ':id' => $id,
                ':scenario_id' => $scenarioId,
                ':username' => $user,
                ':start_time' => (string) ($run['startTime'] ?? gmdate('Y-m-d\TH:i:s')),
                ':end_time' => $endTime,
                ':step_results' => $stepResults,
                ':score' => $score,
                ':passed' => !empty($run['passed']) ? 1 : 0,
                ':timed_out' => !empty($run['timedOut']) ? 1 : 0,
                ':out_of_order' => $outOfOrder,
            ]);
            if ($stmt->rowCount() === 0) {
                // WHERE username gagal: run kebagian milik user lain setelah pengecekan
                psRespond(['status' => 'error', 'message' => 'Hasil simulasi tidak tersimpan karena bukan milik akun ini.'], 403);
            }
            psRespond(['status' => 'success', 'message' => $runMessage, 'data' => ['id' => $id]]);
        }

        if ($action === 'delete_scenario' || $action === 'delete_run') {
            if (!psIsAdmin()) {
                psRespond(['status' => 'error', 'message' => 'Hanya admin yang dapat menghapus.'], 403);
            }
            $id = trim((string) ($payload['id'] ?? ''));
            if ($id === '') {
                psRespond(['status' => 'error', 'message' => 'ID tidak valid.'], 422);
            }
            $table = $action === 'delete_scenario' ? 'procedures' : 'procedure_runs';
            $stmt = $pdo->prepare("DELETE FROM $table WHERE id = ?");
            $stmt->execute([$id]);
            if ($stmt->rowCount() === 0) {
                psRespond(['status' => 'error', 'message' => 'Data tidak ditemukan (mungkin sudah dihapus).'], 404);
            }
            psRespond(['status' => 'success', 'message' => ($action === 'delete_scenario' ? 'Skenario' : 'Hasil simulasi') . ' berhasil dihapus.']);
        }

        psRespond(['status' => 'error', 'message' => 'Action tidak dikenal.'], 405);
    }

    psRespond(['status' => 'error', 'message' => 'Metode request tidak didukung.'], 405);

} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('[proceduresController] ' . $e->getMessage());
    psRespond(['status' => 'error', 'message' => 'Terjadi kesalahan pada database.'], 500);
}
