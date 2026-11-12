// ==========================================
// dashboardController.php (palsu), meniru dashboardController.php 14.8.0.
// GET -> { status, canViewUsers, generatedAt, stats: { kpis, obsByStatus, simRunsPerScenario, savedDocsFolders,
//          tagsPerScene, usersByRole, activity } }
// Perbedaan yang dicatat di PORTING.md: dokumen dihitung dari rp_docs (bukan berkas data/reports), nama peran
// dan teks aktivitas berbahasa Indonesia, waktu memakai jam lokal AtlasClock seperti fake server lain.
// ==========================================
(() => {
  const ACTIVE_MINUTES = 15;
  const ROLE_NAME = { admin: 'Admin', contributor: 'Kontributor', visitor: 'Pengunjung' };
  const STATUS_LABEL = { Open: 'Terbuka', 'In Progress': 'Dikerjakan', Closed: 'Selesai' };
  const LOG_TEXT = { email: 'Laporan dikirim: ', print: 'Laporan dicetak: ' };
  const T = (n) => AtlasStore.table(n).all();
  const pad = (n) => String(n).padStart(2, '0');
  const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // Waktu tanpa zona dianggap jam lokal; ISO ber-zona dibaca apa adanya.
  const toMs = (v) => { const s = String(v || ''); const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(' ', 'T')); return Number.isNaN(d.getTime()) ? 0 : d.getTime(); };
  const byValueThenName = (a, b) => b.value - a.value || a.name.localeCompare(b.name);
  const pairs = (map) => Object.entries(map).map(([name, value]) => ({ name, value }));
  const hasGps = (s) => s.latitude !== null && s.longitude !== null && s.latitude !== '' && s.longitude !== '' && !(Number(s.latitude) === 0 && Number(s.longitude) === 0);

  AtlasFakeServer.register('dashboardController.php', async (req) => {
    const s = req.session;
    if (!s) return { status: 'error', message: 'Silakan login terlebih dahulu.' };
    if (s.status !== 'approved') return { status: 'error', message: 'Akun Anda belum disetujui.' };
    const admin = s.role === 'admin';
    const now = AtlasClock.now(), today = localDate(now);

    const scenes = T('scenes'), tags = T('tags'), obs = T('observations'), procs = T('procedures'), runs = T('procedure_runs');
    const docs = T('rp_docs'), users = T('users');
    const sceneName = (sc) => (String(sc.title || '').trim() || sc.scene_id);

    const activeUsers = T('user_presence').filter((p) => now.getTime() - toMs(p.last_seen) <= ACTIVE_MINUTES * 60000 && toMs(p.last_seen) <= now.getTime() + 60000).length;
    const folders = {};
    docs.forEach((d) => { const k = d.folder || '(root)'; folders[k] = (folders[k] || 0) + 1; });
    const passedRuns = runs.filter((r) => Number(r.passed) === 1).length;

    const kpis = {
      scenes: scenes.length,
      scenesWithGps: scenes.filter(hasGps).length,
      areas: new Set(scenes.map((x) => String(x.area || '').trim()).filter(Boolean)).size,
      tags: tags.length,
      tagScenes: new Set(tags.map((t) => t.scene_id)).size,
      observations: obs.length,
      openObs: obs.filter((o) => o.status === 'Open').length,
      overdueObs: obs.filter((o) => o.status !== 'Closed' && o.due_date && String(o.due_date).slice(0, 10) < today).length,
      activeUsers,
      idleMinutes: ACTIVE_MINUTES,
      savedDocuments: docs.length,
      scenarios: procs.length,
      simRuns: runs.length,
      avgSimScore: runs.length ? Math.round(runs.reduce((a, r) => a + Number(r.score || 0), 0) / runs.length) : null,
      passedRuns,
      rpTemplates: T('rp_templates').length,
      rpSnippets: T('rp_snippets').length,
      users: admin ? users.length : null,
      pendingUsers: admin ? users.filter((u) => u.status === 'pending').length : null,
    };

    const perScenario = procs.map((p) => ({ name: String(p.title || '').trim() || p.id, value: runs.filter((r) => r.scenario_id === p.id).length })).filter((x) => x.value > 0).sort(byValueThenName);
    const tagCount = {};
    tags.forEach((t) => { tagCount[t.scene_id] = (tagCount[t.scene_id] || 0) + 1; });
    const tagsPerScene = Object.entries(tagCount).map(([id, value]) => { const sc = scenes.find((x) => String(x.id) === String(id)); return { name: sc ? sceneName(sc) : String(id), value }; })
      .sort(byValueThenName).slice(0, 8);
    const roleCount = {};
    if (admin) users.forEach((u) => { const k = u.status === 'pending' ? 'Menunggu' : ROLE_NAME[u.role] || 'Pengunjung'; roleCount[k] = (roleCount[k] || 0) + 1; });

    // Aktivitas: empat sumber terbaru digabung, urut waktu menurun, ambil 10 (sama dengan PHP).
    const latest = (rows, timeKey) => rows.slice().sort((a, b) => toMs(b[timeKey]) - toMs(a[timeKey]) || b.id - a.id).slice(0, 10);
    const activity = [
      ...latest(T('observation_status_history'), 'changed_at').map((h) => {
        const o = obs.find((x) => x.observation_id === h.observation_id);
        return o ? { time: h.changed_at, kind: 'status', text: `${o.title} → ${STATUS_LABEL[h.status] || h.status}` } : null;
      }).filter(Boolean),
      ...latest(obs, 'created_at').map((o) => ({ time: o.created_at, kind: 'obs', text: 'Temuan baru: ' + o.title })),
      ...latest(tags, 'created_at').map((t) => ({ time: t.created_at, kind: 'tag', text: 'Tag baru: ' + t.label })),
      ...latest(T('rp_report_log'), 'timestamp').map((l) => ({ time: l.timestamp, kind: 'rp', text: (LOG_TEXT[l.action] || 'Laporan disimpan: ') + l.report_title })),
    ].sort((a, b) => toMs(b.time) - toMs(a.time)).slice(0, 10);

    return {
      status: 'success',
      canViewUsers: admin,
      generatedAt: fsNow(),
      stats: {
        kpis,
        obsByStatus: ['Open', 'In Progress', 'Closed'].map((st) => ({ name: st, value: obs.filter((o) => o.status === st).length })),
        simRunsPerScenario: perScenario,
        savedDocsFolders: pairs(folders).sort(byValueThenName),
        tagsPerScene,
        usersByRole: admin ? pairs(roleCount).sort(byValueThenName) : [],
        activity,
      },
    };
  });
})();
