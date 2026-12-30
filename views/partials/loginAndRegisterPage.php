<?php
// Layar Masuk dan Minta akses. Form tetap POST ke auth.php dengan token CSRF;
// status tab ditentukan server (mode=register atau pesan hasil pendaftaran).
if (!$isLoggedIn):
    $pvAuthMode = (isset($_GET['mode']) && $_GET['mode'] === 'register') ? 'register' : 'login';
    if (isset($_GET['mode']) && $_GET['mode'] === 'reset') {
        $pvAuthMode = 'reset';
    }
    if (isset($_SESSION['reg_message'])) {
        $pvAuthMode = 'register';
    }
    $pvLoginError = (string) ($_SESSION['login_error'] ?? '');
    unset($_SESSION['login_error']);
    $pvRegMessage = (string) ($_SESSION['reg_message'] ?? '');
    unset($_SESSION['reg_message']);
    // Hasil permintaan lupa kata sandi (sekali tampil, lalu dibersihkan).
    $pvResetMessage = (string) ($_SESSION['reset_message'] ?? '');
    unset($_SESSION['reset_message']);
    $pvResetError = (string) ($_SESSION['reset_error'] ?? '');
    unset($_SESSION['reset_error']);
    if ($pvResetMessage !== '' || $pvResetError !== '') {
        $pvAuthMode = 'reset';
    }
    // Alasan sesi berakhir dari server dinyalakan ulang disimpan singkat di sesi
    // (cookie tidak terbaca pada request yang sama saat sesi dibuang).
    $pvLogoutReason = '';
    if (((int) ($_SESSION['logout_reason_at'] ?? 0)) >= time() - 120) {
        $pvLogoutReason = (string) ($_SESSION['logout_reason'] ?? '');
    }
    unset($_SESSION['logout_reason'], $_SESSION['logout_reason_at']);
    if ($pvLogoutReason === '') {
        $pvLogoutReason = (string) ($_COOKIE['pv_logout_reason'] ?? '');
    }
    $pvLogoutMessages = [
        'concurrent' => 'Your session was ended because this account signed in elsewhere. (Code E-104)',
        'offline'    => 'Your session ended because the connection was lost. (Code E-115)',
        'restart'    => 'Your session ended because the server was restarted. (Code E-105)',
    ];
    $pvLogoutNotice = $pvLogoutMessages[$pvLogoutReason] ?? '';
?>
<div id="authRoot">
    <div class="auth">
        <?php include __DIR__ . '/authPoster.php'; ?>

        <!-- Landmark main + h1 untuk pembaca layar; nama produk dibaca dari alt logo. -->
        <main class="auth-form">
            <h1 class="auth-title"><img src="<?= pv_asset('assets/brand/logo-atlas3sixty.webp') ?>" width="400" height="397" alt="Atlas 3Sixty"></h1>

            <div class="auth-body">
                <?php if ($pvAuthMode !== 'reset'): ?>
                <div class="auth-head">
                    <!-- Sign in / Request access berpindah halaman, jadi tautan biasa (bukan role=tab). -->
                    <nav class="tabs auth-tabs" aria-label="Account access">
                        <a href="index.php"<?= $pvAuthMode === 'login' ? ' aria-current="page"' : '' ?>>Sign in</a>
                        <a href="index.php?mode=register"<?= $pvAuthMode === 'register' ? ' aria-current="page"' : '' ?>>Request access</a>
                    </nav>
                    <?php if ($pvAuthMode === 'login'): ?>
                    <a class="auth-forgot" href="index.php?mode=reset">Forgot password?</a>
                    <?php endif; ?>
                </div>
                <?php else: ?>
                <div class="auth-head">
                    <h2 class="auth-sub">Forgot password</h2>
                    <a class="auth-forgot" href="index.php">Back to sign in</a>
                </div>
                <?php endif; ?>

                <?php if ($pvLogoutNotice !== ''): ?>
                <div class="notice" style="margin-bottom:12px"><?= htmlspecialchars($pvLogoutNotice, ENT_QUOTES) ?> Sign in again to continue.</div>
                <?php endif; ?>

                <?php if ($pvAuthMode === 'login'): ?>
                <form id="loginForm" class="auth-login" method="POST" action="auth.php" autocomplete="on">
                    <input type="hidden" name="action_type" value="login">
                    <input type="hidden" name="csrf" value="<?php echo htmlspecialchars(pv_csrfToken(), ENT_QUOTES); ?>">

                    <div class="field">
                        <label for="inputUser">Username</label>
                        <input class="input" id="inputUser" name="inputUser" autocomplete="username" placeholder="Username" required>
                    </div>

                    <div class="field">
                        <label for="inputPass">Password</label>
                        <div class="pwd">
                            <input class="input" id="inputPass" name="inputPass" type="password" autocomplete="current-password" placeholder="Password" required>
                            <button type="button" class="btn sm text" tabindex="-1" aria-label="Show password" data-toggle-pwd>Show</button>
                        </div>
                    </div>

                    <button class="btn primary" type="submit">Sign in</button>
                    <span class="err auth-login-error" id="loginError" role="alert"<?php echo $pvLoginError === '' ? ' hidden' : ''; ?>><?= htmlspecialchars($pvLoginError, ENT_QUOTES) ?></span>
                </form>
                <p class="auth-note">Five wrong passwords lock the account for 15 minutes.</p>
                <?php elseif ($pvAuthMode === 'reset'): ?>
                <?php if ($pvResetMessage !== ''): ?>
                <div class="notice" role="status"><?= htmlspecialchars($pvResetMessage, ENT_QUOTES) ?></div>
                <a class="btn primary" href="index.php" style="margin-top:12px">Back to sign in <?php echo pv_icon('arrow-right', 16); ?></a>
                <?php else: ?>
                <p class="small muted auth-reset-desc">Enter your username. An admin will set a new password and share it with you.</p>
                <form id="resetForm" class="auth-reset" method="POST" action="auth.php" autocomplete="off">
                    <input type="hidden" name="action_type" value="reset_request">
                    <input type="hidden" name="csrf" value="<?php echo htmlspecialchars(pv_csrfToken(), ENT_QUOTES); ?>">

                    <div class="field">
                        <label for="resetUser">Username</label>
                        <input class="input" id="resetUser" name="resetUser" autocomplete="username" placeholder="Username" autofocus required>
                    </div>

                    <button class="btn primary" type="submit">Request password reset <?php echo pv_icon('arrow-right', 16); ?></button>
                    <?php if ($pvResetError !== ''): ?>
                    <span class="err auth-reset-error" role="alert"><?= htmlspecialchars($pvResetError, ENT_QUOTES) ?></span>
                    <?php endif; ?>
                </form>
                <?php endif; ?>
                <?php else: ?>
                <form id="registerForm" class="auth-register" method="POST" action="auth.php" autocomplete="off">
                    <input type="hidden" name="action_type" value="register">
                    <input type="hidden" name="csrf" value="<?php echo htmlspecialchars(pv_csrfToken(), ENT_QUOTES); ?>">

                    <div class="field">
                        <label for="regUser">Username</label>
                        <input class="input" id="regUser" name="regUser" autocomplete="username" placeholder="Choose a username" required>
                    </div>

                    <div class="field">
                        <label for="regPass">Password</label>
                        <div class="pwd">
                            <input class="input" id="regPass" name="regPass" type="password" autocomplete="new-password" placeholder="Min. 8 characters" aria-describedby="regPassHint" required>
                            <button type="button" class="btn sm text" tabindex="-1" aria-label="Show password" data-toggle-pwd>Show</button>
                        </div>
                    </div>

                    <div class="field">
                        <label for="regPass2">Repeat password</label>
                        <div class="pwd">
                            <input class="input" id="regPass2" name="regPass2" type="password" autocomplete="new-password" placeholder="Repeat password" required>
                            <button type="button" class="btn sm text" tabindex="-1" aria-label="Show password" data-toggle-pwd>Show</button>
                        </div>
                    </div>

                    <span class="hint auth-pass-hint" id="regPassHint">At least 8 characters, at least 4 different characters, and not the same as the username.</span>

                    <?php if ($pvRegMessage !== ''): ?>
                    <div class="notice" role="alert"><?php echo $pvRegMessage; ?></div>
                    <?php endif; ?>

                    <div class="auth-actions">
                        <button class="btn primary" type="submit">Send request <?php echo pv_icon('arrow-right', 16); ?></button>
                        <p class="auth-note">An admin will review your request. Until it is approved, the account cannot open any features.</p>
                    </div>
                </form>
                <?php endif; ?>
            </div>
        </main>
    </div>
</div>
<script nonce="<?= pv_cspNonce() ?>">
    // Penanda sesi berakhir karena koneksi terputus hanya berlaku sekali pakai.
    try { localStorage.removeItem('atlas.relogin'); } catch (e) {}
</script>
<?php endif; ?>
