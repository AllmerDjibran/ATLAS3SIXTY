<?php // View halaman utama: shell aplikasi + layar masuk. Data disiapkan HomeController. ?>
<!DOCTYPE html>
<html lang="en">
    <head>
        <?php include __DIR__ . '/partials/head.php'; ?>
        <?php if ($isLoggedIn): ?>
        <script nonce="<?= pv_cspNonce() ?>">
            // Tab yang ditutup saat koneksi terputus: sesi diakhiri dari server
            // sebelum aplikasi tampil lagi, jadi pengguna harus masuk ulang.
            try {
                if (localStorage.getItem('atlas.relogin')) {
                    var m = document.querySelector('meta[name="csrf-token"]');
                    location.replace('auth.php?logout=true&reason=offline&csrf=' + encodeURIComponent(m ? m.content : ''));
                }
            } catch (e) {}
        </script>
        <?php endif; ?>
    </head>

    <body class="<?php echo $isApproved ? 'app-shell-body' : ''; ?>">
        <?php if (!$isLoggedIn): ?>
        <!-- Tamu: layar Masuk / Minta akses -->
        <?php include __DIR__ . '/partials/loginAndRegisterPage.php'; ?>
        <?php elseif (!$isApproved): ?>
        <!-- Akun pending/ditolak: halaman tunggu tanpa bingkai aplikasi -->
        <?php include __DIR__ . '/partials/pendingOrRejectedAccountPage.php'; ?>
        <?php else: ?>
        <!-- Tautan lompat ke konten: hanya tampil saat difokus. Diklik lewat delegasi di
             router.js (fokus ke #appSheet) supaya hash rute tidak berubah. -->
        <a class="skip-link" href="#appSheet">Skip to main content</a>
        <!-- Bingkai aplikasi: sidebar + bar atas mengelilingi lembar kerja -->
        <div class="app" id="appShell">
            <?php include __DIR__ . '/partials/navbar.php'; ?>
            <main class="sheet" id="appSheet" tabindex="-1"></main>
        </div>
        <?php endif; ?>

        <script nonce="<?= pv_cspNonce() ?>">window.ATLAS_SESSION = <?php echo $pvSessionJson; ?>;</script>
        <script nonce="<?= pv_cspNonce() ?>">window.ATLAS_ASSET_V = <?php echo json_encode($pvLibAssetVersions, JSON_UNESCAPED_SLASHES); ?>;</script>

        <!-- Ikon outline + jembatan API: dipakai layar masuk (tombol sandi) maupun aplikasi -->
        <script src="<?= pv_asset('js/frontend/icons.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/bridge.js') ?>"></script>

        <?php if (!$isApproved): ?>
        <?php if (!$isLoggedIn): ?>
        <script src="<?= pv_asset('js/atlas/utils.js') ?>"></script>
        <?php endif; ?>
        <script src="<?= pv_asset('js/frontend/session-idle.js') ?>"></script>
        <?php else: ?>
        <script src="<?= pv_asset('js/atlas/utils.js') ?>"></script>
        <!-- Semua <select> menjadi dropdown yang bisa diketik (layar tamu tidak punya <select>). -->
        <script src="<?= pv_asset('js/atlas/combo.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/router.js') ?>"></script>

        <!-- Inti yang dipakai lintas halaman saat boot (lencana, pencarian cepat,
             dan antrean Viewer). -->
        <script src="<?= pv_asset('js/atlas/viewer.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/charts.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/dashboard-page.js') ?>"></script>
        <script src="<?= pv_asset('js/atlas/observations-page.js') ?>"></script>

        <!-- Pannellum, Leaflet, jsPDF, dan modul per rute dimuat saat
             halaman yang membutuhkannya dibuka (atlasEnsureLib/atlasEnsurePage di
             bridge.js), bukan saat startup. -->

        <script src="<?= pv_asset('js/frontend/session-idle.js') ?>"></script>
        <?php endif; ?>
    </body>
</html>
