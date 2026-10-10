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
        <button type="button" id="tabNavLinks" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Nav Links</button>
        <button type="button" id="tabTagEditor" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Tag Editor</button>
        <button type="button" id="tabObservations" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Observations</button>
        <button type="button" id="tabReports" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Reports</button>
        <button type="button" id="tabProcedures" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Procedures</button>
        <button type="button" id="tabDashboard" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved') || ($userRole === 'contributor') && ($userStatus === 'approved') || ($userRole === 'visitor') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Dashboard</button>
        <button type="button" id="tabUsers" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved')) ? '' : 'hidden'; ?>">Users</button>
    </ul>

    <!-- Bagian Kanan: Status User & Logout / Info Login -->
    <div class="nav-user-info">
        <div id="userHeader" style="position: fixed; top: 10px; right: 10px; z-index: 9999; background: white; padding: 8px 15px;">
            <span id="navIdleTimer" class="hidden" title="Sesi akan berakhir karena tidak ada aktivitas"></span>
            <span>Halo, <strong><?php echo htmlspecialchars($_SESSION['user']); ?> <?php echo htmlspecialchars($_SESSION['role']); ?></strong></span>
            <a href="auth.php?logout=true" style="color: red; margin-left: 10px;">Logout</a>
        </div>
    </div>
</nav>
<?php endif; ?>