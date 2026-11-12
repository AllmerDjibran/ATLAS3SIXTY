import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadServer } from '../lib/load-server.mjs';

const SEED = {
  users: [
    { id: 1, username: 'admin', password: 'Admin-Atlas-2026', role: 'admin', status: 'approved', created_at: '2026-09-21 13:45:56', updated_at: '2026-09-21 13:45:56', session_token: null },
    { id: 2, username: 'insp.statik01', password: 'Kontributor-2026', role: 'contributor', status: 'approved', created_at: '2026-09-22 10:00:00', updated_at: '2026-09-22 10:00:00', session_token: null },
    { id: 3, username: 'opr.cdu03', password: 'Pengunjung-2026', role: 'visitor', status: 'approved', created_at: '2026-10-01 08:00:00', updated_at: '2026-10-01 08:00:00', session_token: null },
    { id: 4, username: 'magang.tk01', password: 'Pengunjung-2026', role: 'visitor', status: 'pending', created_at: '2026-10-28 10:14:00', updated_at: '2026-10-28 10:14:00', session_token: null },
  ],
  user_presence: [], login_attempts: [], settings: [{ key: 'idle_minutes', value: '15' }],
};
const login = (api, u, p) => api('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: u, inputPass: p } });
const um = (api, form) => api('userManagement.php', { method: 'POST', form });

test('loginWithSeedAdminSucceeds', async () => {
  const { atlasApi, AtlasSession } = await loadServer({ seed: SEED });
  const r = await login(atlasApi, 'admin', 'Admin-Atlas-2026');
  assert.equal(r.status, 'success');
  assert.deepEqual({ ...r.user }, { username: 'admin', role: 'admin', status: 'approved' });
  assert.equal(AtlasSession.current().username, 'admin');
});

test('loginWrongPasswordFails', async () => {
  const { atlasApi, AtlasSession } = await loadServer({ seed: SEED });
  const r = await login(atlasApi, 'admin', 'salah-sekali');
  assert.equal(r.status, 'error');
  assert.equal(r.message, 'Username atau password salah!');
  assert.equal(AtlasSession.current(), null);
});

test('loginEmptyFieldsFails', async () => {
  const { atlasApi } = await loadServer({ seed: SEED });
  assert.equal((await login(atlasApi, '', '')).message, 'Harap isi semua kolom!');
});

test('fiveFailuresLockAccount', async () => {
  const { atlasApi, AtlasClock } = await loadServer({ seed: SEED });
  AtlasClock.set('2026-10-29T09:00:00');
  for (let i = 0; i < 5; i++) await login(atlasApi, 'admin', 'salah-' + i);
  const r = await login(atlasApi, 'admin', 'Admin-Atlas-2026');
  assert.equal(r.message, 'Terlalu banyak percobaan login gagal. Coba lagi dalam 15 menit.');
});

test('lockExpiresAfter15Minutes', async () => {
  const { atlasApi, AtlasClock } = await loadServer({ seed: SEED });
  AtlasClock.set('2026-10-29T09:00:00');
  for (let i = 0; i < 5; i++) await login(atlasApi, 'admin', 'salah-' + i);
  AtlasClock.set('2026-10-29T09:15:01');
  assert.equal((await login(atlasApi, 'admin', 'Admin-Atlas-2026')).status, 'success');
});

test('registerEnforcesPasswordPolicy', async () => {
  const { atlasApi } = await loadServer({ seed: SEED });
  const reg = (u, p) => atlasApi('auth.php', { method: 'POST', form: { action_type: 'register', regUser: u, regPass: p, regPass2: p } });
  assert.equal((await reg('baru.satu', 'Pendek-12')).message, 'Password minimal 10 karakter.');
  assert.equal((await reg('baru.satu.x', 'baru.satu.x')).message, 'Password tidak boleh sama dengan username.');
  assert.match((await reg('baru.satu', 'aaaaaaaaaa')).message, /terlalu mudah ditebak/);
  const mismatch = await atlasApi('auth.php', { method: 'POST', form: { action_type: 'register', regUser: 'baru.dua', regPass: 'Kata-Sandi-01', regPass2: 'Kata-Sandi-02' } });
  assert.equal(mismatch.message, 'Password tidak sama');
  assert.equal((await reg('admin', 'Kata-Sandi-01')).message, 'Username sudah terdaftar, gunakan yang lain.');
  assert.match((await reg('<b>x</b>', 'Kata-Sandi-01')).message, /Username maksimal 50 karakter/);
});

test('registerCreatesPendingVisitor', async () => {
  const { atlasApi, store } = await loadServer({ seed: SEED });
  const r = await atlasApi('auth.php', { method: 'POST', form: { action_type: 'register', regUser: 'opr.baru', regPass: 'Kata-Sandi-01', regPass2: 'Kata-Sandi-01' } });
  assert.equal(r.status, 'success');
  assert.equal(r.message, 'Pendaftaran berhasil disimpan! Menunggu persetujuan admin.');
  const u = store.table('users').find((x) => x.username === 'opr.baru');
  assert.equal(u.status, 'pending');
  assert.equal(u.role, 'visitor');
});

test('pendingUserIsNotApproved', async () => {
  const { atlasApi, AtlasSession, run } = await loadServer({ seed: SEED });
  await login(atlasApi, 'magang.tk01', 'Pengunjung-2026');
  assert.equal(AtlasSession.current().status, 'pending');
  assert.equal(run('fsApproved(AtlasSession.current())'), false);
});

test('visitorCannotManageUsers', async () => {
  const { atlasApi } = await loadServer({ seed: SEED });
  await login(atlasApi, 'opr.cdu03', 'Pengunjung-2026');
  const r = await um(atlasApi, { action: 'add_user', username: 'x.y', password: 'Kata-Sandi-01', role: 'visitor' });
  assert.equal(r.status, 'error');
  assert.equal(r.message, 'Akses ditolak. Silakan login terlebih dahulu.');
});

test('adminAddsUserWithPolicy', async () => {
  const { atlasApi, store } = await loadServer({ seed: SEED });
  await login(atlasApi, 'admin', 'Admin-Atlas-2026');
  assert.equal((await um(atlasApi, { action: 'add_user', username: 'x.y', password: 'pendek', role: 'visitor' })).message, 'Password minimal 10 karakter.');
  assert.equal((await um(atlasApi, { action: 'add_user', username: 'x.y', password: 'Kata-Sandi-01', role: 'boss' })).message, 'Role tidak valid.');
  assert.equal((await um(atlasApi, { action: 'add_user', username: 'admin', password: 'Kata-Sandi-01', role: 'visitor' })).message, 'Username sudah digunakan.');
  const ok = await um(atlasApi, { action: 'add_user', username: 'x.y', password: 'Kata-Sandi-01', role: 'contributor' });
  assert.equal(ok.message, "Akun 'x.y' berhasil ditambahkan.");
  assert.equal(store.table('users').find((u) => u.username === 'x.y').status, 'approved');
});

test('adminApprovesAndChangesRole', async () => {
  const { atlasApi, store } = await loadServer({ seed: SEED });
  await login(atlasApi, 'admin', 'Admin-Atlas-2026');
  const r = await um(atlasApi, { action: 'update_user', id: 4, username: 'magang.tk01', status: 'approved', role: 'contributor' });
  assert.equal(r.message, 'Akun berhasil diperbarui.');
  const u = store.table('users').get(4);
  assert.equal(u.status, 'approved');
  assert.equal(u.role, 'contributor');
});

test('resetPasswordThenLogin', async () => {
  const { atlasApi, AtlasSession } = await loadServer({ seed: SEED });
  await login(atlasApi, 'admin', 'Admin-Atlas-2026');
  assert.equal((await um(atlasApi, { action: 'reset_password', id: 3, new_password: 'Sandi-Baru-77' })).message, 'Password akun berhasil diperbarui.');
  AtlasSession.logout();
  assert.equal((await login(atlasApi, 'opr.cdu03', 'Sandi-Baru-77')).status, 'success');
});

test('adminCannotDeleteSelf', async () => {
  const { atlasApi, store } = await loadServer({ seed: SEED });
  await login(atlasApi, 'admin', 'Admin-Atlas-2026');
  assert.equal((await um(atlasApi, { action: 'delete_user', id: 1 })).message, 'Anda tidak dapat menghapus akun Anda sendiri.');
  assert.equal((await um(atlasApi, { action: 'delete_user', id: 3 })).message, 'Akun berhasil dihapus.');
  assert.equal(store.table('users').get(3), null);
});

test('getAccountsFiltersByStatus', async () => {
  const { atlasApi } = await loadServer({ seed: SEED });
  await login(atlasApi, 'admin', 'Admin-Atlas-2026');
  const r = await atlasApi('getAccounts.php?format=json&status=pending');
  assert.equal(r.status, 'success');
  assert.deepEqual(r.data.map((u) => u.username), ['magang.tk01']);
  assert.equal(r.data[0].password, undefined);
});

test('roleChangeTakesEffectNextRequest', async () => {
  const { atlasApi, AtlasSession, store, run } = await loadServer({ seed: SEED });
  await login(atlasApi, 'insp.statik01', 'Kontributor-2026');
  assert.equal(run('fsCanWrite(AtlasSession.current())'), true);
  store.table('users').update(2, { role: 'visitor' });
  assert.equal(AtlasSession.current().role, 'visitor');
  assert.equal(run('fsCanWrite(AtlasSession.current())'), false);
});

test('sessionCheckExpiresAfterIdle', async () => {
  const { atlasApi, AtlasClock, AtlasSession } = await loadServer({ seed: SEED });
  AtlasClock.set('2026-10-29T09:00:00');
  await login(atlasApi, 'admin', 'Admin-Atlas-2026');
  let r = await atlasApi('auth.php?action=session_check');
  assert.equal(r.valid, true);
  assert.equal(r.idleMinutes, 15);
  assert.equal(r.remainingSeconds, 900);
  AtlasClock.set('2026-10-29T09:15:01');
  r = await atlasApi('auth.php?action=session_check');
  assert.equal(r.valid, false);
  assert.equal(r.reason, 'idle');
  assert.equal(AtlasSession.current(), null);
});

test('sessionActivityResetsIdle', async () => {
  const { atlasApi, AtlasClock } = await loadServer({ seed: SEED });
  AtlasClock.set('2026-10-29T09:00:00');
  await login(atlasApi, 'admin', 'Admin-Atlas-2026');
  AtlasClock.set('2026-10-29T09:10:00');
  assert.equal((await atlasApi('auth.php', { method: 'POST', form: { action_type: 'session_activity' } })).ok, true);
  AtlasClock.set('2026-10-29T09:20:00');
  assert.equal((await atlasApi('auth.php?action=session_check')).valid, true);
});

test('setIdleMinutesAdminOnlyAndRange', async () => {
  const { atlasApi, AtlasSession } = await loadServer({ seed: SEED });
  await login(atlasApi, 'admin', 'Admin-Atlas-2026');
  const set = (v) => atlasApi('auth.php', { method: 'POST', form: { action_type: 'set_idle_minutes', idle_minutes: v } });
  assert.equal((await set(0)).message, 'Masukkan jumlah menit antara 1 - 720.');
  assert.equal((await set(30)).message, 'Pengaturan idle berhasil diperbarui (30 menit).');
  AtlasSession.logout();
  await login(atlasApi, 'insp.statik01', 'Kontributor-2026');
  assert.equal((await set(20)).message, 'Hanya admin yang dapat mengubah pengaturan ini.');
});

test('unknownEndpointReturnsError', async () => {
  const { atlasApi } = await loadServer({ seed: SEED });
  assert.deepEqual({ ...(await atlasApi('tidakada.php')) }, { status: 'error', message: 'Endpoint tidak dikenal.' });
});
