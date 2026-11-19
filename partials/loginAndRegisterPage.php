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
        'concurrent' => 'Sesi Anda dihentikan karena akun ini login di tempat lain. (Kode E-104)',
        'offline'    => 'Sesi Anda diakhiri karena koneksi terputus. (Kode E-115)',
        'restart'    => 'Sesi Anda diakhiri karena server dinyalakan ulang. (Kode E-105)',
    ];
    $pvLogoutNotice = $pvLogoutMessages[$pvLogoutReason] ?? '';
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

            <?php if ($pvAuthMode !== 'reset'): ?>
            <div class="tabs" role="tablist" style="margin-bottom:0">
                <button type="button" role="tab" aria-selected="<?= $pvAuthMode === 'login' ? 'true' : 'false' ?>" onclick="location.href='index.php'">Masuk</button>
                <button type="button" role="tab" aria-selected="<?= $pvAuthMode === 'register' ? 'true' : 'false' ?>" onclick="location.href='index.php?mode=register'">Minta akses</button>
            </div>
            <?php else: ?>
            <h2 class="auth-sub">Lupa kata sandi</h2>
            <?php endif; ?>

            <?php if ($pvLogoutNotice !== ''): ?>
            <div class="notice" style="margin-top:24px"><?= htmlspecialchars($pvLogoutNotice, ENT_QUOTES) ?> Masuk lagi untuk melanjutkan.</div>
            <?php endif; ?>

            <?php if ($pvAuthMode === 'login'): ?>
            <form id="loginForm" method="POST" action="auth.php" autocomplete="on">
                <input type="hidden" name="action_type" value="login">
                <input type="hidden" name="csrf" value="<?php echo htmlspecialchars(pv_csrfToken(), ENT_QUOTES); ?>">

                <div class="field">
                    <label for="inputUser">Nama pengguna</label>
                    <input class="input" id="inputUser" name="inputUser" autocomplete="username" required>
                </div>

                <div class="field">
                    <label for="inputPass">Kata sandi</label>
                    <div class="pwd">
                        <input class="input" id="inputPass" name="inputPass" type="password" autocomplete="current-password" required>
                        <button type="button" class="btn sm text" tabindex="-1" aria-label="Tampilkan kata sandi" onclick="atlasTogglePwd(this)">Tampilkan</button>
                    </div>
                    <span class="err" id="loginError" role="alert"<?php echo $pvLoginError === '' ? ' hidden' : ''; ?>><?= htmlspecialchars($pvLoginError, ENT_QUOTES) ?></span>
                </div>

                <button class="btn primary" type="submit">Masuk <?php echo pv_icon('arrow-right', 16); ?></button>
            </form>
            <p class="small auth-alt"><a href="index.php?mode=reset">Lupa kata sandi?</a></p>
            <p class="small muted" style="margin-top:16px">Lima kali salah kata sandi mengunci akun selama 15 menit.</p>
            <?php elseif ($pvAuthMode === 'reset'): ?>
            <?php if ($pvResetMessage !== ''): ?>
            <div class="notice" role="status" style="margin-top:24px"><?= htmlspecialchars($pvResetMessage, ENT_QUOTES) ?></div>
            <a class="btn primary" href="index.php" style="margin-top:16px">Kembali ke halaman masuk <?php echo pv_icon('arrow-right', 16); ?></a>
            <?php else: ?>
            <p class="small muted" style="margin-top:24px">Masukkan nama pengguna. Permintaan akan muncul di halaman Pengguna untuk ditangani admin.</p>
            <form id="resetForm" method="POST" action="auth.php" autocomplete="off">
                <input type="hidden" name="action_type" value="reset_request">
                <input type="hidden" name="csrf" value="<?php echo htmlspecialchars(pv_csrfToken(), ENT_QUOTES); ?>">

                <div class="field">
                    <label for="resetUser">Nama pengguna</label>
                    <input class="input" id="resetUser" name="resetUser" autocomplete="username" autofocus required>
                    <?php if ($pvResetError !== ''): ?>
                    <span class="err" role="alert"><?= htmlspecialchars($pvResetError, ENT_QUOTES) ?></span>
                    <?php endif; ?>
                </div>

                <button class="btn primary" type="submit">Minta reset password <?php echo pv_icon('arrow-right', 16); ?></button>
            </form>
            <p class="small auth-alt"><a href="index.php">Kembali ke halaman masuk</a></p>
            <?php endif; ?>
            <?php else: ?>
            <form id="registerForm" method="POST" action="auth.php" autocomplete="off">
                <input type="hidden" name="action_type" value="register">
                <input type="hidden" name="csrf" value="<?php echo htmlspecialchars(pv_csrfToken(), ENT_QUOTES); ?>">

                <div class="field">
                    <label for="regUser">Nama pengguna</label>
                    <input class="input" id="regUser" name="regUser" autocomplete="username" required>
                </div>

                <div class="field">
                    <label for="regPass">Kata sandi</label>
                    <div class="pwd">
                        <input class="input" id="regPass" name="regPass" type="password" autocomplete="new-password" aria-describedby="regPassHint" required>
                        <button type="button" class="btn sm text" tabindex="-1" aria-label="Tampilkan kata sandi" onclick="atlasTogglePwd(this)">Tampilkan</button>
                    </div>
                    <span class="hint" id="regPassHint">Minimal 8 karakter, minimal 4 karakter berbeda, dan tidak sama dengan nama pengguna.</span>
                </div>

                <div class="field">
                    <label for="regPass2">Ulangi kata sandi</label>
                    <div class="pwd">
                        <input class="input" id="regPass2" name="regPass2" type="password" autocomplete="new-password" required>
                        <button type="button" class="btn sm text" tabindex="-1" aria-label="Tampilkan kata sandi" onclick="atlasTogglePwd(this)">Tampilkan</button>
                    </div>
                </div>

                <?php if ($pvRegMessage !== ''): ?>
                <div class="notice" role="alert"><?php echo $pvRegMessage; ?></div>
                <?php endif; ?>

                <button class="btn primary" type="submit">Kirim permintaan <?php echo pv_icon('arrow-right', 16); ?></button>
            </form>
            <p class="small muted" style="margin-top:16px">Admin akan meninjau permintaan Anda. Sampai disetujui, akun belum bisa membuka fitur apa pun.</p>
            <?php endif; ?>
        </div>
    </div>
</div>
<script>
    // Penanda sesi berakhir karena koneksi terputus hanya berlaku sekali pakai.
    try { localStorage.removeItem('atlas.relogin'); } catch (e) {}
</script>
<?php endif; ?>
