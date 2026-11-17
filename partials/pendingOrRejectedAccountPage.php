<?php
// Halaman tunggu untuk akun pending/ditolak. Dirender tanpa shell dan tanpa
// script layar; satu-satunya aksi adalah keluar.
if ($isLoggedIn && $userStatus !== 'approved'):
    $pvRejected = ($userStatus === 'rejected');
    $pvPendingName = (string) ($_SESSION['user'] ?? '');
?>
<div id="authRoot">
    <div class="auth">
        <div class="auth-photo">
            <img src="<?= pv_asset('assets/photos/refinery-tanks-2.jpg') ?>" alt="Jalur pipa di atas penyangga menuju tangki timbun">
            <div class="scrim"></div>
            <div class="cap">
                <p>Lihat peralatan kilang dari tempat Anda berdiri: tag, nilai PI, dan temuan lapangan dalam satu panorama.</p>
                <p class="credit2">Foto contoh: "Refinery Tanks 2" oleh Carl Young, <a href="https://creativecommons.org/licenses/by-sa/4.0" target="_blank" rel="noopener">CC BY-SA 4.0</a>, via Wikimedia Commons</p>
            </div>
        </div>

        <div class="auth-form">
            <p class="brand auth-title">ATLAS 3SIXTY</p>
            <div class="wait-card">
                <h1><?= $pvRejected ? 'Permintaan akses ditolak' : 'Permintaan akses sedang ditinjau' ?></h1>
                <p class="muted" style="margin-top:6px"><?= $pvRejected
                    ? 'Hubungi admin bila Anda merasa ini keliru.'
                    : 'Admin akan menyetujui atau menolak permintaan ini. Halaman ini bisa Anda muat ulang setelah ada keputusan.' ?></p>
                <dl class="kv well" style="margin-top:24px;padding:16px">
                    <dt>Akun</dt><dd><?= htmlspecialchars($pvPendingName, ENT_QUOTES) ?></dd>
                    <dt>Status</dt><dd><span class="status <?= $pvRejected ? '' : 's-menunggu' ?>"><?= $pvRejected ? 'Ditolak' : 'Menunggu persetujuan' ?></span></dd>
                </dl>
                <div style="display:flex;gap:8px;margin-top:24px">
                    <a class="btn" href="auth.php?logout=true&amp;csrf=<?= urlencode(pv_csrfToken()) ?>">Keluar</a>
                </div>
            </div>
        </div>
    </div>
</div>
<?php endif; ?>
