// Uji menu akun (titik tiga), halaman Pengaturan akun, dan alur lupa kata
// sandi dari layar Masuk sampai antrean di halaman Pengguna milik admin.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh, ACCOUNTS } from './lib/app.mjs';

let server, page;

before(async () => {
  ({ server, page } = await setup());
});

after(async () => {
  await page?.close();
  await server?.stop();
});

const appErrors = () => page.consoleErrors().filter((e) => !/favicon\.ico/.test(e));
const routeOf = () => page.eval(() => document.getElementById('appSheet')?.dataset.route || '');

async function visit(route) {
  await page.eval((r) => { location.hash = '#' + r; }, route);
  await page.waitFor((r) => document.getElementById('appSheet')?.dataset.route === r, { timeout: 30000 }, route);
}

async function loginForm(name, pass) {
  await page.goto(server.baseUrl + '/index.php');
  await page.waitFor(() => !!document.getElementById('loginForm'), { timeout: 15000 });
  await page.type('#inputUser', name);
  await page.type('#inputPass', pass);
  await page.eval(() => document.getElementById('loginForm').requestSubmit());
  return page.waitFor((u) => {
    const s = window.ATLAS_SESSION;
    return s && s.id && s.username === u ? s : null;
  }, { timeout: 15000 }, name);
}

test('tombol titik tiga membuka menu Pengaturan akun, Help, dan Keluar', async () => {
  await fresh(page, server, { as: 'admin' });

  const initial = await page.eval(() => ({
    btn: !!document.getElementById('meMenuBtn'),
    hidden: document.getElementById('meMenu').hidden,
    expanded: document.getElementById('meMenuBtn').getAttribute('aria-expanded'),
  }));
  assert.equal(initial.btn, true);
  assert.equal(initial.hidden, true, 'menu harus tertutup saat halaman dibuka');
  assert.equal(initial.expanded, 'false');

  await page.click('#meMenuBtn');
  const open = await page.eval(() => ({
    hidden: document.getElementById('meMenu').hidden,
    expanded: document.getElementById('meMenuBtn').getAttribute('aria-expanded'),
    items: [...document.querySelectorAll('#meMenu a')].map((a) => a.textContent.replace(/\s+/g, ' ').trim()),
    hrefs: [...document.querySelectorAll('#meMenu a')].map((a) => a.getAttribute('href')),
    download: document.querySelector('#meMenu a[href="helpManual.php"]')?.hasAttribute('download') ?? false,
  }));
  assert.equal(open.hidden, false);
  assert.equal(open.expanded, 'true');
  assert.deepEqual(open.items, ['Account settings', 'Help DOCX', 'Sign out']);
  assert.equal(open.hrefs[0], '#akun');
  // CA-12: buku panduan sesuai peran diunduh lewat endpoint bersesi, bukan dari docs/.
  assert.equal(open.hrefs[1], 'helpManual.php');
  assert.equal(open.download, true);
  assert.match(open.hrefs[2], /^auth\.php\?logout=true&.*csrf=/);

  await page.key('Escape', 'Escape', 27);
  assert.equal(await page.eval(() => document.getElementById('meMenu').hidden), true, 'Escape menutup menu');
  assert.deepEqual(appErrors(), []);
});

test('Pengaturan akun terbuka dari menu untuk semua peran', async () => {
  await fresh(page, server, { as: 'admin' });
  await page.click('#meMenuBtn');
  await page.click('#meMenu a[href="#akun"]');
  await page.waitFor(() => document.getElementById('appSheet')?.dataset.route === 'akun', { timeout: 15000 });
  assert.equal(await routeOf(), 'akun');

  const view = await page.eval(() => ({
    heading: document.querySelector('#appSheet h1')?.textContent.trim() || '',
    name: document.getElementById('acctName')?.value || '',
    pwStart: document.getElementById('pwStart')?.textContent.trim() || '',
    avatar: !!document.getElementById('acctAvatar'),
    role: document.querySelector('.account-profile .small.muted')?.textContent || '',
    menuHidden: document.getElementById('meMenu').hidden,
  }));
  assert.equal(view.heading, 'Account settings');
  assert.equal(view.name, 'admin');
  assert.match(view.pwStart, /Change password/);
  assert.equal(view.avatar, true);
  assert.match(view.role, /Admin/);
  assert.equal(view.menuHidden, true, 'menu tertutup setelah memilih halaman');
  assert.deepEqual(appErrors(), []);

  // Pengunjung tidak punya tautan menu di navigasi, tetapi rute #akun tetap bisa dibuka.
  await fresh(page, server, { as: 'visitor' });
  assert.ok(!(await page.eval(() => [...document.querySelectorAll('.shell-nav a[data-route]')].map((a) => a.dataset.route))).includes('akun'));
  await visit('akun');
  assert.equal(await page.eval(() => document.getElementById('acctName')?.value), 'opr.cdu03');
  assert.deepEqual(appErrors(), []);
});

test('ubah nama pengguna memperbarui sidebar tanpa muat ulang', async () => {
  await fresh(page, server, { as: 'admin' });
  await visit('akun');

  await page.type('#acctName', 'admin.baru');
  await page.eval(() => document.getElementById('acctNameForm').requestSubmit());
  const state = await page.waitFor(() => {
    const label = document.querySelector('#meWho .me-name')?.textContent.trim();
    return label === 'admin.baru' ? {
      label,
      session: window.ATLAS_SESSION?.username,
      saved: document.getElementById('acctName')?.value,
    } : null;
  }, { timeout: 15000 });

  assert.equal(state.label, 'admin.baru');
  assert.equal(state.session, 'admin.baru');
  assert.equal(state.saved, 'admin.baru');
  assert.deepEqual(appErrors(), []);
});

test('ganti kata sandi: verifikasi sandi sekarang lalu dua kolom sandi baru', async () => {
  await fresh(page, server, { as: 'admin' });
  await visit('akun');

  await page.click('#pwStart');
  await page.waitFor(() => !!document.getElementById('pwCurrent'), { timeout: 10000 });

  await page.type('#pwCurrent', 'SandiSalah#2026');
  await page.eval(() => document.getElementById('pwForm').requestSubmit());
  const wrong = await page.waitFor(() => {
    const err = document.getElementById('pwErr');
    return err && !err.hidden ? err.textContent.trim() : null;
  }, { timeout: 15000 });
  assert.match(wrong, /Current password is incorrect/);

  await page.type('#pwCurrent', ACCOUNTS.admin[1]);
  await page.eval(() => document.getElementById('pwForm').requestSubmit());
  await page.waitFor(() => !!document.getElementById('pwNew'), { timeout: 15000 });

  await page.type('#pwNew', 'BaruAdmin#2026');
  await page.type('#pwConfirm', 'BedaAdmin#2026');
  await page.eval(() => document.getElementById('pwForm').requestSubmit());
  const mismatch = await page.waitFor(() => {
    const err = document.getElementById('pwErr');
    return err && !err.hidden ? err.textContent.trim() : null;
  }, { timeout: 15000 });
  assert.match(mismatch, /do not match/);

  await page.type('#pwConfirm', 'BaruAdmin#2026');
  await page.eval(() => document.getElementById('pwForm').requestSubmit());
  await page.waitFor(() => !!document.getElementById('pwStart'), { timeout: 15000 });

  // Sandi baru harus bisa dipakai untuk masuk sungguhan.
  await page.clearCookies();
  const session = await loginForm('admin', 'BaruAdmin#2026');
  assert.equal(session.username, 'admin');
  assert.equal(session.status, 'approved');
  // Dua permintaan sandi salah memang dijawab 422; catatan resource itu wajar.
  assert.deepEqual(appErrors().filter((e) => !/422 .*accountController\.php/.test(e)), []);
});

test('lupa kata sandi mengirim permintaan dan admin menandainya selesai', async () => {
  await fresh(page, server, { as: null, route: null });
  await page.goto(server.baseUrl + '/index.php?mode=reset');

  const form = await page.eval(() => ({
    title: document.querySelector('.auth-sub')?.textContent.trim() || '',
    reset: !!document.getElementById('resetForm'),
    pass: !!document.getElementById('inputPass'),
    tabs: document.querySelectorAll('.auth .tabs a').length,
    submit: document.querySelector('#resetForm button[type="submit"]')?.textContent.trim() || '',
  }));
  assert.equal(form.title, 'Forgot password');
  assert.equal(form.reset, true);
  assert.equal(form.pass, false, 'hanya field nama pengguna yang tampil');
  assert.equal(form.tabs, 0, 'tab Masuk/Minta akses disembunyikan');
  assert.match(form.submit, /^Request password reset/);

  await page.type('#resetUser', 'admin');
  await page.eval(() => document.getElementById('resetForm').requestSubmit());

  const sent = await page.waitFor(() => {
    const notice = document.querySelector('.auth-form .notice');
    return notice ? notice.textContent.trim() : null;
  }, { timeout: 15000 });
  assert.equal(sent, 'Request sent. An admin will set a new password and share it with you.');
  assert.equal(await page.eval(() => !!document.getElementById('resetForm')), false);
  assert.equal(await page.eval(() => !!document.querySelector('.auth-form a[href="index.php"]')), true);

  // Admin melihat permintaan itu dan dapat menandainya selesai.
  await loginForm(ACCOUNTS.admin[0], ACCOUNTS.admin[1]);
  await visit('pengguna');
  const queue = await page.waitFor(() => {
    const section = document.querySelector('section[aria-label="Password reset requests"]');
    if (!section) return null;
    return {
      text: section.textContent.replace(/\s+/g, ' ').trim(),
      rows: section.querySelectorAll('tbody tr').length,
      done: !!section.querySelector('button[data-reset-done]'),
      apply: !!section.querySelector('button[data-reset-apply]'),
    };
  }, { timeout: 15000 });
  assert.equal(queue.rows, 1);
  assert.match(queue.text, /admin/);
  assert.equal(queue.done, true);
  assert.equal(queue.apply, true);

  await page.click('button[data-reset-done]');
  await page.waitFor(() => {
    const backdrop = document.querySelector('.atlas-dialog-backdrop');
    return !!(backdrop && !backdrop.hidden && backdrop.querySelector('[data-dialog-ok]'));
  }, { timeout: 10000 });
  await page.click('[data-dialog-ok]');
  await page.waitFor(() => !document.querySelector('section[aria-label="Password reset requests"]'), { timeout: 15000 });
  assert.equal(await page.eval(() => !!document.querySelector('#resetTable')), false);
  assert.deepEqual(appErrors(), []);
});
