import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh, toastText } from '../lib/app.mjs';

let ctx, page;
before(async () => { ctx = await setup(); page = ctx.page; });
after(async () => { await page?.close(); await ctx?.server.stop(); });
beforeEach(() => page.clearErrors());
const noErrors = () => assert.deepEqual(page.consoleErrors(), []);
const sheetReady = (r) => page.waitFor((r) => document.getElementById('sheet')?.dataset.route === r, { timeout: 15000 }, r);
const userRow = (name) => page.eval((n) => AtlasStore.table('users').find((u) => u.username === n), name);
const confirmOk = async () => { await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden); await page.click('.atlas-dialog [data-dialog-ok]'); };

// Keluar lalu masuk sebagai akun lain lewat formulir masuk sungguhan.
async function loginViaForm(user, pass) {
  await page.click('#logoutBtn');
  await page.waitFor(() => document.querySelector('#loginF'));
  await page.type('#u', user);
  await page.type('#p', pass);
  await page.click('#loginF button[type=submit]');
  await page.waitFor(() => document.getElementById('sheet')?.dataset.route === 'ringkasan', { timeout: 15000 });
}

test('approvePendingUserThenLoginAsThem', async () => {
  await fresh(page, { as: 'admin', route: 'pengguna' });
  const u = await userRow('magang.tk01');
  await page.eval((id) => { const s = document.querySelector(`#role-${id}`); s.value = 'contributor'; s.dispatchEvent(new Event('change', { bubbles: true })); }, u.id);
  await page.click(`[data-approve="${u.id}"]`);
  assert.equal(await toastText(page), 'Akun berhasil diperbarui.');
  const after = await userRow('magang.tk01');
  assert.deepEqual([after.status, after.role], ['approved', 'contributor']);
  await page.waitFor((id) => !document.querySelector(`[data-approve="${id}"]`), {}, u.id);
  await loginViaForm('magang.tk01', 'Pengunjung-2026');
  assert.equal(await page.eval(() => AtlasSession.current().role), 'contributor');
  noErrors();
});

test('rejectThenRestore', async () => {
  await fresh(page, { as: 'admin', route: 'pengguna' });
  const u = await userRow('opr.utl02');
  await page.click(`[data-reject="${u.id}"]`);
  await confirmOk();
  assert.equal(await toastText(page), 'Akun berhasil diperbarui.');
  assert.equal((await userRow('opr.utl02')).status, 'rejected');
  await page.waitFor((id) => document.querySelector(`[data-restore="${id}"]`), {}, u.id);
  await page.click(`[data-restore="${u.id}"]`);
  assert.equal(await toastText(page), 'Akun berhasil diperbarui.');
  assert.equal((await userRow('opr.utl02')).status, 'pending');
  await page.waitFor((id) => document.querySelector(`[data-approve="${id}"]`), {}, u.id);
  noErrors();
});

test('addUserEnforcesPolicy', async () => {
  await fresh(page, { as: 'admin', route: 'pengguna' });
  await page.click('#userAdd');
  await page.waitFor(() => document.querySelector('#userForm'));
  await page.type('#uf-name', 'insp.baru07');
  await page.type('#uf-pass', 'pendek');
  await page.click('#userForm button[type=submit]');
  await page.waitFor(() => !document.querySelector('#ufErr').hidden);
  assert.equal(await page.eval(() => document.querySelector('#ufErr').textContent), 'Password minimal 10 karakter.');
  assert.equal(await userRow('insp.baru07'), null);
  await page.eval(() => { document.querySelector('#uf-pass').value = ''; });
  await page.type('#uf-pass', 'Inspeksi-Baru-07');
  await page.eval(() => { const s = document.querySelector('#uf-role'); s.value = 'contributor'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.click('#userForm button[type=submit]');
  assert.equal(await toastText(page), "Akun 'insp.baru07' berhasil ditambahkan.");
  const u = await userRow('insp.baru07');
  assert.deepEqual([u.status, u.role], ['approved', 'contributor']);
  await page.waitFor(() => !document.querySelector('#userForm') && document.querySelector('#activeTable').textContent.includes('insp.baru07'));
  noErrors();
});

test('changeRoleOfActiveAccount', async () => {
  await fresh(page, { as: 'admin', route: 'pengguna' });
  const u = await userRow('opr.cdu03');
  assert.equal(await page.eval(() => !!document.querySelector('[data-role-of="1"]')), false, 'peran akun sendiri tidak bisa diubah');
  await page.eval((id) => { const s = document.querySelector(`[data-role-of="${id}"]`); s.value = 'contributor'; s.dispatchEvent(new Event('change', { bubbles: true })); }, u.id);
  assert.equal(await toastText(page), 'Akun berhasil diperbarui.');
  assert.equal((await userRow('opr.cdu03')).role, 'contributor');
});

test('resetPasswordThenLoginWithNew', async () => {
  await fresh(page, { as: 'admin', route: 'pengguna' });
  const u = await userRow('opr.cdu03');
  await page.click(`[data-reset="${u.id}"]`);
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden && document.querySelector('#atlasDialogInput').value.length >= 10);
  const temp = await page.eval(() => document.querySelector('#atlasDialogInput').value);
  await page.click('.atlas-dialog [data-dialog-ok]');
  assert.equal(await toastText(page), 'Password akun berhasil diperbarui.');
  await page.waitFor(() => document.querySelector('#pwNotice'));
  const notice = await page.eval(() => document.querySelector('#pwNotice').textContent);
  assert.ok(notice.includes(temp) && notice.includes('opr.cdu03'));
  await page.click('#pwHide');
  await page.waitFor(() => !document.querySelector('#pwNotice'));
  await loginViaForm('opr.cdu03', temp);
  assert.equal(await page.eval(() => AtlasSession.current().username), 'opr.cdu03');
  noErrors();
});

test('deleteUser', async () => {
  await fresh(page, { as: 'admin', route: 'pengguna' });
  const u = await userRow('opr.nht05');
  await page.click(`[data-del-user="${u.id}"]`);
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  assert.match(await page.eval(() => document.querySelector('.atlas-dialog-msg').textContent), /opr\.nht05/);
  await page.click('.atlas-dialog [data-dialog-ok]');
  assert.equal(await toastText(page), 'Akun berhasil dihapus.');
  assert.equal(await userRow('opr.nht05'), null);
  assert.equal(await page.eval(() => !!document.querySelector('[data-del-user="1"]')), false, 'akun sendiri tidak bisa dihapus');
  noErrors();
});

test('idleSettingPersistsAndApplies', async () => {
  await fresh(page, { as: 'admin', route: 'pengaturan', clock: '2099-01-05T08:00:00' });
  await page.eval(() => { document.querySelector('#idle').value = ''; });
  await page.type('#idle', '900');
  await page.click('#idleSave');
  await page.waitFor(() => !document.querySelector('#idleErr').hidden);
  assert.equal(await page.eval(() => document.querySelector('#idleErr').textContent), 'Masukkan jumlah menit antara 1 - 720.');
  await page.eval(() => { document.querySelector('#idle').value = ''; });
  await page.type('#idle', '30');
  await page.click('#idleSave');
  assert.equal(await toastText(page), 'Pengaturan idle berhasil diperbarui (30 menit).');
  await page.reload();
  await page.waitFor(() => window.AtlasShell && AtlasShell.ready);
  await page.eval(() => AtlasClock.set('2099-01-05T08:00:00'));
  await page.eval(() => { location.hash = '#ringkasan'; location.hash = '#pengaturan'; });
  await sheetReady('pengaturan');
  assert.equal(await page.eval(() => document.querySelector('#idle').value), '30');
  // Diam 31 menit: sesi berakhir dengan pesan yang menyebut 30 menit.
  await page.eval(() => AtlasClock.set('2099-01-05T08:31:00'));
  await page.eval(() => AtlasShell.checkSession());
  await page.waitFor(() => location.hash === '#masuk' && document.querySelector('#authRoot').textContent.includes('30 menit'));
});

test('piSettingsSaveWithoutEchoingPassword', async () => {
  await fresh(page, { as: 'admin', route: 'pengaturan' });
  const got = await page.eval(() => atlasApi('piController.php?action=settings'));
  assert.equal(got.data.hasPassword, true);
  assert.equal('password' in got.data, false);
  assert.equal(await page.eval(() => document.querySelector('#piPass').value), '');
  await page.eval(() => { document.querySelector('#piUrl').value = ''; });
  await page.type('#piUrl', 'bukan url');
  await page.click('#piSave');
  assert.equal(await toastText(page), 'Base URL tidak valid (harus URL lengkap, mis. https://server/piwebapi).');
  await page.eval(() => { document.querySelector('#piUrl').value = ''; });
  await page.type('#piUrl', 'https://pi-baru.contoh.local/piwebapi');
  await page.click('#piSave');
  assert.equal(await toastText(page), 'Pengaturan PI berhasil diperbarui.');
  const s = await page.eval(() => ({ url: fsSetting('pi_base_url'), pass: fsSetting('pi_password') }));
  assert.deepEqual(s, { url: 'https://pi-baru.contoh.local/piwebapi', pass: 'simulasi' });
  await page.click('#piSave');
  assert.equal(await toastText(page), 'Tidak ada perubahan untuk disimpan');
  await page.click('#piTest');
  await page.waitFor(() => document.querySelector('#piTestResult')?.textContent.includes('simulasi'));
  assert.match(await page.eval(() => document.querySelector('#piTestResult').textContent), /pi-baru\.contoh\.local/);
  noErrors();
});

test('testEmailAppearsInOutbox', async () => {
  await fresh(page, { as: 'admin', route: 'pengaturan' });
  await page.eval(() => { document.querySelector('#smFrom').value = ''; });
  await page.type('#smFrom', 'laporan.atlas@contoh.local');
  await page.click('#smTest');
  assert.equal(await toastText(page), 'Simpan pengaturan email dulu, lalu kirim email uji.');
  await page.click('#smSave');
  assert.equal(await toastText(page), 'Konfigurasi email berhasil diperbarui.');
  await page.click('#smTest');
  assert.equal(await toastText(page), 'Email berhasil dikirim ke 1 penerima (simulasi).');
  const out = await page.eval(() => AtlasStore.table('rp_outbox').all());
  assert.equal(out.length, 1);
  assert.deepEqual(JSON.parse(out[0].recipients), ['laporan.atlas@contoh.local']);
  assert.equal(await page.eval(() => document.querySelector('#smPass').value), '');
  noErrors();
});

test('nonAdminCannotOpenAdminRoutes', async () => {
  await fresh(page, { as: 'contributor', route: 'ringkasan' });
  for (const r of ['pengguna', 'pengaturan']) {
    await page.eval((r) => { location.hash = '#' + r; }, r);
    await sheetReady('ringkasan');
    assert.equal(await page.eval(() => location.hash), '#ringkasan');
  }
  assert.equal(await page.eval(() => !!document.querySelector('.nav a[data-route="pengguna"]')), false);
  const r = await page.eval(() => atlasApi('piController.php', { method: 'POST', form: { action: 'settings', base_url: 'https://x.local' } }));
  assert.equal(r.message, 'Hanya admin yang dapat mengubah pengaturan PI.');
});

// ---------- Paritas Task 6: pencarian dan paginasi Pengguna ----------
test('userSearchAndPagination', async () => {
  await fresh(page, { as: 'admin', route: 'pengguna' });
  await page.eval(async () => {
    for (let i = 1; i <= 6; i++) {
      const r = await atlasApi('userManagement.php', { method: 'POST', form: { action: 'add_user', username: `akun.uji0${i}`, password: 'Akun-Uji-2026', role: 'visitor' } });
      if (r.status !== 'success') throw new Error(r.message);
    }
    AtlasShell.refresh();
  });
  await page.waitFor(() => document.querySelectorAll('#activeTable tbody tr').length === 10);
  assert.match(await page.eval(() => document.querySelector('#activePager').textContent), /Halaman 1 dari 2/);
  assert.equal(await page.eval(() => document.querySelector('#pgPrev').disabled), true);
  await page.click('#pgNext');
  await page.waitFor(() => document.querySelectorAll('#activeTable tbody tr').length === 3);
  assert.equal(await page.eval(() => document.querySelector('#pgNext').disabled), true);
  await page.type('#userQ', 'insp');
  await page.waitFor(() => document.querySelectorAll('#activeTable tbody tr').length === 2);
  assert.equal(await page.eval(() => !!document.querySelector('#activePager')), false);
  noErrors();
});
