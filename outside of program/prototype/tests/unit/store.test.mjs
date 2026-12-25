import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadServer } from '../lib/load-server.mjs';

const SEED = { things: [{ id: 1, name: 'awal' }], others: [] };

test('insertAssignsIncrementingIds', async () => {
  const { store } = await loadServer({ seed: { others: [] } });
  const a = store.table('others').insert({ name: 'a' });
  const b = store.table('others').insert({ name: 'b' });
  assert.equal(a.id, 1);
  assert.equal(b.id, 2);
  assert.equal(store.table('others').get(2).name, 'b');
});

test('insertContinuesAfterSeedIds', async () => {
  const { store } = await loadServer({ seed: SEED });
  assert.equal(store.table('things').insert({ name: 'baru' }).id, 2);
});

test('rowsAreCopies', async () => {
  const { store } = await loadServer({ seed: SEED });
  const row = store.table('things').get(1);
  row.name = 'diubah di luar';
  assert.equal(store.table('things').get(1).name, 'awal');
});

test('updateAndRemove', async () => {
  const { store } = await loadServer({ seed: SEED });
  assert.equal(store.table('things').update(1, { name: 'x' }).name, 'x');
  assert.equal(store.table('things').update(99, { name: 'x' }), null);
  assert.equal(store.table('things').remove(1), true);
  assert.equal(store.table('things').remove(1), false);
  store.table('others').insert({ k: 1 }); store.table('others').insert({ k: 2 }); store.table('others').insert({ k: 1 });
  assert.equal(store.table('others').removeWhere((r) => r.k === 1), 2);
  assert.equal(store.table('others').all().length, 1);
});

test('resetRestoresSeed', async () => {
  const { store } = await loadServer({ seed: SEED });
  store.table('things').insert({ name: 'tambahan' });
  await store.reset(SEED);
  assert.deepEqual(store.table('things').all(), SEED.things);
});

test('blobRoundTrip', async () => {
  const { store } = await loadServer({ seed: SEED });
  const path = await store.putBlob(new Blob(['abc']));
  assert.match(path, /^idb:/);
  assert.equal(await (await store.getBlob(path)).text(), 'abc');
  await store.deleteBlob(path);
  assert.equal(await store.getBlob(path), null);
});

test('blobPutQuotaErrorLeavesNoRow', async () => {
  const { store, ctx } = await loadServer({ seed: SEED });
  ctx.__atlasFailNextBlobPut = true;
  let err = null;
  try {
    const path = await store.putBlob(new Blob(['foto']));
    store.table('others').insert({ path });
  } catch (e) { err = e; }
  assert.equal(err?.name, 'QuotaExceededError');
  assert.equal(store.table('others').all().length, 0);
  // kait hanya berlaku sekali
  assert.match(await store.putBlob(new Blob(['ok'])), /^idb:/);
});

test('clockCanBeFixed', async () => {
  const { AtlasClock } = await loadServer({ seed: SEED });
  AtlasClock.set('2026-10-29T14:32:00');
  assert.equal(AtlasClock.now().getHours(), 14);
  AtlasClock.set(null);
  assert.ok(Math.abs(AtlasClock.now() - Date.now()) < 1000);
});

test('fileUrlForRepoPath', async () => {
  const { run } = await loadServer({ seed: SEED });
  assert.equal(await run('atlasFileUrl("uploads/panos/a.jpg")'), '../uploads/panos/a.jpg');
});

test('keyedTablesUsePrimaryKey', async () => {
  const { store } = await loadServer({ seed: { settings: [{ key: 'idle_minutes', value: '15' }], user_presence: [] } });
  const s = store.table('settings');
  s.insert({ key: 'pi_poll_interval', value: '60' });
  assert.equal(s.get('idle_minutes').value, '15');
  assert.equal(s.update('idle_minutes', { value: '30' }).value, '30');
  assert.equal(s.all().every((r) => !('id' in r)), true);
  store.table('user_presence').insert({ username: 'admin', last_seen: '2026-10-29 09:00:00' });
  assert.equal(store.table('user_presence').get('admin').last_seen, '2026-10-29 09:00:00');
  assert.equal(store.table('user_presence').remove('admin'), true);
});
