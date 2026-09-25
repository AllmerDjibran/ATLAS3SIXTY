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
    const tabs = [
        document.getElementById('tabViewer'),
        document.getElementById('tabConfig'),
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
        document.getElementById('panelTagEditor'),
        document.getElementById('panelObservations'),
        document.getElementById('panelReports'),
        document.getElementById('panelProcedures'),
        document.getElementById('panelDashboard'),
        document.getElementById('panelUsers')
    ];

    const targetMap = { 'Viewer': 0, 'Config': 1, 'Tag Editor': 2, 'Observations': 3, 'Reports': 4, 'Procedures': 5, 'Dashboard': 6, 'Users': 7 };

    function switchTab2(targetName) {
        const activeIdx = targetMap[targetName];
        tabs.forEach((tab, index) => {
            if (tab) tab.classList.toggle('tabActive', index === activeIdx);
        });
        panels.forEach((panel, index) => {
            if (panel) panel.classList.toggle('hidden', index !== activeIdx);
        });
    }

    Object.keys(targetMap).forEach(key => {
        const btn = document.getElementById(`tab${key.replace(/\s+/g, '')}`);
        if (btn) btn.addEventListener('click', () => switchTab2(key));
    });
});
