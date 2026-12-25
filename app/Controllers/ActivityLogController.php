<?php
// ==========================================
// LOG AKTIVITAS — khusus admin
// GET  activityLogController.php?q=&category=&severity=&from=&to=&page=&per_page=
// GET  activityLogController.php?format=csv&... -> unduh CSV (filter yang sama)
// POST activityLogController.php (JSON {action: 'prune', days: 365}) -> bersihkan log lama
// CLI  php activityLogController.php [--days=365] -> pembersihan otomatis via cron/scheduler
// ==========================================
if (PHP_SAPI === 'cli') {
    require_once __DIR__ . '/../Core/databaseConnection.php';
    require_once __DIR__ . '/../Core/activityLog.php';
    require_once __DIR__ . '/../Core/httpResponse.php';   // atlasPlural()
    $days = 365;
    foreach (array_slice($argv, 1) as $arg) {
        if (preg_match('/^--days=(\d+)$/', $arg, $m)) {
            $days = max(30, (int) $m[1]);
        }
    }
    try {
        $pdo = getDBConnection();
        $stmt = $pdo->prepare('DELETE FROM activity_log WHERE created_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL :days DAY)');
        $stmt->execute([':days' => $days]);
        $deleted = $stmt->rowCount();
        activityLog($pdo, 'system', 'log.prune', 'Purged activity log entries older than ' . atlasPlural($days, 'day', 'days') . ' (' . atlasPlural($deleted, 'row', 'rows') . ' deleted).', [
            'days' => $days,
            'deleted' => $deleted
        ], ['severity' => 'info']);
        echo 'Log purge finished: ' . atlasPlural($deleted, 'row', 'rows') . ' deleted (retention: ' . atlasPlural($days, 'day', 'days') . ").\n";
        exit(0);
    } catch (Throwable $e) {
        fwrite(STDERR, "Could not purge the log: " . $e->getMessage() . "\n");
        exit(1);
    }
}

require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/activityLog.php';

if (!isset($_SESSION['user'])) {
    jsonError('Please sign in first.', 401);
}
if (($_SESSION['role'] ?? '') !== 'admin' || ($_SESSION['status'] ?? '') !== 'approved') {
    jsonError('Only admins can manage the activity log.', 403);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'POST') {
    $body = json_decode(file_get_contents('php://input'), true);
    $action = $body['action'] ?? ($_POST['action'] ?? '');
    if ($action === 'prune') {
        $days = (int) ($body['days'] ?? ($_POST['days'] ?? 365));
        $days = max(30, min(3650, $days));

        try {
            $pdo = getDBConnection();
            $stmt = $pdo->prepare('DELETE FROM activity_log WHERE created_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL :days DAY)');
            $stmt->execute([':days' => $days]);
            $deleted = $stmt->rowCount();

            activityLog($pdo, 'system', 'log.prune', 'Purged activity log entries older than ' . atlasPlural($days, 'day', 'days') . ' (' . atlasPlural($deleted, 'row', 'rows') . ' deleted).', [
                'days' => $days,
                'deleted' => $deleted
            ], ['severity' => 'info']);

            session_write_close();
            httpRespond([
                'status' => 'success',
                'message' => 'Purged ' . atlasPlural($deleted, 'historical log row', 'historical log rows') . ' successfully (older than ' . atlasPlural($days, 'day', 'days') . ').',
                'deleted' => $deleted,
                'days' => $days
            ]);
        } catch (PDOException $e) {
            error_log('[activityLogController:prune] ' . $e->getMessage());
            jsonError('A database error occurred while purging the log.', 500);
        }
    }
    // POST hanya untuk prune; aksi lain berarti endpoint tidak menyediakan
    // operasi tersebut, jadi 405 (bukan 400) dan kode E-201.
    jsonError('Unknown POST action.', 405);
}

if ($method !== 'GET') {
    jsonError('Request method not supported.', 405);
}

// Tidak ada yang perlu ditulis ke sesi; lepas lock agar request lain tidak antre.
session_write_close();

function alDateValid(string $value): bool
{
    if (!preg_match('/\A(\d{4})-(\d{2})-(\d{2})\z/', $value, $m)) return false;
    return checkdate((int) $m[2], (int) $m[3], (int) $m[1]);
}

function alFilters(): array
{
    $q = trim((string) ($_GET['q'] ?? ''));
    $q = activityLogText($q, 100);
    $category = trim((string) ($_GET['category'] ?? ''));
    $severity = trim((string) ($_GET['severity'] ?? ''));
    $from = trim((string) ($_GET['from'] ?? ''));
    $to = trim((string) ($_GET['to'] ?? ''));

    if ($category !== '' && !isset(ACTIVITY_CATEGORIES[$category])) {
        jsonError('Invalid log category.', 422);
    }
    if ($severity !== '' && !in_array($severity, ACTIVITY_SEVERITIES, true)) {
        jsonError('Invalid log level.', 422);
    }
    if ($from !== '' && !alDateValid($from)) {
        jsonError('Invalid log date format (YYYY-MM-DD).', 422);
    }
    if ($to !== '' && !alDateValid($to)) {
        jsonError('Invalid log date format (YYYY-MM-DD).', 422);
    }
    if ($from !== '' && $to !== '' && $from > $to) {
        jsonError('Invalid log date range.', 422);
    }

    $where = [];
    $params = [];
    if ($q !== '') {
        $search = [];
        foreach (['summary', 'username', 'action', 'entity', 'entity_id', 'detail'] as $i => $column) {
            $placeholder = ':q' . $i;
            $search[] = $column . ' LIKE ' . $placeholder;
            $params[$placeholder] = '%' . $q . '%';
        }
        $where[] = '(' . implode(' OR ', $search) . ')';
    }
    if ($category !== '') {
        $where[] = 'category = :category';
        $params[':category'] = $category;
    }
    if ($severity !== '') {
        $where[] = 'severity = :severity';
        $params[':severity'] = $severity;
    }
    if ($from !== '') {
        $where[] = 'created_at >= :from';
        $params[':from'] = $from . ' 00:00:00';
    }
    if ($to !== '') {
        $where[] = 'created_at < :to';
        $params[':to'] = gmdate('Y-m-d', strtotime($to . ' +1 day')) . ' 00:00:00';
    }

    return [
        'q' => $q,
        'category' => $category,
        'severity' => $severity,
        'from' => $from,
        'to' => $to,
        'where' => $where ? ' WHERE ' . implode(' AND ', $where) : '',
        'params' => $params,
    ];
}

function alCsvCell($value): string
{
    $text = (string) $value;
    // Cegah formula injection saat CSV dibuka di spreadsheet.
    return preg_match('/\A[=+\-@\t\r]/', $text) ? "'" . $text : $text;
}

$pdo = getDBConnection();
$f = alFilters();
$format = strtolower(trim((string) ($_GET['format'] ?? '')));

try {
    if ($format === 'csv') {
        $stmt = $pdo->prepare('SELECT * FROM activity_log' . $f['where'] . ' ORDER BY id DESC LIMIT 10000');
        $stmt->execute($f['params']);

        while (ob_get_level()) ob_end_clean();
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="activity-log-' . gmdate('Ymd-His') . '.csv"');
        header('Cache-Control: no-store');
        echo "\xEF\xBB\xBF";
        $out = fopen('php://output', 'w');
        fputcsv($out, ['Time (UTC)', 'Category', 'Action', 'Level', 'User', 'Role', 'Summary', 'Target', 'Target ID', 'IP', 'Device', 'Detail']);
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            fputcsv($out, array_map('alCsvCell', [
                (string) $row['created_at'],
                ACTIVITY_CATEGORIES[$row['category']] ?? (string) $row['category'],
                (string) $row['action'],
                (string) $row['severity'],
                (string) $row['username'],
                (string) $row['role'],
                (string) $row['summary'],
                (string) $row['entity'],
                (string) $row['entity_id'],
                (string) $row['ip'],
                (string) $row['user_agent'],
                (string) $row['detail'],
            ]));
        }
        fclose($out);
        exit;
    }

    $perPage = (int) ($_GET['per_page'] ?? 50);
    $perPage = max(1, min(200, $perPage));
    $page = max(1, (int) ($_GET['page'] ?? 1));

    // Statistik global sudah dihitung dari seluruh tabel; pakai totalnya saat
    // tanpa filter agar tidak ada pemindaian COUNT(*) kedua.
    $stats = $pdo->query("SELECT
            COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY) THEN 1 ELSE 0 END), 0) AS last24h,
            COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY) AND severity IN ('warning', 'critical') THEN 1 ELSE 0 END), 0) AS alerts24h,
            COUNT(DISTINCT CASE WHEN created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY) THEN username END) AS users24h
        FROM activity_log")->fetch(PDO::FETCH_ASSOC) ?: [];

    if ($f['where'] === '') {
        $total = (int) ($stats['total'] ?? 0);
    } else {
        $count = $pdo->prepare('SELECT COUNT(*) FROM activity_log' . $f['where']);
        $count->execute($f['params']);
        $total = (int) $count->fetchColumn();
    }
    $pages = max(1, (int) ceil($total / $perPage));
    $page = min($page, $pages);

    $stmt = $pdo->prepare('SELECT * FROM activity_log' . $f['where'] . ' ORDER BY id DESC LIMIT :limit OFFSET :offset');
    foreach ($f['params'] as $key => $value) {
        $stmt->bindValue($key, $value, PDO::PARAM_STR);
    }
    $stmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
    $stmt->bindValue(':offset', ($page - 1) * $perPage, PDO::PARAM_INT);
    $stmt->execute();
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    foreach ($rows as &$row) {
        $row['id'] = (int) $row['id'];
        $row['user_id'] = $row['user_id'] === null ? null : (int) $row['user_id'];
        $row['category_label'] = ACTIVITY_CATEGORIES[$row['category']] ?? (string) $row['category'];
    }
    unset($row);

    header('Cache-Control: no-store');
    httpRespond([
        'status' => 'success',
        'data' => $rows,
        'total' => $total,
        'page' => $page,
        'pages' => $pages,
        'per_page' => $perPage,
        'stats' => [
            'total' => (int) ($stats['total'] ?? 0),
            'last24h' => (int) ($stats['last24h'] ?? 0),
            'alerts24h' => (int) ($stats['alerts24h'] ?? 0),
            'users24h' => (int) ($stats['users24h'] ?? 0),
        ],
    ]);
} catch (PDOException $e) {
    error_log('[activityLogController] ' . $e->getMessage());
    jsonError('A database error occurred.', 500);
}
