import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadServer } from '../lib/load-server.mjs';

async function as(user = 'admin', pass = 'Admin-Atlas-2026') {
  const s = await loadServer();
  await s.atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: user, inputPass: pass } });
  return s;
}
const form = (over = {}) => ({ action: 'save', id: '', title: 'Flange bocor di E-105', description: 'Rembesan kecil', scene_id: '4', pitch: '-5', yaw: '130', status: 'Open', type: 'Leak / Spill', pic: 'Tim Statik', due_date: '2026-11-05', ...over });
const save = (api, f) => api('observationController.php', { method: 'POST', form: f });
const img = (name = 'foto.jpg', type = 'image/jpeg', size = 2000) => new File([new Uint8Array(size)], name, { type });

test('listOpenFirstThenDueDate', async () => {
  const { atlasApi } = await as();
  const r = await atlasApi('observationController.php');
  assert.equal(r.status, 'success');
  assert.equal(r.data.length, 16);
  assert.deepEqual([...r.statuses], ['Open', 'In Progress', 'Closed']);
  assert.equal(r.types.length, 11);
  assert.equal(r.data[0].observation_id, 'OBS-20261003-7C21D4');
  assert.equal(r.data.at(-1).status, 'Closed');
  const first = r.data[0];
  assert.equal(first.scene_code, 'TK-02');
  assert.equal(first.pic, first.person_in_charge);
  assert.equal(first.type_color, '#8d6e63');
  assert.equal(first.media_count, 0);
});

test('listFiltersByScene', async () => {
  const { atlasApi } = await as();
  const r = await atlasApi('observationController.php?scene_id=1');
  assert.deepEqual(r.data.map((o) => o.observation_id), ['OBS-20261008-1A9F02', 'OBS-20260915-A4D2F8']);
});

test('detailHasHistory', async () => {
  const { atlasApi } = await as();
  const r = await atlasApi('observationController.php?id=1');
  assert.equal(r.data.observation_id, 'OBS-20261003-7C21D4');
  assert.deepEqual(r.history.map((h) => h.status), ['Open', 'In Progress']);
});

test('readNeedsApproval', async () => {
  const { atlasApi } = await loadServer();
  assert.equal((await atlasApi('observationController.php')).message, 'Akses ditolak. Silakan login dengan akun yang sudah disetujui.');
});

test('saveCreatesPublicIdFormat', async () => {
  const { atlasApi, AtlasClock, store } = await as();
  AtlasClock.set('2026-10-29T10:00:00');
  const r = await save(atlasApi, form());
  assert.equal(r.message, 'Observation berhasil ditambahkan.');
  assert.match(r.data.observation_id, /^OBS-20261029-[0-9A-F]{6}$/);
  assert.equal(r.data.created_by, 'admin');
  const hist = store.table('observation_status_history').filter((h) => h.observation_id === r.data.observation_id);
  assert.deepEqual(hist.map((h) => h.status), ['Open']);
});

test('saveRequiresTitleAndPosition', async () => {
  const { atlasApi } = await as();
  assert.equal((await save(atlasApi, form({ title: ' ' }))).message, 'Judul wajib diisi.');
  assert.equal((await save(atlasApi, form({ yaw: '' }))).message, 'Posisi marker (pitch/yaw) wajib ditentukan dari viewer.');
  assert.equal((await save(atlasApi, form({ pitch: '95' }))).message, 'Pitch harus berada di antara -90 dan 90.');
  assert.equal((await save(atlasApi, form({ scene_id: '999' }))).message, 'Scene tidak ditemukan.');
  assert.equal((await save(atlasApi, form({ due_date: '2026-13-40' }))).message, 'Format due date tidak valid.');
  assert.equal((await save(atlasApi, form({ status: 'Done' }))).message, 'Status tidak valid.');
});

test('invalidTypeRejected', async () => {
  const { atlasApi } = await as();
  assert.equal((await save(atlasApi, form({ type: 'Banjir' }))).message, 'Tipe observation tidak dikenal.');
});

test('editKeepsStatusDateWhenUnchanged', async () => {
  const { atlasApi, store } = await as();
  const before = store.table('observations').get(2);
  const r = await save(atlasApi, form({ id: '2', title: 'Rembesan seal P-101B', scene_id: '1', status: 'Open' }));
  assert.equal(r.message, 'Observation berhasil diperbarui.');
  assert.equal(store.table('observations').get(2).status_change_date, before.status_change_date);
});

test('setStatusAppendsHistory', async () => {
  const { atlasApi, store } = await as();
  const r = await atlasApi('observationController.php', { method: 'POST', form: { action: 'set_status', id: '2', status: 'In Progress' } });
  assert.equal(r.message, 'Status observation berhasil diperbarui.');
  assert.equal(r.data.status, 'In Progress');
  const hist = store.table('observation_status_history').filter((h) => h.observation_id === 'OBS-20261008-1A9F02');
  assert.deepEqual(hist.map((h) => h.status), ['Open', 'In Progress']);
  assert.equal(hist.at(-1).changed_by, 'admin');
});

test('setSameStatusNoHistory', async () => {
  const { atlasApi, store } = await as();
  await atlasApi('observationController.php', { method: 'POST', form: { action: 'set_status', id: '2', status: 'Open' } });
  assert.equal(store.table('observation_status_history').filter((h) => h.observation_id === 'OBS-20261008-1A9F02').length, 1);
});

test('uploadMediaValidates', async () => {
  const { atlasApi, store } = await as();
  const up = (file) => atlasApi('observationController.php', { method: 'POST', form: { action: 'upload_media' }, files: { media: file } });
  const ok = await up(img());
  assert.equal(ok.message, 'Media berhasil diunggah.');
  assert.ok(await store.getBlob(ok.path));
  assert.equal((await up(img('besar.jpg', 'image/jpeg', 9 * 1024 * 1024))).message, 'Ukuran foto maksimal 8 MB.');
  assert.equal((await up(img('v.mp4', 'video/mp4', 26 * 1024 * 1024))).message, 'Ukuran video maksimal 25 MB.');
  assert.equal((await up(img('a.gif', 'image/gif'))).message, 'Format tidak didukung. Foto: JPG/PNG/WEBP. Video: MP4/WEBM/MOV.');
});

test('saveWithMediaAndRemovesDroppedBlobs', async () => {
  const { atlasApi, store } = await as();
  const a = (await atlasApi('observationController.php', { method: 'POST', form: { action: 'upload_media' }, files: { media: img('a.jpg') } })).path;
  const b = (await atlasApi('observationController.php', { method: 'POST', form: { action: 'upload_media' }, files: { media: img('b.mp4', 'video/mp4') } })).path;
  const r = await save(atlasApi, form({ has_media_field: '1', media_paths: [a, b] }));
  assert.equal(r.data.media_count, 2);
  assert.deepEqual([...r.data.media], [a, b]);
  assert.equal(r.data.photo, a);
  await save(atlasApi, form({ id: String(r.data.id), has_media_field: '1', media_paths: [b] }));
  assert.equal(await store.getBlob(a), null);
  assert.ok(await store.getBlob(b));
});

test('maxFiveMedia', async () => {
  const { atlasApi } = await as();
  const paths = [];
  for (let i = 0; i < 6; i++) paths.push((await atlasApi('observationController.php', { method: 'POST', form: { action: 'upload_media' }, files: { media: img(`f${i}.jpg`) } })).path);
  assert.equal((await save(atlasApi, form({ has_media_field: '1', media_paths: paths }))).message, 'Maksimal 5 media per observation.');
});

test('deleteRemovesAttachmentsAndHistory', async () => {
  const { atlasApi, store } = await as();
  const a = (await atlasApi('observationController.php', { method: 'POST', form: { action: 'upload_media' }, files: { media: img() } })).path;
  const r = await save(atlasApi, form({ has_media_field: '1', media_paths: [a] }));
  const d = await atlasApi('observationController.php', { method: 'POST', form: { action: 'delete', id: String(r.data.id) } });
  assert.equal(d.message, 'Observation berhasil dihapus.');
  assert.equal(store.table('observation_attachments').filter((x) => x.observation_id === r.data.observation_id).length, 0);
  assert.equal(store.table('observation_status_history').filter((x) => x.observation_id === r.data.observation_id).length, 0);
  assert.equal(await store.getBlob(a), null);
});

test('visitorCannotSave', async () => {
  const { atlasApi } = await as('opr.cdu03', 'Pengunjung-2026');
  assert.equal((await save(atlasApi, form())).message, 'Hanya admin dan contributor yang dapat mengubah observation.');
});

test('bulkUpdate', async () => {
  const { atlasApi, store } = await as();
  const r = await atlasApi('observationController.php', { method: 'POST', json: { action: 'bulk_update', updates: [{ id: 2, status: 'Closed', pic: 'Tim Rotating 2' }, { id: 3, title: '' }] } });
  assert.match(r.message, /^Observation berhasil diperbarui \(\d baris\)\.$/);
  assert.equal(store.table('observations').get(2).status, 'Closed');
  assert.equal(store.table('observations').get(3).title, 'Penutup peephole F-101 tidak terkunci');
  assert.equal(store.table('observation_status_history').filter((h) => h.observation_id === 'OBS-20261008-1A9F02').at(-1).status, 'Closed');
});
