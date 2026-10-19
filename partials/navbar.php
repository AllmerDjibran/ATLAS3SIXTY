<?php if ($isLoggedIn): ?>
<nav class="app-navbar">
    <!-- Logo / Brand Title -->
    <a href="index.php" class="nav-brand">
        <span class="nav-glyph">🌐</span> ATLAS 3SIXTY
    </a>

    <!-- Menu Navigasi Tengah -->
    <ul class="nav-menu">
        <button type="button" id="tabViewer" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>"><span class="nav-ico">🧭</span>Viewer</button>
        <li class="nav-sep" aria-hidden="true"></li>
        <button type="button" id="tabConfig" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>"><span class="nav-ico">⚙️</span>Config</button>
        <button type="button" id="tabNavLinks" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>"><span class="nav-ico">🔗</span>Nav Links</button>
        <button type="button" id="tabTagEditor" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>"><span class="nav-ico">📌</span>Tag Editor</button>
        <button type="button" id="tabObservations" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>"><span class="nav-ico">👁️</span>Observations</button>
        <li class="nav-sep" aria-hidden="true"></li>
        <button type="button" id="tabReports" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>"><span class="nav-ico">📋</span>Reports</button>
        <button type="button" id="tabProcedures" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>"><span class="nav-ico">🎯</span>Procedures</button>
        <button type="button" id="tabDashboard" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>"><span class="nav-ico">📊</span>Dashboard</button>
        <button type="button" id="tabUsers" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>"><span class="nav-ico">👥</span>Users</button>
    </ul>

    <!-- Bagian Kanan: Tema, Status User & Logout -->
    <div class="nav-user-info">
        <button type="button" id="btnThemeToggle" title="Ganti tema terang/gelap">🌙</button>
        <div id="userHeader">
            <span id="navIdleTimer" class="hidden" title="Sesi akan berakhir karena tidak ada aktivitas"></span>
            <span>Halo, <strong><?php echo htmlspecialchars($_SESSION['user']); ?> <?php echo htmlspecialchars($_SESSION['role']); ?></strong></span>
            <a href="auth.php?logout=true&amp;csrf=<?php echo urlencode(pv_csrfToken()); ?>">Logout</a>
        </div>
    </div>
</nav>
<?php endif; ?>
