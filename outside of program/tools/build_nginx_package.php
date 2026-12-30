<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Merakit paket siap upload untuk server Nginx tanpa akses konfigurasi (mis.
// Synology Web Station), yang tidak membaca .htaccess.
//
//   php "outside of program/tools/build_nginx_package.php" [berkas.zip]
//
// Document root diarahkan ke public/. Hanya aset statis dan berkas pintu masuk
// endpoint yang ada di sana; kode, .env, uploads/, dan data/ berada di luarnya.
// .env, config/database.php, uploads/, data/, dan database/ sengaja tidak ikut,
// sehingga mengekstrak paket di atas instalasi lama tidak menimpa data server.

$root = str_replace('\\', '/', dirname(__DIR__, 2));
$target = $argv[1] ?? dirname(__DIR__) . '/dist/atlas-nginx.zip';

$files = []; // path di dalam zip => berkas sumber
$addDir = function (string $dir, string $prefix = '', string $skip = '') use (&$files, $root): void {
    $items = new RecursiveIteratorIterator(new RecursiveDirectoryIterator("$root/$dir", FilesystemIterator::SKIP_DOTS));
    foreach ($items as $item) {
        $rel = substr(str_replace('\\', '/', $item->getPathname()), strlen($root) + 1);
        // Jenis berkas yang sama ditolak router.php dan .htaccess.
        if (preg_match('#(^|/)\.|\.(db|sqlite3?|md|log|bak)$#i', $rel) || ($skip !== '' && str_starts_with($rel, $skip))) continue;
        $files[$prefix . $rel] = $item->getPathname();
    }
};
foreach (['app', 'routes', 'views', 'lib/phpmailer'] as $dir) $addDir($dir);
foreach (['css', 'js', 'assets'] as $dir) $addDir($dir, 'public/');
$addDir('lib', 'public/', 'lib/phpmailer/');
$books = glob("$root/docs/Buku_Panduan_*.pdf");
if (count($books) !== 3) {
    fwrite(STDERR, "Buku panduan PDF tidak lengkap di docs/. Jalankan build_manual_books.py dulu.\n");
    exit(1);
}
foreach ($books as $book) $files['docs/' . basename($book)] = $book;

if (!is_dir(dirname($target))) mkdir(dirname($target), 0777, true);
$zip = new ZipArchive();
if ($zip->open($target, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
    fwrite(STDERR, "Paket tidak bisa dibuat: $target\n");
    exit(1);
}
$ok = true;
foreach ($files as $name => $source) $ok = $zip->addFile($source, $name) && $ok;

$ok = $zip->addFromString('public/index.php', <<<'PHP'
<?php
// Dibuat oleh build_nginx_package.php. Kode aplikasi berada satu tingkat di atas
// document root sehingga tidak bisa diunduh lewat web.
define('ATLAS_ROOT', dirname(__DIR__));
define('ATLAS_PUBLIC', __DIR__);

require_once ATLAS_ROOT . '/app/Core/bootstrap.php';
require_once ATLAS_ROOT . '/app/Core/Router.php';

atlasDispatch();

PHP) && $ok;
foreach (array_keys(require "$root/routes/api.php") as $route) {
    $ok = $zip->addFromString('public' . $route, "<?php\nrequire __DIR__ . '/index.php';\n") && $ok;
}
if (!$zip->close() || !$ok) {
    fwrite(STDERR, "Paket gagal ditulis: $target\n");
    exit(1);
}
printf("%s (%.1f MB)\n", $target, filesize($target) / 1048576);
