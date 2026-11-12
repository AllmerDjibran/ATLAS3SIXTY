<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Ambil nilai bertingkat dari file JSON. Path dipisah titik, mis. "data.0.id".
// Exit 1 bila file bukan JSON atau path tidak ditemukan.

$file = $argv[1] ?? '';
$path = $argv[2] ?? '';

$raw = @file_get_contents($file);
$data = $raw === false ? null : json_decode($raw, true);
if (!is_array($data)) {
    exit(1);
}

foreach (explode('.', $path) as $key) {
    if (!is_array($data) || !array_key_exists($key, $data)) {
        exit(1);
    }
    $data = $data[$key];
}

if (is_bool($data)) {
    echo $data ? 'true' : 'false';
} elseif (is_array($data) || is_object($data)) {
    echo json_encode($data);
} else {
    echo (string) $data;
}