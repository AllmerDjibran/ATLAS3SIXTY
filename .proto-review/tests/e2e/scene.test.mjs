import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setup, fresh, toastText } from '../lib/app.mjs';
import { REPO_ROOT, PROTO_DIR } from '../lib/server.mjs';

let ctx, page;
before(async () => { ctx = await setup(); page = ctx.page; });
after(async () => { await page?.close(); await ctx?.server.stop(); });
beforeEach(() => page.clearErrors());
const noErrors = () => assert.deepEqual(page.consoleErrors(), []);
const FX = (n) => join(PROTO_DIR, 'tests/fixtures', n);
const APPLIED_NEW = 'Koordinat & tanggal gambar diterapkan. Tekan "Simpan scene" untuk menyimpan.';
const READ_OK = 'EXIF terbaca: GPS -1.240100, 116.813300 | Tanggal 2026-10-28 09:15:00. Tekan "Gunakan koordinat & tanggal gambar" untuk menerapkannya.';
const hint = () => page.eval(() => document.querySelector('#sfExifHint').textContent);
const sheetReady = (r) => page.waitFor((r) => document.getElementById('sheet')?.dataset.route === r, { timeout: 15000 }, r);

async function newScene(file, { id = 'TK-04', title = 'Pompa baru TK', area = 'Tangki timbun', useExif = true } = {}) {
  await page.click('#sceneNew');
  await page.waitFor(() => document.querySelector('#sceneForm') && document.querySelector('#sf-file'));
  await page.setFiles('#sf-file', [FX(file)]);
  await page.waitFor(() => /×/.test(document.querySelector('#sfFileInfo')?.textContent || ''), { timeout: 20000 });
  if (/diperkecil/.test(await page.eval(() => document.querySelector('#sfFileInfo').textContent))) await toastText(page);
  if (useExif) {
    await page.waitFor(() => document.querySelector('#sfUseExif') && !document.querySelector('#sfUseExif').hidden);
    await page.click('#sfUseExif');
    await page.waitFor((t) => document.querySelector('#sfExifHint').textContent === t, {}, APPLIED_NEW);
  }
  // Area diisi lebih dulu: dropdown saran datalist yang masih terbuka bisa menelan klik berikutnya.
  await page.type('#sf-area', area);
  await page.type('#sf-sceneId', id);
  await page.type('#sf-title', title);
}

test('newSceneFromPhotoOpensInViewer', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await newScene('pano-exif.jpg');
  assert.equal(await page.eval(() => document.querySelector('#sf-latitude').value), '-1.240100');
  assert.equal(await page.eval(() => document.querySelector('#sf-longitude').value), '116.813300');
  assert.match(await page.eval(() => document.querySelector('#sf-capture').value), /^2026-10-28T09:15/);
  await page.click('#sceneForm button[type=submit]');
  assert.equal(await toastText(page), 'Scene berhasil ditambahkan.');
  await page.waitFor(() => [...document.querySelectorAll('.scene-list a')].some((a) => a.textContent.includes('TK-04')));
  assert.equal(await page.eval(() => document.querySelector('#navScope').textContent), '13 scene di 4 area');
  await page.click('#sceneOpenViewer');
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && AtlasViewer.current().scene.scene_id === 'TK-04', { timeout: 20000 });
  assert.equal(await page.eval(() => document.querySelectorAll('#scenePick option').length), 13);
  noErrors();
});

test('newScenePersistsAfterReload', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await newScene('pano-exif.jpg', { id: 'UTL-03', title: 'Pompa air pendingin', area: 'Utilitas' });
  await page.click('#sceneForm button[type=submit]');
  await toastText(page);
  await page.reload();
  await page.waitFor(() => window.AtlasShell && AtlasShell.ready);
  await page.eval(async () => { const s = AtlasStore.table('scenes').find((x) => x.scene_id === 'UTL-03'); AtlasViewer.queue({ sceneId: s.id }); location.hash = '#viewer'; });
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && AtlasViewer.current().scene.scene_id === 'UTL-03', { timeout: 20000 });
  noErrors();
});

test('rejects4x3WithRatioMessage', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.click('#sceneNew');
  await page.setFiles('#sf-file', [FX('pano-4x3.jpg')]);
  await page.waitFor(() => document.querySelector('#sceneForm-err') && !document.querySelector('#sceneForm-err').hidden);
  assert.equal(await page.eval(() => document.querySelector('#sceneForm-err').textContent), 'Foto harus panorama 360° equirectangular dengan rasio 2:1. Foto ini 1600 × 1200.');
  assert.equal(await page.eval(() => document.querySelector('#sf-file').value), '');
});

test('rejectsNonImage', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.click('#sceneNew');
  await page.setFiles('#sf-file', [FX('not-image.jpg')]);
  await page.waitFor(() => document.querySelector('#sceneForm-err') && !document.querySelector('#sceneForm-err').hidden);
  assert.match(await page.eval(() => document.querySelector('#sceneForm-err').textContent), /tidak bisa dibaca sebagai gambar/);
});

test('newSceneDownscalesHugePanorama', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.eval(() => { window.__atlasMaxTexture = 4096; });
  await newScene('pano-huge.jpg', { id: 'NHT-04', title: 'Panorama besar', area: 'Hydrotreater nafta', useExif: false });
  assert.match(await page.eval(() => document.querySelector('#sfFileInfo').textContent), /diperkecil ke 4096 × 2048/);
  await page.type('#sf-latitude', '-1.2410');
  await page.type('#sf-longitude', '116.8150');
  await page.click('#sceneForm button[type=submit]');
  assert.equal(await toastText(page), 'Scene berhasil ditambahkan.');
  await page.click('#sceneOpenViewer');
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && AtlasViewer.current().scene.scene_id === 'NHT-04', { timeout: 30000 });
  await page.eval(() => { window.__atlasMaxTexture = undefined; });
  noErrors();
});

test('quotaErrorShowsMessageAndNoScene', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await newScene('pano-exif.jpg', { id: 'TK-09' });
  await page.eval(() => { window.__atlasFailNextBlobPut = true; });
  await page.click('#sceneForm button[type=submit]');
  assert.match(await toastText(page), /Penyimpanan browser penuh/);
  assert.equal(await page.eval(() => !!AtlasStore.table('scenes').find((s) => s.scene_id === 'TK-09')), false);
});

test('validationShowsServerMessage', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await newScene('pano-exif.jpg', { id: 'TK-05', useExif: false });
  await page.click('#sceneForm button[type=submit]');
  await page.waitFor(() => !document.querySelector('#sceneForm-err').hidden);
  assert.equal(await page.eval(() => document.querySelector('#sceneForm-err').textContent), 'Latitude dan Longitude wajib diisi.');
});

test('exifDoesNotAutofill', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.click('#sceneNew');
  await page.setFiles('#sf-file', [FX('pano-exif.jpg')]);
  await page.waitFor(() => document.querySelector('#sfUseExif') && !document.querySelector('#sfUseExif').hidden);
  assert.equal(await page.eval(() => document.querySelector('#sf-latitude').value), '');
  assert.equal(await hint(), READ_OK);
});

test('editSceneTitleUpdatesEverywhere', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.click('.scene-list a[data-pick="2"]');
  await page.waitFor(() => document.querySelector('#sf-title')?.value === 'Furnace F-101 sisi burner');
  await page.type('#sf-title', 'Furnace F-101 sisi timur');
  await page.click('#sceneForm button[type=submit]');
  assert.equal(await toastText(page), 'Scene berhasil diperbarui.');
  await page.waitFor(() => document.querySelector('#sheet h1').textContent.includes('Furnace F-101 sisi timur') && document.querySelector('.scene-list a[data-pick="2"]').textContent.includes('sisi timur'));
  const s = await page.eval(() => AtlasStore.table('scenes').get(2));
  assert.equal(s.panorama, 'prototype/assets/panos/pano_6ad0faf7a78dd5.26707269.jpg');
  assert.equal(s.north_offset, 12);
  noErrors();
});

test('saveWithoutChangesShowsNothingToSave', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.waitFor(() => document.querySelector('#sceneForm'));
  await page.click('#sceneForm button[type=submit]');
  assert.equal(await toastText(page), 'Tidak ada perubahan untuk disimpan');
});

test('deleteOpenSceneLeavesViewerUsable', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await page.waitFor(() => AtlasViewer.loaded, { timeout: 20000 });
  await page.eval(() => AtlasViewer.open(2));
  await page.waitFor(() => AtlasViewer.loaded && AtlasViewer.current().scene.id === 2, { timeout: 20000 });
  await page.eval(() => { location.hash = '#scene'; });
  await sheetReady('scene');
  await page.click('.scene-list a[data-pick="2"]');
  await page.waitFor(() => document.querySelector('#sf-sceneId')?.value === 'CDU-02');
  await page.click('#sceneDelete');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  assert.match(await page.eval(() => document.querySelector('.atlas-dialog-msg').textContent), /2 tag, 4 tautan, dan 2 temuan/);
  await page.click('.atlas-dialog [data-dialog-ok]');
  assert.equal(await toastText(page), 'Scene berhasil dihapus.');
  await page.eval(() => { location.hash = '#viewer'; });
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && AtlasViewer.current().scene.id !== 2, { timeout: 20000 });
  assert.equal(await page.eval(() => document.querySelectorAll('#scenePick option').length), 11);
  noErrors();
});

test('replacePanoramaKeepsOtherFields', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.waitFor(() => document.querySelector('#sceneForm'));
  await page.setFiles('#sf-file', [FX('pano-exif.jpg')]);
  await page.waitFor(() => document.querySelector('#sfFileInfo')?.textContent.includes('2048'));
  await page.click('#sceneForm button[type=submit]');
  assert.equal(await toastText(page), 'Scene berhasil diperbarui.');
  const s = await page.eval(() => AtlasStore.table('scenes').get(1));
  assert.match(s.panorama, /^idb:/);
  assert.equal(s.title, 'Pompa umpan P-101A/B');
});

// ---------- Paritas Task 2: peta pemilih koordinat, Baca GPS & tanggal, dialog pembanding ----------
const mapReady = () => page.waitFor(() => document.querySelector('#sfMap.leaflet-container'), { timeout: 15000 });
async function openScene(id) {
  await page.click(`.scene-list a[data-pick="${id}"]`);
  await page.waitFor((id) => document.querySelector(`.scene-list a[data-pick="${id}"]`)?.getAttribute('aria-current') === 'true' && document.querySelector('#sfMap.leaflet-container'), { timeout: 15000 }, id);
}
// Memilih file lalu menunggu sampai pemeriksaan foto dan pembacaan EXIF selesai.
async function pickFile(file) {
  await page.setFiles('#sf-file', [FX(file)]);
  await page.waitFor(() => {
    const t = document.querySelector('#sfExifHint').textContent;
    return t !== '' && !t.startsWith('Membaca');
  }, { timeout: 20000 });
}

test('mapClickFillsCoordinates', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.click('#sceneNew');
  await mapReady();
  assert.equal(await page.eval(() => document.querySelectorAll('#sfMap .map-pin').length), 0);
  const c = await page.center('#sfMap');
  await page.clickAt(c.x + 20, c.y + 10);
  await page.waitFor(() => /^-?\d+\.\d{6}$/.test(document.querySelector('#sf-latitude').value) && /^-?\d+\.\d{6}$/.test(document.querySelector('#sf-longitude').value));
  assert.equal(await page.eval(() => document.querySelectorAll('#sfMap .map-pin').length), 1);
  noErrors();
});

test('typingCoordinatesMovesPin', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await openScene(1);
  await page.eval(() => {
    const set = (id, v) => { const el = document.querySelector(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    set('#sf-latitude', '-1.2391'); set('#sf-longitude', '116.8090');
  });
  const p = await page.eval(() => AtlasScenePage.pin());
  assert.ok(Math.abs(p.lat - -1.2391) < 1e-6 && Math.abs(p.lng - 116.809) < 1e-6, JSON.stringify(p));
  noErrors();
});

test('readExifWithoutFile', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await openScene(1);
  await page.click('#sfReadExif');
  assert.equal(await hint(), 'Pilih file gambar terlebih dahulu.');
  assert.equal(await page.eval(() => document.querySelector('#sfUseExif').hidden), true);
});

test('readExifNoData', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.click('#sceneNew');
  await mapReady();
  await pickFile('pano-noexif.jpg');
  assert.equal(await hint(), 'Tidak ada data EXIF (GPS/tanggal) di gambar ini.');
  assert.equal(await page.eval(() => document.querySelector('#sfUseExif').hidden), true);
  assert.equal(await page.eval(() => document.querySelector('#sf-latitude').value), '');
  noErrors();
});

test('readExifPngRejected', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.click('#sceneNew');
  await mapReady();
  await pickFile('pano-2x1.png');
  assert.equal(await hint(), 'EXIF GPS & tanggal hanya tersedia pada file JPEG.');
  assert.equal(await page.eval(() => document.querySelector('#sfUseExif').hidden), true);
});

test('compareDialogOverwrite', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await openScene(1);
  await pickFile('pano-exif.jpg');
  assert.equal(await hint(), READ_OK);
  await page.click('#sfUseExif');
  await page.waitFor(() => document.querySelector('#exifCompare') && document.querySelectorAll('#exifMapImg .map-pin').length === 1);
  assert.ok(await page.eval(() => document.querySelectorAll('#exifCompare .diff').length) >= 2);
  assert.match(await page.eval(() => document.querySelector('#exifCompare').textContent), /pano-exif\.jpg/);
  await page.click('#exifOverwrite');
  assert.equal(await toastText(page, { timeout: 20000 }), 'Scene berhasil diperbarui.');
  const s = await page.eval(() => AtlasStore.table('scenes').get(1));
  assert.equal(s.latitude, -1.2401);
  assert.equal(s.longitude, 116.8133);
  await page.waitFor(() => document.querySelector('#sfExifHint')?.textContent === 'Tersimpan: scene kini memakai koordinat & tanggal gambar.');
  noErrors();
});

test('compareDialogCancelKeepsForm', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await openScene(1);
  const vals = () => page.eval(() => ['#sf-latitude', '#sf-longitude', '#sf-capture'].map((id) => document.querySelector(id).value));
  const before = await vals();
  await pickFile('pano-exif.jpg');
  await page.click('#sfUseExif');
  await page.waitFor(() => document.querySelector('#exifCompare'));
  await page.click('#exifCancel');
  await page.waitFor(() => !document.querySelector('#exifCompare'));
  assert.deepEqual(await vals(), before);
  await page.click('#sfUseExif');
  await page.waitFor(() => document.querySelector('#exifCompare'));
  await page.key('Escape', 'Escape', 27);
  await page.waitFor(() => !document.querySelector('#exifCompare'));
  assert.deepEqual(await vals(), before);
  noErrors();
});

test('compareDialogEmptySide', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.eval(() => { AtlasStore.table('scenes').update(2, { latitude: null, longitude: null, capture_date: '2026-10-01 08:00:00' }); });
  await openScene(2);
  assert.equal(await page.eval(() => document.querySelectorAll('#sfMap .map-pin').length), 0);
  await pickFile('pano-exif.jpg');
  await page.click('#sfUseExif');
  await page.waitFor(() => document.querySelector('#exifMapCur')?.textContent.includes('Belum ada koordinat'));
  noErrors();
});

// ---------- Tag, temuan, dan tautan di layar Scene (setara seksi Config sebelum redesign) ----------
const sceneOpen = (id) => page.waitFor((id) => document.getElementById('sheet')?.dataset.route === 'scene' && document.querySelector(`.scene-list a[data-pick="${id}"]`)?.getAttribute('aria-current') === 'true' && document.querySelector('#seTags'), { timeout: 20000 }, id);
async function pickInViewer(sceneId, dx = 30, dy = -20) {
  await page.waitFor((id) => window.AtlasViewer && AtlasViewer.loaded && AtlasViewer.current().scene.id === id && document.querySelector('.pano.placing'), { timeout: 20000 }, sceneId);
  const b = await page.center('#pano');
  await page.clickAt(b.x + dx, b.y + dy);
}
const backOnScene = (formId) => page.waitFor((f) => document.getElementById('sheet')?.dataset.route === 'scene' && document.querySelector('#' + f), { timeout: 20000 }, formId);

test('addTagFromScenePage', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await sceneOpen(1);
  await page.click('#seTagNew');
  await page.waitFor(() => document.querySelector('#tagForm'));
  assert.match(await page.eval(() => document.querySelector('#se-pos').textContent), /Belum ditentukan/);
  await page.type('#tf-label', 'P-150');
  await page.type('#tf-pi_tag', 'CDU.PI1500.PV');
  await page.click('#sePlace');
  await pickInViewer(1);
  await backOnScene('tagForm');
  assert.equal(await page.eval(() => document.querySelector('#tf-label').value), 'P-150');
  assert.equal(await page.eval(() => document.querySelector('#tf-pi_tag').value), 'CDU.PI1500.PV');
  assert.match(await page.eval(() => document.querySelector('#se-pos').textContent), /yaw/);
  await page.click('#tagForm button[type=submit]');
  assert.equal(await toastText(page), 'Tag berhasil ditambahkan.');
  await page.waitFor(() => !document.querySelector('#tagForm') && document.querySelector('#seTags').textContent.includes('P-150'));
  const t = await page.eval(() => AtlasStore.table('tags').find((x) => x.label === 'P-150'));
  assert.equal(t.scene_id, 1);
  assert.equal(typeof t.pitch, 'number');
  assert.equal(typeof t.yaw, 'number');
  noErrors();
});

test('editObservationStatusFromScenePage', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await sceneOpen(1);
  await page.type('#sf-title', 'Judul belum disimpan');
  await page.click('[data-se-edit="obs:2"]');
  await page.waitFor(() => document.querySelector('#obsForm') && document.querySelector('#of-title').value === 'Rembesan di seal mekanikal P-101B');
  assert.match(await page.eval(() => document.querySelector('#se-pos').textContent), /yaw/);
  await page.eval(() => { const s = document.querySelector('#of-status'); s.value = 'In Progress'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.click('#obsForm button[type=submit]');
  assert.equal(await toastText(page), 'Observation berhasil diperbarui.');
  await page.waitFor(() => !document.querySelector('#obsForm'));
  assert.equal(await page.eval(() => AtlasStore.table('observations').get(2).status), 'In Progress');
  // Isian scene yang belum disimpan tidak hilang.
  assert.equal(await page.eval(() => document.querySelector('#sf-title').value), 'Judul belum disimpan');
  noErrors();
});

test('addLinkWithArrivalFromScenePage', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await sceneOpen(1);
  await page.click('#seLinkNew');
  await page.waitFor(() => document.querySelector('#linkForm'));
  await page.eval(() => { const s = document.querySelector('#lf-target'); s.value = '4'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.type('#lf-label', 'Ke HE-01');
  await page.click('#sePlace');
  await pickInViewer(1);
  await backOnScene('linkForm');
  await page.click('#seArrival');
  await pickInViewer(4, -40, 10);
  await backOnScene('linkForm');
  assert.equal(await page.eval(() => document.querySelector('#lf-label').value), 'Ke HE-01');
  assert.match(await page.eval(() => document.querySelector('#lf-tyaw').value), /^-?\d/);
  await page.click('#linkForm button[type=submit]');
  assert.equal(await toastText(page), 'Nav link berhasil ditambahkan.');
  await page.waitFor(() => !document.querySelector('#linkForm') && document.querySelector('#seLinks').textContent.includes('Ke HE-01'));
  const l = await page.eval(() => AtlasStore.table('nav_links').find((x) => x.label === 'Ke HE-01'));
  assert.equal(l.scene_id, 1);
  assert.equal(l.target_scene_id, 4);
  assert.equal(typeof l.target_yaw, 'number');
  noErrors();
});

test('deleteTagFromScenePage', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await sceneOpen(1);
  await page.click('[data-se-del="tag:3"]');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  assert.match(await page.eval(() => document.querySelector('.atlas-dialog-msg').textContent), /PI-1011/);
  await page.click('.atlas-dialog [data-dialog-ok]');
  assert.equal(await toastText(page), 'Tag berhasil dihapus.');
  await page.waitFor(() => !document.querySelector('[data-se-del="tag:3"]'));
  assert.equal(await page.eval(() => !!AtlasStore.table('tags').get(3)), false);
  noErrors();
});

test('saveWithoutPositionShowsError', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await sceneOpen(1);
  await page.click('#seObsNew');
  await page.waitFor(() => document.querySelector('#obsForm'));
  await page.type('#of-title', 'Korosi di flange');
  await page.click('#obsForm button[type=submit]');
  await page.waitFor(() => !document.querySelector('#obsForm-err').hidden);
  assert.equal(await page.eval(() => document.querySelector('#obsForm-err').textContent), 'Tentukan posisi di panorama terlebih dahulu.');
  assert.equal(await page.eval(() => !!AtlasStore.table('observations').find((o) => o.title === 'Korosi di flange')), false);
});

test('newSceneShowsSaveFirstNote', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await page.click('#sceneNew');
  await page.waitFor(() => document.querySelector('#sceneForm') && document.querySelector('#seNote'));
  assert.equal(await page.eval(() => document.querySelector('#seNote').textContent.trim()), 'Simpan scene dulu untuk menambah tag, temuan, dan tautan.');
  assert.equal(await page.eval(() => !!document.querySelector('#seTagNew')), false);
});

test('escDuringPickKeepsDraft', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await sceneOpen(1);
  await page.click('#seTagNew');
  await page.waitFor(() => document.querySelector('#tagForm'));
  await page.type('#tf-label', 'P-151');
  await page.click('#sePlace');
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && document.querySelector('.pano.placing'), { timeout: 20000 });
  await page.key('Escape', 'Escape', 27);
  await backOnScene('tagForm');
  assert.equal(await page.eval(() => document.querySelector('#tf-label').value), 'P-151');
  assert.match(await page.eval(() => document.querySelector('#se-pos').textContent), /Belum ditentukan/);
  noErrors();
});

test('dirtySceneFormWarnsBeforePick', async () => {
  await fresh(page, { as: 'admin', route: 'scene' });
  await sceneOpen(1);
  await page.type('#sf-title', 'Judul belum disimpan');
  await page.click('#seTagNew');
  await page.waitFor(() => document.querySelector('#tagForm'));
  await page.click('#sePlace');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  assert.match(await page.eval(() => document.querySelector('.atlas-dialog-msg').textContent), /belum disimpan/);
  await page.click('.atlas-dialog [data-dialog-cancel]');
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await page.eval(() => document.getElementById('sheet').dataset.route), 'scene');
  assert.equal(await page.eval(() => document.querySelector('#sf-title').value), 'Judul belum disimpan');
});
