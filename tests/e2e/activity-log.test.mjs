// Uji halaman Log aktivitas: hanya admin, filter berjalan, detail bisa dibuka,
// dan tautan ekspor CSV tersedia. Berjalan di salinan aplikasi terisolasi.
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

const appErrors = () => page.consoleErrors().filter((e) => !/favicon\.ico/.test(e));
const rows = () => page.eval(() => [...document.querySelectorAll('.log-table tbody tr.log-row')].map((tr) => ({
  text: tr.textContent.trim(),
  category: tr.children[2]?.textContent.trim() || '',
  user: tr.children[1]?.textContent.trim() || '',
})));

test('admin melihat log aktivitas, filter kategori, dan detail', async () => {
  await fresh(page, server, { as: 'admin', route: 'log' });

  const nav = await page.eval(() => {
    const link = document.querySelector('.shell-nav a[data-route="log"]');
    return link ? { label: link.textContent.trim(), current: link.getAttribute('aria-current') } : null;
  });
  assert.ok(nav, 'menu Log aktivitas harus ada untuk admin');
  assert.match(nav.label, /Log aktivitas/i);
  assert.equal(nav.current, 'page');

  await page.waitFor(() => document.querySelectorAll('.log-table tbody tr.log-row').length > 0, { timeout: 15000 });

  const head = await page.eval(() => ({
    title: document.querySelector('.log-view h1')?.textContent.trim(),
    sub: document.querySelector('.log-view .title-row .sub')?.textContent.trim() || '',
    csv: document.querySelector('#logCsv')?.getAttribute('href') || '',
    card: document.querySelector('.log-results')?.classList.contains('page-table'),
  }));
  assert.equal(head.title, 'Log aktivitas');
  assert.match(head.sub, /aktivitas dalam 24 jam terakhir/);
  assert.match(head.csv, /activityLogController\.php\?/);
  assert.match(head.csv, /format=csv/);
  assert.equal(head.card, true, 'daftar log harus memakai kartu yang bisa digulir');

  const all = await rows();
  assert.ok(all.every((r) => r.user.includes('admin')), 'baris awal harus berisi pengguna yang login');
  assert.ok(all.some((r) => /Masuk berhasil/.test(r.text)), 'login admin harus tercatat');

  // Filter kategori: pilih "Masuk & sesi" dan pastikan hanya kategori itu tampil.
  await page.eval(() => { const s = document.getElementById('logCat'); s.value = 'auth'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitFor(() => [...document.querySelectorAll('.log-table tbody tr.log-row')].every((tr) => /Masuk & sesi/.test(tr.children[2].textContent)), { timeout: 15000 }, 'filter kategori');
  assert.ok((await rows()).length > 0, 'filter auth harus tetap menampilkan catatan login');

  // Filter pencarian yang tidak cocok memberi keadaan kosong.
  await page.type('#logQ', 'zzz-tidak-ada-999');
  await page.waitFor(() => !!document.querySelector('.log-results .empty'), { timeout: 15000 }, 'pencarian kosong');
  await page.click('#logReset');
  await page.waitFor(() => document.querySelectorAll('.log-table tbody tr.log-row').length > 0, { timeout: 15000 });

  // Detail JSON dapat dibuka dan memuat tindakan mentah.
  await page.click('[data-log-detail]');
  await page.waitFor(() => !!document.querySelector('tr.log-detail'), { timeout: 10000 });
  const detail = await page.eval(() => document.querySelector('tr.log-detail')?.textContent || '');
  assert.match(detail, /login\.success/);
  await page.click('[data-log-detail]');
  await page.waitFor(() => !document.querySelector('tr.log-detail'), { timeout: 10000 });

  assert.deepEqual(appErrors(), []);
});

test('peran non-admin tidak melihat menu dan dialihkan dari #log', async () => {
  await fresh(page, server, { as: 'contributor' });

  const nav = await page.eval(() => !!document.querySelector('.shell-nav a[data-route="log"]'));
  assert.equal(nav, false, 'kontributor tidak boleh melihat menu Log aktivitas');

  await page.eval(() => { location.hash = '#log'; });
  await page.waitFor(() => document.getElementById('appSheet')?.dataset.route === 'ringkasan', { timeout: 10000 }, 'pengalihan rute');
  assert.deepEqual(appErrors(), []);
});
