<?php
// Respons JSON terpusat. Status error tidak pernah dikirim sebagai HTTP 200:
// bila kode tidak ditentukan, payload {"status":"error"} otomatis memakai 400.
// Setiap payload error juga diberi field "code" (lihat errorCodes.php).
require_once __DIR__ . '/errorCodes.php';

function httpRespond(array $payload, ?int $code = null): void
{
    if ($code === null) {
        $code = (($payload['status'] ?? '') === 'error') ? 400 : 200;
    }
    $payload = atlasWithErrorCode($payload);

    http_response_code($code);

    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }

    echo json_encode($payload);
    exit;
}

// Daftar baris besar dikirim bertahap: baris di-encode satu per satu sehingga
// puncak memori tidak sebesar seluruh payload. Hasil byte-nya sama dengan
// httpRespond(['status'=>..., 'data'=>$rows] + $after).
function httpRespondRows(array $before, iterable $rows, array $after = [], ?int $code = null): void
{
    if ($code === null) {
        $code = (($before['status'] ?? '') === 'error') ? 400 : 200;
    }
    $before = atlasWithErrorCode($before);

    http_response_code($code);

    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }

    $parts = [];
    foreach ($before as $key => $value) {
        $parts[] = json_encode((string) $key) . ':' . json_encode($value);
    }
    echo '{' . implode(',', $parts) . ',"data":[';
    $first = true;
    foreach ($rows as $row) {
        if (!$first) echo ',';
        $first = false;
        echo json_encode($row);
    }
    echo ']';
    foreach ($after as $key => $value) {
        echo ',' . json_encode((string) $key) . ':' . json_encode($value);
    }
    echo '}';
    exit;
}

function jsonError(string $message, int $code = 422, array $extra = []): void
{
    httpRespond(['status' => 'error', 'message' => $message] + $extra, $code);
}

function jsonOk(array $data = [], int $code = 200): void
{
    httpRespond(['status' => 'success'] + $data, $code);
}

// Global Exception & Error Handler untuk menangkap galat tak terduga dalam format JSON standar
if (PHP_SAPI !== 'cli') {
    set_exception_handler(function (Throwable $e) {
        error_log('[atlas_fatal] ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
        if (!headers_sent()) {
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode(atlasWithErrorCode([
            'status' => 'error',
            'code' => 'E-500',
            'message' => 'Terjadi kesalahan sistem internal. Silakan hubungi administrator.'
        ]));
        exit;
    });
}