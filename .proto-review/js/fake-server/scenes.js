// ==========================================
// getScenes.php, configFormController.php, deleteScene.php (palsu)
// getScenes.php            GET  -> {status, data: scenes ORDER BY id DESC}         (approved)
// configFormController.php POST form id?, sceneId, title, area, latitude, longitude, captureDateTime,
//                          hfov, cfgNorthOffset, default_yaw, default_pitch + files.panoramaUpload
//                          -> {status, message, scene_id, id}                         (admin/contributor)
// deleteScene.php          POST id -> {status, message}                              (admin/contributor)
// Perbedaan dengan PHP (lihat PORTING.md): field `title` (PHP: title = sceneId), `id` di balasan simpan,
// deleteScene ikut menghapus temuan beserta lampiran dan riwayatnya.
// ==========================================
(() => {
  const MAX_BYTES = 50 * 1024 * 1024;
  const scenes = () => AtlasStore.table('scenes');
  const num = (v) => (v === undefined || v === null || String(v).trim() === '' ? null : parseFloat(v));

  function checkPanorama(file) {
    const ext = String(file.name || '').toLowerCase().split('.').pop();
    if (!['jpg', 'jpeg', 'png'].includes(ext) || !/^image\/(jpeg|png)$/.test(file.type || '')) {
      fsFail('Format file tidak valid. Hanya diizinkan JPG, JPEG, dan PNG.');
    }
    if (file.size > MAX_BYTES) fsFail('Ukuran file panorama maksimal 50 MB.');
  }

  AtlasFakeServer.register('getScenes.php', async (req) => {
    if (!fsApproved(req.session)) return { status: 'error', message: 'Akses ditolak. Silakan login dengan akun yang sudah disetujui.' };
    return { status: 'success', data: scenes().all().sort((a, b) => b.id - a.id) };
  });

  AtlasFakeServer.register('configFormController.php', async (req) => {
    if (!fsCanWrite(req.session)) return { status: 'error', message: 'Akses ditolak. Hanya admin dan contributor yang dapat menyimpan scene.' };
    if (req.method !== 'POST') fsFail('Metode request tidak didukung.');
    const f = req.form;
    const editId = f.id ? String(f.id) : '';
    const file = req.files.panoramaUpload || null;
    const old = editId ? scenes().get(editId) : null;
    if (file) checkPanorama(file);
    else if (editId && !old) fsFail('Data scene yang akan diedit tidak ditemukan.');
    else if (!editId) fsFail('File panorama wajib diupload dan tidak boleh error.');

    const sceneId = String(f.sceneId ?? '').trim();
    const row = {
      scene_id: sceneId,
      title: String(f.title ?? '').trim() || sceneId,
      area: String(f.area ?? '').trim() || null,
      latitude: num(f.latitude),
      longitude: num(f.longitude),
      default_yaw: num(f.default_yaw),
      default_pitch: num(f.default_pitch),
      h_fov: num(f.hfov),
      north_offset: num(f.cfgNorthOffset),
      capture_date: f.captureDateTime ? String(f.captureDateTime) : null,
    };
    if (!sceneId) fsFail('Scene ID wajib diisi.');
    if (row.latitude === null || row.longitude === null || Number.isNaN(row.latitude) || Number.isNaN(row.longitude)) fsFail('Latitude dan Longitude wajib diisi.');

    let savedId;
    await AtlasStore.transaction(async () => {
      if (file) row.panorama = await AtlasStore.putBlob(file);
      if (editId) {
        if (!file) row.panorama = old.panorama;
        if (!scenes().get(editId)) fsFail('Data scene yang akan diedit tidak ditemukan.');
        scenes().update(editId, row);
        savedId = old.id;
      } else {
        savedId = scenes().insert(row).id;
      }
    });
    // Foto lama dihapus setelah perubahan tersimpan, seperti unlink() setelah UPDATE di PHP.
    if (file && old && old.panorama !== row.panorama) await AtlasStore.deleteBlob(old.panorama);
    return { status: 'success', message: editId ? 'Scene berhasil diperbarui.' : 'Scene berhasil ditambahkan.', scene_id: sceneId, id: savedId };
  });

  AtlasFakeServer.register('deleteScene.php', async (req) => {
    if (!fsCanWrite(req.session)) return { status: 'error', message: 'Akses ditolak. Hanya admin dan contributor yang dapat menghapus scene.' };
    if (req.method !== 'POST') fsFail('Metode request tidak didukung.');
    const id = parseInt(req.form.id, 10) || 0;
    const scene = scenes().get(id);
    if (!scene) fsFail('Scene tidak ditemukan.');
    const obs = AtlasStore.table('observations').filter((o) => o.scene_id === id).map((o) => o.observation_id);
    const attachments = AtlasStore.table('observation_attachments').filter((a) => obs.includes(a.observation_id));
    const datasheets = AtlasStore.table('tags').filter((t) => t.scene_id === id && String(t.datasheet_url || '').startsWith('idb:')).map((t) => t.datasheet_url);
    await AtlasStore.transaction(async () => {
      AtlasStore.table('nav_links').removeWhere((l) => l.scene_id === id || l.target_scene_id === id);
      AtlasStore.table('tags').removeWhere((t) => t.scene_id === id);
      AtlasStore.table('observation_attachments').removeWhere((a) => obs.includes(a.observation_id));
      AtlasStore.table('observation_status_history').removeWhere((h) => obs.includes(h.observation_id));
      AtlasStore.table('observations').removeWhere((o) => o.scene_id === id);
      scenes().remove(id);
    });
    for (const p of [scene.panorama, ...attachments.map((a) => a.file_path), ...datasheets]) await AtlasStore.deleteBlob(p);
    return { status: 'success', message: 'Scene berhasil dihapus.' };
  });
})();
