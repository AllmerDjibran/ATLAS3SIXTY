// ==========================================
// observationController.php (palsu), meniru observationController.php
// GET  [?scene_id=ID]  -> {status, data, types, statuses}
// GET  ?id=ID          -> {status, data, history}
// POST action=upload_media + files.media  -> {status, message, path}
// POST action=save (id kosong = baru; has_media_field + media_paths[] = daftar lampiran akhir)
// POST action=set_status (id, status) | action=delete (id)
// POST json {action:'bulk_update', updates:[...]}
// Baris memakai alias OBS_SELECT (pic, description, status_changed_at, type_name, scene_code, scene_title,
// scene_area, photo, media_count) + type_color; prototipe menambah `media` (daftar path) di setiap baris.
// ==========================================
(() => {
  const STATUSES = ['Open', 'In Progress', 'Closed'];
  const TYPES = {
    'Asset Integrity Issue': '#b9791f', Scaffolding: '#5b8db8', 'Access Control': '#7b8b96', 'Safety Hazard': '#c0392b',
    Environmental: '#2e8b57', Corrosion: '#8d6e63', 'Leak / Spill': '#00838f', 'Equipment Damage': '#6a5acd',
    Housekeeping: '#43a047', 'Work Permit': '#f39c12', Other: '#9e9e9e',
  };
  const MAX_PHOTO = 8 * 1024 * 1024, MAX_VIDEO = 25 * 1024 * 1024, MAX_MEDIA = 5;
  const PHOTO_EXT = ['jpg', 'jpeg', 'png', 'webp'], VIDEO_EXT = ['mp4', 'webm', 'mov', 'm4v'];
  const obs = () => AtlasStore.table('observations');
  const atts = () => AtlasStore.table('observation_attachments');
  const hist = () => AtlasStore.table('observation_status_history');
  const extOf = (p) => String(p).toLowerCase().split('.').pop();

  function decorate(o) {
    const s = AtlasStore.table('scenes').get(o.scene_id) || {};
    const media = atts().filter((a) => a.observation_id === o.observation_id).sort((a, b) => a.id - b.id).map((a) => a.file_path);
    const photos = media.filter((p) => PHOTO_EXT.includes(extOf(p)));
    return {
      ...o, pic: o.person_in_charge, description: o.detailed_description, status_changed_at: o.status_change_date, type_name: o.type,
      scene_code: s.scene_id ?? null, scene_title: s.title ?? null, scene_area: s.area ?? null,
      photo: photos.length ? photos[photos.length - 1] : null, media_count: media.length, media, type_color: TYPES[o.type] ?? null,
    };
  }
  function order(a, b) {
    const ca = a.status === 'Closed' ? 1 : 0, cb = b.status === 'Closed' ? 1 : 0;
    if (ca !== cb) return ca - cb;
    const na = a.due_date ? 0 : 1, nb = b.due_date ? 0 : 1;
    if (na !== nb) return na - nb;
    if (a.due_date && b.due_date && a.due_date !== b.due_date) return a.due_date < b.due_date ? -1 : 1;
    return b.id - a.id;
  }
  function logStatus(observationId, status, by, at) { hist().insert({ observation_id: observationId, status, changed_by: by, changed_at: at }); }
  function newPublicId() {
    const d = AtlasClock.now(); const p = (n) => String(n).padStart(2, '0');
    let id;
    do {
      const hex = [...crypto.getRandomValues(new Uint8Array(3))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      id = `OBS-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${hex}`;
    } while (obs().find((o) => o.observation_id === id));
    return id;
  }
  // Tanggal YYYY-MM-DD yang benar-benar ada (setara DateTime::createFromFormat di PHP).
  function validDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }

  // Sama dengan obsReadInput (observationController.php:270-347).
  function readInput(f) {
    const title = String(f.title ?? '').trim();
    if (!title) fsFail('Judul wajib diisi.');
    if (title.length > 200) fsFail('Judul maksimal 200 karakter.');
    const description = String(f.description ?? '').trim();
    if (description.length > 5000) fsFail('Deskripsi maksimal 5000 karakter.');
    const sceneId = parseInt(f.scene_id, 10) || 0;
    if (!AtlasStore.table('scenes').get(sceneId)) fsFail('Scene tidak ditemukan.');
    const isNum = (v) => v !== '' && v !== null && v !== undefined && !Number.isNaN(Number(v));
    if (!isNum(f.pitch) || !isNum(f.yaw)) fsFail('Posisi marker (pitch/yaw) wajib ditentukan dari viewer.');
    const pitch = Number(f.pitch), yaw = Number(f.yaw);
    if (pitch < -90 || pitch > 90) fsFail('Pitch harus berada di antara -90 dan 90.');
    const status = f.status || 'Open';
    if (!STATUSES.includes(status)) fsFail('Status tidak valid.');
    const type = String(f.type ?? '').trim();
    if (type !== '' && !(type in TYPES)) fsFail('Tipe observation tidak dikenal.');
    const pic = String(f.pic ?? '').trim();
    if (pic.length > 100) fsFail('PIC maksimal 100 karakter.');
    const due = String(f.due_date ?? '').trim();
    if (due !== '' && !validDate(due)) fsFail('Format due date tidak valid.');
    return { title, description: description || null, scene_id: sceneId, pitch, yaw, status, type: type || 'Other', pic: pic || null, due: due || null };
  }

  async function syncAttachments(observationId, finalPaths) {
    const final = [...new Set(finalPaths.map(String).filter(Boolean))];
    if (final.length > MAX_MEDIA) fsFail(`Maksimal ${MAX_MEDIA} media per observation.`);
    const current = atts().filter((a) => a.observation_id === observationId);
    const dropped = current.filter((a) => !final.includes(a.file_path)).map((a) => a.file_path);
    atts().removeWhere((a) => a.observation_id === observationId && dropped.includes(a.file_path));
    for (const p of final) {
      if (current.some((a) => a.file_path === p)) continue;
      const blob = await AtlasStore.getBlob(p);
      if (!blob) fsFail('Media tidak ditemukan. Unggah ulang file tersebut.');
      atts().insert({ observation_id: observationId, file_path: p, file_size: blob.size, created_at: fsNow() });
    }
    return dropped;
  }

  AtlasFakeServer.register('observationController.php', async (req) => {
    if (!fsApproved(req.session)) return { status: 'error', message: 'Akses ditolak. Silakan login dengan akun yang sudah disetujui.' };

    if (req.method === 'GET') {
      if (req.query.id) {
        const o = obs().get(parseInt(req.query.id, 10));
        if (!o) fsFail('Observation tidak ditemukan.');
        return { status: 'success', data: decorate(o), history: hist().filter((h) => h.observation_id === o.observation_id).sort((a, b) => a.changed_at.localeCompare(b.changed_at) || a.id - b.id) };
      }
      const sceneId = parseInt(req.query.scene_id, 10) || 0;
      const rows = obs().filter((o) => !sceneId || o.scene_id === sceneId).sort(order).map(decorate);
      return { status: 'success', data: rows, types: Object.entries(TYPES).map(([name, color]) => ({ name, color })), statuses: STATUSES };
    }

    if (req.method !== 'POST') return { status: 'error', message: 'Metode request tidak didukung.' };
    if (!fsCanWrite(req.session)) return { status: 'error', message: 'Hanya admin dan contributor yang dapat mengubah observation.' };
    const user = req.session.username;

    if (req.json && req.json.action === 'bulk_update') {
      const updates = Array.isArray(req.json.updates) ? req.json.updates : [];
      if (!updates.length) fsFail('Tidak ada perubahan untuk disimpan.');
      let saved = 0;
      await AtlasStore.transaction(async () => {
        for (const u of updates) {
          const old = obs().get(parseInt(u.id, 10) || 0);
          if (!old) continue;
          const set = {};
          if ('status' in u && STATUSES.includes(u.status) && u.status !== old.status) {
            set.status = u.status; set.status_change_date = fsNow();
            logStatus(old.observation_id, u.status, user, fsNow());
          }
          if ('type' in u) { const t = String(u.type ?? '').trim(); if (t === '' || t in TYPES) set.type = t || 'Other'; }
          for (const [col, dbCol] of [['title', 'title'], ['pic', 'person_in_charge'], ['due_date', 'due_date'], ['description', 'detailed_description']]) {
            if (!(col in u)) continue;
            const v = String(u[col] ?? '').trim();
            if (col === 'title' && v === '') continue;
            if (col === 'due_date' && v !== '' && !validDate(v)) continue;
            set[dbCol] = v === '' ? null : v;
          }
          if (!Object.keys(set).length) continue;
          const merged = { ...old, ...set };
          obs().update(old.id, { ...set, title_or_description: `${merged.title} ${merged.detailed_description ?? ''}`, updated_at: fsNow() });
          saved++;
        }
      });
      const ids = updates.map((u) => parseInt(u.id, 10));
      return { status: 'success', message: `Observation berhasil diperbarui (${saved} baris).`, saved, data: obs().filter((o) => ids.includes(o.id)).map(decorate) };
    }

    const f = req.form;
    switch (f.action || '') {
      case 'upload_media': {
        const file = req.files.media;
        if (!file) fsFail('Gagal mengunggah media (kode error 4).');
        const ext = String(file.name || '').toLowerCase().split('.').pop();
        if (String(file.type || '').startsWith('image/')) {
          if (file.size > MAX_PHOTO) fsFail('Ukuran foto maksimal 8 MB.');
          const map = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
          if (!map[file.type]) fsFail('Format tidak didukung. Foto: JPG/PNG/WEBP. Video: MP4/WEBM/MOV.');
          return { status: 'success', message: 'Media berhasil diunggah.', path: await AtlasStore.putBlob(file, map[file.type]) };
        }
        if (!VIDEO_EXT.includes(ext)) fsFail('Format tidak didukung. Foto: JPG/PNG/WEBP. Video: MP4/WEBM/MOV.');
        if (file.size > MAX_VIDEO) fsFail('Ukuran video maksimal 25 MB.');
        return { status: 'success', message: 'Media berhasil diunggah.', path: await AtlasStore.putBlob(file, ext) };
      }

      case 'save': {
        const input = readInput(f);
        const id = parseInt(f.id, 10) || 0;
        const now = fsNow();
        const syncMedia = 'has_media_field' in f;
        const mediaPaths = Array.isArray(f.media_paths) ? f.media_paths : (f.media_paths ? [f.media_paths] : []);
        let savedId, dropped = [];
        let message;
        await AtlasStore.transaction(async () => {
          const titleOrDesc = `${input.title} ${input.description ?? ''}`;
          if (id > 0) {
            const old = obs().get(id);
            if (!old) fsFail('Observation yang akan diedit tidak ditemukan.');
            const changed = old.status !== input.status;
            obs().update(id, {
              scene_id: input.scene_id, type: input.type, title: input.title, detailed_description: input.description,
              pitch: input.pitch, yaw: input.yaw, status: input.status, status_change_date: changed ? now : (old.status_change_date || now),
              person_in_charge: input.pic, due_date: input.due, title_or_description: titleOrDesc, updated_at: now,
            });
            if (changed) logStatus(old.observation_id, input.status, user, now);
            if (syncMedia) dropped = await syncAttachments(old.observation_id, mediaPaths);
            savedId = id; message = 'Observation berhasil diperbarui.';
          } else {
            const publicId = newPublicId();
            savedId = obs().insert({
              observation_id: publicId, scene_id: input.scene_id, type: input.type, status: input.status, status_change_date: now,
              title: input.title, person_in_charge: input.pic, due_date: input.due, detailed_description: input.description,
              pitch: input.pitch, yaw: input.yaw, created_by: user, created_at: now, updated_at: now, title_or_description: titleOrDesc,
            }).id;
            logStatus(publicId, input.status, user, now);
            if (syncMedia) dropped = await syncAttachments(publicId, mediaPaths);
            message = 'Observation berhasil ditambahkan.';
          }
        });
        for (const p of dropped) await AtlasStore.deleteBlob(p);
        return { status: 'success', message, data: decorate(obs().get(savedId)) };
      }

      case 'set_status': {
        const id = parseInt(f.id, 10) || 0;
        const status = f.status || '';
        if (!STATUSES.includes(status)) fsFail('Status tidak valid.');
        const old = obs().get(id);
        if (!old) fsFail('Observation tidak ditemukan.');
        if (old.status !== status) {
          await AtlasStore.transaction(async () => {
            obs().update(id, { status, status_change_date: fsNow(), updated_at: fsNow() });
            logStatus(old.observation_id, status, user, fsNow());
          });
        }
        return { status: 'success', message: 'Status observation berhasil diperbarui.', data: decorate(obs().get(id)) };
      }

      case 'delete': {
        const id = parseInt(f.id, 10) || 0;
        const old = obs().get(id);
        if (!old) fsFail('Observation tidak ditemukan.');
        const paths = atts().filter((a) => a.observation_id === old.observation_id).map((a) => a.file_path);
        await AtlasStore.transaction(async () => {
          atts().removeWhere((a) => a.observation_id === old.observation_id);
          hist().removeWhere((h) => h.observation_id === old.observation_id);
          obs().remove(id);
        });
        for (const p of paths) await AtlasStore.deleteBlob(p);
        return { status: 'success', message: 'Observation berhasil dihapus.' };
      }

      default:
        fsFail('Action tidak dikenal.');
    }
  });
})();
