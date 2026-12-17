// ==========================================
// ROUTER HALAMAN
// Menggantikan js/frontend/tab-management.js + shell-nav.js. Bingkai (sidebar,
// bar atas, sesi) tetap dirender PHP; skrip ini hanya mengganti isi #appSheet
// sesuai hash rute dan melengkapi perilaku prototipe (drawer, Ctrl+K, tema,
// hitungan navigasi, pencarian global, penjaga halaman).
// ==========================================
const AtlasShell = (() => {
  const TITLES = {
    ringkasan: 'Dashboard', viewer: '360° Viewer', temuan: 'Observations', tag: 'Equipment tags',
    tautan: 'Scene links', scene: 'Scenes', laporan: 'Reports', prosedur: 'Procedures',
    pengguna: 'Users', log: 'Activity log', pengaturan: 'Settings',
    akun: 'Account settings',
  };
  const pages = {};
  const listeners = {};
  const session = () => (window.AtlasSession ? AtlasSession.current() : null);
  let current = null;
  let rendering = 0;
  let active = null;
  let leaveGuard = null;
  let booted = false;
  let confirmingLeave = false;

  function unmountActive() {
    if (active && active.unmount) {
      try { active.unmount(); } catch (e) { console.error(e); }
    }
    active = null;
  }

  const routeLinks = () => [...document.querySelectorAll('.shell-nav a[data-route]')];

  function availableRoutes() {
    return routeLinks().map((a) => a.dataset.route).filter((r) => TITLES[r]);
  }

  function fallbackRoute() {
    const routes = availableRoutes();
    return routes.includes('ringkasan') ? 'ringkasan' : (routes[0] || null);
  }

  async function fetchNavCounts() {
    const scope = document.getElementById('navScope');
    if (!scope && !document.getElementById('navObsCount')) return;
    const [sc, obs] = await Promise.all([atlasApi('getScenes.php'), atlasApi('observationController.php?summary=1')]);
    if (scope && sc && sc.status === 'success' && Array.isArray(sc.data)) {
      const areas = new Set(sc.data.map((s) => s.area).filter(Boolean));
      scope.textContent = `${sc.data.length} scene di ${areas.size} area`;
    }
    const count = document.getElementById('navObsCount');
    const open = obs && obs.status === 'success' && obs.data ? Number(obs.data.open) || 0 : 0;
    if (count) {
      count.textContent = open ? String(open) : '';
      count.setAttribute('aria-label', `${atlasPlural(open, 'open observation', 'open observations')}`);
    }
  }

  // Satu permintaan hitungan pada satu waktu. Panggilan yang datang saat masih
  // dimuat cukup menandai satu putaran ulang agar angka akhir tetap segar.
  let navCountsRun = null;
  let navCountsDirty = false;
  function renderNavCounts() {
    if (navCountsRun) {
      navCountsDirty = true;
      return navCountsRun;
    }
    navCountsRun = (async () => {
      do {
        navCountsDirty = false;
        await fetchNavCounts();
      } while (navCountsDirty);
    })().finally(() => { navCountsRun = null; });
    return navCountsRun;
  }

  function markNav(route) {
    routeLinks().forEach((link) => {
      if (link.dataset.route === route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function loadingView() {
    return '<div class="view page-loading" role="status" aria-live="polite"><span class="page-loading-wheel" aria-hidden="true"></span><span class="page-loading-text">Loading…</span></div>';
  }

  function errorView(route, message, code) {
    const text = code ? `${message} (Code ${code})` : message;
    return `<div class="view"><div class="title-row"><div><h1>${escapeHtml(TITLES[route] || 'Page')}</h1></div></div>
      <div class="error-box" role="alert"><span class="grow">${escapeHtml(text)}</span><button type="button" class="btn sm" data-retry>Try again</button></div></div>`;
  }

  async function route() {
    let sheet = document.getElementById('appSheet');
    const s = session();
    if (!sheet || !s || s.status !== 'approved') return;

    let r = (location.hash || '').replace(/^#/, '') || 'ringkasan';
    if (!TITLES[r]) r = fallbackRoute();
    if (!r) return;

    // Halaman akun dibuka dari menu titik tiga di sidebar, bukan dari tautan navigasi.
    const link = routeLinks().find((a) => a.dataset.route === r) || (r === 'akun' ? true : null);
    if (!link) {
      // Rute ada tetapi tidak boleh dibuka peran ini: kembali ke rute pertama yang tersedia.
      const fallback = fallbackRoute();
      if (fallback && fallback !== r) {
        history.replaceState(null, '', '#' + fallback);
        r = fallback;
      }
    }

    if (confirmingLeave) {
      history.replaceState(null, '', '#' + current);
      return;
    }
    if (leaveGuard && current) {
      const message = leaveGuard();
      if (message) {
        history.replaceState(null, '', '#' + current);
        confirmingLeave = true;
        let ok;
        try {
          ok = await atlasConfirm({ title: 'Leave this page?', message, confirmText: 'Leave', cancelText: 'Stay on page', danger: true });
        } finally { confirmingLeave = false; }
        if (!ok) return;
        history.replaceState(null, '', '#' + r);
      }
    }

    const token = ++rendering;
    unmountActive();
    leaveGuard = null;
    current = r;
    markNav(r);
    const nextSheet = sheet.cloneNode(false);
    delete nextSheet.dataset.route;
    sheet.replaceWith(nextSheet);
    sheet = nextSheet;
    const context = { isCurrent: () => token === rendering && sheet.isConnected };
    document.title = `${TITLES[r]} · ATLAS 3SIXTY`;
    // Tampilkan loading wheel selama modul halaman dan data dari server dimuat.
    sheet.innerHTML = loadingView();

    const page = pages[r];
    active = page;
    try {
      await atlasEnsurePage(r);
      if (!context.isCurrent()) return;
      if (!pages[r]) throw new Error('Page not available.');
      active = pages[r];
      await active.render(sheet, context);
    } catch (e) {
      if (!context.isCurrent()) return;
      console.error('[atlas] render failed', r, e);
      // Galat dari atlasRequire sudah memuat kodenya; galat lain diberi kode klien.
      const message = e.message || 'The page could not be loaded. Try again.';
      const code = e.atlasCode ? '' : (/^Could not load /.test(message) ? 'E-005' : 'E-004');
      sheet.innerHTML = errorView(r, message, code);
      sheet.querySelector('[data-retry]')?.addEventListener('click', () => api.refresh());
    }
    if (token === rendering) sheet.dataset.route = r;
  }

  const api = {
    ready: false,
    register(name, def) { pages[name] = def; },
    canWrite() { const s = session(); return !!s && s.status === 'approved' && (s.role === 'admin' || s.role === 'contributor'); },
    isAdmin() { const s = session(); return !!s && s.status === 'approved' && s.role === 'admin'; },
    current: () => current,
    on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
    emit(evt, data) { (listeners[evt] || []).forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } }); },
    async dataChanged() { api.emit('data-changed'); await renderNavCounts(); },
    go(name) { if (location.hash === '#' + name) api.refresh(); else location.hash = '#' + name; },
    refresh() { return route(); },
    checkSession: async () => ({ valid: true }),
    logout() { AtlasSession.logout(); },
    setLeaveGuard(fn) { leaveGuard = fn; },
  };

  // ---------- perilaku bingkai ----------
  function syncThemeSwitch() {
    const dark = document.documentElement.dataset.theme === 'dark';
    const btn = document.getElementById('btnThemeToggle');
    if (!btn) return;
    btn.setAttribute('aria-checked', dark ? 'true' : 'false');
    btn.title = dark ? 'Dark theme on — switch to light theme' : 'Light theme on — switch to dark theme';
  }

  function toggleTheme() {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('atlas-theme', root.dataset.theme); } catch (e) { /* tema tidak diingat */ }
    syncThemeSwitch();
  }

  function wireDrawer(app) {
    const toggle = document.getElementById('shellNavToggle');
    const backdrop = document.getElementById('shellNavBackdrop');
    const mobile = window.matchMedia('(max-width: 640px)');
    const setDrawer = (open) => {
      if (!mobile.matches) open = false;
      app.classList.toggle('nav-open', open);
      if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (backdrop) backdrop.hidden = !open;
    };
    if (toggle) toggle.addEventListener('click', () => setDrawer(!app.classList.contains('nav-open')));
    if (backdrop) backdrop.addEventListener('click', () => setDrawer(false));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && app.classList.contains('nav-open')) setDrawer(false);
    });
    app.querySelectorAll('.side a').forEach((link) => link.addEventListener('click', () => setDrawer(false)));
    mobile.addEventListener('change', () => setDrawer(false));
  }

  // Menu titik tiga di kaki sidebar: Pengaturan akun dan Keluar.
  function wireAccountMenu() {
    const btn = document.getElementById('meMenuBtn');
    const menu = document.getElementById('meMenu');
    if (!btn || !menu) return;
    const close = (focusBtn = false) => {
      menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (focusBtn) btn.focus();
    };
    btn.addEventListener('click', () => {
      const open = menu.hidden;
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) menu.querySelector('a')?.focus();
    });
    menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => close()));
    document.addEventListener('click', (event) => {
      if (!menu.hidden && !menu.contains(event.target) && !btn.contains(event.target)) close();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !menu.hidden) close(true);
    });
  }

  function wireSearch() {
    const form = document.getElementById('shellSearch');
    const input = document.getElementById('shellSearchInput');
    if (form && input) {
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const value = input.value.trim();
        if (value) api.emit('search', value);
      });
    }
    if (input) {
      document.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          input.focus();
          input.select();
        }
      });
    }
  }

  function boot() {
    if (booted) return;
    booted = true;
    const app = document.getElementById('appShell');
    const sheet = document.getElementById('appSheet');
    if (!app || !sheet) return; // login atau akun menunggu: biarkan markup PHP
    const s = session();
    if (!s || s.status !== 'approved') return;

    // head.php hanya menyalin tema tersimpan; bila belum ada, pakai preferensi sistem
    // sekali agar sakelar tema menampilkan keadaan yang sama dengan yang terlihat.
    const root = document.documentElement;
    if (root.dataset.theme !== 'dark' && root.dataset.theme !== 'light') {
      root.dataset.theme = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    const themeBtn = document.getElementById('btnThemeToggle');
    if (themeBtn) themeBtn.addEventListener('click', toggleTheme);
    syncThemeSwitch();
    wireDrawer(app);
    wireAccountMenu();
    wireSearch();
    renderNavCounts();
    window.addEventListener('hashchange', route);
    route();
    api.ready = true;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  return api;
})();
window.AtlasShell = AtlasShell;
