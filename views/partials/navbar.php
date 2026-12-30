<?php
if ($isLoggedIn):
    $shellApproved = ($userStatus === 'approved');
    $shellRoleLabel = ['admin' => 'Admin', 'contributor' => 'Contributor', 'visitor' => 'Visitor'][$userRole] ?? ucfirst($userRole);
    $shellName = (string) ($_SESSION['user'] ?? '');
    $shellAvatar = (string) ($_SESSION['avatar'] ?? '');
    // Alamat sama dengan atlasMediaUrl() di js/atlas/bridge.js.
    $shellAvatarUrl = preg_replace_callback('#^uploads/(.+)$#', fn ($m) => 'serveUpload.php?f=' . rawurlencode($m[1]), $shellAvatar);
    $shellInitials = strtoupper(substr(preg_replace('/[^a-z]/i', '', $shellName), 0, 2)) ?: '?';
    $shellHue = 7;
    foreach (str_split($shellName) as $shellChar) {
        $shellHue = ($shellHue * 31 + ord($shellChar)) % 360;
    }

    // Rute = hash = nama halaman di js/atlas (AtlasShell.register).
    $shellGroups = [
        [null, [
            ['ringkasan', 'Dashboard', 'dashboard', ['admin', 'contributor', 'visitor']],
            ['viewer', '360° Viewer', 'viewer', ['admin', 'contributor', 'visitor']],
        ]],
        ['Field data', [
            ['temuan', 'Observations', 'observations', ['admin', 'contributor', 'visitor']],
            ['tag', 'Equipment tags', 'tags', ['admin', 'contributor']],
            ['tautan', 'Scene links', 'links', ['admin', 'contributor']],
            ['scene', 'Scenes', 'scene', ['admin', 'contributor']],
        ]],
        ['Reporting', [
            ['laporan', 'Reports', 'reports', ['admin', 'contributor', 'visitor']],
            ['prosedur', 'Procedures', 'procedures', ['admin', 'contributor', 'visitor']],
        ]],
        ['Admin', [
            ['pengguna', 'Users', 'users', ['admin']],
            ['log', 'Activity log', 'activity', ['admin']],
            ['pengaturan', 'Settings', 'settings', ['admin']],
        ]],
    ];
?>
<aside class="side" aria-label="Main navigation">
    <a class="brand" href="#ringkasan" aria-label="Atlas 3Sixty"><img src="<?= pv_asset('assets/brand/logo-atlas3sixty.webp') ?>" width="40" height="40" alt=""><b>Atlas 3Sixty</b></a>
    <div class="scope" id="navScope" title="Scene coverage summary">
        <?php echo $shellApproved ? '&nbsp;' : 'Account pending approval'; ?>
    </div>

    <nav class="nav shell-nav" aria-label="App navigation">
        <?php foreach ($shellGroups as [$shellGroup, $shellItems]): ?>
            <?php
            $visibleItems = array_values(array_filter($shellItems, function ($item) use ($shellApproved, $userRole) {
                return $shellApproved && in_array($userRole, $item[3], true);
            }));
            if (!$visibleItems) {
                continue;
            }
            ?>
            <?php if ($shellGroup): ?>
                <div class="nav-group"><?php echo htmlspecialchars($shellGroup, ENT_QUOTES); ?></div>
            <?php endif; ?>
            <?php foreach ($visibleItems as [$shellRoute, $shellLabel, $shellIcon]): ?>
                <a href="#<?php echo htmlspecialchars($shellRoute, ENT_QUOTES); ?>"
                   data-route="<?php echo htmlspecialchars($shellRoute, ENT_QUOTES); ?>"
                   title="<?php echo htmlspecialchars($shellLabel, ENT_QUOTES); ?>">
                    <?php echo pv_icon($shellIcon); ?><span><?php echo htmlspecialchars($shellLabel, ENT_QUOTES); ?></span>
                    <?php if ($shellRoute === 'temuan'): ?><span class="count" id="navObsCount"></span><?php endif; ?>
                </a>
            <?php endforeach; ?>
        <?php endforeach; ?>
    </nav>

    <div class="side-foot">
        <div class="me">
            <span class="me-avatar" id="meAvatar">
                <?php if ($shellAvatar !== ''): ?>
                <img class="avatar" src="<?php echo htmlspecialchars($shellAvatarUrl, ENT_QUOTES); ?>" alt="">
                <?php else: ?>
                <span class="avatar" style="--h:<?php echo $shellHue; ?>" aria-hidden="true"><?php echo htmlspecialchars($shellInitials, ENT_QUOTES); ?></span>
                <?php endif; ?>
            </span>
            <div class="who" id="meWho">
                <span class="me-name"><?php echo htmlspecialchars($shellName, ENT_QUOTES); ?></span>
                <span class="me-role"><?php echo htmlspecialchars($shellRoleLabel, ENT_QUOTES); ?></span>
            </div>
            <div class="me-more">
                <button type="button" class="me-more-btn" id="meMenuBtn" aria-haspopup="true" aria-expanded="false" aria-controls="meMenu" aria-label="Account menu" title="Account menu"><?php echo pv_icon('more', 18); ?></button>
                <div class="me-menu" id="meMenu" role="menu" hidden>
                    <a role="menuitem" href="#akun"><?php echo pv_icon('user', 15); ?> Account settings</a>
                    <?php if ($shellApproved): ?>
                    <?php // Buku panduan sesuai peran (DOCX) lewat helpManual.php; docs/ sendiri diblokir router. ?>
                    <a role="menuitem" href="helpManual.php" download aria-label="Help: download the user manual for your role (DOCX)" title="Download the user manual for your role (DOCX)"><?php echo pv_icon('book', 15); ?> Help <span class="me-menu-note">DOCX</span></a>
                    <?php endif; ?>
                    <a role="menuitem" class="danger" href="auth.php?logout=true&amp;csrf=<?php echo urlencode(pv_csrfToken()); ?>"><?php echo pv_icon('logout', 15); ?> Sign out</a>
                </div>
            </div>
        </div>
    </div>
</aside>

<header class="top">
    <button type="button" class="icon-btn shell-nav-toggle" id="shellNavToggle" aria-label="Open navigation" aria-expanded="false" aria-controls="appShell">
        <?php echo pv_icon('menu', 18); ?>
    </button>
    <a class="top-brand" href="#ringkasan">Atlas 3Sixty</a>

    <?php if ($shellApproved): ?>
        <form class="search" role="search" id="shellSearch">
            <span class="search-icon"><?php echo pv_icon('search', 16); ?></span>
            <label class="sr" for="shellSearchInput">Search tags, scenes, or observations</label>
            <input id="shellSearchInput" type="text" placeholder="Search tags, scenes, or observations" autocomplete="off">
            <kbd>Ctrl K</kbd>
        </form>
    <?php else: ?>
        <div class="search search-muted">Your account is being reviewed by an admin.</div>
    <?php endif; ?>

    <button type="button" id="btnThemeToggle" class="theme-switch" role="switch" aria-checked="false" aria-label="Dark mode" title="Light theme on. Switch to dark theme">
        <span class="theme-switch-ico theme-switch-ico--sun"><?php echo pv_icon('sun', 14); ?></span>
        <span class="theme-switch-ico theme-switch-ico--moon"><?php echo pv_icon('moon', 14); ?></span>
        <span class="theme-switch-knob" aria-hidden="true"></span>
    </button>
</header>

<div id="shellNavBackdrop" class="shell-nav-backdrop" hidden></div>
<?php endif; ?>
