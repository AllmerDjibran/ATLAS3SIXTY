import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh } from '../lib/app.mjs';

let ctx, page;
before(async () => { ctx = await setup(); page = ctx.page; });
after(async () => { await page?.close(); await ctx?.server.stop(); });
beforeEach(() => page.clearErrors());
const noErrors = () => assert.deepEqual(page.consoleErrors(), []);
const loaded = () => page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded, { timeout: 20000 });
const view = () => page.eval(() => AtlasViewer.current());
async function openScene(id) {
  await page.eval((id) => AtlasViewer.open(id), id);
  await page.waitFor((id) => AtlasViewer.loaded && AtlasViewer.current().scene.id === id, { timeout: 20000 }, id);
}

test('opensSeedSceneAndLoadsPanorama', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  const v = await view();
  assert.equal(v.scene.scene_id, 'CDU-01');
  assert.ok(Math.abs(v.yaw - -8) < 1, 'pandangan awal = default_yaw');
  assert.equal(await page.eval(() => document.querySelector('.pano-head h1').textContent), 'Pompa umpan P-101A/B');
  noErrors();
});

test('scenePickerListsAllScenes', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  assert.equal(await page.eval(() => document.querySelectorAll('#scenePick option').length), 12);
  await page.eval(() => { const s = document.querySelector('#scenePick'); s.value = '11'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitFor(() => AtlasViewer.loaded && AtlasViewer.current().scene.scene_id === 'UTL-01', { timeout: 20000 });
  noErrors();
});

test('dragChangesYawAndHorizonFov', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  const before = await view();
  const fovBefore = await page.eval(() => document.querySelector('.pano-foot .hz-fov').style.left);
  const box = await page.center('#pano');
  await page.drag(box.x, box.y, box.x - 250, box.y);
  await page.waitFor((y) => Math.abs(AtlasViewer.current().yaw - y) > 5, {}, before.yaw);
  await page.waitFor((l) => document.querySelector('.pano-foot .hz-fov').style.left !== l, {}, fovBefore);
  noErrors();
});

test('clickHorizonTurnsView', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  const hz = await page.eval(() => { const r = document.querySelector('.pano-foot .hz').getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; });
  await page.clickAt(hz.x + hz.w * 0.5, hz.y);
  // CDU-01 north_offset 43: tengah pita = arah 180°, yaw = 180 - 43 = 137
  await page.waitFor(() => Math.abs(AtlasViewer.current().yaw - 137) < 4, { timeout: 8000 });
  noErrors();
});

test('tagHotspotSelectsAndShowsPi', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  await page.waitFor(() => document.querySelector('.hs-tag[data-id="3"] .hot'));
  await page.click('.hs-tag[data-id="3"] .hot');
  await page.waitFor(() => document.querySelector('#inspector').textContent.includes('Tekanan discharge P-101A'));
  await page.waitFor(() => /12,\d/.test(document.querySelector('#piValue')?.textContent || ''));
  const txt = await page.eval(() => document.querySelector('#inspector').textContent);
  assert.match(txt, /simulasi/);
  assert.match(txt, /bar g/);
  assert.equal(await page.eval(() => document.querySelector('.hs-tag[data-id="3"] .hot').getAttribute('aria-pressed')), 'true');
  noErrors();
});

test('observationHotspotShowsDetail', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  await page.eval(() => AtlasViewer.lookAt(24, -5));
  await page.waitFor(() => document.querySelector('.hs-obs[data-id="2"] .hot'));
  await page.click('.hs-obs[data-id="2"] .hot');
  await page.waitFor(() => document.querySelector('#inspector').textContent.includes('Rembesan di seal mekanikal P-101B'));
  noErrors();
});

test('navLinkMovesToTargetWithArrivalView', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  await page.waitFor(() => document.querySelector('.hs-link[data-id="1"] .hot'));
  await page.click('.hs-link[data-id="1"] .hot');
  await page.waitFor(() => AtlasViewer.loaded && AtlasViewer.current().scene.scene_id === 'CDU-02', { timeout: 20000 });
  const v = await view();
  assert.ok(Math.abs(v.yaw - -96) <= 1, 'yaw kedatangan = target_yaw, dapat ' + v.yaw);
  noErrors();
});

test('sceneWithoutNorthHidesCardinals', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  await openScene(3);
  assert.equal(await page.eval(() => document.querySelectorAll('.pano-foot .hz-card').length), 0);
  assert.match(await page.eval(() => document.querySelector('.pano-foot').textContent), /Arah utara belum diatur/);
  await openScene(1);
  assert.equal(await page.eval(() => document.querySelectorAll('.pano-foot .hz-card').length), 4);
  noErrors();
});

test('zoomButtonsChangeHfov', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  const h0 = (await view()).hfov;
  await page.click('[data-zoom="in"]');
  await page.waitFor((h) => AtlasViewer.current().hfov < h, {}, h0);
  await page.click('[data-zoom="out"]');
  await page.click('[data-zoom="out"]');
  await page.waitFor((h) => AtlasViewer.current().hfov > h, {}, h0);
  noErrors();
});

test('fullscreenButtonDoesNotThrow', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  await page.click('[data-fullscreen]');
  await new Promise((r) => setTimeout(r, 400));
  noErrors();
});

test('minimapMarksCurrentScene', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  // Denah SVG lama diganti peta Leaflet (map.test.mjs menguji detailnya).
  await page.waitFor(() => document.querySelectorAll('#minimap .map-pin').length === 12);
  assert.equal(await page.eval(() => document.querySelectorAll('#minimap .map-pin.current').length), 1);
  assert.equal(await page.eval(() => !!document.querySelector('#minimap .map-compass .sector path')), true);
});

test('queuedIntentOpensSceneAndSelection', async () => {
  await fresh(page, { as: 'admin' });
  await page.eval(() => { AtlasViewer.queue({ sceneId: 9, select: { kind: 'obs', id: 1 } }); location.hash = '#viewer'; });
  await page.waitFor(() => AtlasViewer.loaded && AtlasViewer.current().scene.scene_id === 'TK-02' && document.querySelector('#inspector').textContent.includes('Korosi eksternal'), { timeout: 20000 });
  noErrors();
});

// ---------- Paritas Task 4: badge PI di hotspot dan penanda nilai basi ----------
async function reopenViewer() {
  await page.eval(() => { location.hash = '#ringkasan'; });
  await page.waitFor(() => document.getElementById('sheet')?.dataset.route === 'ringkasan');
  await page.eval(() => { location.hash = '#viewer'; });
  await loaded();
}

test('piBadgesOnHotspots', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  await page.waitFor(() => document.querySelectorAll('#panoView .hs-tag .pi-badge').length === 3 && [...document.querySelectorAll('#panoView .hs-tag .pi-badge')].every((b) => /\d/.test(b.textContent)));
  assert.match(await page.eval(() => document.querySelector('#panoView .hs-tag[data-id="3"] .pi-badge').textContent), /^12,\d+ bar g$/);
  // Teks tombol hotspot tetap nomor tag saja.
  assert.equal(await page.eval(() => document.querySelector('#panoView .hs-tag[data-id="3"] .hot').textContent), 'PI-1011');
  noErrors();
});

test('staleValueMarked', async () => {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await loaded();
  await openScene(11);
  await page.waitFor(() => document.querySelector('#panoView .hs-tag[data-id="20"] .pi-badge.stale'));
  await page.eval(() => AtlasViewer.select('tag', 20));
  await page.waitFor(() => (document.querySelector('#piMeta')?.textContent || '').startsWith('Tidak update sejak'));
  noErrors();
});

test('perTagStaleThreshold', async () => {
  await fresh(page, { as: 'admin', route: 'viewer', clock: '2026-11-07T09:00:00' });
  await loaded();
  await page.eval(() => { AtlasStore.table('tags').update(3, { pi_stale_minutes: 1 }); });
  await reopenViewer();
  await page.waitFor(() => /\d/.test(document.querySelector('#panoView .hs-tag[data-id="3"] .pi-badge')?.textContent || ''));
  assert.equal(await page.eval(() => document.querySelector('#panoView .hs-tag[data-id="3"] .pi-badge').classList.contains('stale')), false);
  await page.eval(() => AtlasClock.set('2026-11-07T09:02:00'));
  await page.waitFor(() => document.querySelector('#panoView .hs-tag[data-id="3"] .pi-badge').classList.contains('stale'), { timeout: 5000 });
  assert.equal(await page.eval(() => document.querySelector('#panoView .hs-tag[data-id="4"] .pi-badge').classList.contains('stale')), false);
  noErrors();
});
