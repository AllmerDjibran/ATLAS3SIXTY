<?php
// ==========================================
// ROUTER untuk server bawaan PHP:  php -S localhost:8000 router.php
// Menolak akses langsung ke file/folder sensitif (app, config, routes, views,
// database, dokumen Reports, buku panduan di docs/, .env, dotfile seperti
// .git/.htaccess, file .md/.db), lalu meneruskan permintaan lain ke front
// controller index.php. Padanan untuk Apache ada di .htaccess.
// Buku panduan disajikan sesuai peran lewat helpManual.php (sesi approved).
// ==========================================
$root = __DIR__;
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/');
$path = str_replace('\\', '/', $path);
// Path permintaan yang sudah bersih untuk front controller. Dipakai Router.php
// karena SCRIPT_NAME di server bawaan PHP berisi URL permintaan, bukan index.php.
if (!defined('ATLAS_ROUTED_PATH')) {
    define('ATLAS_ROUTED_PATH', $path === '' ? '/' : $path);
}

// Berlaku juga untuk aset statis yang dilayani langsung oleh server bawaan PHP.
if (!headers_sent()) {
    header_remove('X-Powered-By');
}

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
    if (preg_match('#(^|/)(app|config|database|data|docs|routes|views|outside of program|CLAUDE-SECURITY-[^/]*)(/|$)#i', $path)) return true;
    if (preg_match('#(^|/)\.#', $path)) return true;                        // dotfile / dotfolder
    if (preg_match('#\.(db|sqlite|sqlite3|md|log|bak)$#i', rtrim($path, '/. '))) return true;
    // Folder uploads hanya untuk media; jangan pernah mengeksekusi skrip di sana.
    if (preg_match('#^/?uploads/.*\.(php\d*|phtml|phar|cgi|pl|py|sh|asp|aspx|jsp)$#i', $path)) return true;
    // Folder pengujian/alat bantu hanya untuk CLI. Satu-satunya aset yang boleh
    // diakses lewat HTTP adalah tile peta yang dibutuhkan uji e2e.
    if (preg_match('#^/?(tests|tools)/#i', $path) && !preg_match('#^/?tests/fixtures/tile\.png$#i', $path)) return true;

    // Cek ulang setelah path dinormalisasi filesystem (mis. "database./" di Windows)
    $real = realpath($root . $path);
    if ($real !== false) {
        $rel = str_replace('\\', '/', substr($real, strlen(realpath($root))));
        if (preg_match('#(^|/)(app|config|database|data|docs|routes|views|outside of program|CLAUDE-SECURITY-[^/]*)(/|$)#i', $rel)) return true;
        if (preg_match('#(^|/)\.#', $rel)) return true;
        if (preg_match('#\.(db|sqlite|sqlite3|md|log|bak)$#i', $rel)) return true;
        if (preg_match('#^/?(tests|tools)/#i', $rel) && !preg_match('#^/?tests/fixtures/tile\.png$#i', $rel)) return true;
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

// Media unggahan tidak pernah disajikan sebagai file statis. Semua permintaan
// /uploads/ lewat front controller (ServeUploadController) agar sesi login dan
// status akun diperiksa.
if (preg_match('#^/uploads(/|$)#', $path)) {
    $_GET['f'] = substr($path, strlen('/uploads/'));
    require $root . '/index.php';
    return true;
}

// Cache panjang hanya untuk aset statis dan media unggahan (namanya unik/acak,
// jadi isinya tidak pernah berubah). JSON API tetap dikirim tanpa cache.
// Server bawaan PHP membuang header dari router saat file statis dilayani
// sendiri (return false), jadi aset di bawah ini dikirim langsung dari sini.
if (PHP_SAPI === 'cli-server' && preg_match('#^/(lib|css|js|assets)/#', $path)) {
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
            // Aset teks dikompres saat klien mendukung; browser menyimpannya 30 hari.
            if (in_array($ext, ['css', 'js', 'map', 'svg'], true)) {
                header('Vary: Accept-Encoding');
                if (preg_match('/\bgzip\b/i', $_SERVER['HTTP_ACCEPT_ENCODING'] ?? '')) {
                    $compressed = gzencode(file_get_contents($file), 6);
                    if ($compressed !== false) {
                        header('Content-Encoding: gzip');
                        header('Content-Length: ' . strlen($compressed));
                        echo $compressed;
                        return true;
                    }
                }
            }
            header('Content-Length: ' . filesize($file));
            readfile($file);
            return true;
        }
    }
}

// Selain aset statis yang ada di disk, semua permintaan PHP diteruskan ke
// front controller (index.php) yang memetakan URL ke controller lewat routes/.
$candidate = realpath($root . $path);
if ($candidate !== false && is_file($candidate) && !preg_match('#\.php$#i', $candidate)) {
    return false;
}
require __DIR__ . '/index.php';
return true;
