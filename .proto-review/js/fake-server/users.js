// ==========================================
// userManagement.php dan getAccounts.php (palsu), hanya admin approved.
// userManagement.php POST action = add_user | update_user | reset_password | delete_user (meniru userManagement.php)
// getAccounts.php?format=json[&status=pending|approved|rejected] -> {status, data:[...]}  (kontrak baru, lihat PORTING.md)
// ==========================================
(() => {
  const ROLES = ['admin', 'contributor', 'visitor'];
  const STATUSES = ['pending', 'approved', 'rejected'];
  const DENIED = { status: 'error', message: 'Akses ditolak. Silakan login terlebih dahulu.' };
  const users = () => AtlasStore.table('users');
  const taken = (name, exceptId) => users().find((u) => u.username.toLowerCase() === name.toLowerCase() && String(u.id) !== String(exceptId));

  AtlasFakeServer.register('userManagement.php', async (req) => {
    if (!fsIsAdmin(req.session)) return DENIED;
    const f = req.form;
    switch (f.action || '') {
      case 'add_user': {
        const username = String(f.username || '').trim(), password = String(f.password || ''), role = f.role || 'visitor';
        if (!username || !password) fsFail('Username dan password wajib diisi.');
        if (!ROLES.includes(role)) fsFail('Role tidak valid.');
        const policy = fsPasswordPolicyError(username, password);
        if (policy) fsFail(policy);
        if (taken(username)) fsFail('Username sudah digunakan.');
        users().insert({ username, password, role, status: 'approved', created_at: fsNow(), updated_at: fsNow(), session_token: null });
        await AtlasStore.flush();
        return { status: 'success', message: `Akun '${username}' berhasil ditambahkan.` };
      }
      case 'update_user': {
        const id = parseInt(f.id, 10) || 0, username = String(f.username || '').trim(), status = f.status || 'pending', role = f.role || 'visitor';
        if (id <= 0 || !username) fsFail('Data tidak valid.');
        if (!ROLES.includes(role) || !STATUSES.includes(status)) fsFail('Role atau status tidak valid.');
        if (!users().get(id)) fsFail('Akun tidak ditemukan.');
        if (taken(username, id)) fsFail('Username sudah digunakan oleh akun lain.');
        users().update(id, { username, status, role, updated_at: fsNow() });
        await AtlasStore.flush();
        return { status: 'success', message: 'Akun berhasil diperbarui.' };
      }
      case 'reset_password': {
        const id = parseInt(f.id, 10) || 0, pass = String(f.new_password || '');
        if (id <= 0 || !pass.trim()) fsFail('ID atau password baru tidak valid.');
        const u = users().get(id);
        if (!u) fsFail('Akun tidak ditemukan.');
        const policy = fsPasswordPolicyError(u.username, pass);
        if (policy) fsFail(policy);
        users().update(id, { password: pass, session_token: null, updated_at: fsNow() });
        await AtlasStore.flush();
        return { status: 'success', message: 'Password akun berhasil diperbarui.' };
      }
      case 'delete_user': {
        const id = parseInt(f.id, 10) || 0;
        if (id <= 0) fsFail('ID user tidak valid.');
        if (String(id) === String(req.session.id)) fsFail('Anda tidak dapat menghapus akun Anda sendiri.');
        const u = users().get(id);
        if (u) AtlasStore.table('user_presence').remove(u.username);
        users().remove(id);
        await AtlasStore.flush();
        return { status: 'success', message: 'Akun berhasil dihapus.' };
      }
      default:
        fsFail('Action tidak dikenal.');
    }
  });

  AtlasFakeServer.register('getAccounts.php', async (req) => {
    if (!fsIsAdmin(req.session)) return DENIED;
    const want = req.query.status;
    const presence = AtlasStore.table('user_presence');
    const data = users().all()
      .filter((u) => !want || u.status === want)
      .sort((a, b) => a.id - b.id)
      .map((u) => ({ id: u.id, username: u.username, role: u.role, status: u.status, created_at: u.created_at, last_seen: presence.get(u.username)?.last_seen || null }));
    return { status: 'success', data };
  });
})();
