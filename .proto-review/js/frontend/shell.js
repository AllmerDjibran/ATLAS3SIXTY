// ==========================================
// BINGKAI APLIKASI: sidebar, bar atas, router hash, gating peran, sesi idle.
// Setara index.php + partials/navbar.php + tab-management.js + session-idle.js.
// Halaman mendaftar lewat AtlasShell.register(route, { render(sheet) }). Hak akses ada di NAV di bawah,
// mengikuti CLAUDE.md: Scene/Tautan/Tag untuk admin & contributor; Pengguna/Pengaturan untuk admin.
// ==========================================
const AtlasShell = (() => {
  const ALL = ['admin', 'contributor', 'visitor'];
  const EDIT = ['admin', 'contributor'];
  const NAV = [
    [null, [['ringkasan', 'Ringkasan', ALL], ['viewer', 'Viewer 360°', ALL]]],
    ['Data lapangan', [['temuan', 'Temuan', ALL], ['tag', 'Tag peralatan', EDIT], ['tautan', 'Tautan scene', EDIT], ['scene', 'Scene', EDIT]]],
    ['Pelaporan', [['laporan', 'Laporan', ALL], ['prosedur', 'Prosedur', ALL]]],
    ['Admin', [['pengguna', 'Pengguna', ['admin']], ['pengaturan', 'Pengaturan', ['admin']]]],
  ];
  const ROUTE_ROLES = Object.fromEntries(NAV.flatMap(([, items]) => items.map(([id, , roles]) => [id, roles])));
  const TITLES = Object.fromEntries(NAV.flatMap(([, items]) => items.map(([id, label]) => [id, label])));
  const AUTH_ROUTES = ['masuk', 'menunggu'];
  const pages = {};
  const listeners = {};
  let current = null, rendering = 0, lastActivityPost = 0, active = null, leaveGuard = null;
  // Halaman yang punya sumber daya hidup (Pannellum, interval) membersihkannya lewat unmount().
  function unmountActive() { if (active && active.unmount) { try { active.unmount(); } catch (e) { console.error(e); } } active = null; }

  const session = () => AtlasSession.current();
  const role = () => (session() || {}).role;
  const api = {
    ready: false,
    register(route, def) { pages[route] = def; },
    canWrite() { const s = session(); return fsCanWrite(s); },
    isAdmin() { return fsIsAdmin(session()); },
    current: () => current,
    on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
    emit(evt, data) { (listeners[evt] || []).forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } }); },
    // Dipanggil setelah setiap aksi tulis yang sukses: nav (hitungan), halaman aktif, dan layar lain memuat ulang.
    async dataChanged() { api.emit('data-changed'); await renderNavCounts(); },
    go(route) { if (location.hash !== '#' + route) location.hash = '#' + route; else api.refresh(); },
    refresh() { return route(); },
    checkSession,
    logout,
    // Halaman dengan pekerjaan yang belum tersimpan (simulasi berjalan) memasang penjaga: fn() -> pesan atau null.
    setLeaveGuard(fn) { leaveGuard = fn; },
  };

  function shellHtml() {
    const r = role();
    const nav = NAV.map(([group, items]) => {
      const visible = items.filter(([, , roles]) => roles.includes(r));
      if (!visible.length) return '';
      return `${group ? `<div class="nav-group">${escapeHtml(group)}</div>` : ''}${visible.map(([id, label]) => `<a href="#${id}" data-route="${id}">${atlasIcon(id)}<span>${escapeHtml(label)}</span>${id === 'temuan' ? '<span class="count" id="navObsCount"></span>' : ''}</a>`).join('')}`;
    }).join('');
    const s = session();
    const ROLE = { admin: 'Admin', contributor: 'Kontributor', visitor: 'Pengunjung' };
    return `<div class="app">
      <aside class="side" aria-label="Navigasi utama">
        <a class="brand" href="#ringkasan"><b>ATLAS 3SIXTY</b></a>
        <div class="scope" id="navScope">&nbsp;</div>
        <nav class="nav">${nav}</nav>
        <div class="side-foot">
          <div class="me">${atlasAvatarHtml(s.username)}
            <div class="who">${escapeHtml(s.username)}<span>${ROLE[s.role]}</span></div>
            <button type="button" class="link me-out" id="logoutBtn">Keluar</button></div>
        </div>
      </aside>
      <header class="top">
        <form class="search" role="search" id="globalSearch">
          ${atlasIcon('cari')}<label class="sr" for="q">Cari tag, scene, atau temuan</label>
          <input id="q" placeholder="Cari tag, scene, atau temuan" autocomplete="off"><kbd>Ctrl K</kbd>
        </form>
        <span class="sample-flag" title="Semua perubahan disimpan di browser laptop ini">Prototipe, data tersimpan di browser ini</span>
        ${api.isAdmin() ? `<button type="button" class="btn sm text" id="resetBtn" data-requires="admin">${atlasIcon('ulang')}Kembalikan ke data contoh</button>` : ''}
        <button class="icon-btn" id="themeBtn" type="button" aria-label="Ganti tema terang atau gelap" title="Ganti tema">${atlasIcon('tema')}</button>
      </header>
      <main class="sheet" id="sheet" tabindex="-1"></main>
      <div class="idle-warn" id="idleWarn" hidden role="alert"><span id="idleText"></span><button type="button" class="btn sm primary" id="idleStay">Tetap masuk</button></div>
    </div>`;
  }

  async function renderNavCounts() {
    if (!document.getElementById('navScope')) return;
    const [sc, obs] = await Promise.all([atlasApi('getScenes.php'), atlasApi('observationController.php')]);
    if (sc.status === 'success') {
      const areas = new Set(sc.data.map((s) => s.area).filter(Boolean));
      document.getElementById('navScope').textContent = `${sc.data.length} scene di ${areas.size} area`;
    }
    const cnt = document.getElementById('navObsCount');
    if (cnt && obs.status === 'success') {
      const n = obs.data.filter((o) => o.status !== 'Closed').length;
      cnt.textContent = n ? String(n) : '';
      cnt.setAttribute('aria-label', `${n} temuan belum selesai`);
    }
  }

  function wireShell() {
    document.getElementById('logoutBtn').addEventListener('click', () => logout(null));
    document.getElementById('themeBtn').addEventListener('click', toggleTheme);
    document.getElementById('idleStay').addEventListener('click', async () => { await postActivity(true); document.getElementById('idleWarn').hidden = true; });
    const reset = document.getElementById('resetBtn');
    if (reset) reset.addEventListener('click', resetData);
    document.getElementById('globalSearch').addEventListener('submit', (e) => { e.preventDefault(); api.emit('search', document.getElementById('q').value.trim()); });
  }

  async function resetData() {
    const ok = await atlasConfirm({ title: 'Kembalikan ke data contoh?', message: 'Semua scene, tag, temuan, foto, dan perubahan yang dibuat di prototipe ini dihapus, lalu data contoh dimuat ulang. Anda akan keluar.', confirmText: 'Kembalikan data contoh', danger: true });
    if (!ok) return;
    await AtlasStore.reset(ATLAS_SEED);
    AtlasSession.logout();
    await navigate('masuk');
    atlasToast.success('Data contoh berhasil dipulihkan.');
  }

  function toggleTheme() {
    const root = document.documentElement;
    const dark = root.dataset.theme === 'dark' || (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('atlas-theme', root.dataset.theme); } catch (e) { /* tanpa localStorage tema tidak diingat */ }
  }

  async function logout(reason) {
    leaveGuard = null;
    await atlasApi('auth.php', { method: 'POST', form: { action_type: 'logout' } });
    AtlasSession.logout();
    try { if (reason) sessionStorage.setItem('atlas-logout-reason', reason); } catch (e) { window.__atlasLogoutReason = reason; }
    await navigate('masuk');
  }

  // Setara session-idle.js: cek sisa waktu, peringatan 60 detik sebelum habis, keluar bila habis.
  async function checkSession() {
    if (!AtlasSession.lastActivity()) return;
    const r = await atlasApi('auth.php?action=session_check');
    const warn = document.getElementById('idleWarn');
    if (!r.valid) {
      if (warn) warn.hidden = true;
      const reason = r.reason === 'idle' ? `Anda keluar otomatis setelah ${r.idleMinutes} menit tanpa aktivitas.` : null;
      AtlasSession.logout();
      try { if (reason) sessionStorage.setItem('atlas-logout-reason', reason); } catch (e) { window.__atlasLogoutReason = reason; }
      await navigate('masuk');
      return;
    }
    if (warn) {
      warn.hidden = r.remainingSeconds > 60;
      if (!warn.hidden) document.getElementById('idleText').textContent = `Anda akan keluar dalam ${r.remainingSeconds} detik karena tidak ada aktivitas.`;
    }
  }
  async function postActivity(force) {
    if (!AtlasSession.current()) return;
    const now = Date.now();
    if (!force && now - lastActivityPost < 30000) return;
    lastActivityPost = now;
    await atlasApi('auth.php', { method: 'POST', form: { action_type: 'session_activity' } });
  }

  // Pindah rute dan render tepat sekali (hashchange yang menyusul tidak merender ulang).
  async function navigate(r) {
    if (location.hash === '#' + r) return route();
    location.hash = '#' + r;
  }

  async function route() {
    let r = (location.hash || '').slice(1) || 'ringkasan';
    if (leaveGuard && current && r !== current && AtlasSession.current()) {
      const msg = leaveGuard();
      if (msg) {
        history.replaceState(null, '', '#' + current); // kembalikan alamat tanpa memicu hashchange
        const ok = await atlasConfirm({ title: 'Tinggalkan halaman ini?', message: msg, confirmText: 'Tinggalkan', cancelText: 'Tetap di sini', danger: true });
        if (!ok) return;
        leaveGuard = null;
        location.hash = '#' + r;
        return;
      }
    }
    const token = ++rendering;
    const s = session();
    if (!s) {
      if (r !== 'masuk') { location.replace('#masuk'); r = 'masuk'; }
    } else if (s.status !== 'approved') {
      if (r !== 'menunggu') { location.replace('#menunggu'); r = 'menunggu'; }
    } else if (AUTH_ROUTES.includes(r) || !ROUTE_ROLES[r] || !ROUTE_ROLES[r].includes(s.role)) {
      r = 'ringkasan'; location.replace('#ringkasan');
    }
    current = r;
    unmountActive();
    const root = document.getElementById('root');
    if (AUTH_ROUTES.includes(r)) {
      root.innerHTML = '<div id="authRoot"></div>';
      const page = pages[r];
      active = page || null;
      if (page) await page.render(document.getElementById('authRoot'));
      document.title = `${r === 'masuk' ? 'Masuk' : 'Akun menunggu'} · ATLAS 3SIXTY`;
      return;
    }
    if (!document.getElementById('sheet') || root.dataset.user !== String(s.id) || root.dataset.role !== s.role) {
      root.innerHTML = shellHtml();
      root.dataset.user = String(s.id); root.dataset.role = s.role;
      wireShell();
    }
    document.querySelectorAll('.nav a').forEach((a) => a.toggleAttribute('aria-current', false));
    const navItem = document.querySelector(`.nav a[data-route="${r}"]`);
    if (navItem) navItem.setAttribute('aria-current', 'page');
    const sheet = document.getElementById('sheet');
    sheet.dataset.route = '';
    sheet.innerHTML = '';
    sheet.scrollTop = 0;
    document.title = `${TITLES[r]} · ATLAS 3SIXTY`;
    renderNavCounts();
    const page = pages[r];
    active = page || null;
    if (page) await page.render(sheet);
    else sheet.innerHTML = `<div class="view"><div class="title-row"><div><h1>${escapeHtml(TITLES[r])}</h1><p class="sub">Layar ini dibuat pada tahap berikutnya.</p></div></div></div>`;
    if (token === rendering) sheet.dataset.route = r;
  }

  async function boot() {
    await AtlasStore.open({ backend: 'idb', seed: ATLAS_SEED });
    if (!AtlasStore.persistent) atlasToast.warning('Browser ini tidak mengizinkan penyimpanan. Data tidak akan tersimpan setelah halaman dimuat ulang.');
    // Hanya prototipe: ?demo-login=admin membuka langsung sebagai admin contoh (untuk pemeriksa tampilan). Dibuang saat porting.
    const demo = new URLSearchParams(location.search).get('demo-login');
    if (demo === 'admin' && !AtlasSession.current()) AtlasSession.login('admin');
    window.addEventListener('hashchange', route);
    ['pointerdown', 'keydown', 'wheel'].forEach((evt) => document.addEventListener(evt, () => postActivity(false), { passive: true }));
    document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { const q = document.getElementById('q'); if (q) { e.preventDefault(); q.focus(); } } });
    setInterval(checkSession, 15000);
    await route();
    api.ready = true;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  return api;
})();
window.AtlasShell = AtlasShell;
