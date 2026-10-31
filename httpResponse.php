<?php
// Respons JSON terpusat. Status error tidak pernah dikirim sebagai HTTP 200:
// bila kode tidak ditentukan, payload {"status":"error"} otomatis memakai 400.

function httpRespond(array $payload, ?int $code = null): void
{
    if ($code === null) {
        $code = (($payload['status'] ?? '') === 'error') ? 400 : 200;
    }

    http_response_code($code);

    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }

    echo json_encode($payload);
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