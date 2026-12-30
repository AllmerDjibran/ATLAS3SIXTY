<?php
// ==========================================
// Penyaji media unggahan: /uploads/<path> dilayani lewat sini, bukan sebagai
// file statis, sehingga hanya pengguna yang sudah masuk dan disetujui yang bisa
// mengakses panorama, foto/video temuan, dan datasheet.
// Mendukung Range agar pemutaran video bisa digeser; cache privat karena
// URL media bersifat permanen selama scene/temuan masih ada.
// ==========================================
require_once __DIR__ . '/../Core/sessionBootstrap.php';

function serveUploadFail(int $code = 404): void {
    http_response_code($code);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo $code === 403 ? 'Forbidden' : 'Not found';
    exit;
}

if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
    header('Allow: GET, HEAD');
    serveUploadFail(405);
}

if (!isset($_SESSION['user']) || ($_SESSION['status'] ?? '') !== 'approved') {
    serveUploadFail(404);
}

$rel = (string) ($_GET['f'] ?? '');
$rel = str_replace('\\', '/', $rel);
if ($rel === '' || strpos($rel, "\0") !== false || $rel[0] === '/' || preg_match('#(^|/)\.\.(/|$)#', $rel)) {
    serveUploadFail();
}

$root = realpath(ATLAS_ROOT . '/uploads');
$real = $root === false ? false : realpath($root . '/' . $rel);
if ($real === false || strncmp($real, $root . DIRECTORY_SEPARATOR, strlen($root) + 1) !== 0 || !is_file($real)) {
    serveUploadFail();
}

$ext = strtolower(pathinfo($real, PATHINFO_EXTENSION));
$types = [
    'jpg' => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'png' => 'image/png',
    'webp' => 'image/webp',
    'gif' => 'image/gif',
    'mp4' => 'video/mp4',
    'webm' => 'video/webm',
    'mov' => 'video/quicktime',
    'mp3' => 'audio/mpeg',
    'wav' => 'audio/wav',
    'ogg' => 'audio/ogg',
    'pdf' => 'application/pdf',
];
if (!isset($types[$ext])) {
    serveUploadFail();
}

$size = filesize($real);
$mtime = filemtime($real) ?: time();
$etag = '"' . dechex((int) $mtime) . '-' . dechex((int) $size) . '"';

// Lepas buffer (termasuk kompresi zlib dari router.php) agar Content-Length sesuai isi berkas.
while (ob_get_level()) ob_end_clean();
header('Content-Type: ' . $types[$ext]);
// Tanpa ini berkas yang disimpan pengguna bernama "serveUpload.php".
header('Content-Disposition: inline; filename="' . str_replace('"', '', basename($real)) . '"');
header('X-Content-Type-Options: nosniff');
header('Accept-Ranges: bytes');
header('Cache-Control: private, max-age=86400');
header('ETag: ' . $etag);
header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $mtime) . ' GMT');

if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) {
    http_response_code(304);
    exit;
}

$start = 0;
$end = max(0, (int) $size - 1);
$partial = false;
$range = trim((string) ($_SERVER['HTTP_RANGE'] ?? ''));
if ($size > 0 && preg_match('/^bytes=(\d*)-(\d*)$/', $range, $m) && ($m[1] !== '' || $m[2] !== '')) {
    if ($m[1] === '') {
        $suffix = (int) $m[2];
        if ($suffix > 0) {
            $start = max(0, $size - $suffix);
            $end = $size - 1;
            $partial = true;
        }
    } else {
        $start = (int) $m[1];
        $end = $m[2] !== '' ? min((int) $m[2], $size - 1) : $size - 1;
        $partial = true;
    }
    if ($start > $end || $start >= $size) {
        http_response_code(416);
        header('Content-Range: bytes */' . $size);
        exit;
    }
}

$length = $size === 0 ? 0 : $end - $start + 1;
if ($partial) {
    http_response_code(206);
    header('Content-Range: bytes ' . $start . '-' . $end . '/' . $size);
}
header('Content-Length: ' . $length);

// Lepaskan kunci sesi sebelum mengirim file besar agar request lain (mis. polling
// dan navigasi) tidak menunggu sampai unduhan selesai.
session_write_close();

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD' || $length === 0) {
    exit;
}

$fp = fopen($real, 'rb');
if ($fp === false) {
    exit;
}
if ($start > 0) {
    fseek($fp, $start);
}
$remaining = $length;
while ($remaining > 0 && !feof($fp)) {
    $chunk = fread($fp, min(262144, $remaining));
    if ($chunk === false || $chunk === '') {
        break;
    }
    echo $chunk;
    $remaining -= strlen($chunk);
}
fclose($fp);
