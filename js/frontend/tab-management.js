// ==========================================
// TAB MANAGEMENT (AUTH & MAIN APP)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {

    // ---- Tab Login/Register ----
    const tabLogin      = document.getElementById('tabLogin');
    const tabRegister   = document.getElementById('tabRegister');
    const panelLogin    = document.getElementById('panelLogin');
    const panelRegister = document.getElementById('panelRegister');

    function switchTab(target) {
        if (target === 'login') {
            tabLogin.classList.add('tabActive');
            tabRegister.classList.remove('tabActive');
            panelLogin.classList.remove('hidden');
            panelRegister.classList.add('hidden');
        } else if (target === 'register') {
            tabRegister.classList.add('tabActive');
            tabLogin.classList.remove('tabActive');
            panelRegister.classList.remove('hidden');
            panelLogin.classList.add('hidden');
        }
    }

    if (tabLogin) tabLogin.addEventListener('click', () => switchTab('login'));
    if (tabRegister) tabRegister.addEventListener('click', () => switchTab('register'));

    // ---- Tab Utama Aplikasi ----
    // Nav Links / Tag Editor / Observations berbagi satu panel Data Manager;
    // mode aktif ditentukan oleh tab yang diklik (lihat data-manager.js).
    const tabs = [
        document.getElementById('tabViewer'),
        document.getElementById('tabConfig'),
        document.getElementById('tabNavLinks'),
        document.getElementById('tabTagEditor'),
        document.getElementById('tabObservations'),
        document.getElementById('tabReports'),
        document.getElementById('tabProcedures'),
        document.getElementById('tabDashboard'),
        document.getElementById('tabUsers')
    ];

    const panels = [
        document.getElementById('panelViewer'),
        document.getElementById('panelConfig'),
        document.getElementById('panelDataManager'),
        document.getElementById('panelDataManager'),
        document.getElementById('panelDataManager'),
        document.getElementById('panelReports'),
        document.getElementById('panelProcedures'),
        document.getElementById('panelDashboard'),
        document.getElementById('panelUsers')
    ];

    const targetMap = { 'Viewer': 0, 'Config': 1, 'NavLinks': 2, 'TagEditor': 3, 'Observations': 4, 'Reports': 5, 'Procedures': 6, 'Dashboard': 7, 'Users': 8 };

    // Navbar bisa lebih sempit daripada daftar tab (mis. layar 641-1100px).
    // Tab aktif ditarik ke pandangan dan tepi kanan diberi isyarat gradasi
    // selama masih ada tab yang tersembunyi di sebelahnya.
    const navMenu = document.querySelector('.nav-menu');

    function navScrollHint() {
        if (!navMenu) return;
        const overflow = navMenu.scrollWidth - navMenu.clientWidth > 4;
        const atEnd = navMenu.scrollLeft >= navMenu.scrollWidth - navMenu.clientWidth - 4;
        navMenu.classList.toggle('is-scrollable', overflow && !atEnd);
    }

    function navRevealTab(tab) {
        if (!navMenu || !tab) return;
        const tr = tab.getBoundingClientRect();
        if (tr.width === 0) return;
        const mr = navMenu.getBoundingClientRect();
        if (tr.left < mr.left) navMenu.scrollLeft -= (mr.left - tr.left) + 8;
        else if (tr.right > mr.right) navMenu.scrollLeft += (tr.right - mr.right) + 8;
        navScrollHint();
    }

    if (navMenu) {
        navMenu.addEventListener('scroll', navScrollHint);
        window.addEventListener('resize', navScrollHint);
        navScrollHint();
    }

    function switchTab2(targetName) {
        const activeIdx = targetMap[targetName];
        tabs.forEach((tab, index) => {
            if (tab) tab.classList.toggle('tabActive', index === activeIdx);
        });
        const activePanel = panels[activeIdx];
        panels.forEach((panel) => {
            // Dedup: panel yang sama (shared DM panel) hanya disembunyikan jika bukan panel aktif
            if (panel) panel.classList.toggle('hidden', panel !== activePanel);
        });
        navRevealTab(tabs[activeIdx]);
    }

    Object.keys(targetMap).forEach(key => {
        const btn = document.getElementById(`tab${key.replace(/\s+/g, '')}`);
        if (btn) btn.addEventListener('click', () => switchTab2(key));
    });

    // Landing default: Dashboard. Alamat dijaga tetap bersih (index.php tanpa ?/#),
    // karena itu parameter dibaca dulu sebelum dibuang dari address bar.
    const urlTab = (new URLSearchParams(location.search).get('tab') || 'dashboard');
    const landingKey = urlTab.charAt(0).toUpperCase() + urlTab.slice(1);
    if (location.search || location.hash) history.replaceState(null, '', location.pathname);
    if (targetMap[landingKey] !== undefined) {
        const btn = document.getElementById('tab' + landingKey);
        // Ditunda agar listener lazy-load modul lain (dashboard.js) sudah terpasang
        if (btn && !btn.classList.contains('hidden')) setTimeout(() => btn.click(), 0);
    }
});
