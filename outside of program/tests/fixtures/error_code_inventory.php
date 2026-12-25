<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Inventaris kode galat: setiap pesan yang dikirim server dipetakan ke kode E-### lewat
// atlasErrorCode() (errorCodes.php), yang mencocokkan TEKS pesan. Bila pesan diubah
// (mis. diterjemahkan) tanpa memperbarui kuncinya, kodenya diam-diam jatuh ke E-x99.
// Alat ini mencatat kode tiap pesan per berkas menurut urutan kemunculannya (tanpa teks),
// sehingga perubahan teks yang menggeser kode langsung ketahuan.
//
// Usage:
//   php tests/fixtures/error_code_inventory.php --write tests/fixtures/error-codes-baseline.json
//   php tests/fixtures/error_code_inventory.php --check tests/fixtures/error-codes-baseline.json
//   php tests/fixtures/error_code_inventory.php --list   (tampilkan teks + kode, untuk menelusuri)

$root = dirname(__DIR__, 3);
require_once $root . '/app/Core/errorCodes.php';

// Ambil teks sebuah ekspresi pesan mulai dari token $i: literal digabung apa adanya,
// bagian non-literal (variabel, pemanggilan fungsi) diganti "X". Berhenti di koma,
// kurung tutup, atau kurung siku tutup pada kedalaman 0.
function eciExpression(array $tokens, int $i): string {
    $text = '';
    $depth = 0;
    $lastWasX = false;
    $inDouble = false;
    for ($n = count($tokens); $i < $n; $i++) {
        $t = $tokens[$i];
        $s = is_array($t) ? $t[1] : $t;
        if (!$inDouble && $depth === 0 && ($s === ',' || $s === ')' || $s === ']' || $s === ';')) break;
        if ($s === '"') { $inDouble = !$inDouble; continue; }
        if (is_array($t)) {
            if ($t[0] === T_CONSTANT_ENCAPSED_STRING) {
                $q = $s[0];
                $body = substr($s, 1, -1);
                $text .= $q === "'" ? str_replace(["\\'", '\\\\'], ["'", '\\'], $body) : stripcslashes($body);
                $lastWasX = false;
                continue;
            }
            if ($t[0] === T_ENCAPSED_AND_WHITESPACE) { $text .= stripcslashes($s); $lastWasX = false; continue; }
            if ($t[0] === T_WHITESPACE || $t[0] === T_COMMENT) continue;
        }
        if (!$inDouble) {
            if ($s === '(' || $s === '[') $depth++;
            if ($s === ')' || $s === ']') $depth--;
        }
        if ($s === '.' && !$inDouble) continue;
        if (!$lastWasX) { $text .= 'X'; $lastWasX = true; }
    }
    return $text;
}

function eciNextSignificant(array $tokens, int $i): int {
    for ($n = count($tokens); $i < $n; $i++) {
        $t = $tokens[$i];
        if (is_array($t) && ($t[0] === T_WHITESPACE || $t[0] === T_COMMENT || $t[0] === T_DOC_COMMENT)) continue;
        return $i;
    }
    return $n;
}

// Semua pesan dalam satu berkas, berurutan: argumen pertama jsonError(...), helper galat
// (acctFail, prrFail, nlDeny), new *Exception(...), nilai kunci 'message' => ..., serta
// literal yang di-return fungsi validasi bernama *Error (mis. pv_passwordPolicyError).
function eciMessages(string $file): array {
    $tokens = token_get_all((string) file_get_contents($file));
    $out = [];
    $fn = '';
    $fnDepth = -1;
    $depth = 0;
    for ($i = 0, $n = count($tokens); $i < $n; $i++) {
        $t = $tokens[$i];
        if ($t === '{' || (is_array($t) && in_array($t[0], [T_CURLY_OPEN, T_DOLLAR_OPEN_CURLY_BRACES], true))) { $depth++; continue; }
        if ($t === '}') { $depth--; if ($depth === $fnDepth) { $fn = ''; $fnDepth = -1; } continue; }
        if (!is_array($t)) continue;
        if ($t[0] === T_FUNCTION) {
            $j = eciNextSignificant($tokens, $i + 1);
            if (is_array($tokens[$j] ?? null) && $tokens[$j][0] === T_STRING) { $fn = $tokens[$j][1]; $fnDepth = $depth; }
            continue;
        }
        if ($t[0] === T_RETURN && $fn !== '' && preg_match('/Error$/', $fn)) {
            $j = eciNextSignificant($tokens, $i + 1);
            if (is_array($tokens[$j] ?? null) && in_array($tokens[$j][0], [T_CONSTANT_ENCAPSED_STRING], true) || ($tokens[$j] ?? null) === '"') {
                $text = eciExpression($tokens, $j);
                if ($text !== '' && $text !== 'X') $out[] = ['line' => $t[2], 'text' => $text];
            }
            continue;
        }
        $isException = $t[0] === T_STRING && preg_match('/Exception$/', $t[1]);
        if ($t[0] === T_STRING && ($isException || in_array($t[1], ['jsonError', 'acctFail', 'prrFail', 'nlDeny'], true))) {
            $j = eciNextSignificant($tokens, $i + 1);
            if (($tokens[$j] ?? null) !== '(') continue;
            // Hanya "new Exception(" untuk kelas exception, bukan "catch (Exception $e)".
            if ($isException) {
                $k = $i - 1;
                while ($k >= 0 && is_array($tokens[$k]) && $tokens[$k][0] === T_WHITESPACE) $k--;
                if (!($k >= 0 && is_array($tokens[$k]) && $tokens[$k][0] === T_NEW)) continue;
            }
            $start = eciNextSignificant($tokens, $j + 1);
            $text = eciExpression($tokens, $start);
            if ($text !== '' && $text !== 'X') $out[] = ['line' => $t[2], 'text' => $text];
            continue;
        }
        if ($t[0] === T_CONSTANT_ENCAPSED_STRING && ($t[1] === "'message'" || $t[1] === '"message"')) {
            $j = eciNextSignificant($tokens, $i + 1);
            if (!(is_array($tokens[$j] ?? null) && $tokens[$j][0] === T_DOUBLE_ARROW)) continue;
            $start = eciNextSignificant($tokens, $j + 1);
            $text = eciExpression($tokens, $start);
            if ($text !== '' && $text !== 'X') $out[] = ['line' => $t[2], 'text' => $text];
        }
    }
    return $out;
}

// Penanda pesan sukses (teks asli bahasa Indonesia saat baseline ditulis, atau terjemahannya).
const ECI_SUCCESS = '/berhasil|ditandai selesai|^Kata sandi cocok|^Foto profil dihapus|tersimpan[.]|siap dilampirkan|^Terhubung|successfully|marked as done|^Password matches|^Profile photo removed|^Report log saved|ready to attach|^Connected/i';

function eciInventory(string $root, bool $withText = false): array {
    $files = array_merge(
        glob($root . '/*.php') ?: [],
        glob($root . '/app/Controllers/*.php') ?: [],
        glob($root . '/app/Core/*.php') ?: [],
        glob($root . '/routes/*.php') ?: [],
        glob($root . '/config/*.php') ?: [],
        [$root . '/views/home.php']
    );
    $files = array_values(array_filter($files, 'is_file'));
    sort($files);
    $inv = [];
    foreach ($files as $path) {
        $name = basename($path);
        foreach (eciMessages($path) as $n => $m) {
            $row = ['file' => $name, 'n' => $n, 'code' => atlasErrorCode($m['text'], $name)];
            // Pesan sukses tidak pernah dikirim sebagai galat; kodenya tidak bermakna dan tidak dijaga.
            if (preg_match(ECI_SUCCESS, $m['text'])) $row['success'] = true;
            if ($withText) $row += ['line' => $m['line'], 'text' => $m['text']];
            $inv[] = $row;
        }
    }
    return $inv;
}

$mode = $argv[1] ?? '';
$target = $argv[2] ?? '';
if ($mode === '--list') {
    foreach (eciInventory($root, true) as $r) {
        printf("%s:%d #%d %s  %s\n", $r['file'], $r['line'], $r['n'], $r['code'], $r['text']);
    }
    exit(0);
}
if (!in_array($mode, ['--write', '--check'], true) || $target === '') {
    fwrite(STDERR, "Usage: php tests/fixtures/error_code_inventory.php --write|--check <baseline.json> | --list\n");
    exit(2);
}

$current = eciInventory($root);
if ($mode === '--write') {
    file_put_contents($target, json_encode($current, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n");
    echo 'Baseline ditulis: ' . count($current) . " pesan\n";
    exit(0);
}

$baseline = json_decode((string) @file_get_contents($target), true);
if (!is_array($baseline)) {
    fwrite(STDERR, "Baseline tidak terbaca: $target\n");
    exit(2);
}
$key = static fn(array $r): string => $r['file'] . '#' . $r['n'];
$base = [];
foreach ($baseline as $r) $base[$key($r)] = empty($r['success']) ? $r['code'] : 'sukses';
$now = [];
foreach ($current as $r) $now[$key($r)] = empty($r['success']) ? $r['code'] : 'sukses';

$diffs = [];
foreach ($base as $k => $code) {
    if (!array_key_exists($k, $now)) $diffs[] = "$k: $code -> (pesan hilang)";
    elseif ($now[$k] !== $code) $diffs[] = "$k: $code -> {$now[$k]}";
}
foreach ($now as $k => $code) {
    if (!array_key_exists($k, $base)) $diffs[] = "$k: (pesan baru) -> $code";
}
if ($diffs) {
    echo "Kode galat berubah (" . count($diffs) . "):\n  " . implode("\n  ", $diffs) . "\n";
    echo "Jalankan dengan --list untuk melihat teks dan baris tiap pesan.\n";
    exit(1);
}
echo 'Kode galat identik dengan baseline: ' . count($now) . " pesan\n";
exit(0);
