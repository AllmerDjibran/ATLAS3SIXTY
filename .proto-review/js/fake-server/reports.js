// ==========================================
// reportController.php (palsu), meniru reportController.php
// GET  ?what=snippets|templates|groups|log|docs|email_config | outbox (baru, kotak keluar simulasi)
// POST json {action: upsert_snippet|delete_snippet|upsert_template|delete_template|upsert_group|delete_group} (admin)
//           {action:'log', entry} | {action:'send_email', to[], subject, html, attachment?} (admin/contributor)
//           {action:'delete_doc', name, folder} | {action:'save_email_config', config} (admin)
// POST form action=upload_doc (admin) | action=save_report_pdf (admin/contributor) + files.file + folder
// Dokumen disimpan sebagai blob (rp_docs.path = idb:...), bukan di data/reports. Email tidak dikirim:
// isinya masuk rp_outbox. Kontrak rp_docs dan rp_outbox dicatat di PORTING.md.
// ==========================================
(() => {
  const DOC_EXT = ['pdf', 'csv', 'xlsx', 'txt', 'docx'];
  const DOC_MAX_BYTES = 20 * 1024 * 1024;
  const T = (name) => AtlasStore.table(name);
  const LABEL = { rp_snippets: 'Snippet', rp_templates: 'Template', rp_groups: 'Grup laporan' };
  const WRITE = { upsert_snippet: 'rp_snippets', delete_snippet: 'rp_snippets', upsert_template: 'rp_templates', delete_template: 'rp_templates', upsert_group: 'rp_groups', delete_group: 'rp_groups' };
  const EMAIL_RE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

  const list = (table) => T(table).all().map((r) => { try { return JSON.parse(r.data); } catch (e) { return null; } }).filter((x) => x && typeof x === 'object');
  // Sama dengan rpSanitizedName / rpSanitizedFolder di PHP.
  const sanitizedName = (n) => String(n ?? '').replace(/[^A-Za-z0-9._-]/g, '_').replace(/\.{2,}/g, '.').replace(/^[._-]+|[._-]+$/g, '') || 'file';
  const sanitizedFolder = (f) => String(f ?? '').trim().split(/[\\/]/).pop().replace(/[^A-Za-z0-9 ._-]/g, '_').replace(/\s+/g, ' ').replace(/^[ .\-_]+|[ .\-_]+$/g, '');
  const findDoc = (name, folder) => T('rp_docs').find((d) => d.name === String(name ?? '').trim() && d.folder === String(folder ?? '').trim());

  function insertLog(action, title, recipients, fileName, user) {
    const rec = Array.isArray(recipients) ? recipients.join(', ') : String(recipients ?? '');
    T('rp_report_log').insert({ action: String(action ?? ''), report_title: String(title ?? ''), recipients: rec.replace(/[\r\n]+/g, ' '), file_name: String(fileName ?? ''), user, timestamp: AtlasClock.now().toISOString() });
  }

  // Validasi unggahan seperti rpValidatedUpload: ukuran, ekstensi, dan isi berkas.
  async function validatedUpload(file) {
    if (!file || typeof file.size !== 'number') fsFail('File tidak diterima (kode error -).');
    if (file.size > DOC_MAX_BYTES) fsFail('Ukuran file maksimal 20 MB.');
    const ext = String(file.name || '').split('.').pop().toLowerCase();
    if (!DOC_EXT.includes(ext)) fsFail('Ekstensi tidak diizinkan: ' + ext);
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const starts = (sig) => sig.every((b, i) => head[i] === b);
    const ok = ext === 'pdf' ? starts([0x25, 0x50, 0x44, 0x46, 0x2d]) : ext === 'docx' || ext === 'xlsx' ? starts([0x50, 0x4b, 0x03, 0x04]) : file.size > 0 && !head.includes(0);
    if (!ok) fsFail('Isi file tidak sesuai dengan ekstensinya.');
    return { file, ext, name: sanitizedName(file.name) };
  }

  async function storeUpload(info, folder, user, displayName) {
    const now = AtlasClock.now();
    const stored = now.getTime() + '_' + info.name;
    let row;
    await AtlasStore.transaction(async () => {
      const path = await AtlasStore.putBlob(info.file, info.ext);
      row = T('rp_docs').insert({ name: stored, folder, display_name: displayName || info.name, path, size: info.file.size, mime: info.file.type || '', mtime: Math.floor(now.getTime() / 1000), created_by: user, created_at: fsNow() });
    });
    return row;
  }

  AtlasFakeServer.register('reportController.php', async (req) => {
    const s = req.session;
    const user = s?.username || 'Unknown';
    if (!fsApproved(s)) return { status: 'error', message: 'Anda tidak punya akses ke Reports.' };
    const admin = fsIsAdmin(s), write = fsCanWrite(s);

    if (req.method === 'GET') {
      switch (req.query.what || '') {
        case 'snippets': return { status: 'success', data: list('rp_snippets') };
        case 'templates': return { status: 'success', data: list('rp_templates') };
        case 'groups': return { status: 'success', data: list('rp_groups') };
        case 'log': {
          const rows = T('rp_report_log').all().sort((a, b) => b.id - a.id).slice(0, 200);
          return { status: 'success', data: admin ? rows : rows.map(({ recipients, ...r }) => r) };
        }
        case 'docs':
          return { status: 'success', data: T('rp_docs').all().sort((a, b) => b.mtime - a.mtime || b.id - a.id).map((d) => ({ name: d.name, folder: d.folder, size: d.size, mtime: d.mtime, display_name: d.display_name, path: d.path, created_by: d.created_by })) };
        case 'outbox': {
          if (!write) return { status: 'error', message: 'Hanya admin dan contributor yang dapat melihat kotak keluar.' };
          const rows = T('rp_outbox').filter((o) => admin || o.user === user).sort((a, b) => b.id - a.id);
          return { status: 'success', data: rows.map((o) => ({ id: o.id, to: JSON.parse(o.recipients || '[]'), subject: o.subject, html: o.html, attachment: o.attachment ? JSON.parse(o.attachment) : null, user: o.user, timestamp: o.timestamp })) };
        }
        case 'email_config':
          if (!admin) return { status: 'error', message: 'Hanya admin yang dapat melihat konfigurasi email.' };
          return { status: 'success', data: {
            smtp_host: fsSetting('rp_smtp_host'), smtp_port: parseInt(fsSetting('rp_smtp_port', '587'), 10) || 0, smtp_user: fsSetting('rp_smtp_user'),
            smtp_from: fsSetting('rp_smtp_from'), public_base: fsSetting('rp_public_base'), use_tls: fsSetting('rp_use_tls', '1') === '1', hasPassword: fsSetting('rp_smtp_password') !== '',
          } };
        default: return { status: 'error', message: 'Parameter what tidak dikenal.' };
      }
    }

    if (req.method !== 'POST') return { status: 'error', message: 'Metode request tidak didukung.' };

    // Multipart: unggah dokumen ke pustaka / PDF lampiran email
    if (!req.json) {
      const action = req.form.action || '';
      if (action === 'save_report_pdf') {
        if (!write) return { status: 'error', message: 'Hanya admin dan contributor yang dapat menyiapkan lampiran laporan.' };
        const info = await validatedUpload(req.files.file);
        if (info.ext !== 'pdf') return { status: 'error', message: 'Lampiran email harus berkas PDF.' };
        const folder = sanitizedFolder(req.form.folder);
        const displayName = sanitizedName(req.form.display_name ?? info.name);
        const row = await storeUpload(info, folder, user, displayName);
        return { status: 'success', message: 'PDF laporan siap dilampirkan.', data: { name: row.name, folder, display_name: displayName, path: row.path, download_url: '', expires: '' } };
      }
      if (action !== 'upload_doc') return { status: 'error', message: 'Aksi POST tidak dikenal.' };
      if (!admin) return { status: 'error', message: 'Hanya admin yang dapat mengunggah dokumen.' };
      const info = await validatedUpload(req.files.file);
      const folder = sanitizedFolder(req.form.folder);
      const row = await storeUpload(info, folder, user, info.name);
      return { status: 'success', message: 'Dokumen "' + info.name + '" berhasil diunggah.', data: { name: row.name, folder, path: row.path } };
    }

    const body = req.json;
    const action = body.action || '';

    if (WRITE[action]) {
      if (!admin) return { status: 'error', message: 'Hanya admin yang dapat mengubah data Reports.' };
      const table = WRITE[action], label = LABEL[table];
      const payload = body.payload;
      if (action.startsWith('upsert')) {
        if (!payload || typeof payload !== 'object' || !String(payload.id ?? '').trim()) return { status: 'error', message: 'Payload tanpa id.' };
        const id = String(payload.id);
        const exists = !!T(table).get(id);
        await AtlasStore.transaction(async () => {
          const row = { data: JSON.stringify(payload), updated_at: fsNow() };
          if (exists) T(table).update(id, row); else T(table).insert({ id, ...row });
        });
        return { status: 'success', message: `${label} berhasil ${exists ? 'diperbarui' : 'ditambahkan'}.`, data: { id } };
      }
      const id = payload && typeof payload === 'object' ? String(payload.id ?? '') : '';
      if (!id) return { status: 'error', message: 'Id tidak valid.' };
      if (!T(table).get(id)) return { status: 'error', message: label + ' tidak ditemukan (mungkin sudah dihapus).' };
      await AtlasStore.transaction(async () => { T(table).remove(id); });
      return { status: 'success', message: label + ' berhasil dihapus.', data: { id } };
    }

    switch (action) {
      case 'log': {
        if (!write) return { status: 'error', message: 'Hanya admin dan contributor yang dapat menulis log laporan.' };
        const e = body.entry || {};
        await AtlasStore.transaction(async () => insertLog(e.action, e.reportTitle, e.recipients, e.fileName, user));
        return { status: 'success', message: 'Log laporan tersimpan.' };
      }
      case 'delete_doc': {
        if (!admin) return { status: 'error', message: 'Hanya admin yang dapat menghapus dokumen.' };
        const d = findDoc(body.name, body.folder);
        if (!d) return { status: 'error', message: 'Dokumen tidak ditemukan.' };
        await AtlasStore.transaction(async () => { T('rp_docs').remove(d.id); });
        await AtlasStore.deleteBlob(d.path);
        return { status: 'success', message: 'Dokumen berhasil dihapus.' };
      }
      case 'save_email_config': {
        if (!admin) return { status: 'error', message: 'Hanya admin yang dapat menyimpan konfigurasi email.' };
        const c = body.config && typeof body.config === 'object' ? body.config : {};
        await AtlasStore.transaction(async () => {
          fsSetSetting('rp_smtp_host', String(c.smtp_host ?? '').trim());
          fsSetSetting('rp_smtp_port', String(parseInt(c.smtp_port ?? 587, 10) || 0));
          fsSetSetting('rp_smtp_user', String(c.smtp_user ?? '').trim());
          fsSetSetting('rp_smtp_from', String(c.smtp_from ?? '').trim());
          fsSetSetting('rp_use_tls', !('use_tls' in c) || c.use_tls ? '1' : '0');
          fsSetSetting('rp_public_base', String(c.public_base ?? '').trim());
          if (String(c.smtp_password ?? '') !== '') fsSetSetting('rp_smtp_password', String(c.smtp_password));
        });
        return { status: 'success', message: 'Konfigurasi email berhasil diperbarui.' };
      }
      case 'send_email': {
        if (!write) return { status: 'error', message: 'Hanya admin dan contributor yang dapat mengirim email laporan.' };
        const to = (Array.isArray(body.to) ? body.to : []).map((e) => String(e ?? '').replace(/[\r\n]+/g, '').trim()).filter(Boolean);
        const subject = String(body.subject ?? 'ATLAS Report').replace(/[\r\n]+/g, ' ');
        if (!to.length) return { status: 'error', message: 'Tidak ada penerima email.' };
        if (!fsSetting('rp_smtp_from').trim() && !fsSetting('rp_smtp_user').trim()) return { status: 'error', message: 'Alamat "From" belum dikonfigurasi, buka Pengaturan (admin).' };
        // PHPMailer menolak alamat yang tidak valid sebelum mengirim; fake server meniru penolakan itu.
        const bad = to.filter((e) => !EMAIL_RE.test(e));
        if (bad.length) return { status: 'error', message: `Email gagal dikirim: alamat tidak valid (${bad.join(', ')}).` };
        let attach = null;
        const a = body.attachment;
        if (a && typeof a === 'object' && a.name) {
          const d = findDoc(a.name, a.folder ?? '');
          if (d && d.name.toLowerCase().endsWith('.pdf')) attach = { name: d.name, folder: d.folder, display_name: sanitizedName(a.display_name || d.display_name || d.name), path: d.path, size: d.size };
        }
        await AtlasStore.transaction(async () => {
          T('rp_outbox').insert({ recipients: JSON.stringify(to), subject, html: String(body.html ?? ''), attachment: attach ? JSON.stringify(attach) : null, user, timestamp: AtlasClock.now().toISOString() });
          insertLog('email', subject, to, attach ? attach.display_name : '', user);
        });
        return { status: 'success', message: `Email berhasil dikirim ke ${to.length} penerima${attach ? ` (dengan lampiran ${attach.display_name})` : ''} (simulasi).`, data: { sent: to.length } };
      }
    }
    return { status: 'error', message: 'Aksi POST tidak dikenal.' };
  });
})();
