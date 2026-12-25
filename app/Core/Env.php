<?php
// Pemuat berkas .env sederhana (gaya Laravel): KEY=VALUE satu per baris.
// - Baris komentar diawali #; awalan "export " dan tanda kutip boleh dipakai.
// - Variabel yang sudah ada di environment proses TIDAK ditimpa, sehingga
//   environment server dan variabel tes tetap menjadi sumber kebenaran.
function atlasLoadEnv(string $file): void
{
    if (!is_file($file) || !is_readable($file)) {
        return;
    }

    $lines = @file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }

    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#') {
            continue;
        }
        if (str_starts_with($line, 'export ')) {
            $line = trim(substr($line, 7));
        }

        $pos = strpos($line, '=');
        if ($pos === false) {
            continue;
        }

        $key = trim(substr($line, 0, $pos));
        if ($key === '' || !preg_match('/^[A-Za-z_][A-Za-z0-9_]*$/', $key)) {
            continue;
        }
        if (getenv($key) !== false) {
            continue;
        }

        $value = trim(substr($line, $pos + 1));
        $length = strlen($value);
        if ($length >= 2 && ($value[0] === '"' || $value[0] === "'") && $value[$length - 1] === $value[0]) {
            $quote = $value[0];
            $value = substr($value, 1, -1);
            if ($quote === '"') {
                $value = str_replace(['\\n', '\\r', '\\"', '\\\\'], ["\n", "\r", '"', '\\'], $value);
            }
        } else {
            $comment = strpos($value, ' #');
            if ($comment !== false) {
                $value = rtrim(substr($value, 0, $comment));
            }
        }

        putenv($key . '=' . $value);
        $_ENV[$key] = $value;
    }
}
