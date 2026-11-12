import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadServer } from '../lib/load-server.mjs';

// Jam dipatok supaya angka "lewat tenggat" dan "pengguna aktif" pasti.
async function as(user, pass, clock = '2026-11-07T09:00:00') {
  const s = await loadServer();
  s.AtlasClock.set(clock);
  if (user) {
    const r = await s.atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: user, inputPass: pass } });
    assert.equal(r.status, 'success', r.message);
  }
  return s;
}
const admin = () => as('admin', 'Admin-Atlas-2026');
const get = (s) => s.atlasApi('dashboardController.php');

test('dashboardKpisMatchSeed', async () => {
  const s = await admin();
  const r = await get(s);
  assert.equal(r.status, 'success');
  assert.equal(r.canViewUsers, true);
  const k = r.stats.kpis;
  assert.deepEqual(
    { scenes: k.scenes, scenesWithGps: k.scenesWithGps, areas: k.areas, tags: k.tags, tagScenes: k.tagScenes, observations: k.observations, openObs: k.openObs, overdueObs: k.overdueObs,
      scenarios: k.scenarios, simRuns: k.simRuns, passedRuns: k.passedRuns, avgSimScore: k.avgSimScore, rpTemplates: k.rpTemplates, rpSnippets: k.rpSnippets, users: k.users, pendingUsers: k.pendingUsers },
    { scenes: 12, scenesWithGps: 12, areas: 4, tags: 21, tagScenes: 11, observations: 16, openObs: 7, overdueObs: 8, scenarios: 3, simRuns: 12, passedRuns: 9, avgSimScore: 86, rpTemplates: 2, rpSnippets: 5, users: 11, pendingUsers: 3 });
  assert.equal(k.idleMinutes, 15);
  assert.equal(k.savedDocuments, 0);
  assert.deepEqual([...r.stats.obsByStatus].map((x) => x.name), ['Open', 'In Progress', 'Closed']);
  assert.equal(r.stats.obsByStatus.reduce((a, x) => a + x.value, 0), 16);
  assert.deepEqual([...r.stats.simRunsPerScenario].map((x) => x.value), [6, 3, 3]);
});

test('tagsPerSceneTop8', async () => {
  const r = await get(await admin());
  assert.equal(r.stats.tagsPerScene.length, 8);
  assert.deepEqual({ ...r.stats.tagsPerScene[0] }, { name: 'Pompa umpan P-101A/B', value: 5 });
});

test('usersByRoleAdminOnly', async () => {
  const r = await get(await admin());
  assert.deepEqual(Object.fromEntries(r.stats.usersByRole.map((x) => [x.name, x.value])), { Admin: 1, Kontributor: 4, Pengunjung: 3, Menunggu: 3 });
});

test('nonAdminGetsNoUserStats', async () => {
  const r = await get(await as('insp.statik01', 'Kontributor-2026'));
  assert.equal(r.status, 'success');
  assert.equal(r.canViewUsers, false);
  assert.deepEqual([...r.stats.usersByRole], []);
  assert.equal(r.stats.kpis.users, null);
  assert.equal(r.stats.kpis.pendingUsers, null);
});

test('activityNewestFirst', async () => {
  const s = await admin();
  let r = await get(s);
  assert.equal(r.stats.activity.length, 10);
  const times = r.stats.activity.map((a) => new Date(String(a.time).includes('T') ? a.time : a.time.replace(' ', 'T')).getTime());
  assert.deepEqual(times, [...times].sort((a, b) => b - a));
  const save = await s.atlasApi('observationController.php', { method: 'POST', form: { action: 'save', id: '', title: 'Uji aktivitas', description: '', scene_id: '4', pitch: '0', yaw: '10', status: 'Open', type: 'Leak / Spill', pic: 'Tim Uji', due_date: '2026-11-20' } });
  assert.equal(save.status, 'success');
  r = await get(s);
  // Temuan baru juga mencatat riwayat status "Terbuka" pada detik yang sama; PHP (usort stabil) menaruh
  // sumber status lebih dulu, jadi keduanya berada di dua entri teratas.
  assert.deepEqual(r.stats.activity.slice(0, 2).map((a) => a.text), ['Uji aktivitas → Terbuka', 'Temuan baru: Uji aktivitas']);
  // Riwayat status memakai label tampilan: ubah status lalu entri teratas adalah "judul → Dikerjakan".
  const id = s.store.table('observations').find((o) => o.title === 'Uji aktivitas').id;
  s.AtlasClock.set('2026-11-07T09:05:00');
  assert.equal((await s.atlasApi('observationController.php', { method: 'POST', form: { action: 'set_status', id: String(id), status: 'In Progress' } })).status, 'success');
  r = await get(s);
  assert.deepEqual({ kind: r.stats.activity[0].kind, text: r.stats.activity[0].text }, { kind: 'status', text: 'Uji aktivitas → Dikerjakan' });
});

test('activeUsersWithin15Minutes', async () => {
  const s = await admin();
  s.store.table('user_presence').update('insp.statik01', { last_seen: '2026-11-07 08:50:00' });
  s.store.table('user_presence').update('admin', { last_seen: '2026-11-07 08:40:00' });
  const r = await get(s);
  assert.equal(r.stats.kpis.activeUsers, 1);
});

test('pendingCannotRead', async () => {
  const p = await as('magang.tk01', 'Pengunjung-2026');
  assert.equal((await get(p)).message, 'Akun Anda belum disetujui.');
  const guest = await as(null);
  assert.equal((await get(guest)).message, 'Silakan login terlebih dahulu.');
});
