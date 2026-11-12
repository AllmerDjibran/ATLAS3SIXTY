// ==========================================
// LAYAR MASUK, MINTA AKSES, dan AKUN MENUNGGU (setara partials/loginAndRegisterPage.php
// dan partials/pendingOrRejectedAccountPage.php). Daftar akun contoh hanya ada di prototipe.
// ==========================================
(() => {
  const DEMO = [
    ['admin', 'Admin', 'Semua fitur, akun, dan pengaturan'],
    ['insp.statik01', 'Kontributor', 'Mengubah scene, tag, tautan, temuan'],
    ['opr.cdu03', 'Pengunjung', 'Melihat dan menjalankan simulasi'],
    ['magang.tk01', 'Menunggu persetujuan', 'Belum bisa membuka fitur'],
  ];
  const seedPassword = (u) => (ATLAS_SEED.users.find((x) => x.username === u) || {}).password || '';
  let tab = 'masuk';

  function frame(right) {
    return `<div class="auth">
      <div class="auth-photo">
        <img src="assets/photos/refinery-tanks-2.jpg" alt="Jalur pipa di atas penyangga menuju tangki timbun">
        <div class="auth-hz" id="authHz" aria-hidden="true"></div>
        <div class="scrim"></div>
        <div class="cap"><p>Lihat peralatan kilang dari tempat Anda berdiri: tag, nilai PI, dan temuan lapangan dalam satu panorama.</p>
          <p class="credit2">Foto contoh: "Refinery Tanks 2" oleh Carl Young, <a href="https://creativecommons.org/licenses/by-sa/4.0" target="_blank" rel="noopener">CC BY-SA 4.0</a>, via Wikimedia Commons</p></div>
      </div>
      <div class="auth-form">${right}</div>
    </div>`;
  }
  function drawHorizon() {
    const el = document.getElementById('authHz');
    if (el && window.atlasHorizon) atlasHorizon(el, { marks: [{ kind: 'tag', yaw: 20, label: 'T-22' }, { kind: 'tag', yaw: 34, label: 'LI-2201' }, { kind: 'tag', yaw: -70, label: 'P-301' }, { kind: 'obs', yaw: 56, label: 'Temuan' }, { kind: 'link', yaw: -120, label: 'Tautan' }], fov: { yaw: 20, width: 90 }, northOffset: 180, dark: true, big: true });
  }

  function takeReason() {
    let r = null;
    try { r = sessionStorage.getItem('atlas-logout-reason'); sessionStorage.removeItem('atlas-logout-reason'); } catch (e) { r = window.__atlasLogoutReason; window.__atlasLogoutReason = null; }
    return r;
  }

  AtlasShell.register('masuk', {
    async render(root) {
      const reason = takeReason();
      root.innerHTML = frame(`
        <h1 class="brand auth-title">ATLAS 3SIXTY</h1>
        <div class="tabs" role="tablist" style="margin-bottom:0">
          <button type="button" role="tab" aria-selected="${tab === 'masuk'}" data-tab="masuk">Masuk</button>
          <button type="button" role="tab" aria-selected="${tab === 'minta'}" data-tab="minta">Minta akses</button>
        </div>
        ${tab === 'masuk' ? `
        ${reason ? `<div class="notice" style="margin-top:24px">${escapeHtml(reason)} Masuk lagi untuk melanjutkan.</div>` : ''}
        <form id="loginF" novalidate>
          <div class="field"><label for="u">Nama pengguna</label><input class="input" id="u" autocomplete="username"></div>
          <div class="field"><label for="p">Kata sandi</label><div class="pwd"><input class="input" id="p" type="password" autocomplete="current-password"><button type="button" class="btn sm text" id="showPwd" aria-pressed="false">Tampilkan</button></div>
            <span class="err" id="loginErr" role="alert" hidden></span></div>
          <button class="btn primary" type="submit">Masuk</button>
        </form>
        <p class="small muted" style="margin-top:16px">Lima kali salah kata sandi mengunci akun selama 15 menit.</p>
        <section class="demo-accounts" aria-labelledby="demoTitle">
          <h2 id="demoTitle">Akun contoh untuk presentasi</h2>
          ${DEMO.map(([u, role, what]) => `<button type="button" class="demo-acc" data-demo-user="${escapeHtml(u)}"><span><b>${escapeHtml(u)}</b> <span class="muted">· ${escapeHtml(role)}</span></span><span class="small muted">${escapeHtml(what)}</span><span class="mono small">${escapeHtml(seedPassword(u))}</span></button>`).join('')}
        </section>` : `
        <form id="reqF" novalidate>
          <p class="muted">Admin akan meninjau permintaan Anda. Sampai disetujui, akun belum bisa membuka fitur apa pun.</p>
          <div class="field"><label for="ru">Nama pengguna</label><input class="input" id="ru" autocomplete="username"></div>
          <div class="field"><label for="rp">Kata sandi</label><input class="input" id="rp" type="password" autocomplete="new-password" aria-describedby="rp-h"><span class="hint" id="rp-h">Minimal 10 karakter, tidak sama dengan nama pengguna.</span></div>
          <div class="field"><label for="rp2">Ulangi kata sandi</label><input class="input" id="rp2" type="password" autocomplete="new-password"></div>
          <span class="err" id="reqErr" role="alert" hidden></span>
          <button class="btn primary" type="submit">Kirim permintaan</button>
        </form>`}`);
      drawHorizon();
      root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; AtlasShell.refresh(); }));
      const showBtn = root.querySelector('#showPwd');
      if (showBtn) showBtn.addEventListener('click', () => {
        const p = root.querySelector('#p'); const on = p.type === 'password';
        p.type = on ? 'text' : 'password'; showBtn.setAttribute('aria-pressed', String(on)); showBtn.textContent = on ? 'Sembunyikan' : 'Tampilkan';
      });
      root.querySelectorAll('[data-demo-user]').forEach((b) => b.addEventListener('click', () => {
        root.querySelector('#u').value = b.dataset.demoUser;
        root.querySelector('#p').value = seedPassword(b.dataset.demoUser);
        root.querySelector('#loginF button[type=submit]').focus();
      }));
      const loginF = root.querySelector('#loginF');
      if (loginF) loginF.addEventListener('submit', async (e) => {
        e.preventDefault();
        const err = root.querySelector('#loginErr');
        const r = await atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: root.querySelector('#u').value, inputPass: root.querySelector('#p').value } });
        if (r.status !== 'success') { err.textContent = r.message; err.hidden = false; return; }
        location.hash = r.user.status === 'approved' ? '#ringkasan' : '#menunggu';
      });
      const reqF = root.querySelector('#reqF');
      if (reqF) reqF.addEventListener('submit', async (e) => {
        e.preventDefault();
        const err = root.querySelector('#reqErr');
        const user = root.querySelector('#ru').value, pass = root.querySelector('#rp').value;
        const r = await atlasApi('auth.php', { method: 'POST', form: { action_type: 'register', regUser: user, regPass: pass, regPass2: root.querySelector('#rp2').value } });
        if (r.status !== 'success') { err.textContent = r.message; err.hidden = false; return; }
        // Prototipe: langsung masuk sebagai akun baru supaya layar "menunggu" bisa diperlihatkan.
        await atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: user, inputPass: pass } });
        tab = 'masuk';
        atlasToast.success(r.message);
        location.hash = '#menunggu';
      });
    },
  });

  AtlasShell.register('menunggu', {
    async render(root) {
      const s = AtlasSession.current();
      const rejected = s && s.status === 'rejected';
      root.innerHTML = frame(`
        <p class="brand auth-title">ATLAS 3SIXTY</p>
        <div class="wait-card">
          <h1>${rejected ? 'Permintaan akses ditolak' : 'Permintaan akses sedang ditinjau'}</h1>
          <p class="muted" style="margin-top:6px">${rejected ? 'Hubungi admin bila Anda merasa ini keliru.' : 'Admin akan menyetujui atau menolak permintaan ini. Halaman ini berubah sendiri setelah ada keputusan.'}</p>
          <dl class="kv well" style="margin-top:24px;padding:16px">
            <dt>Akun</dt><dd>${escapeHtml(s ? s.username : '')}</dd>
            <dt>Status</dt><dd><span class="status ${rejected ? '' : 's-terbuka'}">${rejected ? 'Ditolak' : 'Menunggu persetujuan'}</span></dd>
          </dl>
          <div style="display:flex;gap:8px;margin-top:24px"><button type="button" class="btn" id="waitOut">Keluar</button></div>
        </div>`);
      drawHorizon();
      root.querySelector('#waitOut').addEventListener('click', () => AtlasShell.logout(null));
    },
  });
  // Saat admin menyetujui, halaman menunggu berganti sendiri.
  setInterval(() => { const s = AtlasSession.current(); if (AtlasShell.current() === 'menunggu' && s && s.status === 'approved') location.hash = '#ringkasan'; }, 3000);
})();
