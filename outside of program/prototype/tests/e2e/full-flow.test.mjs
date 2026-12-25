// Alur demo klien dari awal sampai akhir dalam satu sesi browser: semua langkah memakai klik dan isian
// sungguhan, dan konsol harus bersih sepanjang alur.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup, fresh, toastText, ACCOUNTS } from '../lib/app.mjs';
import { PROTO_DIR } from '../lib/server.mjs';

let ctx, page;
before(async () => { ctx = await setup(); page = ctx.page; });
after(async () => { await page?.close(); await ctx?.server.stop(); });
const FX = (n) => join(PROTO_DIR, 'tests/fixtures', n);
const PHOTO = join(PROTO_DIR, 'assets/photos/refinery-tanks-2.jpg');
const go = async (r) => { await page.eval((r) => { location.hash = '#' + r; }, r); await page.waitFor((r) => document.getElementById('sheet')?.dataset.route === r, { timeout: 20000 }, r); };
const viewerOn = (code) => page.waitFor((c) => window.AtlasViewer && AtlasViewer.loaded && AtlasViewer.current().scene.scene_id === c, { timeout: 20000 }, code);
const clickPano = async (dx, dy) => { const b = await page.center('#pano'); await page.clickAt(b.x + dx, b.y + dy); };
const sheetText = () => page.eval(() => document.getElementById('sheet').textContent);
const confirmOk = async () => { await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden); await page.click('.atlas-dialog [data-dialog-ok]'); };

async function loginViaForm(as) {
  const [u, p] = ACCOUNTS[as];
  await page.waitFor(() => document.querySelector('#loginF'));
  await page.type('#u', u);
  await page.type('#p', p);
  await page.click('#loginF button[type=submit]');
  await page.waitFor(() => document.getElementById('sheet')?.dataset.route === 'ringkasan', { timeout: 15000 });
}

test('clientDemoFlow', async () => {
  await fresh(page, { as: null });
  await loginViaForm('admin');

  // 1. Scene baru dari foto 360° milik klien (fixture ber-EXIF)
  await go('scene');
  await page.click('#sceneNew');
  await page.waitFor(() => document.querySelector('#sf-file'));
  await page.setFiles('#sf-file', [FX('pano-exif.jpg')]);
  await page.waitFor(() => document.querySelector('#sfUseExif') && !document.querySelector('#sfUseExif').hidden, { timeout: 20000 });
  // Koordinat dipilih dulu di peta, lalu dibaca ulang dari EXIF dan dibandingkan sebelum diganti.
  const m = await page.center('#sfMap');
  await page.clickAt(m.x + 25, m.y - 15);
  await page.waitFor(() => /^-?\d+\.\d{6}$/.test(document.querySelector('#sf-latitude').value));
  await page.click('#sfReadExif');
  await page.waitFor(() => document.querySelector('#sfExifHint').textContent.startsWith('EXIF terbaca: GPS -1.240100, 116.813300'));
  await page.click('#sfUseExif');
  await page.waitFor(() => document.querySelector('#exifCompare') && document.querySelectorAll('#exifMapImg .map-pin').length === 1);
  await page.click('#exifOverwrite');
  await page.waitFor(() => document.querySelector('#sfExifHint').textContent.startsWith('Koordinat & tanggal gambar diterapkan.'));
  assert.equal(await page.eval(() => document.querySelector('#sf-latitude').value), '-1.240100');
  await page.type('#sf-area', 'Tangki timbun');
  await page.type('#sf-sceneId', 'TK-09');
  await page.type('#sf-title', 'Manifold tangki demo');
  await page.click('#sceneForm button[type=submit]');
  assert.equal(await toastText(page), 'Scene berhasil ditambahkan.');
  await page.waitFor(() => document.querySelector('#sceneOpenViewer'));
  await page.click('#sceneOpenViewer');
  await viewerOn('TK-09');

  // 2. Putar, lalu tag dengan titik PI
  await page.eval(() => AtlasViewer.pannellum.lookAt(0, 40, 100, false));
  await page.waitFor(() => Math.abs(AtlasViewer.current().yaw - 40) < 1);
  await page.click('#addTag');
  await page.waitFor(() => document.querySelector('.pano.placing'));
  await clickPano(40, 30);
  await page.waitFor(() => document.querySelector('#tagForm'));
  await page.type('#tf-label', 'P-901');
  await page.type('#tf-pi_tag', 'TK.FI9010.PV');
  await page.type('#tf-pi_unit', 'm3/h');
  await page.click('#tagForm button[type=submit]');
  assert.equal(await toastText(page), 'Tag berhasil ditambahkan.');
  await page.waitFor(() => /\d/.test(document.querySelector('#piValue')?.textContent || ''), { timeout: 15000 });
  await page.waitFor(() => [...document.querySelectorAll('#panoView .hs-tag')].some((d) => d.querySelector('.hot')?.textContent === 'P-901' && /\d.* m3\/h$/.test(d.querySelector('.pi-badge')?.textContent || '')), { timeout: 15000 });

  // 3. Temuan dengan lampiran foto
  await page.click('#addObs');
  await page.waitFor(() => document.querySelector('.pano.placing'));
  await clickPano(-60, 40);
  await page.waitFor(() => document.querySelector('#obsForm'));
  await page.type('#of-title', 'Rembesan di flange manifold demo');
  await page.setFiles('#of-media', [PHOTO]);
  await page.waitFor(() => document.querySelectorAll('#obsForm .att img').length === 1);
  await page.click('#obsForm button[type=submit]');
  assert.equal(await toastText(page), 'Observation berhasil ditambahkan.');

  // 4. Tautan ke CDU-01, ikuti, lalu kembali
  await page.click('#addLink');
  await page.waitFor(() => document.querySelector('.pano.placing'));
  await clickPano(0, 60);
  await page.waitFor(() => document.querySelector('#linkForm'));
  await page.eval(() => { const s = document.querySelector('#lf-target'); s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.type('#lf-label', 'Ke pompa umpan');
  await page.click('#linkForm button[type=submit]');
  assert.equal(await toastText(page), 'Nav link berhasil ditambahkan.');
  await page.waitFor(() => [...document.querySelectorAll('.hs-link .hot')].some((b) => b.textContent === 'Ke pompa umpan'));
  await page.eval(() => [...document.querySelectorAll('.hs-link .hot')].find((b) => b.textContent === 'Ke pompa umpan').click());
  await viewerOn('CDU-01');
  const newId = await page.eval(() => AtlasStore.table('scenes').find((s) => s.scene_id === 'TK-09').id);
  await page.eval((id) => { const s = document.querySelector('#scenePick'); s.value = String(id); s.dispatchEvent(new Event('change', { bubbles: true })); }, newId);
  await viewerOn('TK-09');

  // 5. Pandangan awal dan utara
  await page.eval(() => AtlasViewer.pannellum.lookAt(-5, 75, 100, false));
  await page.waitFor(() => Math.abs(AtlasViewer.current().yaw - 75) < 1);
  await page.click('#setDefaultView');
  assert.equal(await toastText(page), 'Scene berhasil diperbarui.');
  await page.click('#setNorth');
  assert.equal(await toastText(page), 'Scene berhasil diperbarui.');
  await page.waitFor(() => document.querySelectorAll('.pano-foot .hz-card').length === 4);

  // 6. Data baru terlihat di layar lain
  await go('ringkasan');
  assert.equal(await page.eval(() => document.querySelector('#navScope').textContent), '13 scene di 4 area');
  await page.waitFor(() => document.querySelectorAll('#kpiRow .kpi').length === 8);
  assert.match(await page.eval(() => [...document.querySelectorAll('#kpiRow .kpi')].find((k) => k.textContent.includes('Scene panorama')).textContent), /13/);
  assert.match(await page.eval(() => document.querySelector('#activity').textContent), /Temuan baru: Rembesan di flange manifold demo/);
  await go('temuan');
  assert.match(await sheetText(), /Rembesan di flange manifold demo/);
  await page.eval(() => { const s = document.querySelector('#obsArea'); s.value = 'Tangki timbun'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitFor(() => document.querySelector('#obsArea')?.value === 'Tangki timbun');
  assert.ok(await page.eval(() => [...document.querySelectorAll('#obsTable tbody tr .plate')].every((p) => p.textContent.startsWith('TK-'))));
  assert.match(await page.eval(() => document.querySelector('#obsTable').textContent), /Rembesan di flange manifold demo/);
  await go('tag');
  assert.match(await sheetText(), /P-901/);
  await go('tautan');
  assert.match(await sheetText(), /TK-09/);
  await go('scene');
  assert.match(await sheetText(), /Manifold tangki demo/);

  // 7. Simulasi SIM-01 sampai selesai
  await go('prosedur');
  await page.click('#psTable tr[data-sel="SIM-01"]');
  await page.waitFor(() => document.querySelector('#psStart')?.dataset.id === 'SIM-01');
  await page.click('#psStart');
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && document.querySelector('#runPanel'), { timeout: 20000 });
  const steps = await page.eval(() => AtlasProcedureRun.current().scenario.steps.length);
  for (let i = 0; i < steps; i++) {
    await page.eval((i) => { const s = AtlasProcedureRun.current().scenario.steps[i]; if (String(AtlasViewer.current().scene.id) !== String(s.sceneId)) AtlasViewer.open(Number(s.sceneId)); }, i);
    await page.waitFor((i) => AtlasViewer.loaded && String(AtlasViewer.current().scene.id) === String(AtlasProcedureRun.current().scenario.steps[i].sceneId), { timeout: 20000 }, i);
    await page.eval((i) => { const s = AtlasProcedureRun.current().scenario.steps[i]; AtlasViewer.lookAt(Number(s.hotspot.yaw), Number(s.hotspot.pitch)); }, i);
    await page.waitFor((i) => document.querySelector(`.hs-step[data-id="${i}"] .hot`), {}, i);
    await page.eval((i) => document.querySelector(`.hs-step[data-id="${i}"] .hot`).click(), i);
    await page.waitFor(() => document.querySelector('#runTasks [data-task]'));
    const idx = await page.eval((i) => AtlasProcedureRun.current().scenario.steps[i].tasks.findIndex((t) => t.correct), i);
    await page.click(`#runTasks [data-task="${idx}"]`);
  }
  await page.click('#runFinish');
  await page.waitFor(() => document.querySelector('#runResult'));
  assert.match(await page.eval(() => document.querySelector('#runResult').textContent), /100%/);
  assert.equal(await toastText(page), 'Hasil simulasi berhasil disimpan.');
  await page.click('#runBack');
  await page.waitFor(() => document.getElementById('sheet')?.dataset.route === 'prosedur');

  // 8. PDF dan email simulasi
  await go('laporan');
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1', { timeout: 15000 });
  assert.match(await page.eval(() => document.querySelector('#rpPreview').contentDocument.body.textContent), /Rembesan di flange manifold demo/);
  const dir = mkdtempSync(join(tmpdir(), 'atlas-flow-'));
  await page.allowDownloads(dir);
  await page.click('#rpPdf');
  assert.equal(await toastText(page, { timeout: 30000 }), 'PDF laporan berhasil diunduh.');
  await page.waitFor(() => true);
  for (let i = 0; i < 100 && !readdirSync(dir).some((f) => f.endsWith('.pdf')); i++) await new Promise((r) => setTimeout(r, 100));
  const pdf = readdirSync(dir).find((f) => f.endsWith('.pdf'));
  assert.ok(pdf, 'PDF terunduh');
  assert.equal(readFileSync(join(dir, pdf)).subarray(0, 5).toString('latin1'), '%PDF-');
  await page.click('#rpSend');
  assert.match(await toastText(page, { timeout: 30000 }), /^Email berhasil dikirim ke 2 penerima \(dengan lampiran .+\.pdf\) \(simulasi\)\.$/);

  // 9. Setujui satu akun
  await go('pengguna');
  const pendingId = await page.eval(() => AtlasStore.table('users').find((u) => u.username === 'magang.tk01').id);
  await page.click(`[data-approve="${pendingId}"]`);
  assert.equal(await toastText(page), 'Akun berhasil diperbarui.');

  // 10. Muat ulang: semuanya tetap ada
  await page.reload();
  await page.waitFor(() => window.AtlasShell && AtlasShell.ready);
  page.__toastSeq = await page.eval(() => window.__atlasToastSeq || 0);   // penghitung toast mulai ulang setelah muat ulang
  const kept = await page.eval(() => ({
    scene: !!AtlasStore.table('scenes').find((s) => s.scene_id === 'TK-09' && String(s.panorama).startsWith('idb:')),
    tag: !!AtlasStore.table('tags').find((t) => t.label === 'P-901' && t.pi_tag === 'TK.FI9010.PV'),
    obs: !!AtlasStore.table('observations').find((o) => o.title === 'Rembesan di flange manifold demo'),
    link: !!AtlasStore.table('nav_links').find((l) => l.label === 'Ke pompa umpan'),
    run: AtlasStore.table('procedure_runs').filter((r) => r.scenario_id === 'SIM-01' && r.score === 100).length > 0,
    mail: AtlasStore.table('rp_outbox').all().length,
    approved: AtlasStore.table('users').find((u) => u.username === 'magang.tk01').status,
  }));
  assert.deepEqual(kept, { scene: true, tag: true, obs: true, link: true, run: true, mail: 1, approved: 'approved' });
  await go('viewer');
  await page.eval((id) => AtlasViewer.open(id), newId);
  await viewerOn('TK-09');
  assert.ok(Math.abs((await page.eval(() => AtlasViewer.current().yaw)) - 75) < 1, 'pandangan awal tersimpan');

  // 11. Pengunjung tidak melihat tombol tulis
  await page.click('#logoutBtn');
  await loginViaForm('visitor');
  for (const r of ['tag', 'tautan', 'scene', 'pengguna']) {
    await page.eval((r) => { location.hash = '#' + r; }, r);
    await page.waitFor(() => location.hash === '#ringkasan' && document.getElementById('sheet')?.dataset.route === 'ringkasan');
  }
  for (const r of ['viewer', 'temuan', 'laporan', 'prosedur']) {
    await go(r);
    if (r === 'viewer') await page.waitFor(() => AtlasViewer.loaded, { timeout: 20000 });
    const writable = await page.eval(() => [...document.querySelectorAll('#addTag, #addObs, #addLink, #setNorth, #setDefaultView, #rpSend, #rpSave, #psNew, #linkAdd, [data-requires="write"], [data-requires="admin"]')].filter((el) => el.offsetParent !== null).map((el) => el.id || el.textContent.trim()));
    assert.deepEqual(writable, [], 'tombol tulis di ' + r);
  }

  // 12. Kembalikan ke data contoh: scene baru hilang
  await page.click('#logoutBtn');
  await loginViaForm('admin');
  await page.click('#resetBtn');
  await confirmOk();
  await page.waitFor(() => document.querySelector('#loginF'));
  assert.equal(await toastText(page), 'Data contoh berhasil dipulihkan.');
  await loginViaForm('admin');
  assert.equal(await page.eval(() => document.querySelector('#navScope').textContent), '12 scene di 4 area');
  assert.equal(await page.eval(() => !!AtlasStore.table('scenes').find((s) => s.scene_id === 'TK-09')), false);

  assert.deepEqual(page.consoleErrors(), []);
});
