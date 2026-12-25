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
const PHOTO = join(PROTO_DIR, 'assets/photos/refinery-tanks-2.jpg');

async function viewer(as = 'admin') {
  await fresh(page, { as, route: 'viewer' });
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded, { timeout: 20000 });
}
async function clickPano(dx = 0, dy = 0) {
  const b = await page.center('#pano');
  await page.clickAt(b.x + dx, b.y + dy);
}
async function selectTag(id) {
  await page.eval((id) => { const t = AtlasViewer.state.tags.find((x) => x.id === id); AtlasViewer.lookAt(Number(t.yaw), Number(t.pitch)); AtlasViewer.select('tag', id); }, id);
  await page.waitFor(() => document.querySelector('#selEdit'));
}

test('placeTagAppearsOnPanoramaAndHorizon', async () => {
  await viewer();
  await page.click('#addTag');
  await page.waitFor(() => document.querySelector('.pano.placing'));
  await clickPano(40, 30);
  await page.waitFor(() => document.querySelector('#tagForm'));
  await page.type('#tf-label', 'P-102');
  await page.type('#tf-description', 'Pompa cadangan uji');
  await page.click('#tagForm button[type=submit]');
  assert.equal(await toastText(page), 'Tag berhasil ditambahkan.');
  await page.waitFor(() => [...document.querySelectorAll('.hs-tag .hot')].some((b) => b.textContent === 'P-102'));
  await page.waitFor(() => [...document.querySelectorAll('.pano-foot .hz-lab')].some((l) => l.textContent === 'P-102'));
  assert.equal(await page.eval(() => !!document.querySelector('.pano.placing')), false);
  noErrors();
});

test('placeObservationWithPhotoAttachment', async () => {
  await viewer();
  await page.click('#addObs');
  await clickPano(-60, 40);
  await page.waitFor(() => document.querySelector('#obsForm'));
  await page.type('#of-title', 'Cat mengelupas di support pipa');
  await page.setFiles('#of-media', [PHOTO]);
  await page.waitFor(() => document.querySelectorAll('#obsForm .att img').length === 1);
  await page.click('#obsForm button[type=submit]');
  assert.equal(await toastText(page), 'Observation berhasil ditambahkan.');
  await page.waitFor(() => document.querySelector('#inspector').textContent.includes('Cat mengelupas di support pipa') && document.querySelector('#inspector .media-thumb'));
  await page.click('#inspector .media-thumb');
  await page.waitFor(() => { const lb = document.querySelector('.atlas-lightbox'); return lb && !lb.hidden && lb.querySelector('img').naturalWidth > 0; });
  await page.key('Escape', 'Escape', 27);
  await page.waitFor(() => document.querySelector('.atlas-lightbox').hidden);
  noErrors();
});

test('placeLinkThenFollowIt', async () => {
  await viewer();
  await page.click('#addLink');
  await clickPano(0, 60);
  await page.waitFor(() => document.querySelector('#linkForm'));
  await page.eval(() => { const s = document.querySelector('#lf-target'); s.value = '4'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.type('#lf-label', 'Ke kondensor');
  await page.click('#linkForm button[type=submit]');
  assert.equal(await toastText(page), 'Nav link berhasil ditambahkan.');
  await page.waitFor(() => [...document.querySelectorAll('.hs-link .hot')].some((b) => b.textContent === 'Ke kondensor'));
  await page.eval(() => [...document.querySelectorAll('.hs-link .hot')].find((b) => b.textContent === 'Ke kondensor').scrollIntoView());
  await page.eval(() => [...document.querySelectorAll('.hs-link .hot')].find((b) => b.textContent === 'Ke kondensor').click());
  await page.waitFor(() => AtlasViewer.loaded && AtlasViewer.current().scene.scene_id === 'CDU-04', { timeout: 20000 });
  noErrors();
});

test('moveTagUpdatesYaw', async () => {
  await viewer();
  await selectTag(3);
  const before = await page.eval(() => AtlasStore.table('tags').get(3).yaw);
  await page.click('#selMove');
  await page.waitFor(() => document.querySelector('.pano.placing'));
  await clickPano(150, 0);
  assert.equal(await toastText(page), 'Tag berhasil diperbarui.');
  const after = await page.eval(() => AtlasStore.table('tags').get(3).yaw);
  assert.ok(Math.abs(after - before) > 3, `${before} -> ${after}`);
  assert.equal(await page.eval(() => AtlasStore.table('tags').get(3).label), 'PI-1011');
  noErrors();
});

test('editTagLabel', async () => {
  await viewer();
  await selectTag(3);
  await page.click('#selEdit');
  await page.waitFor(() => document.querySelector('#tf-label')?.value === 'PI-1011');
  await page.type('#tf-label', 'PI-1011A');
  await page.click('#tagForm button[type=submit]');
  assert.equal(await toastText(page), 'Tag berhasil diperbarui.');
  await page.waitFor(() => [...document.querySelectorAll('.hs-tag .hot')].some((b) => b.textContent === 'PI-1011A'));
  assert.equal(await page.eval(() => AtlasStore.table('tags').get(3).pi_tag), 'CDU.PI1011.PV');
  noErrors();
});

test('saveWithoutChangesShowsNothingToSave', async () => {
  await viewer();
  await selectTag(3);
  await page.click('#selEdit');
  await page.waitFor(() => document.querySelector('#tagForm'));
  await page.click('#tagForm button[type=submit]');
  assert.equal(await toastText(page), 'Tidak ada perubahan untuk disimpan');
});

test('deleteTagRemovesHotspot', async () => {
  await viewer();
  await selectTag(3);
  await page.click('#selDelete');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden && document.querySelector('.atlas-dialog-msg').textContent.includes('PI-1011'));
  await page.click('.atlas-dialog [data-dialog-ok]');
  assert.equal(await toastText(page), 'Tag berhasil dihapus.');
  await page.waitFor(() => !document.querySelector('.hs-tag[data-id="3"]'));
  noErrors();
});

test('escapeCancelsPlacement', async () => {
  await viewer();
  await page.click('#addTag');
  await page.waitFor(() => document.querySelector('.pano.placing'));
  await page.key('Escape', 'Escape', 27);
  await page.waitFor(() => !document.querySelector('.pano.placing'));
  await clickPano(10, 10);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await page.eval(() => !!document.querySelector('#tagForm')), false);
});

test('reloadDuringPlacementLeavesNoMode', async () => {
  await viewer();
  await page.click('#addObs');
  await page.waitFor(() => document.querySelector('.pano.placing'));
  await page.reload();
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded, { timeout: 20000 });
  assert.equal(await page.eval(() => !!document.querySelector('.pano.placing') || !!document.querySelector('#obsForm')), false);
  noErrors();
});

test('setDefaultViewPersistsAfterReload', async () => {
  await viewer();
  await page.eval(() => AtlasViewer.pannellum.lookAt(-5, 60, 100, false));
  await page.waitFor(() => Math.abs(AtlasViewer.current().yaw - 60) < 1);
  await page.click('#setDefaultView');
  assert.equal(await toastText(page), 'Scene berhasil diperbarui.');
  const s = await page.eval(() => AtlasStore.table('scenes').get(1));
  assert.ok(Math.abs(s.default_yaw - 60) < 1);
  assert.equal(s.latitude, -1.2391);
  assert.equal(s.title, 'Pompa umpan P-101A/B');
  assert.equal(s.north_offset, 43);
  await page.reload();
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded, { timeout: 20000 });
  assert.ok(Math.abs((await page.eval(() => AtlasViewer.current().yaw)) - 60) < 1);
  noErrors();
});

test('setNorthShowsCardinals', async () => {
  await viewer();
  await page.eval(() => AtlasViewer.open(3));
  await page.waitFor(() => AtlasViewer.loaded && AtlasViewer.current().scene.id === 3, { timeout: 20000 });
  await page.eval(() => AtlasViewer.pannellum.lookAt(0, 30, 100, false));
  await page.waitFor(() => Math.abs(AtlasViewer.current().yaw - 30) < 1);
  await page.click('#setNorth');
  assert.equal(await toastText(page), 'Scene berhasil diperbarui.');
  await page.waitFor(() => document.querySelectorAll('.pano-foot .hz-card').length === 4);
  assert.equal(await page.eval(() => AtlasStore.table('scenes').get(3).north_offset), 330);
  noErrors();
});

test('linkArrivalViewFromTarget', async () => {
  await viewer();
  await page.click('#addLink');
  await clickPano(0, 60);
  await page.waitFor(() => document.querySelector('#linkForm'));
  await page.eval(() => { const s = document.querySelector('#lf-target'); s.value = '5'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.type('#lf-label', 'Ke reaktor');
  await page.click('#lf-arrival');
  await page.waitFor(() => AtlasViewer.loaded && AtlasViewer.current().scene.id === 5 && document.querySelector('#arrivalUse'), { timeout: 20000 });
  await page.eval(() => AtlasViewer.pannellum.lookAt(-3, 120, 100, false));
  await page.waitFor(() => Math.abs(AtlasViewer.current().yaw - 120) < 1);
  await page.click('#arrivalUse');
  await page.waitFor(() => AtlasViewer.loaded && AtlasViewer.current().scene.id === 1 && document.querySelector('#linkForm'), { timeout: 20000 });
  assert.equal(await page.eval(() => document.querySelector('#lf-label').value), 'Ke reaktor');
  assert.equal(await page.eval(() => document.querySelector('#lf-tyaw').value), '120');
  await page.click('#linkForm button[type=submit]');
  assert.equal(await toastText(page), 'Nav link berhasil ditambahkan.');
  const link = await page.eval(() => AtlasStore.table('nav_links').all().at(-1));
  assert.equal(link.target_yaw, 120);
  noErrors();
});

test('observationStatusQuickChange', async () => {
  await viewer();
  await page.eval(() => { AtlasViewer.lookAt(24, -8); AtlasViewer.select('obs', 2); });
  await page.waitFor(() => document.querySelector('#selStatus'));
  await page.eval(() => { const s = document.querySelector('#selStatus'); s.value = 'In Progress'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.equal(await toastText(page), 'Status observation berhasil diperbarui.');
  assert.equal(await page.eval(() => AtlasStore.table('observations').get(2).status), 'In Progress');
});

test('visitorHasNoEditToolbar', async () => {
  await viewer('visitor');
  assert.equal(await page.eval(() => document.querySelectorAll('#viewerEdit button').length), 0);
  await page.eval(() => AtlasViewer.select('tag', 3));
  await page.waitFor(() => document.querySelector('#inspector').textContent.includes('Tekanan discharge'));
  assert.equal(await page.eval(() => !!document.querySelector('#selEdit')), false);
  noErrors();
});

// ---------- Paritas Task 5: field tag lengkap ----------
async function newTagForm() {
  await viewer();
  await page.click('#addTag');
  await page.waitFor(() => document.querySelector('.pano.placing'));
  await clickPano(40, 30);
  await page.waitFor(() => document.querySelector('#tagForm'));
}

test('tagFormHasAllFields', async () => {
  await newTagForm();
  assert.equal(await page.eval(() => document.querySelectorAll('#tf-icon option').length), 24);
  assert.equal(await page.eval(() => document.querySelector('#tf-icon').value), '📌');
  await page.type('#tf-label', 'P-102');
  await page.eval(() => { const s = document.querySelector('#tf-icon'); s.value = '🔧'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.type('#tf-link', 'https://contoh.local/p-102');
  await page.type('#tf-pi_var_name', 'FLOW');
  await page.type('#tf-pi_stale_minutes', '15');
  await page.type('#tf-datasheet_url', 'https://contoh.local/ds/p-102.pdf');
  await page.click('#tagForm button[type=submit]');
  assert.equal(await toastText(page), 'Tag berhasil ditambahkan.');
  const t = await page.eval(() => AtlasStore.table('tags').find((x) => x.label === 'P-102'));
  assert.deepEqual([t.icon, t.link, t.pi_var_name, t.pi_stale_minutes, t.datasheet_url], ['🔧', 'https://contoh.local/p-102', 'FLOW', 15, 'https://contoh.local/ds/p-102.pdf']);
  await page.eval((id) => AtlasViewer.select('tag', id), t.id);
  await page.waitFor(() => document.querySelector('#tagLink'));
  assert.equal(await page.eval(() => document.querySelector('#tagLink').getAttribute('href')), 'https://contoh.local/p-102');
  assert.equal(await page.eval((id) => document.querySelector(`#panoView .hs-tag[data-id="${id}"] .hot`).dataset.icon, t.id), '🔧');
  assert.equal(await page.eval((id) => document.querySelector(`#panoView .hs-tag[data-id="${id}"] .hot`).textContent, t.id), 'P-102');
  noErrors();
});

test('invalidLinkRejected', async () => {
  await newTagForm();
  await page.type('#tf-label', 'P-103');
  await page.type('#tf-link', 'javascript:alert(1)');
  await page.click('#tagForm button[type=submit]');
  assert.equal(await toastText(page), 'Link dan datasheet harus berupa alamat http:// atau https://.');
  assert.equal(await page.eval(() => !!AtlasStore.table('tags').find((x) => x.label === 'P-103')), false);
});

test('invalidStaleMinutesRejected', async () => {
  await newTagForm();
  await page.type('#tf-label', 'P-104');
  await page.type('#tf-pi_stale_minutes', '0');
  await page.click('#tagForm button[type=submit]');
  assert.equal(await toastText(page), 'Batas stale PI harus 1..10080 menit atau dikosongkan.');
});
