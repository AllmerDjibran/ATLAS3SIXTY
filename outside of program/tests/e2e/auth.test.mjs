// Uji Fase 3: layar Masuk/Minta akses, halaman tunggu akun ditinjau, dan menu
// serta skrip yang dimuat per peran. Semua berjalan di salinan aplikasi.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh } from './lib/app.mjs';

let server, page;

before(async () => {
  ({ server, page } = await setup());
});

after(async () => {
  await page?.close();
  await server?.stop();
});

// Chrome kerap meminta /favicon.ico walau tidak ditautkan; itu bukan error aplikasi.
const appErrors = () => page.consoleErrors().filter((e) => !/favicon\.ico/.test(e));

const routes = () => page.eval(() => [...document.querySelectorAll('.shell-nav a[data-route]')].map((a) => a.dataset.route));
const scripts = () => page.eval(() => [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src').split('/').pop().split('?')[0]));
async function visit(route) {
  await page.eval((r) => { location.hash = '#' + r; }, route);
  await page.waitFor((r) => document.getElementById('appSheet')?.dataset.route === r, { timeout: 30000 }, route);
}
async function visitBlocked(route) {
  await page.eval((r) => { location.hash = '#' + r; }, route);
  await page.waitFor(() => document.getElementById('appSheet')?.dataset.route === 'ringkasan', { timeout: 10000 });
  assert.equal(await page.eval(() => document.getElementById('appSheet')?.dataset.route), 'ringkasan', `rute #${route} harus dialihkan`);
}

test('layar Masuk memakai tata letak baru tanpa akun contoh', async () => {
  await fresh(page, server, { as: null, route: null });

  await page.waitFor(() => {
    const img = document.querySelector('.auth-photo img');
    return !!(img && img.complete && img.naturalWidth > 0);
  });

  const state = await page.eval(() => ({
    auth: !!document.querySelector('#authRoot .auth'),
    photo: document.querySelector('.auth-photo img').getAttribute('src'),
    caption: document.querySelector('.auth-photo .credit2')?.textContent.trim() || '',
    tabs: [...document.querySelectorAll('.auth .tabs a')].map((b) => b.textContent.trim()),
    // AU-05/AU-15: landmark main, h1, dan tab berupa tautan (bukan role=tab)
    main: !!document.querySelector('main.auth-form h1.auth-title'),
    roleTab: document.querySelectorAll('.auth [role=tab], .auth [role=tablist]').length,
    hrefs: [...document.querySelectorAll('.auth .tabs a')].map((b) => b.getAttribute('href')),
    selected: [...document.querySelectorAll('.auth .tabs a')].map((b) => (b.getAttribute('aria-current') === 'page' ? 'true' : 'false')),
    demo: !!document.querySelector('.demo-accounts, .demo-acc'),
    horizon: !!document.querySelector('#authHz, .auth-hz, .hz'),
    login: !!document.getElementById('loginForm'),
    shell: !!document.getElementById('appShell') || !!document.getElementById('appSheet'),
  }));

  assert.equal(state.auth, true);
  assert.match(state.photo, /assets\/photos\/refinery-tanks-2\.jpg/);
  assert.match(state.caption, /CC BY-SA 4\.0/);
  assert.deepEqual(state.tabs, ['Sign in', 'Request access']);
  assert.deepEqual(state.selected, ['true', 'false']);
  assert.equal(state.main, true);
  assert.equal(state.roleTab, 0);
  assert.deepEqual(state.hrefs, ['index.php', 'index.php?mode=register']);
  assert.equal(state.demo, false, 'tombol akun contoh prototipe harus hilang');
  assert.equal(state.horizon, false, 'kompas tidak boleh tampil pada layar masuk');
  assert.ok(!(await scripts()).includes('horizon.js'));
  assert.equal(state.login, true);
  assert.equal(state.shell, false);
  assert.deepEqual(appErrors(), []);
});

test('tab Minta akses membuka formulir pendaftaran', async () => {
  await fresh(page, server, { as: null, route: null });
  await page.goto(server.baseUrl + '/index.php?mode=register');

  const state = await page.eval(() => ({
    login: !!document.getElementById('loginForm'),
    reg: !!document.getElementById('registerForm'),
    hint: document.getElementById('regPassHint')?.textContent.trim() || '',
    selected: [...document.querySelectorAll('.auth .tabs a')].map((b) => (b.getAttribute('aria-current') === 'page' ? 'true' : 'false')),
    submit: document.querySelector('#registerForm button[type="submit"]')?.textContent.trim() || '',
  }));

  assert.equal(state.login, false);
  assert.equal(state.reg, true);
  assert.match(state.hint, /At least 8 characters/);
  assert.deepEqual(state.selected, ['false', 'true']);
  assert.match(state.submit, /^Send request/);
  assert.equal(await page.eval(() => !!document.querySelector('#authHz, .auth-hz, .hz')), false);
  assert.ok(!(await scripts()).includes('horizon.js'));
  assert.deepEqual(appErrors(), []);
});

test('pendaftaran dengan sandi lemah menampilkan pesan dan tetap di tab Minta akses', async () => {
  await fresh(page, server, { as: null, route: null });
  await page.goto(server.baseUrl + '/index.php?mode=register');

  await page.type('#regUser', 'uji.fase3');
  await page.type('#regPass', 'pendek');
  await page.type('#regPass2', 'pendek');
  await page.eval(() => document.getElementById('registerForm').requestSubmit());

  const state = await page.waitFor(() => {
    const message = document.querySelector('#registerForm .notice .alert.error');
    if (!message) return null;
    return {
      text: message.textContent.trim(),
      login: !!document.getElementById('loginForm'),
      selected: [...document.querySelectorAll('.auth .tabs a')].map((b) => (b.getAttribute('aria-current') === 'page' ? 'true' : 'false')),
    };
  }, { timeout: 15000 });

  assert.match(state.text, /at least 8 characters/i);
  assert.equal(state.login, false, 'pesan pendaftaran harus membuka tab Minta akses');
  assert.deepEqual(state.selected, ['false', 'true']);
  assert.deepEqual(appErrors(), []);
});

test('akun pending melihat halaman tunggu tanpa bingkai aplikasi', async () => {
  const { approved } = await fresh(page, server, { as: 'pending', route: null });
  assert.equal(approved, false);

  const state = await page.eval(() => ({
    heading: document.querySelector('.wait-card h1')?.textContent.trim() || '',
    status: document.querySelector('.wait-card .status')?.textContent.trim() || '',
    logout: document.querySelector('.wait-card a[href*="auth.php?logout=true"]')?.getAttribute('href') || '',
    shell: !!document.getElementById('appShell'),
    sheet: !!document.getElementById('appSheet'),
    session: window.ATLAS_SESSION,
  }));

  assert.equal(state.heading, 'Access request under review');
  assert.equal(state.status, 'Pending approval');
  assert.match(state.logout, /csrf=/);
  assert.equal(state.shell, false);
  assert.equal(state.sheet, false);
  assert.equal(state.session.status, 'pending');
  assert.deepEqual(appErrors(), []);
});

test('akun ditolak melihat status ditolak', async () => {
  const { approved } = await fresh(page, server, { as: 'rejected', route: null });
  assert.equal(approved, false);

  const state = await page.eval(() => ({
    heading: document.querySelector('.wait-card h1')?.textContent.trim() || '',
    status: document.querySelector('.wait-card .status')?.textContent.trim() || '',
  }));

  assert.equal(state.heading, 'Access request rejected');
  assert.equal(state.status, 'Rejected');
  assert.deepEqual(appErrors(), []);
});

test('menu dan skrip admin mencakup halaman admin', async () => {
  await fresh(page, server, { as: 'admin' });

  assert.deepEqual(await routes(), [
    'ringkasan', 'viewer', 'temuan', 'tag', 'tautan', 'scene', 'laporan', 'prosedur', 'pengguna', 'log', 'pengaturan',
  ]);
  const initial = await scripts();
  for (const name of ['users-page.js', 'activity-log-page.js', 'settings-page.js', 'tags-page.js', 'links-page.js', 'scene-page.js', 'exif.js', 'reports-page.js', 'procedures-page.js']) {
    assert.ok(!initial.includes(name), `${name} tidak boleh dimuat saat startup`);
  }
  for (const route of ['scene', 'tag', 'tautan', 'pengguna', 'log', 'pengaturan']) await visit(route);
  const loaded = await scripts();
  for (const name of ['users-page.js', 'activity-log-page.js', 'settings-page.js', 'tags-page.js', 'links-page.js', 'scene-page.js', 'exif.js']) {
    assert.ok(loaded.includes(name), `${name} harus dimuat untuk admin saat halamannya dibuka`);
  }
  assert.deepEqual(appErrors(), []);
});

test('kontributor mendapat penyuntingan lapangan tetapi bukan halaman admin', async () => {
  await fresh(page, server, { as: 'contributor' });

  assert.deepEqual(await routes(), ['ringkasan', 'viewer', 'temuan', 'tag', 'tautan', 'scene', 'laporan', 'prosedur']);
  for (const route of ['scene', 'tag', 'tautan']) await visit(route);
  const loaded = await scripts();
  for (const name of ['tags-page.js', 'links-page.js', 'scene-page.js']) {
    assert.ok(loaded.includes(name), `${name} harus dimuat untuk kontributor saat halamannya dibuka`);
  }
  await visitBlocked('pengguna');
  const afterBlocked = await scripts();
  assert.ok(!afterBlocked.includes('users-page.js'), 'users-page.js tidak boleh dimuat untuk kontributor');
  assert.ok(!afterBlocked.includes('settings-page.js'), 'settings-page.js tidak boleh dimuat untuk kontributor');
  assert.deepEqual(appErrors(), []);
});

test('pengunjung tanpa menu penyuntingan dan rute admin dialihkan', async () => {
  await fresh(page, server, { as: 'visitor' });

  assert.deepEqual(await routes(), ['ringkasan', 'viewer', 'temuan', 'laporan', 'prosedur']);
  // Kartu Dashboard ke halaman yang tidak boleh dibuka tampil sebagai angka saja, bukan tautan.
  await page.waitFor(() => document.querySelectorAll('.kpi').length === 4);
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll('.kpi')].map((c) => c.getAttribute('href'))), ['#temuan', null, null, null]);
  for (const route of ['scene', 'tag', 'tautan', 'pengguna', 'pengaturan']) await visitBlocked(route);
  const loaded = await scripts();
  for (const name of ['tags-page.js', 'links-page.js', 'scene-page.js', 'exif.js', 'users-page.js', 'settings-page.js']) {
    assert.ok(!loaded.includes(name), `${name} tidak boleh dimuat untuk pengunjung`);
  }
  assert.deepEqual(appErrors(), []);
});
