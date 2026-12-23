<?php
// Ponsel memakai lebar tata letak 615 px yang dikecilkan browser agar isi terasa
// selega zoom ±67%. Tablet/desktop tetap memakai lebar perangkat sesungguhnya.
$pvUserAgent = $_SERVER['HTTP_USER_AGENT'] ?? '';
$pvIsPhone = preg_match('/iPhone|iPod|Android.*Mobile|Windows Phone|IEMobile|Opera Mini/i', $pvUserAgent) === 1;
?>
<meta charset="utf-8" />
<meta name="viewport" content="<?= $pvIsPhone ? 'width=615,viewport-fit=cover' : 'width=device-width,initial-scale=1,viewport-fit=cover' ?>"/>
<title>ATLAS 3SIXTY (powered by HSC RU Balikpapan)</title>
<!-- Belum ada ikon merek resmi (perlu konfirmasi): ikon kosong mencegah permintaan
     /favicon.ico yang selalu 404. Ganti href ke aset merek setelah disetujui. -->
<link rel="icon" href="data:,">
<!-- Warna bilah browser ponsel = kertas --bg di css/tokens.css (terang oklch(96% 0.011 85),
     gelap oklch(18% 0.006 60)) dalam hex, karena meta tidak bisa membaca var CSS.
     Skrip tema di bawah dan sakelar tema (router.js) memilih data-light/data-dark. -->
<meta name="theme-color" id="metaThemeColor" content="#f5f1ea" data-light="#f5f1ea" data-dark="#14110f">
<!-- Token CSRF: dikirim otomatis oleh fetch (utils.js) sebagai header X-CSRF-Token -->
<meta name="csrf-token" content="<?php echo htmlspecialchars(pv_csrfToken(), ENT_QUOTES); ?>">

<!-- Pannellum viewer (local - works offline) -->
<link rel="stylesheet" href="<?= pv_asset('lib/pannellum.css') ?>" />

<!-- Leaflet map (local – works offline) -->
<link rel="stylesheet" href="<?= pv_asset('lib/leaflet.css') ?>" />

<!-- Huruf tema Console, disalin lokal di lib/fonts (bukan CDN, tetap jalan offline) -->
<!-- URL preload harus sama persis dengan url() di fonts.css (tanpa ?v=), kalau tidak
     browser mengunduh huruf yang sama dua kali. -->
<link rel="preload" as="font" type="font/woff2" href="lib/fonts/red-hat-text-400.woff2" crossorigin />
<link rel="preload" as="font" type="font/woff2" href="lib/fonts/red-hat-display-600.woff2" crossorigin />
<link rel="stylesheet" href="<?= pv_asset('lib/fonts/fonts.css') ?>" />

<!-- tokens.css: satu-satunya sumber warna, huruf, jarak, radius, gerak -->
<link rel="stylesheet" href="<?= pv_asset('css/tokens.css') ?>" />

<!-- base.css: aturan dasar (fokus, clip, gerak, huruf alat) -->
<link rel="stylesheet" href="<?= pv_asset('css/base.css') ?>" />

<!-- style.css -->
<link rel="stylesheet" href="<?= pv_asset('css/style.css') ?>" />

<!-- atlas-pages.css: sistem desain prototipe (lembar, panel, tabel, dialog) -->
<link rel="stylesheet" href="<?= pv_asset('css/atlas-pages.css') ?>" />

<!-- atlas-shell.css: lapisan responsif bingkai (tablet & drawer ponsel) -->
<link rel="stylesheet" href="<?= pv_asset('css/atlas-shell.css') ?>" />

<script nonce="<?= pv_cspNonce() ?>">
    // Tema dipilih sebelum CSS dicat supaya tidak berkedip: simpanan pengguna,
    // atau preferensi sistem saat pengguna belum pernah memilih.
    try {
        var atlasTheme = localStorage.getItem('atlas-theme');
        if (atlasTheme !== 'dark' && atlasTheme !== 'light') {
            atlasTheme = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        }
        document.documentElement.dataset.theme = atlasTheme;
        var atlasThemeMeta = document.getElementById('metaThemeColor');
        if (atlasThemeMeta) atlasThemeMeta.content = atlasThemeMeta.getAttribute('data-' + atlasTheme);
    } catch (e) {}
</script>