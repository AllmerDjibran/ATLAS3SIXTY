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
        <?php include __DIR__ . '/authPoster.php'; ?>

        <main class="auth-form">
            <p class="auth-title"><img src="<?= pv_asset('assets/brand/logo-atlas3sixty.webp') ?>" width="400" height="397" alt="Atlas 3Sixty"></p>
            <div class="auth-body">
                <div class="wait-card">
                    <h1><?= $pvRejected ? 'Access request rejected' : 'Access request under review' ?></h1>
                    <p class="muted" style="margin-top:6px"><?= $pvRejected
                        ? 'Contact an admin if you think this is a mistake.'
                        : 'An admin will approve or reject this request. Select Check again to see the decision. Once approved, the app opens.' ?></p>
                    <dl class="kv well" style="margin-top:16px;padding:12px 14px">
                        <dt>Account</dt><dd><?= htmlspecialchars($pvPendingName, ENT_QUOTES) ?></dd>
                        <dt>Status</dt><dd><span class="status <?= $pvRejected ? '' : 's-menunggu' ?>"><?= $pvRejected ? 'Rejected' : 'Pending approval' ?></span></dd>
                    </dl>
                    <div style="display:flex;gap:8px;margin-top:16px">
                        <?php if (!$pvRejected): ?>
                        <a class="btn primary" href="index.php">Check again</a>
                        <?php endif; ?>
                        <a class="btn" href="auth.php?logout=true&amp;csrf=<?= urlencode(pv_csrfToken()) ?>">Sign out</a>
                    </div>
                </div>
            </div>
        </main>
    </div>
</div>
<?php endif; ?>
