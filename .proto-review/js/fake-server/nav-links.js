// ==========================================
// navLinkController.php (palsu), meniru navLinkController.php
// GET  ?scene_id=ID -> tautan keluar + target_scene_name/target_scene_title
// GET  ?all=1       -> semua tautan + scene_code/scene_title/scene_area + target_*
// POST form nav_link_id?, scene_id, target_scene_id, label, symbol, pitch, yaw, target_pitch, target_yaw
// POST json {action:'bulk_update', updates:[...]}
// DELETE form id=...
// ==========================================
(() => {
  const SYMBOLS = ['up', 'down', 'right', 'left', 'up-right', 'up-left', 'down-right', 'down-left'];
  const EDITABLE = ['target_scene_id', 'label', 'symbol', 'pitch', 'yaw', 'target_pitch', 'target_yaw'];
  const links = () => AtlasStore.table('nav_links');
  const scene = (id) => AtlasStore.table('scenes').get(id);
  const intOrNull = (v) => (v === '' || v === null || v === undefined ? null : parseInt(v, 10));

  AtlasFakeServer.register('navLinkController.php', async (req) => {
    if (!fsApproved(req.session)) return { status: 'error', message: 'Akses ditolak. Silakan login dengan akun yang sudah disetujui.' };
    if (req.method !== 'GET' && !fsCanWrite(req.session)) return { status: 'error', message: 'Hanya admin dan contributor yang dapat mengubah nav link.' };

    if (req.method === 'GET') {
      if (req.query.all) {
        const data = links().all().filter((l) => scene(l.scene_id) && scene(l.target_scene_id))
          .sort((a, b) => a.scene_id - b.scene_id || a.id - b.id)
          .map((l) => { const s = scene(l.scene_id), t = scene(l.target_scene_id); return { ...l, scene_code: s.scene_id, scene_title: s.title, scene_area: s.area, target_scene_name: t.scene_id, target_scene_title: t.title }; });
        return { status: 'success', data };
      }
      const sceneId = parseInt(req.query.scene_id, 10) || 0;
      if (sceneId <= 0) return { status: 'error', message: 'Scene ID tidak valid.' };
      const data = links().filter((l) => l.scene_id === sceneId && scene(l.target_scene_id)).sort((a, b) => a.id - b.id)
        .map((l) => { const t = scene(l.target_scene_id); return { ...l, target_scene_name: t.scene_id, target_scene_title: t.title }; });
      return { status: 'success', data };
    }

    if (req.method === 'POST' && req.json) {
      const updates = Array.isArray(req.json.updates) ? req.json.updates : [];
      if (!updates.length) return { status: 'error', message: 'Tidak ada perubahan untuk disimpan.' };
      let saved = 0;
      await AtlasStore.transaction(async () => {
        outer: for (const u of updates) {
          const id = parseInt(u.id, 10) || 0;
          const row = id > 0 ? links().get(id) : null;
          if (!row) continue;
          const set = {};
          for (const col of EDITABLE) {
            if (!(col in u)) continue;
            let v = u[col];
            if (col === 'symbol') { if (!SYMBOLS.includes(v)) continue outer; }
            else if (col === 'pitch' || col === 'yaw') v = parseFloat(v) || 0;
            else if (col === 'target_pitch' || col === 'target_yaw') v = intOrNull(v);
            else if (col === 'target_scene_id') { v = parseInt(v, 10) || 0; if (v <= 0 || v === row.scene_id || !scene(v)) continue outer; }
            else v = String(v ?? '').trim();
            set[col] = v;
          }
          if (!Object.keys(set).length) continue;
          links().update(id, set);
          saved++;
        }
      });
      const ids = updates.map((u) => parseInt(u.id, 10));
      const data = links().filter((l) => ids.includes(l.id)).map((l) => ({ ...l, target_scene_title: scene(l.target_scene_id)?.title || null }));
      return { status: 'success', message: `Nav link berhasil diperbarui (${saved} baris).`, saved, data };
    }

    if (req.method === 'POST') {
      const f = req.form;
      const id = parseInt(f.nav_link_id, 10) || 0;
      const sceneId = parseInt(f.scene_id, 10) || 0;
      const targetId = parseInt(f.target_scene_id, 10) || 0;
      const symbol = String(f.symbol ?? 'up').trim() || 'up';
      const row = {
        scene_id: sceneId, target_scene_id: targetId, label: String(f.label ?? '').trim(), symbol,
        pitch: f.pitch !== undefined ? parseFloat(f.pitch) || 0 : 0, yaw: f.yaw !== undefined ? parseFloat(f.yaw) || 0 : 0,
        target_pitch: intOrNull(f.target_pitch), target_yaw: intOrNull(f.target_yaw),
      };
      if (sceneId <= 0 || targetId <= 0) return { status: 'error', message: 'Scene asal dan Scene tujuan wajib diisi.' };
      if (sceneId === targetId) return { status: 'error', message: 'Scene tujuan tidak boleh sama dengan scene saat ini.' };
      if (!SYMBOLS.includes(symbol)) return { status: 'error', message: 'Simbol arah tidak valid.' };
      if (!scene(sceneId)) return { status: 'error', message: 'Scene asal tidak ditemukan (mungkin sudah dihapus).' };
      if (!scene(targetId)) return { status: 'error', message: 'Scene tujuan tidak ditemukan (mungkin sudah dihapus).' };
      if (id > 0) {
        if (!links().get(id)) return { status: 'error', message: 'Nav link tidak ditemukan atau tidak ada perubahan yang disimpan.' };
        await AtlasStore.transaction(async () => { links().update(id, row); });
        return { status: 'success', message: 'Nav link berhasil diperbarui.' };
      }
      await AtlasStore.transaction(async () => { links().insert(row); });
      return { status: 'success', message: 'Nav link berhasil ditambahkan.' };
    }

    if (req.method === 'DELETE') {
      const id = parseInt(req.form.id ?? req.query.id, 10) || 0;
      if (id <= 0) return { status: 'error', message: 'ID Nav link tidak valid.' };
      if (!links().get(id)) return { status: 'error', message: 'Nav link tidak ditemukan (mungkin sudah dihapus sebelumnya).' };
      await AtlasStore.transaction(async () => { links().remove(id); });
      return { status: 'success', message: 'Nav link berhasil dihapus.' };
    }

    return { status: 'error', message: 'Metode request tidak didukung.' };
  });
})();
