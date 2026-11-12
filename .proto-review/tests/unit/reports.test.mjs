import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadServer } from '../lib/load-server.mjs';

async function as(user, pass) {
  const s = await loadServer();
  const r = await s.atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: user, inputPass: pass } });
  assert.equal(r.status, 'success');
  return s;
}
const admin = () => as('admin', 'Admin-Atlas-2026');
const contributor = () => as('insp.statik01', 'Kontributor-2026');
const visitor = () => as('opr.cdu03', 'Pengunjung-2026');
const pdfFile = (s, name = 'Laporan_mingguan.pdf') => new s.ctx.File(['%PDF-1.4\n' + 'x'.repeat(2000)], name, { type: 'application/pdf' });

test('getListsFollowPhpWhatParam', async () => {
  const s = await visitor();
  const t = await s.atlasApi('reportController.php?what=templates');
  assert.equal(t.status, 'success');
  assert.ok(t.data.some((x) => x.id === 'tpl_mingguan' && Array.isArray(x.snippetIds)));
  const bad = await s.atlasApi('reportController.php?what=xyz');
  assert.equal(bad.message, 'Parameter what tidak dikenal.');
  const cfg = await s.atlasApi('reportController.php?what=email_config');
  assert.equal(cfg.status, 'error');
});

test('sendEmailWritesOutboxAndLog', async () => {
  const s = await contributor();
  const logBefore = s.store.table('rp_report_log').all().length;
  const up = await s.atlasApi('reportController.php', { method: 'POST', form: { action: 'save_report_pdf', folder: 'Laporan temuan mingguan', display_name: 'Laporan_mingguan.pdf' }, files: { file: pdfFile(s) } });
  assert.equal(up.status, 'success');
  assert.equal(up.message, 'PDF laporan siap dilampirkan.');
  const r = await s.atlasApi('reportController.php', { method: 'POST', json: { action: 'send_email', to: ['a@contoh.local', ' b@contoh.local '], subject: 'Laporan mingguan', html: '<p>Isi</p>', attachment: { name: up.data.name, folder: up.data.folder, display_name: up.data.display_name } } });
  assert.equal(r.status, 'success');
  assert.equal(r.message, 'Email berhasil dikirim ke 2 penerima (dengan lampiran Laporan_mingguan.pdf) (simulasi).');
  const out = s.store.table('rp_outbox').all();
  assert.equal(out.length, 1);
  assert.deepEqual(JSON.parse(out[0].recipients), ['a@contoh.local', 'b@contoh.local']);
  assert.equal(out[0].subject, 'Laporan mingguan');
  assert.equal(out[0].user, 'insp.statik01');
  const att = JSON.parse(out[0].attachment);
  assert.equal(att.display_name, 'Laporan_mingguan.pdf');
  assert.ok(att.path.startsWith('idb:'));
  const log = s.store.table('rp_report_log').all();
  assert.equal(log.length, logBefore + 1);
  assert.equal(log[log.length - 1].action, 'email');
  assert.equal(log[log.length - 1].recipients, 'a@contoh.local, b@contoh.local');
  const list = await s.atlasApi('reportController.php?what=outbox');
  assert.equal(list.data.length, 1);
});

test('sendEmailRejectsInvalidRecipient', async () => {
  const s = await admin();
  const none = await s.atlasApi('reportController.php', { method: 'POST', json: { action: 'send_email', to: [' '], subject: 'x', html: '' } });
  assert.equal(none.message, 'Tidak ada penerima email.');
  const bad = await s.atlasApi('reportController.php', { method: 'POST', json: { action: 'send_email', to: ['a@contoh.local', 'bukan-email'], subject: 'x', html: '' } });
  assert.equal(bad.status, 'error');
  assert.equal(bad.message, 'Email gagal dikirim: alamat tidak valid (bukan-email).');
  assert.equal(s.store.table('rp_outbox').all().length, 0);
  const v = await visitor();
  const denied = await v.atlasApi('reportController.php', { method: 'POST', json: { action: 'send_email', to: ['a@contoh.local'], subject: 'x', html: '' } });
  assert.equal(denied.message, 'Hanya admin dan contributor yang dapat mengirim email laporan.');
});

test('contributorCannotUpsertTemplate', async () => {
  const s = await contributor();
  const r = await s.atlasApi('reportController.php', { method: 'POST', json: { action: 'upsert_template', payload: { id: 'tpl_x', name: 'X', snippetIds: [] } } });
  assert.equal(r.message, 'Hanya admin yang dapat mengubah data Reports.');
  const a = await admin();
  const add = await a.atlasApi('reportController.php', { method: 'POST', json: { action: 'upsert_template', payload: { id: 'tpl_x', name: 'X', snippetIds: ['snip_note'] } } });
  assert.equal(add.message, 'Template berhasil ditambahkan.');
  const upd = await a.atlasApi('reportController.php', { method: 'POST', json: { action: 'upsert_template', payload: { id: 'tpl_x', name: 'X2', snippetIds: [] } } });
  assert.equal(upd.message, 'Template berhasil diperbarui.');
  const grp = await a.atlasApi('reportController.php', { method: 'POST', json: { action: 'upsert_group', payload: { id: 'grp_x', name: 'G', sceneIds: ['1'], emails: [] } } });
  assert.equal(grp.message, 'Grup laporan berhasil ditambahkan.');
  const del = await a.atlasApi('reportController.php', { method: 'POST', json: { action: 'delete_group', payload: { id: 'grp_x' } } });
  assert.equal(del.message, 'Grup laporan berhasil dihapus.');
  const gone = await a.atlasApi('reportController.php', { method: 'POST', json: { action: 'delete_group', payload: { id: 'grp_x' } } });
  assert.equal(gone.message, 'Grup laporan tidak ditemukan (mungkin sudah dihapus).');
});

test('deleteDocRemovesBlob', async () => {
  const s = await admin();
  const up = await s.atlasApi('reportController.php', { method: 'POST', form: { action: 'upload_doc', folder: 'Laporan temuan mingguan' }, files: { file: pdfFile(s) } });
  assert.equal(up.status, 'success');
  assert.equal(up.message, 'Dokumen "Laporan_mingguan.pdf" berhasil diunggah.');
  const docs = await s.atlasApi('reportController.php?what=docs');
  assert.equal(docs.data.length, 1);
  const d = docs.data[0];
  assert.equal(d.folder, 'Laporan temuan mingguan');
  assert.ok(d.name.endsWith('_Laporan_mingguan.pdf'));
  assert.ok(await s.store.getBlob(d.path));
  const c = await contributor();
  assert.equal((await c.atlasApi('reportController.php', { method: 'POST', json: { action: 'delete_doc', name: d.name, folder: d.folder } })).message, 'Hanya admin yang dapat menghapus dokumen.');
  const del = await s.atlasApi('reportController.php', { method: 'POST', json: { action: 'delete_doc', name: d.name, folder: d.folder } });
  assert.equal(del.message, 'Dokumen berhasil dihapus.');
  assert.equal(await s.store.getBlob(d.path), null);
  assert.equal((await s.atlasApi('reportController.php?what=docs')).data.length, 0);
});

test('uploadRejectsNonPdfContent', async () => {
  const s = await admin();
  const fake = new s.ctx.File(['bukan pdf'], 'x.pdf', { type: 'application/pdf' });
  const r = await s.atlasApi('reportController.php', { method: 'POST', form: { action: 'save_report_pdf', folder: '' }, files: { file: fake } });
  assert.equal(r.message, 'Isi file tidak sesuai dengan ekstensinya.');
  const v = await visitor();
  const denied = await v.atlasApi('reportController.php', { method: 'POST', form: { action: 'save_report_pdf', folder: '' }, files: { file: pdfFile(v) } });
  assert.equal(denied.message, 'Hanya admin dan contributor yang dapat menyiapkan lampiran laporan.');
  const c = await contributor();
  const up = await c.atlasApi('reportController.php', { method: 'POST', form: { action: 'upload_doc', folder: '' }, files: { file: pdfFile(c) } });
  assert.equal(up.message, 'Hanya admin yang dapat mengunggah dokumen.');
});

test('logHidesRecipientsFromNonAdmin', async () => {
  const c = await contributor();
  const w = await c.atlasApi('reportController.php', { method: 'POST', json: { action: 'log', entry: { action: 'print', reportTitle: 'Judul', recipients: [], fileName: 'a.pdf' } } });
  assert.equal(w.message, 'Log laporan tersimpan.');
  const log = await c.atlasApi('reportController.php?what=log');
  assert.equal(log.data[0].report_title, 'Judul');
  assert.equal('recipients' in log.data[0], false);
  const a = await admin();
  assert.equal('recipients' in (await a.atlasApi('reportController.php?what=log')).data[0], true);
});

test('emailConfigSaveKeepsPasswordWhenBlank', async () => {
  const a = await admin();
  const r = await a.atlasApi('reportController.php', { method: 'POST', json: { action: 'save_email_config', config: { smtp_host: 'smtp.baru.local', smtp_port: '465', smtp_user: 'u', smtp_from: 'f@contoh.local', use_tls: false, smtp_password: '' } } });
  assert.equal(r.message, 'Konfigurasi email berhasil diperbarui.');
  const cfg = await a.atlasApi('reportController.php?what=email_config');
  assert.deepEqual({ ...cfg.data }, { smtp_host: 'smtp.baru.local', smtp_port: 465, smtp_user: 'u', smtp_from: 'f@contoh.local', public_base: '', use_tls: false, hasPassword: true });
});
