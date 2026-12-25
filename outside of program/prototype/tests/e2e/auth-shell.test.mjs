import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh, toastText } from '../lib/app.mjs';

let ctx, page;
before(async () => { ctx = await setup(); page = ctx.page; });
after(async () => { await page?.close(); await ctx?.server.stop(); });
beforeEach(() => page.clearErrors());
const noErrors = () => assert.deepEqual(page.consoleErrors(), []);
const navLabels = () => page.eval(() => [...document.querySelectorAll('.nav a')].map((a) => a.textContent.trim().replace(/\s*\d+$/, '')));

test('unauthenticatedGoesToLogin', async () => {
  await fresh(page);
  await page.eval(() => { location.hash = '#ringkasan'; });
  await page.waitFor(() => location.hash === '#masuk' && document.querySelector('#loginF'));
  noErrors();
});

test('loginFormSignsInAdmin', async () => {
  await fresh(page);
  await page.type('#u', 'admin');
  await page.type('#p', 'Admin-Atlas-2026');
  await page.click('#loginF button[type=submit]');
  await page.waitFor(() => location.hash === '#ringkasan' && document.querySelector('.side'));
  noErrors();
});

test('demoAccountFillsForm', async () => {
  await fresh(page);
  await page.click('[data-demo-user="insp.statik01"]');
  assert.equal(await page.eval(() => document.querySelector('#u').value), 'insp.statik01');
  assert.equal(await page.eval(() => document.querySelector('#p').value), 'Kontributor-2026');
});

test('adminLoginShowsAllNav', async () => {
  await fresh(page, { as: 'admin' });
  assert.deepEqual(await navLabels(), ['Ringkasan', 'Viewer 360°', 'Temuan', 'Tag peralatan', 'Tautan scene', 'Scene', 'Laporan', 'Prosedur', 'Pengguna', 'Pengaturan']);
  noErrors();
});

test('visitorSeesNoWriteButtons', async () => {
  await fresh(page, { as: 'visitor' });
  assert.deepEqual(await navLabels(), ['Ringkasan', 'Viewer 360°', 'Temuan', 'Laporan', 'Prosedur']);
  for (const r of ['ringkasan', 'viewer', 'temuan', 'laporan', 'prosedur']) {
    await page.eval((r) => { location.hash = '#' + r; }, r);
    await page.waitFor((r) => location.hash === '#' + r && document.querySelector('#sheet').dataset.route === r, {}, r);
    assert.equal(await page.eval(() => document.querySelectorAll('[data-requires="write"],[data-requires="admin"]').length), 0, r);
  }
  assert.equal(await page.eval(() => !!document.querySelector('#resetBtn')), false);
  noErrors();
});

test('visitorRedirectedFromAdminRoute', async () => {
  await fresh(page, { as: 'visitor' });
  await page.eval(() => { location.hash = '#pengguna'; });
  await page.waitFor(() => location.hash === '#ringkasan');
  noErrors();
});

test('pendingUserSeesWaitingScreen', async () => {
  await fresh(page, { as: 'pending' });
  await page.waitFor(() => location.hash === '#menunggu' && document.body.textContent.includes('magang.tk01'));
  noErrors();
});

test('registerThenWaiting', async () => {
  await fresh(page);
  await page.click('[data-tab="minta"]');
  await page.type('#ru', 'opr.baru01');
  await page.type('#rp', 'Kata-Sandi-01');
  await page.type('#rp2', 'Kata-Sandi-01');
  await page.click('#reqF button[type=submit]');
  await page.waitFor(() => location.hash === '#menunggu' && document.body.textContent.includes('opr.baru01'));
  noErrors();
});

test('registerShowsPolicyError', async () => {
  await fresh(page);
  await page.click('[data-tab="minta"]');
  await page.type('#ru', 'opr.baru02');
  await page.type('#rp', 'pendek');
  await page.type('#rp2', 'pendek');
  await page.click('#reqF button[type=submit]');
  await page.waitFor(() => document.querySelector('#reqErr') && !document.querySelector('#reqErr').hidden && document.querySelector('#reqErr').textContent.includes('Password minimal 10 karakter.'));
});

test('wrongPasswordShowsServerMessage', async () => {
  await fresh(page);
  await page.type('#u', 'admin');
  await page.type('#p', 'salah-sekali-x');
  await page.click('#loginF button[type=submit]');
  await page.waitFor(() => document.querySelector('#loginErr') && document.querySelector('#loginErr').textContent === 'Username atau password salah!');
  noErrors();
});

test('idleLogoutShowsReason', async () => {
  await fresh(page, { as: 'admin', clock: '2026-10-29T09:00:00' });
  await page.eval(async () => {
    await atlasApi('auth.php', { method: 'POST', form: { action_type: 'set_idle_minutes', idle_minutes: 5 } });
    await atlasApi('auth.php', { method: 'POST', form: { action_type: 'session_activity' } });
    AtlasClock.set('2026-10-29T09:05:01');
    await AtlasShell.checkSession();
  });
  await page.waitFor(() => location.hash === '#masuk' && document.body.textContent.includes('Anda keluar otomatis setelah 5 menit tanpa aktivitas.'));
  noErrors();
});

test('idleWarningOffersStay', async () => {
  await fresh(page, { as: 'admin', clock: '2026-10-29T09:00:00' });
  await page.eval(async () => {
    await atlasApi('auth.php', { method: 'POST', form: { action_type: 'session_activity' } });
    AtlasClock.set('2026-10-29T09:14:10');
    await AtlasShell.checkSession();
  });
  await page.waitFor(() => document.querySelector('#idleWarn') && !document.querySelector('#idleWarn').hidden);
  await page.click('#idleStay');
  await page.waitFor(() => document.querySelector('#idleWarn').hidden);
  assert.equal(await page.eval(() => location.hash), '#ringkasan');
});

test('logoutReturnsToLogin', async () => {
  await fresh(page, { as: 'contributor' });
  await page.click('#logoutBtn');
  await page.waitFor(() => location.hash === '#masuk');
  assert.equal(await page.eval(() => AtlasSession.current()), null);
});

test('resetRestoresSeed', async () => {
  await fresh(page, { as: 'admin' });
  await page.eval(async () => { AtlasStore.table('tags').remove(1); await AtlasStore.flush(); });
  await page.click('#resetBtn');
  await page.waitFor(() => document.querySelector('.atlas-dialog') && !document.querySelector('.atlas-dialog-backdrop').hidden);
  await page.click('.atlas-dialog [data-dialog-ok]');
  await page.waitFor(() => location.hash === '#masuk');
  assert.equal(await page.eval(() => AtlasStore.table('tags').get(1)?.label), 'P-101A');
  noErrors();
});

test('dialogsTrapFocusAndEscape', async () => {
  await fresh(page, { as: 'admin' });
  await page.click('#resetBtn');
  await page.waitFor(() => document.activeElement && document.activeElement.closest('.atlas-dialog'));
  for (let i = 0; i < 4; i++) await page.key('Tab', 'Tab', 9);
  assert.equal(await page.eval(() => !!document.activeElement.closest('.atlas-dialog')), true);
  await page.key('Escape', 'Escape', 27);
  await page.waitFor(() => document.querySelector('.atlas-dialog-backdrop').hidden);
  assert.equal(await page.eval(() => document.activeElement.id), 'resetBtn');
});

test('toastShowsAndErrorsPersist', async () => {
  await fresh(page, { as: 'admin' });
  await page.eval(() => { atlasToast.success('Tag berhasil diperbarui.'); atlasToast.error('Gagal menyimpan.'); });
  assert.equal(await toastText(page), 'Gagal menyimpan.');
  assert.equal(await page.eval(() => !!document.querySelector('.atlas-toast.error .atlas-toast-close')), true);
});

test('themeToggleSwitchesAndPersists', async () => {
  await fresh(page, { as: 'admin' });
  const before = await page.eval(() => document.documentElement.dataset.theme || 'auto');
  await page.click('#themeBtn');
  const after = await page.eval(() => document.documentElement.dataset.theme);
  assert.notEqual(before, after);
  await page.reload();
  assert.equal(await page.eval(() => document.documentElement.dataset.theme), after);
});

test('demoLoginParamOpensAsAdmin', async () => {
  await fresh(page);
  await page.goto(ctx.url + '?demo-login=admin#ringkasan');
  await page.waitFor(() => window.AtlasShell && AtlasShell.ready && location.hash === '#ringkasan' && document.querySelector('.side'));
  assert.equal(await page.eval(() => AtlasSession.current().username), 'admin');
});
