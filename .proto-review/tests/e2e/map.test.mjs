// Peta sungguhan (Leaflet + tile): minimap Viewer. Tile di uji berasal dari tests/fixtures/tile.png (lihat browser.mjs).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh } from '../lib/app.mjs';

let ctx, page;
before(async () => { ctx = await setup(); page = ctx.page; });
after(async () => { await page?.close(); await ctx?.server.stop(); });
beforeEach(() => page.clearErrors());
const noErrors = () => assert.deepEqual(page.consoleErrors(), []);
const OFFLINE_TEXT = 'Peta dasar tidak bisa dimuat. Periksa koneksi internet; titik scene tetap ditampilkan.';

async function viewer() {
  await fresh(page, { as: 'admin', route: 'viewer' });
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && document.querySelector('#minimap .leaflet-container'), { timeout: 20000 });
}
// Pindah ke Ringkasan lalu kembali: Viewer dan petanya dibuat ulang.
async function reopenViewer() {
  await page.eval(() => { location.hash = '#ringkasan'; });
  await page.waitFor(() => document.getElementById('sheet')?.dataset.route === 'ringkasan');
  await page.eval(() => { location.hash = '#viewer'; });
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && document.getElementById('sheet')?.dataset.route === 'viewer', { timeout: 20000 });
}

test('viewerMinimapShowsScenesAndCompass', async () => {
  await viewer();
  assert.equal(await page.eval(() => document.querySelectorAll('#minimap .map-pin').length), 12);
  assert.equal(await page.eval(() => document.querySelectorAll('#minimap .map-pin.current').length), 1);
  assert.equal(await page.eval(() => document.querySelector('#minimap .map-pin.current').dataset.scene), String(await page.eval(() => AtlasViewer.current().scene.id)));
  assert.match(await page.eval(() => document.querySelector('#minimap .leaflet-control-attribution').textContent), /OpenStreetMap/);
  const before = await page.eval(() => document.querySelector('#minimap .map-compass .sector').getAttribute('transform'));
  await page.eval(() => AtlasViewer.pannellum.lookAt(0, 90, 100, false));
  await page.waitFor((b) => document.querySelector('#minimap .map-compass .sector').getAttribute('transform') !== b, {}, before);
  assert.match(await page.eval(() => document.querySelector('#minimap .map-compass').textContent.trim()), /^(U|TL|T|TG|S|BD|B|BL)$/);
  noErrors();
});

test('clickPinOpensScene', async () => {
  await viewer();
  await page.eval(() => document.querySelector('#minimap .map-pin[data-scene="4"]').click());
  await page.waitFor(() => AtlasViewer.loaded && AtlasViewer.current().scene.id === 4, { timeout: 20000 });
  await page.waitFor(() => document.querySelector('#minimap .map-pin.current')?.dataset.scene === '4');
  noErrors();
});

test('sceneWithoutCoordinates', async () => {
  await viewer();
  await page.eval(() => { AtlasStore.table('scenes').update(2, { latitude: null, longitude: null }); });
  await reopenViewer();   // daftar scene dibaca ulang, seperti sesudah scene disimpan
  await page.eval(() => AtlasViewer.open(2));
  await page.waitFor(() => AtlasViewer.loaded && AtlasViewer.current().scene.id === 2, { timeout: 20000 });
  await page.waitFor(() => document.querySelector('#minimap').textContent.includes('Belum ada koordinat untuk scene ini.'));
  assert.equal(await page.eval(() => !!document.querySelector('#minimap .leaflet-container')), false);
  noErrors();
});

test('offlineTilesShowNotice', async () => {
  await viewer();
  await page.eval(() => { window.__atlasTileUrl = '/tidak-ada/{z}/{x}/{y}.png'; });
  await reopenViewer();
  await page.waitFor((t) => document.querySelector('#minimap .map-offline')?.textContent === t, { timeout: 15000 }, OFFLINE_TEXT);
  assert.equal(await page.eval(() => document.querySelectorAll('#minimap .map-pin').length), 12);
  // Galat jaringan tile 404 memang diharapkan di uji ini; galat skrip tidak.
  assert.deepEqual(page.consoleErrors().filter((e) => !/tidak-ada|Failed to load resource/.test(e)), []);
});
