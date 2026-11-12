// Uji e2e paritas fitur dengan aplikasi 14.8.0 (plan 2026-11-07): Ringkasan gabungan.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh } from '../lib/app.mjs';

let ctx, page;
before(async () => { ctx = await setup(); page = ctx.page; });
after(async () => { await page?.close(); await ctx?.server.stop(); });
beforeEach(() => page.clearErrors());
const noErrors = () => assert.deepEqual(page.consoleErrors(), []);
const sheetText = () => page.eval(() => document.getElementById('sheet').textContent);
const headings = () => page.eval(() => [...document.querySelectorAll('#sheet .panel-head h2')].map((h) => h.textContent.trim()));

test('dashboardShowsAllCards', async () => {
  await fresh(page, { as: 'admin', route: 'ringkasan', clock: '2026-11-07T09:00:00' });
  await page.waitFor(() => document.querySelectorAll('#kpiRow .kpi').length === 8);
  const kpi = await page.eval(() => [...document.querySelectorAll('#kpiRow .kpi')].map((k) => k.textContent.replace(/\s+/g, ' ').trim()));
  assert.ok(kpi.some((t) => t.includes('Temuan') && t.includes('7 terbuka, 8 lewat tenggat')), JSON.stringify(kpi));
  assert.ok(kpi.some((t) => t.includes('Scene panorama') && t.includes('12 punya GPS · 4 area')));
  assert.ok(kpi.some((t) => t.includes('Rata-rata skor simulasi') && t.includes('86%') && t.includes('9 lulus · 3 tidak lulus')));
  const h = await headings();
  for (const title of ['Perlu ditindak', 'Temuan per status', 'Tag per scene (8 teratas)', 'Pengguna per peran', 'Performa simulasi', 'Dokumen tersimpan', 'Aktivitas terbaru']) {
    assert.ok(h.includes(title), `judul "${title}" tidak ada: ${JSON.stringify(h)}`);
  }
  assert.equal(h.includes('Belum selesai per area'), false);
  assert.equal(h.includes('Scene dan posisi temuan'), false);
  assert.equal(await page.eval(() => document.querySelectorAll('#activity li').length), 10);
  assert.match(await sheetText(), /Pompa umpan P-101A\/B/);   // tag per scene teratas
  assert.match(await page.eval(() => document.querySelector('#pendingNotice').textContent), /3 akun menunggu persetujuan/);
  noErrors();
});

test('dashboardVisitorHidesUsers', async () => {
  await fresh(page, { as: 'visitor', route: 'ringkasan' });
  await page.waitFor(() => document.querySelectorAll('#kpiRow .kpi').length === 8);
  const h = await headings();
  assert.equal(h.includes('Pengguna per peran'), false);
  assert.equal(await page.eval(() => !!document.querySelector('#pendingNotice')), false);
  noErrors();
});

test('dashboardEmptyStates', async () => {
  await fresh(page, { as: 'admin', route: 'ringkasan' });
  await page.eval(async () => {
    for (const t of ['observations', 'observation_status_history', 'procedure_runs', 'rp_report_log']) AtlasStore.table(t).removeWhere(() => true);
    await AtlasStore.flush();
  });
  await page.eval(() => { location.hash = '#temuan'; });
  await page.waitFor(() => document.getElementById('sheet')?.dataset.route === 'temuan');
  await page.eval(() => { location.hash = '#ringkasan'; });
  await page.waitFor(() => document.getElementById('sheet')?.dataset.route === 'ringkasan' && document.querySelector('#kpiRow'));
  assert.match(await page.eval(() => document.querySelector('[aria-labelledby="h-status"]').textContent), /Belum ada data\./);
  assert.match(await page.eval(() => document.querySelector('[aria-labelledby="h-simperf"]').textContent), /Belum ada run simulasi\./);
  assert.match(await page.eval(() => document.querySelector('[aria-labelledby="h-docs"]').textContent), /Belum ada dokumen tersimpan\./);
  noErrors();
});
