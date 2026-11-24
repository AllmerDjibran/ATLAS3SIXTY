<?php
// ==========================================
// LOG AKTIVITAS (audit keamanan)
// Penulisan terpusat dan best-effort: kegagalan mencatat log tidak boleh
// menggagalkan aksi yang sedang dilakukan pengguna. Kata sandi, token, dan
// cookie tidak pernah disimpan; kunci sensitif di $detail dibuang otomatis.
// ==========================================

const ACTIVITY_CATEGORIES = [
    'auth' => 'Sign-in & sessions',
    'account' => 'User accounts',
    'scene' => 'Scenes',
    'link' => 'Scene links',
    'tag' => 'Equipment tags',
    'observation' => 'Observations',
    'report' => 'Reports',
    'procedure' => 'Procedures',
    'settings' => 'Settings',
];

const ACTIVITY_SEVERITIES = ['info', 'warning', 'critical'];

function activityLogText($value, int $max): string
{
    $text = trim((string) $value);
    if (function_exists('mb_substr')) {
        return mb_substr($text, 0, $max);
    }
    return substr($text, 0, $max);
}

// Buang kunci sensitif dan batasi panjang teks agar tabel log tidak membengkak.
function activityLogCleanDetail($value, int $depth = 0)
{
    if ($depth > 4) return null;
    if (is_array($value)) {
        $out = [];
        foreach ($value as $key => $item) {
            $norm = strtolower(preg_replace('/[^a-z0-9]/i', '', (string) $key));
            if (in_array($norm, ['password', 'pass', 'passwd', 'token', 'sessiontoken', 'csrf', 'authorization', 'cookie', 'apikey', 'secret'], true)
                || str_ends_with($norm, 'password')
                || str_ends_with($norm, 'secret')
                || str_ends_with($norm, 'token')) {
                continue;
            }
            $out[$key] = activityLogCleanDetail($item, $depth + 1);
        }
        return $out;
    }
    if (is_string($value)) return activityLogText($value, 1000);
    if (is_bool($value) || is_int($value) || is_float($value) || $value === null) return $value;
    return activityLogText((string) $value, 1000);
}

/**
 * Catat satu aktivitas. $options mendukung:
 * severity (info|warning|critical), entity, entity_id, username, user_id,
 * role, ip, user_agent. Tanpa opsi identitas, nilai diambil dari sesi aktif.
 */
function activityLog(PDO $pdo, string $category, string $action, string $summary, array $detail = [], array $options = []): void
{
    try {
        $severity = $options['severity'] ?? 'info';
        if (!in_array($severity, ACTIVITY_SEVERITIES, true)) {
            $severity = 'info';
        }
        $username = array_key_exists('username', $options)
            ? (string) $options['username'] : (string) ($_SESSION['user'] ?? '');
        $userId = array_key_exists('user_id', $options)
            ? (int) $options['user_id'] : (int) ($_SESSION['user_id'] ?? 0);
        $role = array_key_exists('role', $options)
            ? (string) $options['role'] : (string) ($_SESSION['role'] ?? '');
        $ip = array_key_exists('ip', $options)
            ? (string) $options['ip'] : (string) ($_SERVER['REMOTE_ADDR'] ?? '');
        $userAgent = array_key_exists('user_agent', $options)
            ? (string) $options['user_agent'] : (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');

        $clean = activityLogCleanDetail($detail);
        $detailJson = $clean ? json_encode($clean, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE) : null;

        $stmt = $pdo->prepare('INSERT INTO activity_log
            (created_at, category, action, severity, username, user_id, role, ip, user_agent, entity, entity_id, summary, detail)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([
            gmdate('Y-m-d H:i:s'),
            activityLogText($category, 30),
            activityLogText($action, 80),
            $severity,
            activityLogText($username, 50),
            $userId > 0 ? $userId : null,
            activityLogText($role, 20),
            activityLogText($ip, 64),
            activityLogText($userAgent, 300),
            activityLogText($options['entity'] ?? '', 40) ?: null,
            activityLogText($options['entity_id'] ?? '', 100) ?: null,
            activityLogText($summary, 300),
            $detailJson,
        ]);
    } catch (Throwable $e) {
        // Audit best-effort: jangan sampai kegagalan log membatalkan aksi utama.
        error_log('[activityLog] ' . $e->getMessage());
    }
}
