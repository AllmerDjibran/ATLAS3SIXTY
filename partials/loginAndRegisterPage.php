<!--Login/Register-->
<div id="loginOverlay" class="<?php echo $isLoggedIn ? 'hidden' : ''; ?>">
    <!-- login features and powered by-->
    <div id="loginFeatures">
        <div><span>📌</span> Tag &amp; annotate equipment</div>
        <div><span>📊</span> Live PI Historian values</div>
        <div><span>📄</span> Datasheet quick-access</div>
        <div><span>🗺</span> GPS-linked panoramas</div>
    </div>
    <div id="poweredBy">
        <span>Powered by HSC RU Balikpapan</span>
    </div>

    <!--login/register form panel-->
    <div id="formPanel">
        <div id="formTabs">
            <button type="button" id="tabLogin" class="loginTab tabActive">Sign in</button>
            <button type="button" id="tabRegister" class="loginTab">Register</button>
        </div>

        <!-- Sign In -->
        <div id="panelLogin">
            <form id="loginForm" autocomplete="on" method="POST" action="auth.php">
                <input type="hidden" name="action_type" value="login">
                <input type="hidden" name="csrf" value="<?php echo htmlspecialchars(pv_csrfToken(), ENT_QUOTES); ?>">

                <div class="loginField">
                    <span class="loginFieldIcon">👤</span>
                    <input id="inputUser" type="text" name="inputUser" placeholder="Username" autocomplete="username" required/>
                </div>

                <div class="loginField">
                    <span class="loginFieldIcon">🔒</span>
                    <input id="inputPass" type="password" name="inputPass" placeholder="Password" autocomplete="current-password" required />
                    <button type="button" class="loginTogglePwd" tabindex="-1" onclick="this.previousElementSibling.type=this.previousElementSibling.type==='password'?'text':'password';this.textContent=this.previousElementSibling.type==='password'?'👁':'🙈'">👁</button>
                </div>

                <?php 
                $pv_logout_reason = $_COOKIE['pv_logout_reason'] ?? '';
                $pv_logout_messages = [
                    'idle'       => '⏱ Anda logout otomatis karena tidak ada aktivitas terlalu lama.',
                    'concurrent' => '⚠ Sesi Anda dihentikan karena akun ini login di tempat lain.',
                ];
                if (isset($_SESSION['login_error'])) {
                    echo '<div id="loginError" class="loginMsg loginMsg--error">'
                        . htmlspecialchars((string) $_SESSION['login_error'], ENT_QUOTES) . '</div>';
                    unset($_SESSION['login_error']); // Hapus setelah ditampilkan agar tidak muncul terus
                } elseif (isset($pv_logout_messages[$pv_logout_reason])) {
                    echo '<div id="loginError" class="loginMsg loginMsg--error">' . htmlspecialchars($pv_logout_messages[$pv_logout_reason], ENT_QUOTES) . '</div>';
                } else {
                    echo '<div id="loginError" class="hidden loginMsg loginMsg--error"></div>';
                }
                ?>
                <button type="submit" id="loginBtn">Sign In →</button>
            </form>
        </div>

        <!-- Register -->
        <div id="panelRegister" class="hidden">
            <!-- menampilkan pesan error -->
            <?php
            if (isset($_SESSION['reg_message'])) {
                echo $_SESSION['reg_message'];
                unset($_SESSION['reg_message']);
                
                // Memastikan tab register otomatis terbuka menggunakan JS langsung
                echo "<script>
                    window.addEventListener('load', function() {
                        const regTab = document.getElementById('tabRegister');
                        const regPanel = document.getElementById('panelRegister');
                        const loginTab = document.getElementById('tabLogin');
                        const loginPanel = document.getElementById('panelLogin');

                        if (regTab && regPanel && loginTab && loginPanel) {
                            regTab.classList.add('tabActive');
                            loginTab.classList.remove('tabActive');
                            regPanel.classList.remove('hidden');
                            loginPanel.classList.add('hidden');
                        }
                    });
                </script>";
            }
            ?>

            <form id="registerForm" autocomplete="off" method="POST" action="auth.php">
                <input type="hidden" name="action_type" value="register">
                <input type="hidden" name="csrf" value="<?php echo htmlspecialchars(pv_csrfToken(), ENT_QUOTES); ?>">

                <div class="loginField">
                    <span class="loginFieldIcon">👤</span>
                    <input id="regUser" type="text" name="regUser" placeholder="Choose a username" required />
                </div>

                <div class="loginField">
                    <span class="loginFieldIcon">🔒</span>
                    <input id="regPass" type="password" name="regPass" placeholder="Password (min. 10 karakter)" minlength="10" required />
                    <button type="button" class="loginTogglePwd" tabindex="-1" onclick="this.previousElementSibling.type=this.previousElementSibling.type==='password'?'text':'password';this.textContent=this.previousElementSibling.type==='password'?'👁':'🙈'">👁</button>
                </div>

                <div class="loginField">
                    <span class="loginFieldIcon">✅</span>
                    <input id="regPass2" type="password" name="regPass2" placeholder="Confirm password" required />
                    <button type="button" class="loginTogglePwd" tabindex="-1" onclick="this.previousElementSibling.type=this.previousElementSibling.type==='password'?'text':'password';this.textContent=this.previousElementSibling.type==='password'?'👁':'🙈'">👁</button>
                </div>
                <button type="submit" id="registerBtn">Request Access →</button>
            </form>
            <p class="loginHint">New accounts require <strong>admin approval</strong> before sign-in.</p>
        </div>
    </div>
</div>