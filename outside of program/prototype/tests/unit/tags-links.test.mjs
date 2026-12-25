import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadServer } from '../lib/load-server.mjs';

async function as(user = 'admin', pass = 'Admin-Atlas-2026') {
  const s = await loadServer();
  await s.atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: user, inputPass: pass } });
  return s;
}
const tagForm = (over = {}) => ({ tag_id: '', scene_id: '1', label: 'P-102', description: 'Pompa cadangan', pitch: '-2.5', yaw: '15', manufacturer: 'KSB', model: 'Etanorm', datasheet_url: '', pi_tag: '', ...over });

// ---------- tag ----------
test('tagListByScene', async () => {
  const { atlasApi } = await as();
  const r = await atlasApi('tagController.php?scene_id=1');
  assert.equal(r.status, 'success');
  assert.deepEqual(r.data.map((t) => t.label), ['P-101A', 'P-101B', 'PI-1011', 'FT-1012', 'TI-1013']);
  assert.equal(r.data[0].scene_code, 'CDU-01');
});

test('tagListAllHasSceneJoin', async () => {
  const { atlasApi } = await as();
  const r = await atlasApi('tagController.php?all=1');
  assert.equal(r.data.length, 21);
  assert.ok(r.data.every((t) => t.scene_title && t.scene_code));
});

test('tagListInvalidScene', async () => {
  const { atlasApi } = await as();
  assert.equal((await atlasApi('tagController.php?scene_id=0')).message, 'Scene ID tidak valid.');
});

test('tagReadNeedsApproval', async () => {
  const { atlasApi } = await loadServer();
  assert.equal((await atlasApi('tagController.php?all=1')).message, 'Anda tidak punya akses untuk membaca tag.');
});

test('tagCreateAndUpdate', async () => {
  const { atlasApi, store } = await as();
  const c = await atlasApi('tagController.php', { method: 'POST', form: tagForm() });
  assert.equal(c.message, 'Tag berhasil ditambahkan.');
  const row = store.table('tags').get(c.id);
  assert.equal(row.yaw, 15);
  assert.equal(row.datasheet_url, null);
  const u = await atlasApi('tagController.php', { method: 'POST', form: tagForm({ tag_id: String(c.id), label: 'P-102X' }) });
  assert.equal(u.message, 'Tag berhasil diperbarui.');
  assert.equal(store.table('tags').get(c.id).label, 'P-102X');
});

test('tagValidationMessages', async () => {
  const { atlasApi } = await as();
  const post = (o) => atlasApi('tagController.php', { method: 'POST', form: tagForm(o) });
  assert.equal((await post({ scene_id: '0' })).message, 'Scene tidak valid.');
  assert.equal((await post({ label: '  ' })).message, 'Label tag wajib diisi.');
  assert.equal((await post({ yaw: '' })).message, 'Posisi pitch/yaw belum ditentukan. Atur posisi tag dari viewer terlebih dahulu.');
  assert.equal((await post({ scene_id: '999' })).message, 'Scene tidak ditemukan (mungkin sudah dihapus).');
  assert.equal((await post({ tag_id: '999' })).message, 'Tag tidak ditemukan (mungkin sudah dihapus).');
});

test('javascriptUrlRejected', async () => {
  const { atlasApi } = await as();
  const r = await atlasApi('tagController.php', { method: 'POST', form: tagForm({ datasheet_url: 'javascript:alert(1)' }) });
  assert.equal(r.message, 'Link dan datasheet harus berupa alamat http:// atau https://.');
  const ok = await atlasApi('tagController.php', { method: 'POST', form: tagForm({ datasheet_url: 'idb:1234' }) });
  assert.equal(ok.status, 'success');
});

test('tagDelete', async () => {
  const { atlasApi, store } = await as();
  assert.equal((await atlasApi('tagController.php', { method: 'DELETE', form: { id: '1' } })).message, 'Tag berhasil dihapus.');
  assert.equal(store.table('tags').get(1), null);
  assert.equal((await atlasApi('tagController.php', { method: 'DELETE', form: { id: '1' } })).message, 'Tag tidak ditemukan (mungkin sudah dihapus sebelumnya).');
  assert.equal((await atlasApi('tagController.php', { method: 'DELETE', form: { id: '0' } })).message, 'ID tag tidak valid.');
});

test('visitorCannotWriteTags', async () => {
  const { atlasApi } = await as('opr.cdu03', 'Pengunjung-2026');
  assert.equal((await atlasApi('tagController.php', { method: 'POST', form: tagForm() })).message, 'Hanya admin/contributor yang dapat mengubah tag.');
  assert.equal((await atlasApi('tagController.php', { method: 'DELETE', form: { id: '1' } })).message, 'Hanya admin/contributor yang dapat menghapus tag.');
});

test('tagBulkUpdate', async () => {
  const { atlasApi, store } = await as();
  const r = await atlasApi('tagController.php', { method: 'POST', json: { action: 'bulk_update', updates: [{ id: 1, description: 'Pompa umpan crude A (utama)' }, { id: 2, model: 'OHH 6x4-13B', yaw: '30' }] } });
  assert.equal(r.message, 'Tag berhasil diperbarui (2 baris).');
  assert.equal(r.saved, 2);
  assert.equal(r.data.length, 2);
  assert.equal(store.table('tags').get(2).yaw, 30);
});

test('bulkUpdateNoChangesReportsNothingToSave', async () => {
  const { atlasApi } = await as();
  assert.equal((await atlasApi('tagController.php', { method: 'POST', json: { action: 'bulk_update', updates: [] } })).message, 'Tidak ada perubahan untuk disimpan.');
});

test('bulkUpdateBadUrlRollsBack', async () => {
  const { atlasApi, store } = await as();
  const r = await atlasApi('tagController.php', { method: 'POST', json: { action: 'bulk_update', updates: [{ id: 1, description: 'ubah' }, { id: 2, datasheet_url: 'data:text/html,x' }] } });
  assert.equal(r.status, 'error');
  assert.equal(store.table('tags').get(1).description, 'Pompa umpan crude A');
});

test('uploadDatasheet', async () => {
  const { atlasApi, store } = await as();
  const pdf = new File([new Uint8Array([37, 80, 68, 70])], 'ds.pdf', { type: 'application/pdf' });
  const r = await atlasApi('tagController.php', { method: 'POST', form: { action: 'upload_datasheet' }, files: { datasheet: pdf } });
  assert.equal(r.message, 'Datasheet berhasil diunggah.');
  assert.match(r.path, /^idb:/);
  assert.ok(await store.getBlob(r.path));
  const bad = await atlasApi('tagController.php', { method: 'POST', form: { action: 'upload_datasheet' }, files: { datasheet: new File(['x'], 'a.png', { type: 'image/png' }) } });
  assert.equal(bad.message, 'Datasheet harus berupa file PDF.');
});

// ---------- tautan scene ----------
const linkForm = (over = {}) => ({ nav_link_id: '', scene_id: '7', target_scene_id: '1', label: 'Ke pompa umpan', symbol: 'up', pitch: '-6', yaw: '40', target_pitch: '0', target_yaw: '-8', ...over });

test('navLinkListByScene', async () => {
  const { atlasApi } = await as();
  const r = await atlasApi('navLinkController.php?scene_id=1');
  assert.equal(r.data.length, 2);
  assert.ok(r.data.every((l) => l.target_scene_name && l.target_scene_title));
});

test('navLinkListAll', async () => {
  const { atlasApi } = await as();
  const r = await atlasApi('navLinkController.php?all=1');
  assert.equal(r.data.length, 17);
  assert.ok(r.data.every((l) => l.scene_code && l.target_scene_name));
});

test('navLinkCreateUpdateDelete', async () => {
  const { atlasApi, store } = await as();
  const c = await atlasApi('navLinkController.php', { method: 'POST', form: linkForm() });
  assert.equal(c.message, 'Nav link berhasil ditambahkan.');
  const id = store.table('nav_links').all().at(-1).id;
  assert.equal(store.table('nav_links').get(id).target_yaw, -8);
  const u = await atlasApi('navLinkController.php', { method: 'POST', form: linkForm({ nav_link_id: String(id), label: 'Ke P-101' }) });
  assert.equal(u.message, 'Nav link berhasil diperbarui.');
  const d = await atlasApi('navLinkController.php', { method: 'DELETE', form: { id: String(id) } });
  assert.equal(d.message, 'Nav link berhasil dihapus.');
});

test('navLinkToSameSceneRejected', async () => {
  const { atlasApi } = await as();
  assert.equal((await atlasApi('navLinkController.php', { method: 'POST', form: linkForm({ target_scene_id: '7' }) })).message, 'Scene tujuan tidak boleh sama dengan scene saat ini.');
});

test('navLinkValidation', async () => {
  const { atlasApi } = await as();
  const post = (o) => atlasApi('navLinkController.php', { method: 'POST', form: linkForm(o) });
  assert.equal((await post({ target_scene_id: '' })).message, 'Scene asal dan Scene tujuan wajib diisi.');
  assert.equal((await post({ symbol: 'atas' })).message, 'Simbol arah tidak valid.');
  assert.equal((await post({ scene_id: '999' })).message, 'Scene asal tidak ditemukan (mungkin sudah dihapus).');
});

test('navLinkToDeletedSceneRejected', async () => {
  const { atlasApi } = await as();
  await atlasApi('deleteScene.php', { method: 'POST', form: { id: '1' } });
  assert.equal((await atlasApi('navLinkController.php', { method: 'POST', form: linkForm() })).message, 'Scene tujuan tidak ditemukan (mungkin sudah dihapus).');
});

test('visitorCannotWriteLinks', async () => {
  const { atlasApi } = await as('opr.cdu03', 'Pengunjung-2026');
  assert.equal((await atlasApi('navLinkController.php', { method: 'POST', form: linkForm() })).message, 'Hanya admin dan contributor yang dapat mengubah nav link.');
});

test('navLinkBulkUpdate', async () => {
  const { atlasApi, store } = await as();
  const r = await atlasApi('navLinkController.php', { method: 'POST', json: { action: 'bulk_update', updates: [{ id: 1, label: 'Ke F-101' }, { id: 2, target_scene_id: 1 }] } });
  assert.equal(r.message, 'Nav link berhasil diperbarui (1 baris).');
  assert.equal(store.table('nav_links').get(1).label, 'Ke F-101');
});

// ---------- Paritas Task 5: batas basi PI per tag (tagStaleMinutes PHP) ----------
const STALE_ERR = 'Batas stale PI harus 1..10080 menit atau dikosongkan.';
test('staleMinutesValidated', async () => {
  const { atlasApi, store } = await as();
  const save = (v) => atlasApi('tagController.php', { method: 'POST', form: tagForm({ label: 'T-' + v, pi_stale_minutes: v }) });
  for (const bad of ['0', '10081', 'abc']) assert.equal((await save(bad)).message, STALE_ERR, bad);
  const empty = await save('');
  assert.equal(empty.status, 'success');
  assert.equal(store.table('tags').get(empty.id).pi_stale_minutes, null);
  const ok = await save('30');
  assert.equal(store.table('tags').get(ok.id).pi_stale_minutes, 30);
  const fresh = await atlasApi('tagController.php', { method: 'POST', form: tagForm({ label: 'Tanpa ikon' }) });
  assert.equal(store.table('tags').get(fresh.id).icon, '📌');
});

test('bulkUpdateStaleMinutes', async () => {
  const { atlasApi, store } = await as();
  const bulk = (v) => atlasApi('tagController.php', { method: 'POST', json: { action: 'bulk_update', updates: [{ id: 3, pi_stale_minutes: v }] } });
  assert.equal((await bulk('15')).status, 'success');
  assert.equal(store.table('tags').get(3).pi_stale_minutes, 15);
  assert.equal((await bulk(0)).message, STALE_ERR);
  assert.equal(store.table('tags').get(3).pi_stale_minutes, 15);   // gagal: tidak ada yang berubah
  assert.equal((await bulk('')).status, 'success');
  assert.equal(store.table('tags').get(3).pi_stale_minutes, null);
});
