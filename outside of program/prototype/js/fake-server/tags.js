// ==========================================
// tagController.php (palsu), meniru tagController.php
// GET  ?scene_id=ID | ?all=1          -> {status, data} (baris + scene_code, scene_title)
// POST form (tag_id kosong = baru)      -> simpan satu tag
// POST json {action:'bulk_update', updates:[{id, ...}]}
// POST form action=upload_datasheet + files.datasheet (PDF)  -> {status, message, path}  (kontrak baru, PORTING.md)
// DELETE form id=...
// ==========================================
(() => {
  const URL_ERROR = 'Link dan datasheet harus berupa alamat http:// atau https://.';
  const EDITABLE = ['icon', 'label', 'description', 'link', 'pitch', 'yaw', 'equipment_id', 'manufacturer', 'model', 'spec', 'location', 'install_date', 'datasheet_url', 'pi_tag', 'pi_unit', 'pi_var_name', 'pi_stale_minutes'];
  const STALE_ERROR = 'Batas stale PI harus 1..10080 menit atau dikosongkan.';
  // Sama dengan tagStaleMinutes() PHP: kosong = null (pakai batas bawaan), false bila bukan angka atau di luar 1..10080.
  function staleMinutes(v) {
    if (v === null || v === undefined || String(v).trim() === '') return null;
    if (!/^\s*-?\d+(\.\d+)?\s*$/.test(String(v))) return false;
    const m = parseInt(v, 10);
    return m < 1 || m > 10080 ? false : m;
  }
  const tags = () => AtlasStore.table('tags');

  // Sama dengan tagSafeUrl() PHP; ditambah "idb:" untuk file yang diunggah di prototipe.
  function safeUrl(v) {
    if (v === null || v === '') return null;
    if (/[\x00-\x1F\x7F]/.test(v)) return false;
    if (/^https?:\/\//i.test(v) || /^idb:[0-9a-f-]+(.[a-z0-9]+)?$/i.test(v)) return v;
    const head = v.slice(0, v.search(/[/?#]/) === -1 ? v.length : v.search(/[/?#]/));
    return head.includes(':') ? false : v;
  }
  const field = (f, key, max) => {
    let v = String(f[key] ?? '').trim();
    if (v === '') return null;
    if (max) v = [...v].slice(0, max).join('');
    return v;
  };
  function withScene(t) {
    const s = AtlasStore.table('scenes').get(t.scene_id);
    return { ...t, scene_code: s ? s.scene_id : null, scene_title: s ? s.title : null };
  }

  AtlasFakeServer.register('tagController.php', async (req) => {
    if (!fsApproved(req.session)) return { status: 'error', message: 'Anda tidak punya akses untuk membaca tag.' };

    if (req.method === 'GET') {
      if (req.query.all) return { status: 'success', data: tags().all().sort((a, b) => a.scene_id - b.scene_id || a.id - b.id).map(withScene) };
      const sceneId = parseInt(req.query.scene_id, 10) || 0;
      if (sceneId <= 0) return { status: 'error', message: 'Scene ID tidak valid.' };
      return { status: 'success', data: tags().filter((t) => t.scene_id === sceneId).sort((a, b) => a.id - b.id).map(withScene) };
    }

    if (req.method === 'POST') {
      if (!fsCanWrite(req.session)) return { status: 'error', message: 'Hanya admin/contributor yang dapat mengubah tag.' };

      if (req.json) {
        const updates = Array.isArray(req.json.updates) ? req.json.updates : [];
        if (!updates.length) return { status: 'error', message: 'Tidak ada perubahan untuk disimpan.' };
        let saved = 0;
        await AtlasStore.transaction(async () => {
          for (const patch of updates) {
            const id = parseInt(patch.id, 10) || 0;
            if (id <= 0 || !tags().get(id)) continue;
            const set = {};
            for (const k of EDITABLE) {
              if (!(k in patch)) continue;
              let v = patch[k];
              if (k === 'pitch' || k === 'yaw') v = v === null || v === '' ? null : parseFloat(v);
              else if (k === 'pi_stale_minutes') { v = staleMinutes(v); if (v === false) fsFail(STALE_ERROR); }
              else {
                v = String(v ?? '').trim(); v = v === '' ? null : v;
                if ((k === 'link' || k === 'datasheet_url') && safeUrl(v) === false) fsFail(URL_ERROR);
              }
              set[k] = v;
            }
            if (!Object.keys(set).length) continue;
            tags().update(id, { ...set, updated_at: fsNow() });
            saved++;
          }
        });
        const ids = updates.map((u) => parseInt(u.id, 10)).filter(Boolean);
        return { status: 'success', message: `Tag berhasil diperbarui (${saved} baris).`, saved, data: tags().filter((t) => ids.includes(t.id)).map(withScene) };
      }

      if (req.form.action === 'upload_datasheet') {
        const file = req.files.datasheet;
        if (!file) fsFail('Pilih file datasheet terlebih dahulu.');
        if (!/\.pdf$/i.test(file.name || '') || (file.type && file.type !== 'application/pdf')) fsFail('Datasheet harus berupa file PDF.');
        if (file.size > 20 * 1024 * 1024) fsFail('Ukuran datasheet maksimal 20 MB.');
        const path = await AtlasStore.putBlob(file);
        return { status: 'success', message: 'Datasheet berhasil diunggah.', path };
      }

      const f = req.form;
      const sceneId = parseInt(f.scene_id, 10) || 0;
      if (sceneId <= 0) return { status: 'error', message: 'Scene tidak valid.' };
      const label = field(f, 'label', 200);
      if (!label) return { status: 'error', message: 'Label tag wajib diisi.' };
      const pitch = f.pitch !== undefined && f.pitch !== '' ? parseFloat(f.pitch) : null;
      const yaw = f.yaw !== undefined && f.yaw !== '' ? parseFloat(f.yaw) : null;
      if (pitch === null || yaw === null) return { status: 'error', message: 'Posisi pitch/yaw belum ditentukan. Atur posisi tag dari viewer terlebih dahulu.' };
      if (!AtlasStore.table('scenes').get(sceneId)) return { status: 'error', message: 'Scene tidak ditemukan (mungkin sudah dihapus).' };
      const row = {
        scene_id: sceneId, label, pitch, yaw,
        icon: field(f, 'icon') ?? '\u{1F4CC}',
        description: field(f, 'description'), link: field(f, 'link'), equipment_id: field(f, 'equipment_id'),
        manufacturer: field(f, 'manufacturer'), model: field(f, 'model'), spec: field(f, 'spec'), location: field(f, 'location'),
        install_date: field(f, 'install_date'), datasheet_url: field(f, 'datasheet_url'),
        pi_tag: field(f, 'pi_tag'), pi_unit: field(f, 'pi_unit'), pi_var_name: field(f, 'pi_var_name'),
        pi_stale_minutes: staleMinutes(f.pi_stale_minutes),
      };
      if (row.pi_stale_minutes === false) return { status: 'error', message: STALE_ERROR };
      if (safeUrl(row.link) === false || safeUrl(row.datasheet_url) === false) return { status: 'error', message: URL_ERROR };
      const tagId = parseInt(f.tag_id, 10) || 0;
      if (tagId > 0) {
        if (!tags().get(tagId)) return { status: 'error', message: 'Tag tidak ditemukan (mungkin sudah dihapus).' };
        await AtlasStore.transaction(async () => { tags().update(tagId, { ...row, updated_at: fsNow() }); });
        return { status: 'success', message: 'Tag berhasil diperbarui.' };
      }
      let id;
      await AtlasStore.transaction(async () => { id = tags().insert({ ...row, created_at: fsNow(), updated_at: fsNow() }).id; });
      return { status: 'success', message: 'Tag berhasil ditambahkan.', id };
    }

    if (req.method === 'DELETE') {
      if (!fsCanWrite(req.session)) return { status: 'error', message: 'Hanya admin/contributor yang dapat menghapus tag.' };
      const id = parseInt(req.form.id ?? req.query.id, 10) || 0;
      if (id <= 0) return { status: 'error', message: 'ID tag tidak valid.' };
      const t = tags().get(id);
      if (!t) return { status: 'error', message: 'Tag tidak ditemukan (mungkin sudah dihapus sebelumnya).' };
      await AtlasStore.transaction(async () => { tags().remove(id); });
      if (String(t.datasheet_url || '').startsWith('idb:')) await AtlasStore.deleteBlob(t.datasheet_url);
      return { status: 'success', message: 'Tag berhasil dihapus.' };
    }

    return { status: 'error', message: 'Metode request tidak didukung.' };
  });
})();
