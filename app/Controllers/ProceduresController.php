<?php
require_once __DIR__ . '/../Core/databaseConnection.php';
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/activityLog.php';
header('Content-Type: application/json; charset=utf-8');

function psRespond($payload, $code = null) { httpRespond($payload, $code); }
function psCanUse() { return ($_SESSION['status'] ?? 'guest') === 'approved' && isset($_SESSION['user']); }
function psIsAdmin() { return psCanUse() && ($_SESSION['role'] ?? 'guest') === 'admin'; }
function psJsonCol($value, $default = null) {
    if ($value === null || $value === '') return $default;
    return json_decode($value, true) ?? $default;
}
function psNow(): string { return (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.v\Z'); }

function psScenarioRow($row) {
    $legacyEnrolled = psJsonCol($row['enrolled'] ?? null, []);
    $sc = [
        'id' => $row['id'], 'title' => $row['title'], 'description' => $row['description'],
        'steps' => psJsonCol($row['steps'], []), 'grading' => psJsonCol($row['grading']), 'timing' => psJsonCol($row['timing']),
        'enrolled' => $legacyEnrolled, 'enrolledIds' => psJsonCol($row['enrolled_ids'] ?? null, []),
        'enrollmentScope' => $row['enrollment_scope'] ?? ($legacyEnrolled ? 'selected' : 'all'),
        'enrollmentNeedsReview' => ($row['enrollment_scope'] ?? null) === null && !!$legacyEnrolled,
        'createdBy' => $row['created_by'], 'createdById' => isset($row['created_by_id']) ? (int) $row['created_by_id'] : null,
        'createdAt' => $row['created_at'],
    ];
    $sc['version'] = hash('sha256', json_encode([$sc['title'], $sc['description'], $sc['steps'], $sc['grading'], $sc['timing']]));
    return $sc;
}

/**
 * Peserta hanya perlu label tindakan. Kunci jawaban (correct/feedback) tetap di
 * server untuk penilaian dan hanya dikirim ke admin yang menyunting skenario.
 */
function psStripAnswers(array $sc): array {
    foreach ($sc['steps'] ?? [] as &$step) {
        if (!is_array($step)) continue;
        foreach ($step['tasks'] ?? [] as &$task) {
            if (is_array($task)) unset($task['correct'], $task['feedback']);
        }
        unset($task);
    }
    unset($step);
    return $sc;
}
function psAllowed(array $sc): bool {
    return psIsAdmin() || $sc['createdById'] === (int) $_SESSION['user_id'] || $sc['enrollmentScope'] === 'all'
        || in_array((int) $_SESSION['user_id'], $sc['enrolledIds'], true);
}
function psScenario(PDO $pdo, string $id): array {
    $stmt = $pdo->prepare('SELECT * FROM procedures WHERE id = ?'); $stmt->execute([$id]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) psRespond(['status' => 'error', 'message' => 'Scenario not found.'], 404);
    $sc = psScenarioRow($row);
    if (!psAllowed($sc)) psRespond(['status' => 'error', 'message' => 'You are not enrolled in this scenario.'], 403);
    return $sc;
}
function psRunRow($row) {
    $snapshot = psJsonCol($row['scenario_snapshot'] ?? null);
    if (is_array($snapshot) && !psIsAdmin()) $snapshot = psStripAnswers($snapshot);
    return [
        'id' => $row['id'], 'scenarioId' => $row['scenario_id'], 'username' => $row['username'],
        'userId' => isset($row['user_id']) ? (int) $row['user_id'] : null,
        'startTime' => $row['start_time'], 'endTime' => $row['end_time'],
        'stepResults' => psJsonCol($row['step_results'], []), 'score' => (int) $row['score'],
        'passed' => (int) $row['passed'] === 1, 'timedOut' => (int) $row['timed_out'] === 1,
        'outOfOrder' => (int) $row['out_of_order'], 'createdAt' => $row['created_at'],
        'scenarioSnapshot' => $snapshot,
        'state' => $row['run_state'] ?? 'legacy', 'waitUntil' => (float) ($row['wait_until'] ?? 0) * 1000,
    ];
}
function psOwnedRun(PDO $pdo, string $id): array {
    $stmt = $pdo->prepare('SELECT * FROM procedure_runs WHERE id = ?' . ($pdo->inTransaction() ? ' FOR UPDATE' : '')); $stmt->execute([$id]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) psRespond(['status' => 'error', 'message' => 'Run not found. Start the simulation through the server first.'], 404);
    if ($row['user_id'] === null || (int) $row['user_id'] !== (int) $_SESSION['user_id']) {
        psRespond(['status' => 'error', 'message' => 'This simulation result does not belong to this account.'], 403);
    }
    return $row;
}
function psTimedOut(array $row, array $sc): bool {
    $limit = (float) ($sc['timing']['limitMinutes'] ?? 0);
    return $limit > 0 && microtime(true) >= (new DateTimeImmutable($row['start_time']))->format('U.u') + $limit * 60;
}
function psCanonicalScore(array $sc, array $results, bool $timedOut): array {
    $required = 0; $done = 0; $wrong = 0; $outOfOrder = 0;
    foreach ($sc['steps'] as $i => $step) {
        $r = $results[$i]; $wrong += $r['wrongAttempts'];
        if (($step['required'] ?? true) === false) continue;
        $required++;
        if (!$r['completed']) continue;
        $done++;
        if (($step['execution'] ?? 'sequential') !== 'parallel' && $r['inOrder'] === false) $outOfOrder++;
    }
    $g = $sc['grading'] ?? [];
    $score = $required ? (int) round($done / $required * 100) : 100;
    $score = max(0, $score - $wrong * ($g['wrongPenalty'] ?? 0) - $outOfOrder * ($g['sequencePenalty'] ?? 0) - ($timedOut ? ($g['timePenalty'] ?? 0) : 0));
    return ['score' => $score, 'passed' => !$timedOut && $score >= ($g['passingScore'] ?? 80), 'outOfOrder' => $outOfOrder];
}
function psComplete(PDO $pdo, array $row, array $sc): array {
    $timedOut = psTimedOut($row, $sc);
    $result = psCanonicalScore($sc, psJsonCol($row['step_results'], []), $timedOut);
    $stmt = $pdo->prepare("UPDATE procedure_runs SET run_state='complete', end_time=?, score=?, passed=?, timed_out=?, out_of_order=? WHERE id=?");
    $stmt->execute([psNow(), $result['score'], $result['passed'] ? 1 : 0, $timedOut ? 1 : 0, $result['outOfOrder'], $row['id']]);
    return psOwnedRun($pdo, $row['id']);
}
function psRunResponse(array $row, string $message, ?array $feedback = null): void {
    psRespond(['status' => 'success', 'message' => $message, 'data' => ['run' => psRunRow($row), 'serverNow' => (int) floor(microtime(true) * 1000), 'feedback' => $feedback]]);
}
function psValidateScenario(array $sc): void {
    foreach (['passingScore', 'wrongPenalty', 'sequencePenalty', 'timePenalty'] as $key) {
        $value = $sc['grading'][$key] ?? ($key === 'passingScore' ? 80 : 0);
        if (!is_numeric($value) || !is_finite((float) $value) || $value < 0 || $value > 100) psRespond(['status' => 'error', 'message' => 'Scoring values must be 0 to 100.'], 422);
    }
    $limit = $sc['timing']['limitMinutes'] ?? null; $checkpoint = $sc['timing']['checkpointMinutes'] ?? null;
    if ($limit !== null && (!is_numeric($limit) || !is_finite((float) $limit) || $limit <= 0)) psRespond(['status' => 'error', 'message' => 'The time limit must be positive.'], 422);
    if ($checkpoint !== null && (!is_numeric($checkpoint) || $checkpoint <= 0 || !$limit || $checkpoint >= $limit)) psRespond(['status' => 'error', 'message' => 'The checkpoint must be less than the time limit.'], 422);
    if (!is_array($sc['steps'] ?? [])) psRespond(['status' => 'error', 'message' => 'Invalid step list.'], 422);
    $ids = [];
    foreach ($sc['steps'] ?? [] as $step) {
        if (!is_array($step) || !is_string($step['id'] ?? null) || $step['id'] === '' || isset($ids[$step['id']])) psRespond(['status' => 'error', 'message' => 'Step IDs must be unique.'], 422);
        $ids[$step['id']] = true;
        $tasks = $step['tasks'] ?? [];
        if (!is_array($tasks) || count($tasks) < 2 || count(array_filter($tasks, fn($t) => is_array($t) && ($t['correct'] ?? false) === true)) !== 1) psRespond(['status' => 'error', 'message' => 'Each step needs action choices with exactly one correct answer.'], 422);
        foreach ($tasks as $task) if (!is_array($task) || !is_string($task['label'] ?? null) || trim($task['label']) === '') psRespond(['status' => 'error', 'message' => 'Action label is required.'], 422);
        $delay = $step['waitDelay'] ?? 0;
        if (!is_numeric($delay) || $delay < 0 || $delay > 600 || (float) $delay !== (float) (int) $delay) psRespond(['status' => 'error', 'message' => 'The delay must be 0 to 600 seconds.'], 422);
    }
}

$pdo = getDBConnection();
try {
    if (!isset($_SESSION['user'])) psRespond(['status' => 'error', 'message' => 'Please sign in first.'], 401);
    if (!psCanUse()) psRespond(['status' => 'error', 'message' => 'You do not have access to the procedures module.'], 403);
    $columns = array_column($pdo->query('SHOW COLUMNS FROM procedure_runs')->fetchAll(PDO::FETCH_ASSOC), 'Field');
    if (!in_array('action_log', $columns, true)) psRespond(['status' => 'error', 'message' => 'The Procedures module needs a database migration by an admin before use.'], 503);
    $userId = (int) $_SESSION['user_id'];
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        session_write_close();
        switch ($_GET['what'] ?? '') {
            case 'scenarios':
                $rows = $pdo->query('SELECT * FROM procedures ORDER BY created_at DESC')->fetchAll(PDO::FETCH_ASSOC);
                $scenarios = array_values(array_filter(array_map('psScenarioRow', $rows), 'psAllowed'));
                if (!psIsAdmin()) $scenarios = array_map('psStripAnswers', $scenarios);
                psRespond(['status' => 'success', 'data' => $scenarios]);
            case 'runs':
                // action_log tidak pernah dipakai daftar riwayat dan bisa sangat besar;
                // batasi juga jumlah baris agar respons tetap ringan.
                $cols = 'id, scenario_id, username, user_id, start_time, end_time, step_results, score,
                         passed, timed_out, out_of_order, created_at, scenario_snapshot, run_state, wait_until';
                $stmt = $pdo->prepare("SELECT $cols FROM procedure_runs WHERE run_state != 'active'"
                    . (psIsAdmin() ? '' : ' AND user_id = ?') . ' ORDER BY created_at DESC LIMIT 500');
                $stmt->execute(psIsAdmin() ? [] : [$userId]);
                psRespond(['status' => 'success', 'data' => array_map('psRunRow', $stmt->fetchAll(PDO::FETCH_ASSOC))]);
            case 'users':
                if (!psIsAdmin()) psRespond(['status' => 'error', 'message' => 'Only admins can view the user list.'], 403);
                psRespond(['status' => 'success', 'data' => $pdo->query("SELECT id, username FROM users WHERE status='approved' ORDER BY username")->fetchAll(PDO::FETCH_ASSOC)]);
            default: psRespond(['status' => 'error', 'message' => 'Unknown "what" parameter.'], 422);
        }
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') psRespond(['status' => 'error', 'message' => 'Request method not supported.'], 405);
    $payload = json_decode(file_get_contents('php://input'), true);
    if (!is_array($payload)) psRespond(['status' => 'error', 'message' => 'Invalid JSON body.'], 422);
    $action = $payload['action'] ?? '';

    if ($action === 'save_scenario') {
        if (!psIsAdmin()) psRespond(['status' => 'error', 'message' => 'Only admins can save scenarios.'], 403);
        $sc = $payload['scenario'] ?? null;
        if (!is_array($sc)) psRespond(['status' => 'error', 'message' => 'Scenario data was not sent.'], 422);
        $id = trim((string) ($sc['id'] ?? '')); $title = trim((string) ($sc['title'] ?? ''));
        if ($id === '' || $title === '') psRespond(['status' => 'error', 'message' => 'Scenario ID and title are required.'], 422);
        psValidateScenario($sc);
        $check = $pdo->prepare('SELECT * FROM procedures WHERE id = ?'); $check->execute([$id]); $old = $check->fetch(PDO::FETCH_ASSOC);
        $oldSc = $old ? psScenarioRow($old) : null;
        if (!array_key_exists('enrolledIds', $sc) && !empty($sc['enrolled'])) psRespond(['status' => 'error', 'message' => 'Enroll participants by account ID, not username.'], 422);
        $ids = $sc['enrolledIds'] ?? ($oldSc['enrolledIds'] ?? []);
        if (!is_array($ids)) psRespond(['status' => 'error', 'message' => 'Invalid participant ID list.'], 422);
        foreach ($ids as $idValue) if (filter_var($idValue, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) === false) psRespond(['status' => 'error', 'message' => 'Invalid participant ID.'], 422);
        $ids = array_values(array_unique(array_map('intval', $ids)));
        $scope = $sc['enrollmentScope'] ?? ($oldSc['enrollmentScope'] ?? ($ids ? 'selected' : 'all'));
        if (!in_array($scope, ['all', 'selected'], true) || ($scope === 'all' && $ids)) psRespond(['status' => 'error', 'message' => 'Invalid participant scope.'], 422);
        if ($scope === 'all' && $oldSc && $oldSc['enrollmentScope'] !== 'all' && ($sc['confirmEnrollmentAll'] ?? false) !== true) psRespond(['status' => 'error', 'message' => 'Confirmation is required to open the scenario to all users.'], 422);
        $stmt = $pdo->prepare('INSERT INTO procedures (id,title,description,steps,grading,timing,enrolled,created_by,created_by_id,enrolled_ids,enrollment_scope)
            VALUES (?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE title=VALUES(title),description=VALUES(description),steps=VALUES(steps),
            grading=VALUES(grading),timing=VALUES(timing),enrolled_ids=VALUES(enrolled_ids),enrollment_scope=VALUES(enrollment_scope)');
        $stmt->execute([$id, $title, trim((string) ($sc['description'] ?? '')) ?: null, json_encode(array_values($sc['steps'] ?? [])), json_encode($sc['grading'] ?? null), json_encode($sc['timing'] ?? null), '[]', $_SESSION['user'], $userId, json_encode($ids), $scope]);
        activityLog($pdo, 'procedure', $old ? 'procedure.scenario_update' : 'procedure.scenario_create',
            ($old ? 'Updated' : 'Added') . " procedure scenario '$title'.",
            ['scenario_id' => $id, 'title' => $title, 'steps' => count($sc['steps'] ?? [])], [
                'entity' => 'prosedur',
                'entity_id' => $id,
            ]);
        psRespond(['status' => 'success', 'message' => $old ? 'Scenario updated successfully.' : 'Scenario added successfully.', 'data' => ['id' => $id]]);
    }

    if ($action === 'start_run') {
        $sc = psScenario($pdo, (string) ($payload['scenarioId'] ?? ''));
        if (!$sc['steps']) psRespond(['status' => 'error', 'message' => 'The scenario has no steps yet.'], 422);
        psValidateScenario($sc);
        $snapshot = array_intersect_key($sc, array_flip(['id', 'title', 'description', 'steps', 'grading', 'timing', 'version']));
        $results = array_map(fn($s) => ['stepId' => $s['id'], 'visited' => false, 'completed' => false, 'wrongAttempts' => 0, 'completedOrder' => null, 'inOrder' => null], $sc['steps']);
        $id = 'run_' . bin2hex(random_bytes(16));
        $stmt = $pdo->prepare("INSERT INTO procedure_runs (id,scenario_id,username,user_id,start_time,step_results,scenario_snapshot,run_state,action_log) VALUES (?,?,?,?,?,?,?,'active','[]')");
        $stmt->execute([$id, $sc['id'], $_SESSION['user'], $userId, psNow(), json_encode($results), json_encode($snapshot)]);
        activityLog($pdo, 'procedure', 'procedure.run_start',
            "Started procedure simulation '{$sc['title']}'.",
            ['scenario_id' => $sc['id'], 'run_id' => $id], [
                'entity' => 'prosedur',
                'entity_id' => $sc['id'],
            ]);
        psRunResponse(psOwnedRun($pdo, $id), 'Simulation started.');
    }

    if ($action === 'choose_task' || $action === 'save_run') {
        $id = (string) ($payload['runId'] ?? $payload['run']['id'] ?? '');
        if ($id === '') psRespond(['status' => 'error', 'message' => 'Run ID is required.'], 422);
        $pdo->beginTransaction();
        $row = psOwnedRun($pdo, $id);
        $sc = psJsonCol($row['scenario_snapshot']);
        if (!$sc) psRespond(['status' => 'error', 'message' => 'Historical runs without a snapshot cannot be changed.'], 409);
        if ($row['run_state'] === 'complete') { $pdo->commit(); psRunResponse($row, 'Simulation result already saved.'); }
        psScenario($pdo, $row['scenario_id']);
        if ($action === 'save_run' || psTimedOut($row, $sc)) {
            $row = psComplete($pdo, $row, $sc); $pdo->commit();
            activityLog($pdo, 'procedure', 'procedure.run_complete',
                "Finished procedure simulation '{$sc['title']}' with score {$row['score']}.",
                [
                    'scenario_id' => $row['scenario_id'],
                    'run_id' => $row['id'],
                    'score' => (int) $row['score'],
                    'passed' => (bool) $row['passed'],
                    'timed_out' => (bool) $row['timed_out'],
                ], [
                    'severity' => $row['passed'] ? 'info' : 'warning',
                    'entity' => 'prosedur',
                    'entity_id' => (string) $row['scenario_id'],
                ]);
            psRunResponse($row, 'Simulation result saved successfully.');
        }
        $step = $payload['stepIndex'] ?? null; $task = $payload['taskIndex'] ?? null; $requestId = $payload['requestId'] ?? '';
        if (!is_int($step) || !is_int($task) || !isset($sc['steps'][$step]['tasks'][$task]) || !is_string($requestId) || !preg_match('/\A[a-zA-Z0-9_-]{8,100}\z/', $requestId)) psRespond(['status' => 'error', 'message' => 'Invalid action choice.'], 422);
        $events = psJsonCol($row['action_log'], []);
        foreach ($events as $event) {
            if ($event['id'] !== $requestId) continue;
            if ($event['step'] !== $step || $event['task'] !== $task) psRespond(['status' => 'error', 'message' => 'The action ID is already used by another choice.'], 409);
            $pdo->commit(); psRunResponse($row, 'Action already recorded.', $event['feedback']);
        }
        if ((float) ($row['wait_until'] ?? 0) > microtime(true)) psRespond(['status' => 'error', 'message' => 'Wait for the previous step delay to finish.'], 409);
        $results = psJsonCol($row['step_results'], []); $s = $sc['steps'][$step]; $choice = $s['tasks'][$task];
        if ($results[$step]['completed']) psRespond(['status' => 'error', 'message' => 'This step is already complete.'], 409);
        $results[$step]['visited'] = true;
        $correct = ($choice['correct'] ?? false) === true;
        $feedback = ['ok' => $correct, 'text' => ($choice['feedback'] ?? '') ?: ($correct ? 'Correct.' : 'This action does not follow the procedure.')];
        if ($correct) {
            $inOrder = true;
            if (($s['execution'] ?? 'sequential') !== 'parallel') {
                for ($i = 0; $i < $step; $i++) if (($sc['steps'][$i]['required'] ?? true) !== false && !$results[$i]['completed']) $inOrder = false;
            }
            $results[$step]['completed'] = true;
            $results[$step]['completedOrder'] = count(array_filter($results, fn($r) => $r['completed']));
            $results[$step]['inOrder'] = $inOrder;
            $delay = (float) ($s['waitDelay'] ?? 0);
            $row['wait_until'] = $delay > 0 ? microtime(true) + $delay : 0;
        } else $results[$step]['wrongAttempts']++;
        $events[] = ['id' => $requestId, 'step' => $step, 'task' => $task, 'feedback' => $feedback];
        $stmt = $pdo->prepare('UPDATE procedure_runs SET step_results=?,wait_until=?,action_log=? WHERE id=?');
        $stmt->execute([json_encode($results), $row['wait_until'], json_encode($events), $id]);
        $row = psOwnedRun($pdo, $id); $pdo->commit(); psRunResponse($row, 'Action recorded.', $feedback);
    }

    if ($action === 'delete_scenario' || $action === 'delete_run') {
        if (!psIsAdmin()) psRespond(['status' => 'error', 'message' => 'Only admins can delete.'], 403);
        $id = trim((string) ($payload['id'] ?? ''));
        if ($id === '') psRespond(['status' => 'error', 'message' => 'Invalid ID.'], 422);
        $table = $action === 'delete_scenario' ? 'procedures' : 'procedure_runs';
        $stmt = $pdo->prepare("DELETE FROM $table WHERE id=?"); $stmt->execute([$id]);
        if (!$stmt->rowCount()) psRespond(['status' => 'error', 'message' => 'Data not found (it may have been deleted).'], 404);
        activityLog($pdo, 'procedure', $action,
            ($action === 'delete_scenario' ? 'Deleted procedure scenario' : 'Deleted simulation result') . " '$id'.",
            ['id' => $id], [
                'severity' => 'warning',
                'entity' => 'prosedur',
                'entity_id' => $id,
            ]);
        psRespond(['status' => 'success', 'message' => ($action === 'delete_scenario' ? 'Scenario' : 'Simulation result') . ' deleted successfully.']);
    }
    psRespond(['status' => 'error', 'message' => 'Unknown action.'], 405);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('[proceduresController] ' . $e->getMessage());
    psRespond(['status' => 'error', 'message' => 'A database error occurred.'], 500);
}
