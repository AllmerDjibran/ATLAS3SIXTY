import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup, fresh, toastText } from '../lib/app.mjs';
import { REPO_ROOT, PROTO_DIR } from '../lib/server.mjs';

let ctx, page;
before(async () => { ctx = await setup(); page = ctx.page; });
after(async () => { await page?.close(); await ctx?.server.stop(); });
beforeEach(() => page.clearErrors());
const noErrors = () => assert.deepEqual(page.consoleErrors(), []);
const sheetReady = (r) => page.waitFor((r) => document.getElementById('sheet')?.dataset.route === r, { timeout: 15000 }, r);
const go = async (r) => { await page.eval((r) => { location.hash = '#' + r; }, r); await sheetReady(r); };
async function download(trigger) {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-dl-'));
  await page.allowDownloads(dir);
  await trigger();
  const end = Date.now() + 10000;
  while (Date.now() < end) {
    // Chrome bisa menulis nama sementara (mis. downloads.htm) lalu mengganti namanya: tunggu nama final yang bisa dibaca.
    const f = readdirSync(dir).filter((x) => !x.endsWith('.crdownload') && x !== 'downloads.htm');
    if (f.length) {
      await new Promise((r) => setTimeout(r, 200));
      try { return { name: f[0], text: readFileSync(join(dir, f[0]), 'utf8') }; } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('unduhan tidak muncul');
}
const XSS = '<img src=x onerror="window.__xss=1">';

test('overdueSentenceMatchesData', async () => {
  await fresh(page, { as: 'admin', route: 'ringkasan', clock: '2026-10-29T14:32:00' });
  await page.eval(() => AtlasShell.refresh());
  await sheetReady('ringkasan');
  assert.match(await page.eval(() => document.querySelector('#sheet .title-row .sub').textContent), /^2 temuan lewat tenggat: Korosi eksternal di kaki tangki T-22 sisi barat \(5 hari\) dan Rembesan di seal mekanikal P-101B \(2 hari\)\./);
  assert.equal(await page.eval(() => document.querySelectorAll('#queue .queue-row').length), 6);
  assert.match(await page.eval(() => document.querySelector('#pendingNotice').textContent), /3 akun menunggu persetujuan/);
  // Baris cakrawala per scene dihapus dari Ringkasan (keputusan pemilik 2026-11-07); kartu KPI asli kembali.
  assert.equal(await page.eval(() => document.querySelectorAll('#kpiRow .kpi').length), 8);
  noErrors();
});

test('queueTitleOpensViewerAtObservation', async () => {
  await fresh(page, { as: 'admin', route: 'ringkasan' });
  await page.click('#queue .queue-row:first-child .qlink');
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && document.querySelector('#inspector').textContent.includes('Korosi eksternal'), { timeout: 20000 });
  noErrors();
});

test('recordObservationButtonOpensPlacement', async () => {
  await fresh(page, { as: 'contributor', route: 'ringkasan' });
  await page.click('#recordObs');
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && document.querySelector('.pano.placing'), { timeout: 20000 });
  noErrors();
});

test('newObservationAppearsInQueueAndList', async () => {
  await fresh(page, { as: 'admin', route: 'ringkasan', clock: '2026-10-29T10:00:00' });
  await page.eval(() => atlasApi('observationController.php', { method: 'POST', form: { action: 'save', title: 'Gasket bocor di P-301', scene_id: '10', pitch: '-5', yaw: '20', status: 'Open', type: 'Leak / Spill', due_date: '2026-10-28', description: '' } }));
  await page.eval(() => AtlasShell.refresh());
  await sheetReady('ringkasan');
  assert.match(await page.eval(() => document.querySelector('#queue').textContent), /Gasket bocor di P-301/);
  assert.match(await page.eval(() => document.querySelector('#sheet .title-row .sub').textContent), /^3 temuan lewat tenggat/);
  await go('temuan');
  assert.match(await page.eval(() => document.querySelector('#obsTable').textContent), /Gasket bocor di P-301/);
  assert.equal(await page.eval(() => document.querySelector('#navObsCount').textContent), '12');
  noErrors();
});

test('statusChangeMovesBetweenTabs', async () => {
  await fresh(page, { as: 'admin', route: 'temuan' });
  await page.click('#obsTable tr[data-sel="2"]');
  await page.waitFor(() => document.querySelector('#obsDetail h2').textContent.includes('Rembesan di seal mekanikal'));
  await page.eval(() => { const s = document.querySelector('#detStatus'); s.value = 'Closed'; });
  await page.click('#detSaveStatus');
  assert.equal(await toastText(page), 'Status observation berhasil diperbarui.');
  await page.waitFor(() => document.querySelector('[data-tab="selesai"] .n').textContent === '6' && document.querySelector('[data-tab="aktif"] .n').textContent === '10');
  assert.equal(await page.eval(() => document.querySelector('[data-tab="semua"]').getAttribute('aria-selected')), 'true');
  await page.click('[data-tab="selesai"]');
  await page.waitFor(() => !!document.querySelector('#obsTable tr[data-sel="2"][aria-selected="true"]'));
  assert.match(await page.eval(() => document.querySelector('#obsDetail').textContent), /Selesai oleh admin/);
  noErrors();
});

test('searchFiltersAndClearRestores', async () => {
  await fresh(page, { as: 'admin', route: 'temuan' });
  await page.type('#obsQ', 'zzz-tidak-ada');
  await page.waitFor(() => document.querySelector('#obsEmpty'));
  await page.click('#obsClear');
  await page.waitFor(() => document.querySelectorAll('#obsTable tbody tr').length === 11);
});

test('csvDownloadContainsRows', async () => {
  await fresh(page, { as: 'admin', route: 'temuan' });
  // CSV mengikuti baris yang tampil (tab dan filter); tab Semua berisi ke-16 temuan.
  await page.click('[data-tab="semua"]');
  await page.waitFor(() => document.querySelectorAll('#obsTable tbody tr').length === 16);
  const f = await download(() => page.click('#obsCsv'));
  assert.match(f.name, /^temuan-.*\.csv$/);
  const lines = f.text.trim().split('\r\n');
  assert.equal(lines.length, 17);
  assert.match(lines[0], /ID temuan/);
});

test('observationLightboxFromList', async () => {
  await fresh(page, { as: 'admin', route: 'temuan' });
  const photo = join(PROTO_DIR, 'assets/photos/refinery-tanks-2.jpg');
  const path = await page.eval(async () => { const f = await (await fetch('assets/photos/refinery-tanks-2.jpg')).blob(); const r = await atlasApi('observationController.php', { method: 'POST', form: { action: 'upload_media' }, files: { media: new File([f], 'foto.jpg', { type: 'image/jpeg' }) } }); return r.path; });
  await page.eval((p) => atlasApi('observationController.php', { method: 'POST', form: { action: 'save', id: '2', title: 'Rembesan di seal mekanikal P-101B', scene_id: '1', pitch: '-5', yaw: '24', status: 'Open', type: 'Leak / Spill', pic: 'Tim Rotating', due_date: '2026-10-27', description: 'x', has_media_field: '1', media_paths: [p] } }), path);
  await page.eval(() => AtlasShell.refresh());
  await sheetReady('temuan');
  await page.click('#obsTable tr[data-sel="2"]');
  await page.waitFor(() => document.querySelector('#obsDetail [data-lightbox]'));
  await page.click('#obsDetail [data-lightbox]');
  await page.waitFor(() => !document.querySelector('.atlas-lightbox').hidden);
  assert.ok(existsSync(photo));
  noErrors();
});

test('editFromListOpensViewerForm', async () => {
  await fresh(page, { as: 'admin', route: 'temuan' });
  await page.click('#obsTable tr[data-sel="3"]');
  await page.waitFor(() => document.querySelector('#detEdit'));
  await page.click('#detEdit');
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && document.querySelector('#of-title')?.value === 'Penutup peephole F-101 tidak terkunci', { timeout: 20000 });
  noErrors();
});

test('deleteFromList', async () => {
  await fresh(page, { as: 'admin', route: 'temuan' });
  await page.click('#obsTable tr[data-sel="6"]');
  await page.click('#detDelete');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  await page.click('.atlas-dialog [data-dialog-ok]');
  assert.equal(await toastText(page), 'Observation berhasil dihapus.');
  await page.waitFor(() => !document.querySelector('#obsTable tr[data-sel="6"]'));
});

test('tagStagingSaveAll', async () => {
  await fresh(page, { as: 'admin', route: 'tag' });
  await page.type('[data-edit="1"][data-k="description"]', 'Pompa umpan crude A (utama)');
  await page.type('[data-edit="2"][data-k="model"]', 'OHH 6x4-13B');
  await page.waitFor(() => !document.querySelector('#stageBar').hidden && document.querySelector('#stageBar').textContent.includes('2 perubahan'));
  assert.equal(await page.eval(() => document.querySelectorAll('.cell-edit.changed').length), 2);
  await page.click('#stageSave');
  assert.equal(await toastText(page), 'Tag berhasil diperbarui (2 baris).');
  await page.waitFor(() => document.querySelector('#stageBar').hidden && !document.querySelector('.cell-edit.changed'));
  await page.reload();
  await page.waitFor(() => document.getElementById('sheet')?.dataset.route === 'tag');
  assert.equal(await page.eval(() => document.querySelector('[data-edit="1"][data-k="description"]').value), 'Pompa umpan crude A (utama)');
  noErrors();
});

test('discardRestoresValues', async () => {
  await fresh(page, { as: 'admin', route: 'tag' });
  await page.type('[data-edit="1"][data-k="description"]', 'Ubah sementara');
  await page.waitFor(() => !document.querySelector('#stageBar').hidden);
  await page.click('#stageDiscard');
  await page.waitFor(() => document.querySelector('#stageBar').hidden);
  assert.equal(await page.eval(() => document.querySelector('[data-edit="1"][data-k="description"]').value), 'Pompa umpan crude A');
});

test('tagFilterByArea', async () => {
  await fresh(page, { as: 'admin', route: 'tag' });
  await page.eval(() => { const s = document.querySelector('#tagArea'); s.value = 'Utilitas'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitFor(() => document.querySelectorAll('#tagTable tbody tr').length === 3);
});

test('datasheetUploadThenOpen', async () => {
  await fresh(page, { as: 'admin', route: 'tag' });
  await page.setFiles('#ds-5', [join(PROTO_DIR, 'assets/datasheet-contoh.pdf')]);
  assert.equal(await toastText(page), 'Datasheet berhasil diunggah.');
  await page.waitFor(() => document.querySelector('a[data-ds="5"]')?.href.startsWith('blob:'));
  assert.match(await page.eval(() => AtlasStore.table('tags').get(5).datasheet_url), /^idb:/);
});

test('tagCsvDownload', async () => {
  await fresh(page, { as: 'admin', route: 'tag' });
  const f = await download(() => page.click('#tagCsv'));
  assert.equal(f.text.trim().split('\r\n').length, 22);
});

test('linksCountsUpdateAfterAddingLink', async () => {
  await fresh(page, { as: 'admin', route: 'tautan' });
  assert.match(await page.eval(() => document.querySelector('#sheet .title-row .sub').textContent), /NHT-03 tidak punya tautan keluar/);
  await page.eval(() => atlasApi('navLinkController.php', { method: 'POST', form: { scene_id: '7', target_scene_id: '6', label: 'Ke kompresor', symbol: 'up', pitch: '-10', yaw: '10' } }));
  await page.eval(() => AtlasShell.refresh());
  await sheetReady('tautan');
  assert.doesNotMatch(await page.eval(() => document.querySelector('#sheet .title-row .sub').textContent), /NHT-03 tidak punya tautan keluar/);
  assert.equal(await page.eval(() => document.querySelector('#linkTable tr[data-sel="7"] td:nth-child(2)').textContent.trim()), '1');
  noErrors();
});

test('linkDeleteFromDetail', async () => {
  await fresh(page, { as: 'admin', route: 'tautan' });
  await page.click('#linkTable tr[data-sel="1"]');
  await page.waitFor(() => document.querySelector('[data-del-link="1"]'));
  await page.click('[data-del-link="1"]');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  await page.click('.atlas-dialog [data-dialog-ok]');
  assert.equal(await toastText(page), 'Nav link berhasil dihapus.');
  await page.waitFor(() => !document.querySelector('[data-del-link="1"]'));
});

test('addLinkOpensViewerPlacement', async () => {
  await fresh(page, { as: 'admin', route: 'tautan' });
  await page.click('#linkTable tr[data-sel="7"]');
  await page.click('#linkAdd');
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && AtlasViewer.current().scene.id === 7 && document.querySelector('.pano.placing'), { timeout: 20000 });
});

test('userHtmlRendersAsText', async () => {
  await fresh(page, { as: 'admin', route: 'ringkasan' });
  await page.eval((t) => atlasApi('observationController.php', { method: 'POST', form: { action: 'save', title: t, scene_id: '1', pitch: '-5', yaw: '-8', status: 'Open', type: 'Other', due_date: '2026-10-01', description: t } }), XSS);
  await page.eval(() => AtlasShell.refresh());
  await sheetReady('ringkasan');
  assert.match(await page.eval(() => document.querySelector('#queue').textContent), /<img src=x onerror/);
  await go('temuan');
  assert.match(await page.eval(() => document.querySelector('#obsTable').textContent), /<img src=x onerror/);
  const f = await download(() => page.click('#obsCsv'));
  assert.match(f.text, /<img src=x onerror=""window.__xss=1"">/);
  await go('viewer');
  await page.waitFor(() => AtlasViewer.loaded, { timeout: 20000 });
  await page.eval(() => { const o = AtlasViewer.state.obs.find((x) => x.title.startsWith('<img')); AtlasViewer.select('obs', o.id); });
  await page.waitFor(() => document.querySelector('#inspector .sel-title').textContent.startsWith('<img'));
  assert.equal(await page.eval(() => window.__xss), undefined);
  noErrors();
});

test('emptyStatesShowWhenNoData', async () => {
  await fresh(page, { as: 'admin', route: 'ringkasan' });
  await page.eval(async () => { AtlasStore.table('observations').removeWhere(() => true); await AtlasStore.flush(); AtlasShell.refresh(); });
  await sheetReady('ringkasan');
  assert.match(await page.eval(() => document.querySelector('#queue').textContent), /Tidak ada temuan yang perlu ditindak/);
  await go('temuan');
  assert.match(await page.eval(() => document.querySelector('#sheet').textContent), /Belum ada temuan/);
  noErrors();
});

test('globalSearchFindsNewTag', async () => {
  await fresh(page, { as: 'admin', route: 'ringkasan' });
  const r = await page.eval(() => atlasApi('tagController.php', { method: 'POST', form: { scene_id: '9', label: 'FV-2209', pitch: '-2', yaw: '250', description: 'Katup isi T-22' } }));
  await page.key('k', 'KeyK', 75, 2);
  assert.equal(await page.eval(() => document.activeElement.id), 'q');
  await page.type('#q', 'fv-2209');
  await page.key('Enter', 'Enter', 13);
  await page.waitFor((id) => window.AtlasViewer && AtlasViewer.loaded && AtlasViewer.current().scene.scene_id === 'TK-02' && document.querySelector(`.hs-tag[data-id="${id}"] .hot`)?.getAttribute('aria-pressed') === 'true', { timeout: 20000 }, r.id);
  noErrors();
});

test('globalSearchNoMatch', async () => {
  await fresh(page, { as: 'visitor', route: 'ringkasan' });
  await page.type('#q', 'XYZ-000');
  await page.key('Enter', 'Enter', 13);
  assert.equal(await toastText(page), 'Tidak ada tag, scene, atau temuan yang cocok dengan "XYZ-000".');
});

// ---------- Paritas Task 6: filter Temuan dan pencarian Scene ----------
const pick = async (sel, value) => {
  await page.eval((sel, value) => { const s = document.querySelector(sel); s.value = value; s.dispatchEvent(new Event('change', { bubbles: true })); }, sel, value);
};
const rowsNow = () => page.eval(() => document.querySelectorAll('#obsTable tbody tr').length);

test('obsFilterByAreaSceneType', async () => {
  await fresh(page, { as: 'admin', route: 'temuan' });
  await page.click('[data-tab="semua"]');
  await page.waitFor(() => document.querySelectorAll('#obsTable tbody tr').length === 16);
  await pick('#obsArea', 'Tangki timbun');
  await page.waitFor(() => document.querySelectorAll('#obsTable tbody tr').length === 4);
  assert.ok(await page.eval(() => [...document.querySelectorAll('#obsTable tbody tr .plate')].every((p) => p.textContent.startsWith('TK-'))));
  assert.equal(await page.eval(() => [...document.querySelectorAll('#obsScene option')].filter((o) => o.value).length), 3);   // scene ikut area
  await pick('#obsType', 'Corrosion');
  await page.waitFor(() => document.querySelectorAll('#obsTable tbody tr').length === 1);
  assert.equal(await page.eval(() => document.querySelector('[data-tab="semua"] .n').textContent), '1');   // angka tab ikut filter
  // TK-01 (scene 8) tidak punya temuan korosi: hasil kosong.
  await pick('#obsScene', '8');
  await page.waitFor(() => document.querySelector('#obsEmpty'));
  assert.match(await page.eval(() => document.querySelector('#obsEmpty').textContent), /Tidak ada temuan yang cocok dengan filter ini\./);
  await page.click('#obsClear');
  await page.waitFor(() => document.querySelectorAll('#obsTable tbody tr').length === 16);
  assert.deepEqual(await page.eval(() => ['#obsArea', '#obsScene', '#obsType'].map((s) => document.querySelector(s).value)), ['', '', '']);
  noErrors();
});

test('obsCsvRespectsFilter', async () => {
  await fresh(page, { as: 'admin', route: 'temuan' });
  await page.click('[data-tab="semua"]');
  await pick('#obsArea', 'Tangki timbun');
  await page.waitFor(() => document.querySelectorAll('#obsTable tbody tr').length === 4);
  const f = await download(() => page.click('#obsCsv'));
  assert.equal(f.text.trim().split('\r\n').length, 5);
  assert.equal(await toastText(page), 'Temuan berhasil diunduh (4 baris).');
});

test('sceneSearch', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.waitFor(() => document.querySelector('#sceneQ'));
  await page.type('#sceneQ', 'NHT');
  await page.waitFor(() => document.querySelectorAll('.scene-list a[data-pick]').length === 3);
  // Formulir di kanan tidak ikut dirender ulang saat mencari.
  await page.eval(() => { document.querySelector('#sf-title').value = 'judul sementara'; });
  await page.eval(() => { const q = document.querySelector('#sceneQ'); q.value = 'zzz'; q.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitFor(() => document.querySelector('.scene-list').textContent.includes('Tidak ada scene yang cocok dengan "zzz".'));
  assert.equal(await page.eval(() => document.querySelector('#sf-title').value), 'judul sementara');
  await page.click('#sceneQClear');
  await page.waitFor(() => document.querySelectorAll('.scene-list a[data-pick]').length === 12);
  noErrors();
});
