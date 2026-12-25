<?php
// Halaman tunggu untuk akun pending/ditolak. Dirender tanpa shell dan tanpa
// script layar. Aksinya: keluar, dan (untuk pending) "Check again" yang memuat
// ulang index.php; status dibaca ulang dari database setiap permintaan, jadi
// akun yang sudah disetujui langsung masuk ke aplikasi.
if ($isLoggedIn && $userStatus !== 'approved'):
    $pvRejected = ($userStatus === 'rejected');
    $pvPendingName = (string) ($_SESSION['user'] ?? '');
?>
<div id="authRoot">
    <div class="auth">
        <div class="auth-photo">
            <img src="<?= pv_asset('assets/photos/refinery-tanks-2.jpg') ?>" alt="Pipe rack leading to storage tanks">
            <div class="scrim"></div>
            <div class="cap">
                <p>See refinery equipment from where you stand: tags, PI values, and field observations in one panorama.</p>
                <p class="credit2">Sample photo: "Refinery Tanks 2" by Carl Young, <a href="https://creativecommons.org/licenses/by-sa/4.0" target="_blank" rel="noopener">CC BY-SA 4.0</a>, via Wikimedia Commons</p>
            </div>
        </div>

        <main class="auth-form">
            <p class="brand auth-title">ATLAS 3SIXTY</p>
            <div class="wait-card">
                <h1><?= $pvRejected ? 'Access request rejected' : 'Access request under review' ?></h1>
                <p class="muted" style="margin-top:6px"><?= $pvRejected
                    ? 'Contact an admin if you think this is a mistake.'
                    : 'An admin will approve or reject this request. Select Check again to see the decision. Once approved, the app opens.' ?></p>
                <dl class="kv well" style="margin-top:24px;padding:16px">
                    <dt>Account</dt><dd><?= htmlspecialchars($pvPendingName, ENT_QUOTES) ?></dd>
                    <dt>Status</dt><dd><span class="status <?= $pvRejected ? '' : 's-menunggu' ?>"><?= $pvRejected ? 'Rejected' : 'Pending approval' ?></span></dd>
                </dl>
                <div style="display:flex;gap:8px;margin-top:24px">
                    <?php if (!$pvRejected): ?>
                    <a class="btn primary" href="index.php">Check again</a>
                    <?php endif; ?>
                    <a class="btn" href="auth.php?logout=true&amp;csrf=<?= urlencode(pv_csrfToken()) ?>">Sign out</a>
                </div>
            </div>
        </main>
    </div>
</div>
<?php endif; ?>
