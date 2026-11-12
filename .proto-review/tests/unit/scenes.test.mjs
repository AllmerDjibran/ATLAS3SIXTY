import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadServer } from '../lib/load-server.mjs';

async function asAdmin() {
  const s = await loadServer();
  await s.atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: 'admin', inputPass: 'Admin-Atlas-2026' } });
  return s;
}
const jpeg = (size = 1000, name = 'pano.jpg', type = 'image/jpeg') => new File([new Uint8Array(size)], name, { type });
const baseForm = (over = {}) => ({ sceneId: 'TK-04', title: 'Pompa baru', area: 'Tangki timbun', latitude: '-1.2430', longitude: '116.8170', captureDateTime: '2026-10-28T09:15', hfov: '90', cfgNorthOffset: '', default_yaw: '0', default_pitch: '0', ...over });
const save = (api, form, files) => api('configFormController.php', { method: 'POST', form, files });

test('listRequiresApproved', async () => {
  const { atlasApi } = await loadServer();
  const r = await atlasApi('getScenes.php');
  assert.equal(r.status, 'error');
  assert.equal(r.message, 'Akses ditolak. Silakan login dengan akun yang sudah disetujui.');
});

test('pendingUserCannotReadScenes', async () => {
  const { atlasApi } = await loadServer();
  await atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: 'magang.tk01', inputPass: 'Pengunjung-2026' } });
  assert.equal((await atlasApi('getScenes.php')).status, 'error');
});

test('listOrdersByIdDesc', async () => {
  const { atlasApi } = await asAdmin();
  const r = await atlasApi('getScenes.php');
  assert.equal(r.status, 'success');
  assert.equal(r.data.length, 12);
  assert.equal(r.data[0].id, 12);
});

test('createSceneStoresBlobAndRow', async () => {
  const { atlasApi, store } = await asAdmin();
  const r = await save(atlasApi, baseForm(), { panoramaUpload: jpeg() });
  assert.equal(r.status, 'success');
  assert.equal(r.message, 'Scene berhasil ditambahkan.');
  assert.equal(r.scene_id, 'TK-04');
  const row = store.table('scenes').get(r.id);
  assert.equal(row.title, 'Pompa baru');
  assert.equal(row.latitude, -1.243);
  assert.equal(row.north_offset, null);
  assert.match(row.panorama, /^idb:/);
  assert.ok(await store.getBlob(row.panorama));
});

test('titleFallsBackToSceneId', async () => {
  const { atlasApi, store } = await asAdmin();
  const r = await save(atlasApi, baseForm({ title: '' }), { panoramaUpload: jpeg() });
  assert.equal(store.table('scenes').get(r.id).title, 'TK-04');
});

test('createSceneWithoutFileFails', async () => {
  const { atlasApi } = await asAdmin();
  assert.equal((await save(atlasApi, baseForm())).message, 'File panorama wajib diupload dan tidak boleh error.');
});

test('createSceneRejects51MB', async () => {
  const { atlasApi } = await asAdmin();
  assert.equal((await save(atlasApi, baseForm(), { panoramaUpload: jpeg(51 * 1024 * 1024) })).message, 'Ukuran file panorama maksimal 50 MB.');
});

test('createSceneRejectsGif', async () => {
  const { atlasApi } = await asAdmin();
  const r = await save(atlasApi, baseForm(), { panoramaUpload: jpeg(1000, 'a.gif', 'image/gif') });
  assert.equal(r.message, 'Format file tidak valid. Hanya diizinkan JPG, JPEG, dan PNG.');
});

test('requiredFieldsValidated', async () => {
  const { atlasApi } = await asAdmin();
  assert.equal((await save(atlasApi, baseForm({ sceneId: ' ' }), { panoramaUpload: jpeg() })).message, 'Scene ID wajib diisi.');
  assert.equal((await save(atlasApi, baseForm({ latitude: '' }), { panoramaUpload: jpeg() })).message, 'Latitude dan Longitude wajib diisi.');
});

test('visitorCannotCreateScene', async () => {
  const { atlasApi } = await loadServer();
  await atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: 'opr.cdu03', inputPass: 'Pengunjung-2026' } });
  const r = await save(atlasApi, baseForm(), { panoramaUpload: jpeg() });
  assert.equal(r.message, 'Akses ditolak. Hanya admin dan contributor yang dapat menyimpan scene.');
});

test('updateKeepsPanoramaWhenNoFile', async () => {
  const { atlasApi, store } = await asAdmin();
  const before = store.table('scenes').get(3);
  const r = await save(atlasApi, baseForm({ id: '3', sceneId: 'CDU-03', title: 'Kolom T-101 lantai 3', cfgNorthOffset: '45' }));
  assert.equal(r.message, 'Scene berhasil diperbarui.');
  const after = store.table('scenes').get(3);
  assert.equal(after.panorama, before.panorama);
  assert.equal(after.north_offset, 45);
  assert.equal(after.title, 'Kolom T-101 lantai 3');
});

test('updateOmittedFieldsBecomeNullLikePhp', async () => {
  const { atlasApi, store } = await asAdmin();
  await save(atlasApi, { id: '1', sceneId: 'CDU-01', latitude: '-1.2', longitude: '116.8' });
  assert.equal(store.table('scenes').get(1).default_yaw, null);
});

test('updateMissingSceneFails', async () => {
  const { atlasApi } = await asAdmin();
  assert.equal((await save(atlasApi, baseForm({ id: '999' }))).message, 'Data scene yang akan diedit tidak ditemukan.');
});

test('updateReplacesAndDeletesOldBlob', async () => {
  const { atlasApi, store } = await asAdmin();
  const r = await save(atlasApi, baseForm(), { panoramaUpload: jpeg() });
  const oldPath = store.table('scenes').get(r.id).panorama;
  await save(atlasApi, baseForm({ id: String(r.id) }), { panoramaUpload: jpeg(2000) });
  const newPath = store.table('scenes').get(r.id).panorama;
  assert.notEqual(newPath, oldPath);
  assert.equal(await store.getBlob(oldPath), null);
});

test('deleteCascadesTagsLinksObservationsBlobs', async () => {
  const { atlasApi, store } = await asAdmin();
  const created = await save(atlasApi, baseForm(), { panoramaUpload: jpeg() });
  const id = created.id;
  const pano = store.table('scenes').get(id).panorama;
  store.table('tags').insert({ scene_id: id, label: 'P-401', pitch: 0, yaw: 0 });
  store.table('nav_links').insert({ scene_id: 1, target_scene_id: id, label: 'Ke TK-04', symbol: 'up', pitch: 0, yaw: 0 });
  store.table('nav_links').insert({ scene_id: id, target_scene_id: 1, label: 'Ke CDU-01', symbol: 'up', pitch: 0, yaw: 0 });
  const att = await store.putBlob(new Blob(['foto']));
  store.table('observations').insert({ observation_id: 'OBS-20261029-ABCDEF', scene_id: id, type: 'Other', status: 'Open', title: 'x', pitch: 0, yaw: 0 });
  store.table('observation_attachments').insert({ observation_id: 'OBS-20261029-ABCDEF', file_path: att, file_size: 4 });
  store.table('observation_status_history').insert({ observation_id: 'OBS-20261029-ABCDEF', status: 'Open' });
  const r = await atlasApi('deleteScene.php', { method: 'POST', form: { id: String(id) } });
  assert.equal(r.message, 'Scene berhasil dihapus.');
  assert.equal(store.table('scenes').get(id), null);
  assert.equal(store.table('tags').filter((t) => t.scene_id === id).length, 0);
  assert.equal(store.table('nav_links').filter((l) => l.scene_id === id || l.target_scene_id === id).length, 0);
  assert.equal(store.table('observations').filter((o) => o.scene_id === id).length, 0);
  assert.equal(store.table('observation_attachments').all().filter((a) => a.observation_id === 'OBS-20261029-ABCDEF').length, 0);
  assert.equal(store.table('observation_status_history').filter((h) => h.observation_id === 'OBS-20261029-ABCDEF').length, 0);
  assert.equal(await store.getBlob(pano), null);
  assert.equal(await store.getBlob(att), null);
});

test('insertFailureRemovesBlob', async () => {
  const { atlasApi, store, ctx } = await asAdmin();
  const before = store.table('scenes').all().length;
  ctx.__atlasFailNextFlush = true;
  const r = await save(atlasApi, baseForm(), { panoramaUpload: jpeg() });
  assert.equal(r.status, 'error');
  assert.equal(store.table('scenes').all().length, before);
  assert.equal(ctx.__atlasLastPutBlob && await store.getBlob(ctx.__atlasLastPutBlob), null);
});
