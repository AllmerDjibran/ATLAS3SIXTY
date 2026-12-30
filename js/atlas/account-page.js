// ==========================================
// PENGATURAN AKUN (semua peran, dibuka dari menu titik tiga di sidebar):
// ubah nama pengguna, foto profil, dan kata sandi. Kata sandi sekarang harus
// dikonfirmasi dulu (accountController.php verify_password) sebelum formulir
// dua kolom kata sandi baru ditampilkan; penyimpanan memverifikasi ulang.
// ==========================================
(() => {
  const esc = escapeHtml;
  const ROLE = { admin: 'Admin', contributor: 'Contributor', visitor: 'Visitor' };
  let st = { data: null, stage: 'idle', current: '', avatar: '' };

  const avatarNode = (name, path, extra = '') => (path
    ? `<img class="avatar ${extra}" src="${esc(atlasMediaUrl(path))}" alt="">`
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
          <div><h1>Account settings</h1><p class="sub">Manage your username, profile photo, and password.</p></div>
        </div>
      </section>
      <div class="split account-split">
        <section class="page-table account-main" aria-label="Account profile">
          <div class="panel">
            <div class="panel-head bar-head"><h2>Profile</h2></div>
            <div class="panel-body account-profile">
              <div class="account-avatar">
                <span class="account-avatar-pic" id="acctAvatar">${avatarNode(d.username, st.avatar)}</span>
                <div class="account-avatar-acts">
                  <button type="button" class="btn" id="acctPick">Upload photo</button>
                  ${st.avatar ? '<button type="button" class="btn text danger" id="acctRemove">Remove photo</button>' : ''}
                  <p class="hint">JPG, PNG, or WEBP, up to 2 MB.</p>
                  <input type="file" id="acctFile" accept="image/png,image/jpeg,image/webp" hidden>
                </div>
              </div>
              <form class="uf" id="acctNameForm" novalidate>
                <div class="field">
                  <label for="acctName">Username</label>
                  <input class="input" id="acctName" value="${esc(d.username)}" autocomplete="username">
                  <span class="hint">Up to 50 characters. You use this name to sign in.</span>
                </div>
                <span class="err" id="acctNameErr" role="alert" hidden></span>
                <div class="sel-actions"><button type="submit" class="btn primary">Save username</button></div>
              </form>
              <p class="small muted">Role: <b>${esc(ROLE[d.role] || d.role)}</b>. Member since ${esc(atlasFmt.date(atlasUtcLocal(d.created_at)))}.</p>
            </div>
          </div>
        </section>
        <section class="panel account-side" aria-label="Password">
          <div class="panel-head bar-head"><h2>Password</h2></div>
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
      box.innerHTML = `<p class="small muted" style="margin-bottom:12px">Enter your current password to continue.</p>
        <form class="uf" id="pwForm" novalidate>
          <div class="field"><label for="pwCurrent">Current password</label>
            <div class="pwd"><input class="input" id="pwCurrent" type="password" autocomplete="current-password">
              <button type="button" class="btn sm text" tabindex="-1" aria-label="Show password" data-toggle-pwd>${atlasIcon('eye', 18)}</button></div></div>
          <span class="err" id="pwErr" role="alert" hidden></span>
          <div class="sel-actions"><button type="submit" class="btn primary">Confirm</button><button type="button" class="btn" id="pwCancel">Cancel</button></div>
        </form>`;
    } else if (st.stage === 'new') {
      box.innerHTML = `<p class="small muted" style="margin-bottom:12px">Current password confirmed. Enter the new password twice.</p>
        <form class="uf" id="pwForm" novalidate>
          <div class="field"><label for="pwNew">New password</label>
            <div class="pwd"><input class="input" id="pwNew" type="password" autocomplete="new-password" aria-describedby="pwNew-h">
              <button type="button" class="btn sm text" tabindex="-1" aria-label="Show password" data-toggle-pwd>${atlasIcon('eye', 18)}</button></div>
            <span class="hint" id="pwNew-h">At least 8 characters, at least 4 different characters, and not the same as the username.</span></div>
          <div class="field"><label for="pwConfirm">Repeat new password</label>
            <div class="pwd"><input class="input" id="pwConfirm" type="password" autocomplete="new-password">
              <button type="button" class="btn sm text" tabindex="-1" aria-label="Show password" data-toggle-pwd>${atlasIcon('eye', 18)}</button></div></div>
          <span class="err" id="pwErr" role="alert" hidden></span>
          <div class="sel-actions"><button type="submit" class="btn primary">Save password</button><button type="button" class="btn" id="pwCancel">Cancel</button></div>
        </form>`;
    } else {
      box.innerHTML = `<p class="small muted" style="margin-bottom:12px">Change your password regularly. The session on this device stays active after the password changes.</p>
        <div class="sel-actions"><button type="button" class="btn primary" id="pwStart">Change password</button></div>`;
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
        if (value === '') { err.textContent = 'Current password is required.'; err.hidden = false; return; }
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
        if (newPass !== confirm) { err.textContent = 'New password and confirmation do not match.'; err.hidden = false; return; }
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
      if (name === '') { err.textContent = 'Username is required.'; err.hidden = false; return; }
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
      if (!(await atlasConfirm({ title: 'Remove profile photo?', message: 'The profile photo is replaced by the account initials again.', confirmText: 'Remove photo', danger: true }))) return;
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
