// ==========================================
// PENGGUNA (setara halaman Users aplikasi, khusus admin): pertanyaan layar = "Siapa yang menunggu akses, dan
// siapa yang sekarang bisa masuk?". Semua aksi lewat userManagement.php; daftar dari getAccounts.php?format=json.
// Kata sandi hasil reset ditampilkan sekali di dalam halaman, lalu dilupakan saat ditutup atau saat pindah layar.
// ==========================================
(() => {
  const ROLE = { admin: 'Admin', contributor: 'Contributor', visitor: 'Visitor' };
  const PAGE = 10;   // $limit di getAccounts.php aplikasi
  const st = { adding: false, pw: null, q: '', page: 1, status: '', req: [] };
  const esc = escapeHtml;
  const update = (u, patch) => atlasApi('userManagement.php', { method: 'POST', form: { action: 'update_user', id: String(u.id), username: u.username, status: u.status, role: u.role, ...patch } });

  // Kata sandi sementara yang memenuhi aturan (10+ karakter, beragam); tanpa huruf yang mudah tertukar.
  function tempPassword() {
    const set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const n = new Uint32Array(12); crypto.getRandomValues(n);
    const body = [...n].map((x) => set[x % set.length]).join('');
    return body.slice(0, 6) + '-' + body.slice(6);
  }

  async function render(sheet) {
    const [r, q] = await Promise.all([atlasApi('getAccounts.php?format=json'), atlasApi('passwordResetController.php')]);
    if (!sheet.isConnected) return;
    st.req = atlasRequire(q);
    paint(sheet, atlasRequire(r));
  }

  function paint(sheet, all, partial = false) {
    const needle = st.q.trim().toLowerCase();
    const users = needle ? all.filter((u) => u.username.toLowerCase().includes(needle)) : all;
    const me = AtlasSession.current();
    const by = (s) => users.filter((u) => u.status === s);
    const pend = by('pending').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))), actAll = by('approved'), rej = by('rejected');
    const pages = Math.max(1, Math.ceil(actAll.length / PAGE));
    st.page = Math.min(Math.max(1, st.page), pages);
    const act = actAll.slice((st.page - 1) * PAGE, st.page * PAGE);
    const avatar = (u) => (u.avatar ? `<img class="avatar" src="${esc(atlasMediaUrl(u.avatar))}" alt="">` : atlasAvatarHtml(u.username));
    const who = (u) => `<span class="who">${avatar(u)}${esc(u.username)}</span>`;
    const roleSelect = (attr, id, value, label) => `<label class="sr" for="${id}">${esc(label)}</label><select class="select" id="${id}" ${attr}>${Object.entries(ROLE).map(([k, v]) => `<option value="${k}" ${k === value ? 'selected' : ''}>${v}</option>`).join('')}</select>`;

    const pendTable = pend.length ? `<table class="data" id="pendTable"><thead><tr><th>Account</th><th class="num">Requested</th><th>Role on approval</th><th></th></tr></thead><tbody>
        ${pend.map((u) => `<tr><td>${who(u)}</td><td class="num">${esc(atlasFmt.date(atlasUtcLocal(u.created_at)))}</td>
          <td>${roleSelect('', 'role-' + u.id, u.role, 'Role for ' + u.username)}</td>
          <td class="row-acts"><button type="button" class="btn sm text danger" data-reject="${u.id}">Reject</button> <button type="button" class="btn sm primary" data-approve="${u.id}">Approve</button></td></tr>`).join('')}
      </tbody></table>` : '<div class="empty"><span class="grow">No access requests waiting.</span></div>';

    const actTable = actAll.length ? `<table class="data" id="activeTable"><thead><tr><th>Account</th><th>Role</th><th>Last active</th><th class="num">Since</th><th></th></tr></thead><tbody>
        ${act.map((u) => { const self = me && u.id === me.id; return `<tr><td>${who(u)}</td>
          <td>${self ? ROLE[u.role] : roleSelect(`data-role-of="${u.id}"`, 'ar-' + u.id, u.role, 'Role for ' + u.username)}</td>
          <td>${u.last_seen ? esc(atlasFmt.recent(atlasLocalIso(atlasUtcLocal(u.last_seen)))) : '<span class="muted">Never</span>'}</td><td class="num">${esc(atlasFmt.date(atlasUtcLocal(u.created_at)))}</td>
          <td class="row-acts">${self ? '<span class="muted small">Your account</span>' : `${u.role === 'admin' ? '' : `<button type="button" class="btn sm text" data-reset="${u.id}">Reset password</button> `}<button type="button" class="btn sm text danger" data-del-user="${u.id}">Delete</button>`}</td></tr>`; }).join('')}
      </tbody></table>
      ${pages > 1 ? `<div class="pager" id="activePager"><button type="button" class="btn sm" id="pgPrev" ${st.page === 1 ? 'disabled' : ''}>Previous</button><span class="muted num">Page ${st.page} of ${pages}</span><button type="button" class="btn sm" id="pgNext" ${st.page === pages ? 'disabled' : ''}>Next</button></div>` : ''}`
      : '<div class="empty"><span class="grow">No approved accounts.</span></div>';

    const rejLine = rej.length ? `<div class="rej"><p class="small muted">${atlasPlural(rej.length, 'request', 'requests')} rejected. These accounts cannot sign in until they are restored to the queue.</p>
        <ul>${rej.map((u) => `<li>${who(u)} <span class="muted small">requested ${esc(atlasFmt.date(atlasUtcLocal(u.created_at)))}</span> <button type="button" class="btn sm text" data-restore="${u.id}">Restore</button></li>`).join('')}</ul></div>` : '';

    const status = st.status;
    const showPending = !status || status === 'pending';
    const showActive = !status || status === 'approved';
    const showRejected = !status || status === 'rejected';
    const rejectedBlock = rej.length ? rejLine : status === 'rejected' ? '<div class="empty"><span class="grow">No rejected accounts.</span></div>' : '';
    const req = st.req || [];
    const reqBlock = req.length ? `<section aria-label="Password reset requests">
        <h2 class="section-title">Password reset requests <span class="num">${req.length}</span></h2>
        <table class="data" id="resetTable"><thead><tr><th>Account</th><th class="num">Requested</th><th></th></tr></thead><tbody>
          ${req.map((u) => { const adminReq = u.role === 'admin' && !(me && String(u.user_id) === String(me.id)); return `<tr><td>${who(u)} <span class="muted small">${esc(ROLE[u.role] || u.role || '')}</span></td>
            <td class="num">${esc(atlasFmt.date(atlasUtcLocal(u.requested_at)))}</td>
            <td class="row-acts"><button type="button" class="btn sm text" data-reset-done="${u.id}">Mark as done</button>${adminReq ? '' : ` <button type="button" class="btn sm primary" data-reset-apply="${u.id}">Reset password</button>`}</td></tr>`; }).join('')}
        </tbody></table>
      </section>` : '';

    const mainList = `
      ${reqBlock ? `<section class="page-table">${reqBlock}</section>` : ''}
      ${showPending ? `<section class="page-table"><h2 class="section-title">Pending approval <span class="num">${pend.length}</span></h2>${pendTable}</section>` : ''}
      ${showActive ? `<section class="page-table"><h2 class="section-title">Approved accounts <span class="num">${actAll.length}</span></h2>${actTable}</section>` : ''}
      ${showRejected && (status === 'rejected' || rej.length) ? `<section class="page-table">${status === 'rejected' ? `<h2 class="section-title">Rejected accounts <span class="num">${rej.length}</span></h2>` : ''}${rejectedBlock}</section>` : ''}`;

    const right = st.adding ? `<div class="panel-head bar-head"><h2 id="h-uf">Add account</h2></div>
        <form class="panel-body uf" id="userForm" novalidate>
          <div class="field"><label for="uf-name">Username</label><input class="input" id="uf-name" autocomplete="off"></div>
          <div class="field"><label for="uf-pass">Initial password</label><input class="input mono" id="uf-pass" autocomplete="new-password" aria-describedby="uf-pass-h"><span class="hint" id="uf-pass-h">At least 8 characters and at least 4 different characters, not the same as the username. Share it with the account owner.</span></div>
          <div class="field"><label for="uf-role">Role</label><select class="select" id="uf-role">${Object.entries(ROLE).map(([k, v]) => `<option value="${k}" ${k === 'visitor' ? 'selected' : ''}>${v}</option>`).join('')}</select><span class="hint">Accounts added by an admin are approved right away.</span></div>
          <span class="err" id="ufErr" role="alert" hidden></span>
          <div class="sel-actions"><button type="submit" class="btn primary">Add account</button><button type="button" class="btn" id="ufCancel">Cancel</button></div>
        </form>`
      : `<div class="panel-head bar-head"><h2 id="h-roles">What each role can do</h2></div>
        <div class="panel-body"><table class="data role-table"><thead><tr><th>Feature</th><th class="c">Visitor</th><th class="c">Contributor</th><th class="c">Admin</th></tr></thead>
          <tbody>${[['Viewer, observations, reports', 1, 1, 1], ['Run simulations', 1, 1, 1], ['Record observations', 0, 1, 1], ['Edit scenes and tags', 0, 1, 1], ['Send reports', 0, 1, 1], ['Accounts and settings', 0, 0, 1]]
            .map(([f, ...v]) => `<tr><td>${f}</td>${v.map((x) => `<td class="c">${x ? '<span class="yes">Yes</span>' : '<span class="dash" aria-label="no">-</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

    const target = partial ? document.createElement('div') : sheet;
    target.innerHTML = `<div class="view page-view users-view">
      <section class="page-head users-head">
        <div class="title-row">
          <div><h1>Users</h1><p class="sub">${req.length ? `${atlasPlural(req.length, 'password reset request', 'password reset requests')} waiting. ` : ''}${pend.length ? `${atlasPlural(pend.length, 'access request', 'access requests')} waiting, the oldest since ${esc(atlasFmt.date(atlasUtcLocal(pend[0].created_at)))}.` : 'No access requests waiting.'} ${atlasPlural(actAll.length, 'approved account', 'approved accounts')}${needle ? ` matching "${esc(st.q.trim())}"` : ''}.</p></div>
          <div class="actions">${st.adding ? '' : '<button type="button" class="btn primary" id="userAdd">Add account</button>'}</div>
        </div>
        <div class="toolbar">
          <div class="filter">${atlasIcon('cari')}<label class="sr" for="userQ">Search accounts</label><input id="userQ" placeholder="Search account name" value="${esc(st.q)}" autocomplete="off"></div>
          <label class="sr" for="userStatus">Account status</label>
          <select class="select" id="userStatus">
            <option value="">All statuses</option>
            <option value="pending" ${status === 'pending' ? 'selected' : ''}>Pending approval</option>
            <option value="approved" ${status === 'approved' ? 'selected' : ''}>Approved accounts</option>
            <option value="rejected" ${status === 'rejected' ? 'selected' : ''}>Rejected accounts</option>
          </select>
        </div>
      </section>
      ${st.pw ? `<div class="notice" id="pwNotice" role="status"><span class="grow">New password for <b>${esc(st.pw.user)}</b>: <span class="mono pw" id="pwValue">${esc(st.pw.pass)}</span>. Share it with the account owner; it will not be shown again after you close this.</span>
        <button type="button" class="btn sm" id="pwCopy">Copy</button><button type="button" class="btn sm" id="pwHide">Close</button></div>` : ''}
      <div class="split users-split">
        <section class="users-main users-cards" aria-label="Account list">
          ${mainList}
        </section>
        <section class="panel users-side">${right}</section>
      </div>
    </div>`;

    if (partial) {
      sheet.querySelector('.users-main').replaceWith(target.querySelector('.users-main'));
      sheet.querySelector('.title-row .sub').innerHTML = target.querySelector('.title-row .sub').innerHTML;
    }
    const find = (id) => users.find((u) => u.id === Number(id));
    const done = async (res) => { if (atlasToast.respond(res)) { await AtlasShell.dataChanged(); } AtlasShell.refresh(); };

    sheet.querySelectorAll('[data-approve]').forEach((b) => b.addEventListener('click', async () => {
      const u = find(b.dataset.approve);
      await done(await update(u, { status: 'approved', role: sheet.querySelector('#role-' + u.id).value }));
    }));
    sheet.querySelectorAll('[data-reject]').forEach((b) => b.addEventListener('click', async () => {
      const u = find(b.dataset.reject);
      if (!(await atlasConfirm({ title: 'Reject request?', message: `Account "${u.username}" cannot sign in until it is restored to the queue.`, confirmText: 'Reject request', danger: true }))) return;
      await done(await update(u, { status: 'rejected' }));
    }));
    sheet.querySelectorAll('[data-restore]').forEach((b) => b.addEventListener('click', async () => done(await update(find(b.dataset.restore), { status: 'pending' }))));
    // Ubah peran = ubah hak akses: minta konfirmasi; bila batal, pilihan kembali ke peran lama.
    sheet.querySelectorAll('[data-role-of]').forEach((s) => s.addEventListener('change', async () => {
      const u = find(s.dataset.roleOf), role = s.value;
      const ok = await atlasConfirm({ title: 'Change role?', message: `Change "${u.username}" from ${ROLE[u.role] || u.role} to ${ROLE[role] || role}. The new role applies the next time they load a page.`, confirmText: 'Change role' });
      if (!ok) { s.value = u.role; return; }
      await done(await update(u, { role }));
    }));

    sheet.querySelectorAll('[data-reset]').forEach((b) => b.addEventListener('click', async () => {
      const u = find(b.dataset.reset);
      const pass = await atlasPrompt({ title: 'Reset password', label: `New password for ${u.username}`, value: tempPassword(), confirmText: 'Reset password' });
      if (pass === null) return;
      const res = await atlasApi('userManagement.php', { method: 'POST', form: { action: 'reset_password', id: String(u.id), new_password: pass } });
      if (!atlasToast.respond(res)) return;
      st.pw = { user: u.username, pass };
      AtlasShell.refresh();
    }));
    // Antrean "lupa kata sandi" dari layar Masuk.
    sheet.querySelectorAll('[data-reset-done]').forEach((b) => b.addEventListener('click', async () => {
      const r = req.find((x) => x.id === Number(b.dataset.resetDone));
      if (!(await atlasConfirm({ title: 'Mark request as done?', message: `Make sure the password for account "${r.username}" has been shared with its owner.`, confirmText: 'Mark as done' }))) return;
      const res = await atlasApi('passwordResetController.php', { method: 'POST', form: { action: 'done', id: String(r.id) } });
      if (atlasToast.respond(res)) AtlasShell.refresh();
    }));
    sheet.querySelectorAll('[data-reset-apply]').forEach((b) => b.addEventListener('click', async () => {
      const r = req.find((x) => x.id === Number(b.dataset.resetApply));
      const pass = await atlasPrompt({ title: 'Reset password', label: `New password for ${r.username}`, value: tempPassword(), confirmText: 'Reset password' });
      if (pass === null) return;
      const res = await atlasApi('passwordResetController.php', { method: 'POST', form: { action: 'reset_password', id: String(r.id), new_password: pass } });
      if (!atlasToast.respond(res)) return;
      st.pw = { user: res.username || r.username, pass };
      AtlasShell.refresh();
    }));

    sheet.querySelectorAll('[data-del-user]').forEach((b) => b.addEventListener('click', async () => {
      const u = find(b.dataset.delUser);
      if (!(await atlasConfirm({ title: 'Delete account?', message: `Account "${u.username}" is deleted permanently and can no longer sign in. Observations and reports it created are kept.`, confirmText: 'Delete account', danger: true }))) return;
      await done(await atlasApi('userManagement.php', { method: 'POST', form: { action: 'delete_user', id: String(u.id) } }));
    }));

    sheet.querySelector('#pgPrev')?.addEventListener('click', () => { st.page--; paint(sheet, all, true); });
    sheet.querySelector('#pgNext')?.addEventListener('click', () => { st.page++; paint(sheet, all, true); });
    if (partial) return;
    const uq = sheet.querySelector('#userQ');
    uq.addEventListener('input', () => { st.q = uq.value; st.page = 1; paint(sheet, all, true); });
    const ustat = sheet.querySelector('#userStatus');
    ustat.addEventListener('change', () => { st.status = ustat.value; st.page = 1; paint(sheet, all, true); });
    sheet.querySelector('#pwHide')?.addEventListener('click', () => { st.pw = null; AtlasShell.refresh(); });
    sheet.querySelector('#pwCopy')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(st.pw.pass); atlasToast.success('Password copied.'); }
      catch (e) { const r = document.createRange(); r.selectNodeContents(sheet.querySelector('#pwValue')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); atlasToast.info('Password selected. Press Ctrl+C to copy.'); }
    });

    sheet.querySelector('#userAdd')?.addEventListener('click', () => { st.adding = true; AtlasShell.refresh(); });
    const form = sheet.querySelector('#userForm');
    if (form) {
      const err = form.querySelector('#ufErr');
      form.querySelector('#uf-name').focus();
      form.addEventListener('input', () => { err.hidden = true; });
      form.querySelector('#ufCancel').addEventListener('click', () => { st.adding = false; AtlasShell.refresh(); });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await atlasApi('userManagement.php', { method: 'POST', form: { action: 'add_user', username: form.querySelector('#uf-name').value.trim(), password: form.querySelector('#uf-pass').value, role: form.querySelector('#uf-role').value } });
        if (res.status !== 'success') { err.textContent = atlasErrText(res); err.hidden = false; return; }
        atlasToast.respond(res);
        st.adding = false;
        await AtlasShell.dataChanged();
        AtlasShell.refresh();
      });
    }
  }

  // refresh() juga memanggil unmount; kata sandi dan formulir hanya dilupakan saat pengguna pindah layar.
  AtlasShell.register('pengguna', { render, unmount() { if (location.hash !== '#pengguna') { st.pw = null; st.adding = false; st.q = ''; st.page = 1; st.status = ''; st.req = []; } } });
})();
