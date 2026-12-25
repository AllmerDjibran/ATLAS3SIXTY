<?php
// ==========================================
// Unduhan buku panduan (menu akun > Help). Folder docs/ diblokir router.php dan
// .htaccess, jadi buku hanya keluar lewat sini: sesi approved, buku sesuai peran
// (Admin, Kontributor, Pengunjung). Pesan galat memakai teks yang sudah terdaftar
// di errorCodes.php supaya kode E-### tidak berubah.
// ==========================================
require_once __DIR__ . '/../Core/sessionBootstrap.php';
require_once __DIR__ . '/../Core/httpResponse.php';

if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
    header('Allow: GET, HEAD');
    jsonError('Request method not supported.', 405);
}
if (!isset($_SESSION['user'])) {
    jsonError('Please sign in first.', 401);
}
if (($_SESSION['status'] ?? '') !== 'approved') {
    jsonError('Your account has not been approved yet.', 403);
}
session_write_close();

// Peran -> berkas di docs/ hasil outside of program/docs/tools/build_manual_books.py. Peran tak dikenal mendapat buku Pengunjung.
$books = [
    'admin'       => 'Buku_Panduan_Admin_ATLAS_3SIXTY.docx',
    'contributor' => 'Buku_Panduan_Kontributor_ATLAS_3SIXTY.docx',
    'visitor'     => 'Buku_Panduan_Pengunjung_ATLAS_3SIXTY.docx',
];
$name = $books[(string) ($_SESSION['role'] ?? '')] ?? $books['visitor'];
$file = ATLAS_ROOT . '/docs/' . $name;
if (!is_file($file) || !is_readable($file)) {
    error_log('[helpManual] buku panduan tidak ditemukan: ' . $name);
    jsonError('Data not found (it may have been deleted).', 404);
}

$size = (int) filesize($file);
// Lepas buffer (termasuk kompresi zlib dari router.php) agar Content-Length sesuai isi berkas.
while (ob_get_level()) ob_end_clean();
header('Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document');
header('Content-Disposition: attachment; filename="' . $name . '"');
header('Content-Length: ' . $size);
header('X-Content-Type-Options: nosniff');
header('Cache-Control: private, no-store');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD') {
    exit;
}
readfile($file);
