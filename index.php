<?php
include('databaseConnection.php');
include('auth.php');

$isLoggedIn = checkUserLogin();
$userRole = $_SESSION['role'] ?? 'guest';
$userStatus = $_SESSION['status'] ?? 'guest';
?>

<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
        <title>ATLAS 3SIXTY (powered by HSC RU Balikpapan)</title>

        <!-- Pannellum viewer (local - works offline) -->
        <link rel="stylesheet" href="lib/pannellum.css" />
        <script src="lib/pannellum.js"></script>

        <!-- Leaflet map (local – works offline) -->
        <link rel="stylesheet" href="lib/leaflet.css" />
        <script src="lib/leaflet.js"></script>

        <!-- style.css -->
        <link rel="stylesheet" href="css/style.css" />
    </head>

    <body>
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
                        if (isset($_SESSION['login_error'])) {
                            echo '<div id="loginError" class="loginMsg loginMsg--error">' . $_SESSION['login_error'] . '</div>';
                            unset($_SESSION['login_error']); // Hapus setelah ditampilkan agar tidak muncul terus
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

                        <div class="loginField">
                            <span class="loginFieldIcon">👤</span>
                            <input id="regUser" type="text" name="regUser" placeholder="Choose a username" required />
                        </div>

                        <div class="loginField">
                            <span class="loginFieldIcon">🔒</span>
                            <input id="regPass" type="password" name="regPass" placeholder="Password" required />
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

        <!-- halaman setelah login -->

        <!-- halaman untuk user yang pending -->
        <div id="pendingUsers" class="<?php echo ($userStatus === 'pending') ? '' : 'hidden'; ?>">
            <p>Akun anda dalam status pending, mohon tunggu. Anda bisa konfirmasi ke admin</p>
        </div>
        
        <!-- halaman untuk user yang rejected -->
        <div id="pendingUsers" class="<?php echo ($userStatus === 'rejected') ? '' : 'hidden'; ?>">
            <p>Akun anda telah ditolak akses. Bila anda merasa bahwa ada kesalahan mohon konfirmasi ke admin</p>
        </div>

        <!-- Navbar Utama -->
        <?php if ($isLoggedIn): ?>
        <nav class="app-navbar">
            <!-- Logo / Brand Title -->
            <a href="index.php" class="nav-brand">
                <span>🌐</span> ATLAS 3SIXTY
            </a>

            <!-- Menu Navigasi Tengah -->
            <ul class="nav-menu">
                <button type="button" id="tabViewer" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Viewer</button>
                <button type="button" id="tabConfig" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Config</button>
                <button type="button" id="tabTagEditor" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Tag Editor</button>
                <button type="button" id="tabObservations" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Observations</button>
                <button type="button" id="tabReports" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Reports</button>
                <button type="button" id="tabProcedures" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Procedures</button>
                <button type="button" id="tabDashboard" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Dashboard</button>
                <button type="button" id="tabUsers" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Users</button>
            </ul>

            <!-- Bagian Kanan: Status User & Logout / Info Login -->
            <div class="nav-user-info">
                <div id="userHeader" style="position: fixed; top: 10px; right: 10px; z-index: 9999; background: white; padding: 8px 15px;">
                    <span>Halo, <strong><?php echo htmlspecialchars($_SESSION['user']); ?> <?php echo htmlspecialchars($_SESSION['role']); ?></strong></span>
                    <a href="auth.php?logout=true" style="color: red; margin-left: 10px;">Logout</a>
                </div>
            </div>
        </nav>
        <?php endif; ?>

        <!-- Viewer -->
        <div id="panelViewer" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
            Viewer
            <!-- Container untuk Pannellum Viewer -->
            <div id="panorama" style="width: 100%; height: 500px; border-radius: 8px; margin-bottom: 20px;"></div>
        </div>

        <!-- Config -->
        <div id="panelConfig" class="<?php echo ((($userRole === 'admin') || ($userRole === 'contributor')) && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
            <!-- Form untuk upload panorama -->
            <form id="panoForm" action="configFormController.php" method="POST" enctype="multipart/form-data">
                <!-- Tambahkan hidden input ini agar controller tahu apakah ini mode Edit atau Tambah Baru -->
                <input type="hidden" name="id" id="formEditId">
                <div id="imagePreviewWrap">
                    <img id="imagePreview" src="" alt="preview" class="hidden" />
                    <span id="imagePreviewPlaceholder">No image selected</span>
                </div>
                
                <!-- Perbaikan: Tambahkan name="panoramaUpload" -->
                <input id="panoramaUpload" name="panoramaUpload" type="file" accept=".png, .jpg, .jpeg" required>
                <div class="hint">Equirectangular images, 2:1 ratio (e.g. 4096×2048). JPG/PNG.</div>
                
                <!-- Perbaikan: Tambahkan name="sceneId" -->
                <input id="sceneId" name="sceneId" type="text" placeholder="Scene ID" required>
                
                <!-- Perbaikan: Tambahkan name="area" -->
                <input id="area" name="area" type="text" placeholder="Area">
                
                <!-- Coordinates Inputs (Sudah ada name) -->
                <input id="latInput" type="number" step="any" min="-90" max="90" name="latitude" placeholder="Latitude" required>
                <input id="lngInput" type="number" step="any" min="-180" max="180" name="longitude" placeholder="Longitude" required>
                
                <!-- Leaflet Map Container -->
                <div id="coordinatePickerMap" style="height: 300px; width: 100%; margin-bottom: 15px; border-radius: 4px;"></div>

                <!-- Perbaikan: Tambahkan name="captureDateTime" -->
                <input type="datetime-local" id="captureDateTime" name="captureDateTime">
                
                <!-- Sudah ada name -->
                <input type="number" step="any" min="0" max="360" name="default_yaw" placeholder="Default Yaw">
                <input type="number" step="any" min="-90" max="90" name="default_pitch" placeholder="Default Pitch">
                <input type="number" step="any" min="1" max="180" name="hfov" placeholder="H.FOV">

                <!-- North Offset -->
                <div class="field northOffsetField">
                    <label for="cfgNorthOffset">
                        🧭 North Offset (°)
                        <span class="fieldBadge">compass calibration</span>
                    </label>
                    <div class="northOffsetRow">
                        <!-- Perbaikan: Tambahkan name="cfgNorthOffset" -->
                        <input type="number" step="1" min="-180" max="360" id="cfgNorthOffset" name="cfgNorthOffset" placeholder="0" />
                        <div id="northOffsetDial" title="Drag or click to set North direction">
                            <svg viewBox="0 0 80 80" id="northDialSvg">
                                <circle cx="40" cy="40" r="36" fill="none" stroke="rgba(15,52,96,.15)" stroke-width="2"/>
                                <circle cx="40" cy="40" r="36" fill="none" stroke="#dde3f0" stroke-width="1.5"/>
                                <!-- tick marks -->
                                <line x1="40" y1="5"  x2="40" y2="11" stroke="#0f3460" stroke-width="2"/><!-- N -->
                                <line x1="75" y1="40" x2="69" y2="40" stroke="#ccc" stroke-width="1.5"/><!-- E -->
                                <line x1="40" y1="75" x2="40" y2="69" stroke="#ccc" stroke-width="1.5"/><!-- S -->
                                <line x1="5"  y1="40" x2="11" y2="40" stroke="#ccc" stroke-width="1.5"/><!-- W -->
                                <text x="40" y="3.5" text-anchor="middle" dominant-baseline="middle" class="dialLabel dialN">N</text>
                                <text x="77" y="41.5" text-anchor="middle" dominant-baseline="middle" class="dialLabel">E</text>
                                <text x="40" y="78.5" text-anchor="middle" dominant-baseline="middle" class="dialLabel">S</text>
                                <text x="3"  y="41.5" text-anchor="middle" dominant-baseline="middle" class="dialLabel">W</text>
                                <!-- needle group – rotated by JS -->
                                <g id="northDialNeedle" transform="rotate(0,40,40)">
                                    <!-- north (red) half -->
                                    <polygon points="40,8 43.5,40 40,35 36.5,40" fill="#e94560"/>
                                    <!-- south (white) half -->
                                    <polygon points="40,72 43.5,40 40,45 36.5,40" fill="#fff" stroke="#ccc" stroke-width=".5"/>
                                    <circle cx="40" cy="40" r="4" fill="#1a1a2e"/>
                                </g>
                            </svg>
                        </div>
                    </div>
                    <div class="hint">
                    The panorama yaw where the camera points <strong>True North</strong>.
                    Rotate the needle to match your image — the map compass will calibrate automatically.
                    </div>
                </div>

                <!-- Tombol Submit & Tombol Hapus -->
                <div style="display: flex; gap: 10px; margin-top: 15px;">
                    <button type="submit" style="flex: 1; padding: 10px 20px;">Simpan Scene</button>
                    <!-- Tombol Delete (Awalnya tersembunyi / hidden, hanya muncul saat mode Edit) -->
                    <button type="button" id="btnDeleteScene" class="hidden" style="background: #ef4444; color: white; border: none; padding: 10px 15px; border-radius: 6px; cursor: pointer; font-weight: bold;">Hapus</button>
                </div>
            </form>


            <!-- sidebar untuk menunjukkan semua data panorama -->
            <aside id="panoSidebar" class="pano-sidebar">
                <div class="sidebar-header">
                    <h3>Daftar Scene Panorama</h3>
                    <button type="button" id="btnNewScene" class="btn-sm">+ Scene Baru</button>
                </div>
                <div class="search-box">
                    <input type="text" id="searchScene" placeholder="Cari Scene ID atau Area..." />
                </div>
                <div id="sceneListContainer" class="scene-list">
                    <!-- Item scene akan dimuat secara dinamis via JavaScript -->
                    <div class="loading-text">Memuat data...</div>
                </div>
            </aside>
        </div>

        <!-- Tag Editor -->
        <div id="panelTagEditor" class="<?php echo ((($userRole === 'admin') || ($userRole === 'contributor')) && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
            Tag Editor
        </div>

        <!-- Observations -->
        <div id="panelObservations" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
            Observations
        </div>

        <!-- Reports -->
        <div id="panelReports" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
            Reports
        </div>

        <!-- Procedures -->
        <div id="panelProcedures" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
            Procedures
        </div>

        <!-- Dashboard -->
        <div id="panelDashboard" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">
            Dashboard
        </div>

        <!-- User Management. bisa diakses oleh admin saja -->
        <div id="panelUsers" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
            <!-- Area Notifikasi Pesan AJAX -->
            <div id="userAlertContainer" style="margin-bottom: 10px;"></div>

            <div style="margin-bottom: 15px;">
                <!-- searchbar username -->
                <input type="text" id="searchUsername" placeholder="Cari username..." autocomplete="off" style="padding: 6px; width: 250px;">
                
                <!-- Tombol Tambah Akun di kanan atas -->
                <button type="button" id="btnToggleAddForm" style="padding: 6px 14px; background: #28a745; color: white; border: none; border-radius: 4px; cursor: pointer;">+ Tambah Akun</button>
            </div>

            <!-- Form Tambah Akun (Hidden secara default) -->
            <div id="addAccountFormContainer" class="hidden" style="background: #f8f9fa; padding: 15px; border: 1px solid #ddd; border-radius: 6px; margin-bottom: 15px;">
                <h4 style="margin-top: 0;">Form Tambah Akun Baru</h4>
                <!-- HAPUS atribut action, gunakan id untuk AJAX -->
                <form id="addAccountForm">
                    <input type="hidden" name="action" value="add_user">
                    
                    <div style="display: inline-block; margin-right: 10px;">
                        <input type="text" name="username" placeholder="Username" required style="padding: 6px; width: 180px;">
                    </div>
                    <div style="display: inline-block; margin-right: 10px;">
                        <input type="password" name="password" placeholder="Password" required style="padding: 6px; width: 180px;">
                        <button type="button" class="loginTogglePwd" tabindex="-1" onclick="this.previousElementSibling.type=this.previousElementSibling.type==='password'?'text':'password';this.textContent=this.previousElementSibling.type==='password'?'👁':'🙈'">👁</button>
                    </div>
                    <div style="display: inline-block; margin-right: 10px;">
                        <select name="role" required style="padding: 6px; width: 120px;">
                            <option value="">Pilih Role</option>
                            <option value="admin">Admin</option>
                            <option value="contributor">contributor</option>
                            <option value="visitor">Visitor</option>
                        </select>
                    </div>
                    <button type="submit" style="padding: 6px 12px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer;">Simpan</button>
                    <button type="button" id="btnCloseAddForm" style="padding: 6px 12px; background: #6c757d; color: white; border: none; border-radius: 4px; cursor: pointer;">Batal</button>
                </form>
            </div>

            <!-- Container untuk Tabel -->
            <div id="tableContainer">
                <table>
                    <thead>
                        <tr>
                            <th>No</th>
                            <th>Username</th>
                            <th>Status</th>
                            <th>Role</th>
                            <th>Tanggal Dibuat</th>
                            <th>Tanggal Diubah</th>
                            <th>Aksi</th>
                        </tr>
                    </thead>
                    <tbody id="tableBody">
                        <?php include 'getAccounts.php'; ?>
                    </tbody>
                </table>

                <!-- Navigasi Paginasi -->
                <div id="paginationContainer" style="margin-top: 15px;">
                    <?php echo $initialPagination ?? ''; ?>
                </div>
            </div>
        </div>

        <!-- script.js untuk frontend & AJAX search -->
        <script src="js/frontend/script.js"></script>
    </body>
</html>