<?php
// ==========================================
// ROUTER untuk server bawaan PHP:  php -S localhost:8000 router.php
// Menolak akses langsung ke file/folder sensitif (database, dokumen Reports,
// dotfile seperti .git/.htaccess, file .md/.db). Request lain dilayani seperti
// biasa. Padanan untuk Apache ada di .htaccess.
// ==========================================
$root = __DIR__;
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/');
$path = str_replace('\\', '/', $path);

// File ini adalah skrip router: kalau diminta langsung, server bawaan PHP
// mengeksekusinya dua kali (sekali sebagai router, sekali sebagai file)
// sehingga fungsi di bawah dideklarasikan ulang dan Fatal error membocorkan
// path absolut. Tolak lebih awal, sebelum ada deklarasi apa pun.
if (preg_match('#(^|/)router\.php$#i', $path)) {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Forbidden';
    return true;
}

function atlasRouterIsBlocked(string $path, string $root): bool {
    // Pola nama (tidak peduli huruf besar/kecil, mengikuti filesystem Windows)
    if (preg_match('#(^|/)(database|data|CLAUDE-SECURITY-[^/]*)(/|$)#i', $path)) return true;
    if (preg_match('#(^|/)\.#', $path)) return true;                        // dotfile / dotfolder
    if (preg_match('#\.(db|sqlite|sqlite3|md|log|bak)$#i', rtrim($path, '/. '))) return true;
    // Folder uploads hanya untuk media; jangan pernah mengeksekusi skrip di sana.
    if (preg_match('#^/?uploads/.*\.(php\d*|phtml|phar|cgi|pl|py|sh|asp|aspx|jsp)$#i', $path)) return true;

    // Cek ulang setelah path dinormalisasi filesystem (mis. "database./" di Windows)
    $real = realpath($root . $path);
    if ($real !== false) {
        $rel = str_replace('\\', '/', substr($real, strlen(realpath($root))));
        if (preg_match('#(^|/)(database|data|CLAUDE-SECURITY-[^/]*)(/|$)#i', $rel)) return true;
        if (preg_match('#(^|/)\.#', $rel)) return true;
        if (preg_match('#\.(db|sqlite|sqlite3|md|log|bak)$#i', $rel)) return true;
    }
    return false;
}

if (atlasRouterIsBlocked($path, $root)) {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Forbidden';
    return true;
}

// Padanan mod_deflate untuk server bawaan PHP. zlib hanya mengompres bila klien
// mengirim Accept-Encoding; respons yang sudah terkompresi tidak disentuh ulang.
if (PHP_SAPI === 'cli-server' && extension_loaded('zlib') && !ini_get('zlib.output_compression')) {
    $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
    if ($ext === '' || $ext === 'php') {
        ini_set('zlib.output_compression', '1');
        ini_set('zlib.output_compression_level', '6');
    }
}

// Cache panjang hanya untuk aset statis dan media unggahan (namanya unik/acak,
// jadi isinya tidak pernah berubah). JSON API tetap dikirim tanpa cache.
// Server bawaan PHP membuang header dari router saat file statis dilayani
// sendiri (return false), jadi aset di bawah ini dikirim langsung dari sini.
if (PHP_SAPI === 'cli-server' && preg_match('#^/(lib|css|js|uploads|assets)/#', $path)) {
    $rootReal = realpath($root);
    $file = realpath($root . $path);
    if ($rootReal !== false && $file !== false
        && strncmp($file, $rootReal . DIRECTORY_SEPARATOR, strlen($rootReal) + 1) === 0
        && is_file($file)) {
        $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
        $types = [
            'css' => 'text/css; charset=UTF-8',
            'js' => 'application/javascript; charset=UTF-8',
            'map' => 'application/json',
            'png' => 'image/png',
            'jpg' => 'image/jpeg',
            'jpeg' => 'image/jpeg',
            'gif' => 'image/gif',
            'webp' => 'image/webp',
            'svg' => 'image/svg+xml',
            'woff' => 'font/woff',
            'woff2' => 'font/woff2',
            'ttf' => 'font/ttf',
            'mp4' => 'video/mp4',
            'webm' => 'video/webm',
            'mp3' => 'audio/mpeg',
            'wav' => 'audio/wav',
            'ogg' => 'audio/ogg',
        ];
        if (isset($types[$ext])) {
            header('Content-Type: ' . $types[$ext]);
            header('Cache-Control: public, max-age=2592000');
            header('Content-Length: ' . filesize($file));
            readfile($file);
            return true;
        }
    }
}

return false;
