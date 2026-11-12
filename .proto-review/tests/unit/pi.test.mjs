import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadServer } from '../lib/load-server.mjs';

async function asAdmin() {
  const s = await loadServer();
  await s.atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: 'admin', inputPass: 'Admin-Atlas-2026' } });
  return s;
}
// Kontrak piController.php 14.8.0: POST ?action=batch dengan body JSON { paths: [...] }.
const batch = (s, paths) => s.atlasApi('piController.php?action=batch', { method: 'POST', json: { paths } });

test('batchPostPaths', async () => {
  const s = await asAdmin();
  const r = await batch(s, ['CDU.PI1011.PV', 'CDU.FT1012.PV', 'CDU.PI1011.PV', ' ']);
  assert.equal(r.status, 'success');
  assert.equal('interval' in r, false);
  assert.deepEqual(r.data.map((x) => x.piTag), ['CDU.PI1011.PV', 'CDU.FT1012.PV']);   // unik, kosong dibuang
  assert.ok(r.data.every((x) => x.status === 'Good' && x.simulated === true && typeof x.value === 'number' && x.timestamp));
  assert.equal(r.data[0].uom, 'bar g');
});

test('batchRejectsNonArray', async () => {
  const s = await asAdmin();
  assert.equal((await batch(s, 'CDU.PI1011.PV')).message, 'Field paths harus berupa array.');
  assert.deepEqual([...(await batch(s, [])).data], []);
});

test('batchMax100', async () => {
  const s = await asAdmin();
  const r = await batch(s, Array.from({ length: 101 }, (_, i) => `T.${i}.PV`));
  assert.equal(r.message, 'Maksimal 100 tag per permintaan batch.');
});

test('batchNotConfigured', async () => {
  const s = await asAdmin();
  s.store.table('settings').update('pi_base_url', { value: '' });
  const r = await batch(s, ['CDU.PI1011.PV']);
  assert.equal(r.status, 'success');
  assert.deepEqual({ ...r.data[0] }, { piTag: 'CDU.PI1011.PV', value: null, timestamp: null, uom: '', status: 'Not Configured', error: 'PI not configured' });
});

test('frozenTagKeepsOldTimestamp', async () => {
  const s = await asAdmin();
  s.AtlasClock.set('2026-11-07T09:00:00');
  const r = await batch(s, ['UTL.PI3102.PV', 'CDU.PI1011.PV']);
  assert.equal(r.data[0].timestamp, '2026-10-29T06:00:00.000Z');
  assert.notEqual(r.data[1].timestamp, '2026-10-29T06:00:00.000Z');
});

test('valueStaysWithinTwoPercentOfBase', async () => {
  const s = await asAdmin();
  for (const t of ['2026-10-29T09:00:00', '2026-10-29T09:00:15', '2026-10-29T09:00:45']) {
    s.AtlasClock.set(t);
    const v = (await batch(s, ['CDU.PI1011.PV'])).data[0].value;
    assert.ok(Math.abs(v - 12.4) <= 12.4 * 0.02 + 1e-9, String(v));
  }
});

test('unknownTagGetsStableBase', async () => {
  const s = await asAdmin();
  const a = (await batch(s, ['X.Y.Z'])).data[0];
  const b = (await batch(s, ['X.Y.Z'])).data[0];
  assert.ok(a.value >= 0 && a.value <= 102);
  assert.ok(Math.abs(a.value - b.value) < 3);
});

test('batchNeedsLoginAndApproval', async () => {
  const guest = await loadServer();
  assert.equal((await batch(guest, ['a'])).message, 'Silakan login terlebih dahulu.');
  const p = await loadServer();
  await p.atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: 'magang.tk01', inputPass: 'Pengunjung-2026' } });
  assert.equal((await batch(p, ['a'])).message, 'Akses ditolak. Akun Anda belum disetujui.');
  const s = await asAdmin();
  assert.equal((await s.atlasApi('piController.php?action=batch&tags=a')).message, 'Aksi PI tidak dikenal.');
});
