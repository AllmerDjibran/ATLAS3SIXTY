// ==========================================
// PENGATURAN AKUN (semua peran, dibuka dari menu titik tiga di sidebar):
// ubah nama pengguna, foto profil, dan kata sandi. Kata sandi sekarang harus
// dikonfirmasi dulu (accountController.php verify_password) sebelum formulir
// dua kolom kata sandi baru ditampilkan; penyimpanan memverifikasi ulang.
// ==========================================
(() => {
  const esc = escapeHtml;
  const ROLE = { admin: 'Admin', contributor: 'Kontributor', visitor: 'Pengunjung' };
  let st = { data: null, stage: 'idle', current: '', avatar: '' };

  const avatarNode = (name, path, extra = '') => (path
    ? `<img class="avatar ${extra}" src="${esc(path)}" alt="">`
    : atlasAvatarHtml(name));

  // Jaga kaki sidebar tetap sinkron tanpa memuat ulang halaman.
  function syncSidebar(name, path) {
    const pic = document.getElementById('meAvatar');
    if (pic) pic.innerHTML = avatarNode(name, path);
    const label = document.querySelector('#meWho .me-name');
    if (label) label.textContent = name;
    const session = AtlasSession.current();
    if (session && name) session.username = name;
  }

  async function render(sheet) {
    const data = atlasRequire(await atlasApi('accountController.php'));
    if (!sheet.isConnected) return;
    st.data = data;
    st.avatar = data.avatar || '';
    paint(sheet);
  }

  function paint(sheet) {
    const d = st.data;
    sheet.innerHTML = `<div class="view account-view">
      <section class="page-head account-head">
        <div class="title-row">
          <div><h1>Pengaturan akun</h1><p class="sub">Kelola nama pengguna, foto profil, dan kata sandi akun Anda.</p></div>
        </div>
      </section>
      <div class="split account-split">
        <section class="page-table account-main" aria-label="Profil akun">
          <div class="panel">
            <div class="panel-head"><h2>Profil</h2></div>
            <div class="panel-body account-profile">
              <div class="account-avatar">
                <span class="account-avatar-pic" id="acctAvatar">${avatarNode(d.username, st.avatar)}</span>
                <div class="account-avatar-acts">
                  <button type="button" class="btn" id="acctPick">Unggah foto</button>
                  ${st.avatar ? '<button type="button" class="btn text danger" id="acctRemove">Hapus foto</button>' : ''}
                  <p class="hint">JPG, PNG, atau WEBP, maksimal 2 MB.</p>
                  <input type="file" id="acctFile" accept="image/png,image/jpeg,image/webp" hidden>
                </div>
              </div>
              <form class="uf" id="acctNameForm" novalidate>
                <div class="field">
                  <label for="acctName">Nama pengguna</label>
                  <input class="input" id="acctName" value="${esc(d.username)}" autocomplete="username">
                  <span class="hint">Maksimal 50 karakter. Nama ini dipakai untuk masuk.</span>
                </div>
                <span class="err" id="acctNameErr" role="alert" hidden></span>
                <div class="sel-actions"><button type="submit" class="btn primary">Simpan nama</button></div>
              </form>
              <p class="small muted">Peran: <b>${esc(ROLE[d.role] || d.role)}</b> · Bergabung sejak ${esc(atlasFmt.date(atlasUtcLocal(d.created_at)))}</p>
            </div>
          </div>
        </section>
        <section class="panel account-side" aria-label="Kata sandi">
          <div class="panel-head"><h2>Kata sandi</h2></div>
          <div class="panel-body" id="pwBox"></div>
        </section>
      </div>
    </div>`;

    bindProfile(sheet);
    renderPw(sheet);
  }

  function renderPw(sheet) {
    const box = sheet.querySelector('#pwBox');
    if (!box) return;
    if (st.stage === 'verify') {
      box.innerHTML = `<p class="small muted" style="margin-bottom:12px">Masukkan kata sandi sekarang untuk melanjutkan.</p>
        <form class="uf" id="pwForm" novalidate>
          <div class="field"><label for="pwCurrent">Kata sandi sekarang</label>
            <div class="pwd"><input class="input" id="pwCurrent" type="password" autocomplete="current-password">
              <button type="button" class="btn sm text" tabindex="-1" aria-label="Tampilkan kata sandi" onclick="atlasTogglePwd(this)">Tampilkan</button></div></div>
          <span class="err" id="pwErr" role="alert" hidden></span>
          <div class="sel-actions"><button type="submit" class="btn primary">Konfirmasi</button><button type="button" class="btn" id="pwCancel">Batal</button></div>
        </form>`;
    } else if (st.stage === 'new') {
      box.innerHTML = `<p class="small muted" style="margin-bottom:12px">Kata sandi sekarang cocok. Isi kata sandi baru dua kali.</p>
        <form class="uf" id="pwForm" novalidate>
          <div class="field"><label for="pwNew">Kata sandi baru</label>
            <div class="pwd"><input class="input" id="pwNew" type="password" autocomplete="new-password" aria-describedby="pwNew-h">
              <button type="button" class="btn sm text" tabindex="-1" aria-label="Tampilkan kata sandi" onclick="atlasTogglePwd(this)">Tampilkan</button></div>
            <span class="hint" id="pwNew-h">Minimal 8 karakter, minimal 4 karakter berbeda, dan tidak sama dengan nama pengguna.</span></div>
          <div class="field"><label for="pwConfirm">Ulangi kata sandi baru</label>
            <div class="pwd"><input class="input" id="pwConfirm" type="password" autocomplete="new-password">
              <button type="button" class="btn sm text" tabindex="-1" aria-label="Tampilkan kata sandi" onclick="atlasTogglePwd(this)">Tampilkan</button></div></div>
          <span class="err" id="pwErr" role="alert" hidden></span>
          <div class="sel-actions"><button type="submit" class="btn primary">Simpan kata sandi</button><button type="button" class="btn" id="pwCancel">Batal</button></div>
        </form>`;
    } else {
      box.innerHTML = `<p class="small muted" style="margin-bottom:12px">Ganti kata sandi secara berkala. Sesi di perangkat ini tetap aktif setelah kata sandi diubah.</p>
        <div class="sel-actions"><button type="button" class="btn primary" id="pwStart">Ubah kata sandi</button></div>`;
      box.querySelector('#pwStart').addEventListener('click', () => {
        st.stage = 'verify';
        st.current = '';
        renderPw(sheet);
        sheet.querySelector('#pwCurrent')?.focus();
      });
      return;
    }

    const form = box.querySelector('#pwForm');
    const err = box.querySelector('#pwErr');
    form.addEventListener('input', () => { err.hidden = true; });
    box.querySelector('#pwCancel').addEventListener('click', () => {
      st.stage = 'idle';
      st.current = '';
      renderPw(sheet);
    });

    if (st.stage === 'verify') {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const value = form.querySelector('#pwCurrent').value;
        if (value === '') { err.textContent = 'Kata sandi sekarang wajib diisi.'; err.hidden = false; return; }
        const res = await atlasApi('accountController.php', { method: 'POST', form: { action: 'verify_password', current_password: value } });
        if (res.status !== 'success') { err.textContent = atlasErrText(res); err.hidden = false; return; }
        st.current = value;
        st.stage = 'new';
        renderPw(sheet);
        sheet.querySelector('#pwNew')?.focus();
      });
    } else {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const newPass = form.querySelector('#pwNew').value;
        const confirm = form.querySelector('#pwConfirm').value;
        if (newPass !== confirm) { err.textContent = 'Kata sandi baru dan konfirmasi tidak sama.'; err.hidden = false; return; }
        const res = await atlasApi('accountController.php', { method: 'POST', form: {
          action: 'change_password', current_password: st.current, new_password: newPass, confirm_password: confirm,
        } });
        if (!atlasToast.respond(res)) {
          err.textContent = atlasErrText(res);
          err.hidden = false;
          return;
        }
        st.stage = 'idle';
        st.current = '';
        renderPw(sheet);
      });
    }
    box.querySelector('input')?.focus();
  }

  function bindProfile(sheet) {
    const form = sheet.querySelector('#acctNameForm');
    const err = sheet.querySelector('#acctNameErr');
    const input = sheet.querySelector('#acctName');
    form.addEventListener('input', () => { err.hidden = true; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (name === '') { err.textContent = 'Username wajib diisi.'; err.hidden = false; return; }
      const res = await atlasApi('accountController.php', { method: 'POST', form: { action: 'update_username', username: name } });
      if (!atlasToast.respond(res)) { err.textContent = atlasErrText(res); err.hidden = false; return; }
      st.data.username = res.username || name;
      input.value = st.data.username;
      syncSidebar(st.data.username, st.avatar);
      AtlasShell.dataChanged();
    });

    const file = sheet.querySelector('#acctFile');
    sheet.querySelector('#acctPick').addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const picked = file.files && file.files[0];
      if (!picked) return;
      const res = await atlasApi('accountController.php', { method: 'POST', form: { action: 'upload_avatar' }, files: { avatar: picked } });
      file.value = '';
      if (!atlasToast.respond(res)) return;
      st.avatar = res.path || '';
      sheet.querySelector('#acctAvatar').innerHTML = avatarNode(st.data.username, st.avatar);
      syncSidebar(st.data.username, st.avatar);
      AtlasShell.refresh();
    });

    sheet.querySelector('#acctRemove')?.addEventListener('click', async () => {
      if (!(await atlasConfirm({ title: 'Hapus foto profil?', message: 'Foto profil diganti kembali menjadi inisial nama akun.', confirmText: 'Hapus foto', danger: true }))) return;
      const res = await atlasApi('accountController.php', { method: 'POST', form: { action: 'remove_avatar' } });
      if (!atlasToast.respond(res)) return;
      st.avatar = '';
      sheet.querySelector('#acctAvatar').innerHTML = avatarNode(st.data.username, '');
      syncSidebar(st.data.username, '');
      AtlasShell.refresh();
    });
  }

  // Kata sandi sekarang hanya hidup di memori panel; lupakan saat panel ditutup/dimuat ulang.
  AtlasShell.register('akun', { render, unmount() { st = { data: null, stage: 'idle', current: '', avatar: '' }; } });
})();
