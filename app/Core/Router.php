<?php
// Router aplikasi: memetakan path URL ke controller di app/Controllers.
// Peta rute ada di routes/web.php (halaman) dan routes/api.php (endpoint).

function atlasRoutes(): array
{
    static $routes = null;
    if ($routes === null) {
        $routes = array_merge(
            require ATLAS_ROOT . '/routes/web.php',
            require ATLAS_ROOT . '/routes/api.php'
        );
    }
    return $routes;
}

// Folder aplikasi bila di-host di subfolder (mis. /atlas); kosong untuk root.
function atlasBasePath(): string
{
    $dir = str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/')));
    return rtrim($dir, '/');
}

function atlasRoutePath(): string
{
    // Server bawaan PHP lewat router.php sudah menormalisasi path dari root
    // aplikasi. SCRIPT_NAME pada mode ini berisi URL permintaan (mis.
    // /uploads/panos/x.jpg), bukan index.php, sehingga base path tidak boleh
    // diturunkan darinya.
    if (defined('ATLAS_ROUTED_PATH')) {
        $routed = (string) ATLAS_ROUTED_PATH;
        return $routed === '' ? '/' : $routed;
    }
    $path = rawurldecode((string) (parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/'));
    $path = str_replace('\\', '/', $path);
    if ($path === '') {
        $path = '/';
    }
    $base = atlasBasePath();
    if ($base !== '' && str_starts_with($path, $base . '/')) {
        $path = substr($path, strlen($base));
    }
    if ($path === '') {
        $path = '/';
    }
    return $path;
}

function atlasRunController(string $file): void
{
    $path = ATLAS_ROOT . '/app/Controllers/' . $file;
    if (!is_file($path)) {
        atlasNotFound();
        return;
    }
    // Nama berkas controller dipakai errorCodes.php untuk memetakan modul galat.
    if (!defined('ATLAS_ROUTE_SCRIPT')) {
        define('ATLAS_ROUTE_SCRIPT', $file);
    }
    require $path;
}

function atlasNotFound(): void
{
    http_response_code(404);
    if (!headers_sent()) {
        header('Content-Type: text/plain; charset=utf-8');
    }
    echo 'Not Found';
}

function atlasDispatch(): void
{
    $path = atlasRoutePath();
    $routes = atlasRoutes();

    if (isset($routes[$path])) {
        atlasRunController($routes[$path]);
        return;
    }

    // Media unggahan dilayani ServeUploadController yang memeriksa sesi.
    if (preg_match('#^/uploads/(.*)$#', $path, $match)) {
        $_GET['f'] = $match[1];
        atlasRunController('ServeUploadController.php');
        return;
    }

    atlasNotFound();
}
