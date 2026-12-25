// ==========================================
// auth.php (palsu)
// Meniru auth.php:158-333. Perbedaan: login/register membalas JSON, bukan redirect + flash session.
// POST action_type = login | register | logout | session_activity | set_idle_minutes
// GET  ?action=session_check -> {valid, reason?, remainingSeconds?, idleMinutes}
// ==========================================
(() => {
  const MAX_PER_USER = 5;      // PV_LOGIN_MAX_PER_USER_IP
  const MAX_PER_IP = 20;       // PV_LOGIN_MAX_PER_IP
  const WINDOW_S = 15 * 60;
  const IP = '127.0.0.1';
  const nowS = () => Math.floor(AtlasClock.now().getTime() / 1000);

  // Sama dengan pv_passwordPolicyError (sessionBootstrap.php:97-108).
  function passwordPolicyError(username, password) {
    if ([...password].length < 10) return 'Password minimal 10 karakter.';
    if (username !== '' && password.trim().toLowerCase() === username.trim().toLowerCase()) return 'Password tidak boleh sama dengan username.';
    if (new Set([...password]).size < 4) return 'Password terlalu mudah ditebak, gunakan kombinasi karakter yang lebih beragam.';
    return null;
  }
  window.fsPasswordPolicyError = passwordPolicyError;

  function locked(username) {
    const since = nowS() - WINDOW_S;
    const rows = AtlasStore.table('login_attempts').filter((r) => r.attempted_at >= since);
    return rows.filter((r) => r.username === username && r.ip === IP).length >= MAX_PER_USER || rows.filter((r) => r.ip === IP).length >= MAX_PER_IP;
  }

  function touchPresence(username) {
    const t = AtlasStore.table('user_presence');
    if (t.get(username)) t.update(username, { last_seen: fsNow() }); else t.insert({ username, last_seen: fsNow() });
  }

  AtlasFakeServer.register('auth.php', async (req) => {
    if (req.method === 'GET' && req.query.action === 'session_check') {
      const idleMinutes = AtlasSession.idleMinutes();
      if (AtlasSession.lastActivity() === null || !AtlasSession.current()) {
        // Sesi berakhir karena idle sudah ditutup router; bedakan dari "belum login" lewat penanda terakhir.
        const reason = AtlasSession.takeEndReason() || 'nouser';
        return { valid: false, reason, idleMinutes };
      }
      return { valid: true, remainingSeconds: Math.max(0, AtlasSession.remainingSeconds()), idleMinutes };
    }
    if (req.method !== 'POST') fsFail('Metode request tidak didukung.');
    const f = req.form;
    const type = f.action_type || '';

    if (type === 'session_activity') {
      if (!req.session) return { ok: false, reason: 'nouser' };
      AtlasSession.touch(); touchPresence(req.session.username); await AtlasStore.flush();
      return { ok: true };
    }

    if (type === 'set_idle_minutes') {
      if (!fsIsAdmin(req.session)) return { status: 'error', message: 'Hanya admin yang dapat mengubah pengaturan ini.' };
      const val = parseInt(f.idle_minutes, 10) || 0;
      if (val < 1 || val > 720) return { status: 'error', message: 'Masukkan jumlah menit antara 1 - 720.' };
      fsSetSetting('idle_minutes', val); await AtlasStore.flush();
      return { status: 'success', message: `Pengaturan idle berhasil diperbarui (${val} menit).`, idleMinutes: val };
    }

    if (type === 'logout') {
      AtlasSession.logout();
      return { status: 'success', message: 'Anda sudah keluar.' };
    }

    if (type === 'register') {
      const u = String(f.regUser || '').trim(), p = String(f.regPass || ''), p2 = String(f.regPass2 || '');
      if (!u || !p || !p2) return { status: 'error', message: 'Semua kolom wajib diisi!' };
      if ([...u].length > 50 || /[\x00-\x1F\x7F<>"'&]/.test(u)) return { status: 'error', message: 'Username maksimal 50 karakter dan tidak boleh mengandung karakter < > " \' &.' };
      if (AtlasStore.table('users').find((x) => x.username.toLowerCase() === u.toLowerCase())) return { status: 'error', message: 'Username sudah terdaftar, gunakan yang lain.' };
      if (p !== p2) return { status: 'error', message: 'Password tidak sama' };
      const policy = passwordPolicyError(u, p);
      if (policy) return { status: 'error', message: policy };
      AtlasStore.table('users').insert({ username: u, password: p, role: 'visitor', status: 'pending', created_at: fsNow(), updated_at: fsNow(), session_token: null });
      await AtlasStore.flush();
      return { status: 'success', message: 'Pendaftaran berhasil disimpan! Menunggu persetujuan admin.' };
    }

    if (type === 'login') {
      const u = String(f.inputUser || '').trim(), p = String(f.inputPass || '').trim();
      if (!u || !p) return { status: 'error', message: 'Harap isi semua kolom!' };
      if (locked(u)) return { status: 'error', message: 'Terlalu banyak percobaan login gagal. Coba lagi dalam 15 menit.' };
      const user = AtlasStore.table('users').find((x) => x.username === u);
      if (!user || user.password !== p) {
        AtlasStore.table('login_attempts').insert({ username: u, ip: IP, attempted_at: nowS() });
        await AtlasStore.flush();
        return { status: 'error', message: 'Username atau password salah!' };
      }
      AtlasStore.table('login_attempts').removeWhere((r) => r.username === u && r.ip === IP);
      AtlasStore.table('users').update(user.id, { session_token: crypto.randomUUID().replace(/-/g, '') });
      AtlasSession.login(u);
      touchPresence(u);
      await AtlasStore.flush();
      const s = AtlasSession.current();
      return { status: 'success', message: 'Berhasil masuk.', user: { username: s.username, role: s.role, status: s.status } };
    }

    fsFail('Action tidak dikenal.');
  });
})();
