// ==========================================
// proceduresController.php (palsu), meniru proceduresController.php
// GET  ?what=scenarios | runs | users(admin)
// POST json {action:'save_scenario', scenario} (admin) | {action:'save_run', run} (pemilik run)
//           {action:'delete_scenario'|'delete_run', id} (admin)
// Kolom JSON (steps, grading, timing, enrolled, step_results) disimpan sebagai string, dibalas sebagai objek.
// ==========================================
(() => {
  const procs = () => AtlasStore.table('procedures');
  const runs = () => AtlasStore.table('procedure_runs');
  const jsonCol = (v, d) => { if (v === null || v === undefined || v === '') return d; try { return JSON.parse(v); } catch (e) { return d; } };
  const enc = (v) => (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) ? null : JSON.stringify(v));
  const scenarioRow = (r) => ({ id: r.id, title: r.title, description: r.description, steps: jsonCol(r.steps, []), grading: jsonCol(r.grading, null), timing: jsonCol(r.timing, null), enrolled: jsonCol(r.enrolled, []), createdBy: r.created_by ?? null, createdAt: r.created_at ?? null });
  const runRow = (r) => ({ id: r.id, scenarioId: r.scenario_id, username: r.username, startTime: r.start_time, endTime: r.end_time, stepResults: jsonCol(r.step_results, []), score: parseInt(r.score || 0, 10), passed: Number(r.passed) === 1, timedOut: Number(r.timed_out) === 1, outOfOrder: parseInt(r.out_of_order || 0, 10), createdAt: r.created_at ?? null });
  const desc = (a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''));

  AtlasFakeServer.register('proceduresController.php', async (req) => {
    if (!fsApproved(req.session)) return { status: 'error', message: 'Anda tidak punya akses ke modul procedures.' };
    const user = req.session.username;
    const admin = fsIsAdmin(req.session);

    if (req.method === 'GET') {
      const what = req.query.what || '';
      if (what === 'scenarios') {
        const out = procs().all().sort(desc).map(scenarioRow).filter((sc) => admin || !sc.enrolled.length || sc.enrolled.includes(user) || sc.createdBy === user);
        return { status: 'success', data: out };
      }
      if (what === 'runs') return { status: 'success', data: runs().filter((r) => admin || r.username === user).sort(desc).map(runRow) };
      if (what === 'users') {
        if (!admin) return { status: 'error', message: 'Hanya admin yang dapat melihat daftar user.' };
        return { status: 'success', data: AtlasStore.table('users').filter((u) => u.status === 'approved').map((u) => ({ username: u.username })).sort((a, b) => a.username.localeCompare(b.username)) };
      }
      return { status: 'error', message: 'Parameter what tidak dikenal.' };
    }

    if (req.method !== 'POST') return { status: 'error', message: 'Metode request tidak didukung.' };
    const p = req.json;
    if (!p || typeof p !== 'object') return { status: 'error', message: 'Body JSON tidak valid.' };

    if (p.action === 'save_scenario') {
      if (!admin) return { status: 'error', message: 'Hanya admin yang dapat menyimpan skenario.' };
      const sc = p.scenario;
      if (!sc || typeof sc !== 'object') return { status: 'error', message: 'Data skenario tidak dikirim.' };
      const id = String(sc.id ?? '').trim(), title = String(sc.title ?? '').trim();
      if (!id || !title) return { status: 'error', message: 'ID dan judul skenario wajib diisi.' };
      const exists = !!procs().get(id);
      const row = { title, description: String(sc.description ?? '').trim() || null, steps: enc(Array.isArray(sc.steps) ? sc.steps : []) || '[]', grading: enc(sc.grading), timing: enc(sc.timing), enrolled: enc(Array.isArray(sc.enrolled) ? sc.enrolled : []) };
      await AtlasStore.transaction(async () => { if (exists) procs().update(id, row); else procs().insert({ id, ...row, created_by: user, created_at: fsNow() }); });
      return { status: 'success', message: exists ? 'Skenario berhasil diperbarui.' : 'Skenario berhasil ditambahkan.', data: { id } };
    }

    if (p.action === 'save_run') {
      const run = p.run;
      if (!run || typeof run !== 'object') return { status: 'error', message: 'Data run tidak dikirim.' };
      const id = String(run.id ?? '').trim(), scenarioId = String(run.scenarioId ?? '').trim();
      if (!id || !scenarioId) return { status: 'error', message: 'ID run dan skenario wajib diisi.' };
      const owner = runs().get(id);
      if (owner && owner.username !== user) return { status: 'error', message: 'Hasil simulasi ini milik user lain.' };
      const row = {
        scenario_id: scenarioId, username: user, start_time: String(run.startTime || AtlasClock.now().toISOString()), end_time: run.endTime ? String(run.endTime) : null,
        step_results: enc(Array.isArray(run.stepResults) ? run.stepResults : []), score: parseInt(run.score || 0, 10), passed: run.passed ? 1 : 0, timed_out: run.timedOut ? 1 : 0, out_of_order: parseInt(run.outOfOrder || 0, 10),
      };
      await AtlasStore.transaction(async () => { if (owner) runs().update(id, row); else runs().insert({ id, ...row, created_at: fsNow() }); });
      return { status: 'success', message: owner ? 'Hasil simulasi berhasil diperbarui.' : 'Hasil simulasi berhasil disimpan.', data: { id } };
    }

    if (p.action === 'delete_scenario' || p.action === 'delete_run') {
      if (!admin) return { status: 'error', message: 'Hanya admin yang dapat menghapus.' };
      const id = String(p.id ?? '').trim();
      if (!id) return { status: 'error', message: 'ID tidak valid.' };
      const t = p.action === 'delete_scenario' ? procs() : runs();
      if (!t.get(id)) return { status: 'error', message: 'Data tidak ditemukan (mungkin sudah dihapus).' };
      await AtlasStore.transaction(async () => { t.remove(id); });
      return { status: 'success', message: (p.action === 'delete_scenario' ? 'Skenario' : 'Hasil simulasi') + ' berhasil dihapus.' };
    }

    return { status: 'error', message: 'Action tidak dikenal.' };
  });
})();
