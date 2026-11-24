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
            <img src="<?= pv_asset('assets/photos/refinery-tanks-2.jpg') ?>" alt="Pipe rack leading to storage tanks">
            <div class="scrim"></div>
            <div class="cap">
                <p>See refinery equipment from where you stand: tags, PI values, and field observations in one panorama.</p>
                <p class="credit2">Sample photo: "Refinery Tanks 2" by Carl Young, <a href="https://creativecommons.org/licenses/by-sa/4.0" target="_blank" rel="noopener">CC BY-SA 4.0</a>, via Wikimedia Commons</p>
            </div>
        </div>

        <div class="auth-form">
            <p class="brand auth-title">ATLAS 3SIXTY</p>
            <div class="wait-card">
                <h1><?= $pvRejected ? 'Access request rejected' : 'Access request under review' ?></h1>
                <p class="muted" style="margin-top:6px"><?= $pvRejected
                    ? 'Contact an admin if you think this is a mistake.'
                    : 'An admin will approve or reject this request. Reload this page once a decision has been made.' ?></p>
                <dl class="kv well" style="margin-top:24px;padding:16px">
                    <dt>Account</dt><dd><?= htmlspecialchars($pvPendingName, ENT_QUOTES) ?></dd>
                    <dt>Status</dt><dd><span class="status <?= $pvRejected ? '' : 's-menunggu' ?>"><?= $pvRejected ? 'Rejected' : 'Pending approval' ?></span></dd>
                </dl>
                <div style="display:flex;gap:8px;margin-top:24px">
                    <a class="btn" href="auth.php?logout=true&amp;csrf=<?= urlencode(pv_csrfToken()) ?>">Sign out</a>
                </div>
            </div>
        </div>
    </div>
</div>
<?php endif; ?>
