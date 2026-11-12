import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startServer } from './lib/server.mjs';
import { resetDb } from './lib/app.mjs';

let server;
before(async () => { server = await startServer(); });
beforeEach(() => resetDb(server));
after(async () => { await server?.stop(); });

function php(code) {
  const result = spawnSync('php', ['-r', `require 'databaseConnection.php'; require 'uploadMaintenance.php'; $pdo = getDBConnection(); ${code}`], {
    cwd: server.appDir, encoding: 'utf8', env: { ...process.env, ATLAS_DB_PATH: server.dbPath, ATLAS_DB_JOURNAL: 'delete' },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '', result.stderr);
  return result.stdout;
}
function sql(query) {
  return JSON.parse(php(`echo json_encode($pdo->query(base64_decode('${Buffer.from(query).toString('base64')}'))->fetchAll(PDO::FETCH_ASSOC));`));
}
function client() {
  const cookies = new Map();
  let csrf;
  async function request(path, options = {}) {
    const response = await fetch(server.baseUrl + path, { ...options, redirect: 'manual', headers: { Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '), ...(csrf ? { 'X-CSRF-Token': csrf } : {}), ...options.headers } });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';'), i = pair.indexOf('='); cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await response.text();
    let data; try { data = JSON.parse(text); } catch {}
    const token = text.match(/name="csrf-token" content="([^"]+)"/); if (token) csrf = token[1];
    return { status: response.status, text, data };
  }
  return {
    request,
    async login(username = 'admin', password = 'Admin-Atlas-2026') {
      await request('/index.php');
      const res = await request('/auth.php', { method: 'POST', body: new URLSearchParams({ action_type: 'login', inputUser: username, inputPass: password, csrf }) });
      assert.equal(res.status, 302);
      await request('/index.php');
    },
    logout: () => request('/auth.php?logout=1&csrf=' + csrf),
    form: (path, values, method = 'POST') => request(path, { method, body: new URLSearchParams(values) }),
    json: (path, values) => request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) }),
  };
}

function fixtureFile(path, bytes = 'test') { writeFileSync(join(server.appDir, path), bytes); return path; }
function present(path) { return existsSync(join(server.appDir, path)); }

test('BUG-09: logout dan heartbeat sesi lama tidak mencabut token atau kehadiran sesi baru', async () => {
  const old = client(), latest = client();
  await old.login(); await latest.login();
  const token = sql("SELECT session_token FROM users WHERE username='admin'")[0].session_token;
  const presence = sql("SELECT last_seen FROM user_presence WHERE username='admin'");
  assert.ok(presence.length);
  await old.logout();
  assert.equal(sql("SELECT session_token FROM users WHERE username='admin'")[0].session_token, token);
  assert.deepEqual(sql("SELECT last_seen FROM user_presence WHERE username='admin'"), presence);
  assert.equal((await latest.request('/getScenes.php')).status, 200);
  await latest.logout();
  assert.equal(sql("SELECT session_token FROM users WHERE username='admin'")[0].session_token, null);
  assert.equal((await old.request('/getScenes.php')).status, 401);
});

test('BUG-09: token NULL ditolak dan heartbeat tidak menghidupkan kembali sesi', async () => {
  const c = client(); await c.login();
  sql("UPDATE users SET session_token=NULL WHERE username='admin'");
  sql("DELETE FROM user_presence WHERE username='admin'");
  const heartbeat = await c.form('/auth.php', { action_type: 'session_activity' });
  assert.equal(heartbeat.data.ok, false);
  assert.deepEqual(sql("SELECT * FROM user_presence WHERE username='admin'"), []);
  assert.equal((await c.request('/getScenes.php')).status, 401);
});

test('BUG-33: format=json selalu memberi respons JSON dan status otorisasi', async () => {
  const c = client();
  assert.deepEqual((await c.request('/getAccounts.php?format=json')).status, 401);
  await c.login('opr.cdu03', 'Pengunjung-2026');
  const denied = await c.request('/getAccounts.php?format=json');
  assert.equal(denied.status, 403); assert.equal(denied.data.status, 'error');
});

test('BUG-11: dua scene berbagi panorama; hanya penghapusan referensi terakhir menghapus file', async () => {
  const path = fixtureFile('uploads/panos/shared-audit.jpg');
  sql(`INSERT INTO scenes (scene_id,title,panorama) VALUES ('SHARE-A','A','${path}'),('SHARE-B','B','${path}')`);
  const scenes = sql("SELECT id FROM scenes WHERE scene_id IN ('SHARE-A','SHARE-B') ORDER BY id");
  const c = client(); await c.login();
  assert.equal((await c.form('/deleteScene.php', { id: scenes[0].id })).status, 200);
  assert.ok(present(path));
  assert.equal((await c.form('/deleteScene.php', { id: scenes[1].id })).status, 200);
  assert.equal(present(path), false);
  assert.equal(sql(`SELECT COUNT(*) n FROM upload_events WHERE action='delete' AND path='${path}'`)[0].n, 1);
});

test('BUG-11/12: bulk update dan hapus tag melindungi datasheet bersama', async () => {
  const path = fixtureFile('uploads/datasheets/shared-audit.pdf', '%PDF-1.4\ntest');
  const ids = sql('SELECT id FROM tags ORDER BY id LIMIT 2').map((r) => r.id);
  sql(`UPDATE tags SET datasheet_url='${path}' WHERE id IN (${ids.join(',')})`);
  const c = client(); await c.login();
  assert.equal((await c.json('/tagController.php', { updates: [{ id: ids[0], datasheet_url: '' }] })).status, 200);
  assert.ok(present(path));
  assert.equal((await c.form('/tagController.php', { id: ids[1] }, 'DELETE')).status, 200);
  assert.equal(present(path), false);
  assert.equal(sql(`SELECT COUNT(*) n FROM upload_events WHERE action='delete' AND path='${path}'`)[0].n, 1);
});

test('BUG-11: kegagalan bulk update tidak menghapus datasheet lama', async () => {
  const path = fixtureFile('uploads/datasheets/rollback-audit.pdf');
  const ids = sql('SELECT id FROM tags ORDER BY id LIMIT 2').map((r) => r.id);
  sql(`UPDATE tags SET datasheet_url='${path}' WHERE id=${ids[0]}`);
  const c = client(); await c.login();
  assert.equal((await c.json('/tagController.php', { updates: [{ id: ids[0], datasheet_url: '' }, { id: ids[1], pitch: 100 }] })).status, 422);
  assert.ok(present(path));
  assert.equal(sql(`SELECT datasheet_url FROM tags WHERE id=${ids[0]}`)[0].datasheet_url, path);
});

test('BUG-11: lampiran bersama tetap ada sampai observation terakhir dihapus', async () => {
  const path = fixtureFile('uploads/observations/shared-audit.jpg');
  const obs = sql('SELECT id,observation_id FROM observations ORDER BY id LIMIT 2');
  for (const o of obs) sql(`INSERT INTO observation_attachments (observation_id,file_path) VALUES ('${o.observation_id}','${path}')`);
  const c = client(); await c.login();
  assert.equal((await c.form('/observationController.php', { action: 'delete', id: obs[0].id })).status, 200);
  assert.ok(present(path));
  assert.equal((await c.form('/observationController.php', { action: 'delete', id: obs[1].id })).status, 200);
  assert.equal(present(path), false);
});

test('BUG-11: rollback sinkronisasi lampiran tidak menghapus file fisik', async () => {
  const old = fixtureFile('uploads/observations/rollback-old.jpg'), next = fixtureFile('uploads/observations/rollback-next.jpg');
  const o = sql('SELECT * FROM observations ORDER BY id LIMIT 1')[0];
  sql(`INSERT INTO observation_attachments (observation_id,file_path) VALUES ('${o.observation_id}','${old}')`);
  sql("CREATE TRIGGER fail_attachment BEFORE INSERT ON observation_attachments BEGIN SELECT RAISE(ABORT,'uji rollback'); END");
  const c = client(); await c.login();
  const res = await c.form('/observationController.php', { action: 'save', id: o.id, scene_id: o.scene_id, title: o.title, type: o.type, status: o.status, pitch: o.pitch, yaw: o.yaw, has_media_field: '1', 'media_paths[]': next });
  assert.equal(res.status, 500, res.text);
  assert.ok(present(old));
  assert.ok(sql(`SELECT id FROM observation_attachments WHERE file_path='${old}'`).length);
});

test('BUG-12: datasheet masuk kuota, referensi, kategori, dan pembersihan orphan', () => {
  const path = fixtureFile('uploads/datasheets/quota-audit.pdf', Buffer.alloc(2 * 1024 * 1024));
  const data = JSON.parse(php(`putenv('ATLAS_UPLOAD_QUOTA_MB=1'); echo json_encode([uploadCategoryForPath('${path}'), uploadQuotaExceeded(1), array_column(uploadOrphanFiles($pdo), 'path')]);`));
  assert.equal(data[0], 'datasheet'); assert.equal(data[1], true); assert.ok(data[2].includes(path));
  php(`uploadDeleteOrphanFiles($pdo);`);
  assert.equal(present(path), false);
});

test('BUG-11: pembersihan canonical tetap melindungi alias path dan menolak file luar uploads', () => {
  const path = fixtureFile('uploads/datasheets/alias-audit.pdf');
  sql(`UPDATE tags SET datasheet_url='uploads/datasheets/../datasheets/alias-audit.pdf' WHERE id=(SELECT MIN(id) FROM tags)`);
  const outside = fixtureFile('data/reports/outside-audit.pdf');
  assert.equal(php(`echo json_encode([uploadDeleteUnreferenced($pdo,'${path}'),uploadDeleteUnreferenced($pdo,'${outside}')]);`), '[false,false]');
  php('uploadDeleteOrphanFiles($pdo);');
  assert.ok(present(path)); assert.ok(present(outside));
});

test('BUG-13: kegagalan unggah pengganti membatalkan perubahan scene', async () => {
  const s = sql('SELECT id,scene_id,title,panorama FROM scenes ORDER BY id LIMIT 1')[0];
  const c = client(); await c.login();
  const form = new FormData();
  form.append('MAX_FILE_SIZE', '1');
  form.append('id', s.id); form.append('sceneId', s.scene_id); form.append('title', 'Tidak boleh tersimpan');
  form.append('panoramaUpload', new Blob(['invalid oversized replacement'], { type: 'image/jpeg' }), 'replacement.jpg');
  const res = await c.request('/configFormController.php', { method: 'POST', body: form });
  assert.equal(res.status, 422, res.text); assert.match(res.data.message, /Unggah panorama gagal/);
  assert.deepEqual(sql(`SELECT id,scene_id,title,panorama FROM scenes WHERE id=${s.id}`)[0], s);
});

async function smtpFixture(t) {
  const messages = [], sockets = new Set();
  let reject = false;
  const smtp = createServer((socket) => {
    sockets.add(socket); socket.on('close', () => sockets.delete(socket));
    socket.write('220 localhost test SMTP\r\n');
    let buffer = '', data = null;
    socket.on('data', (chunk) => {
      buffer += chunk.toString();
      let index;
      while ((index = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, index); buffer = buffer.slice(index + 2);
        if (data !== null) {
          if (line === '.') {
            messages.push(data.join('\r\n')); data = null;
            socket.write(reject ? '554 test delivery rejected\r\n' : '250 accepted\r\n');
          } else data.push(line);
        } else if (/^(EHLO|HELO)/.test(line)) socket.write('250 localhost\r\n');
        else if (line === 'DATA') { data = []; socket.write('354 send data\r\n'); }
        else if (line === 'QUIT') socket.end('221 bye\r\n');
        else socket.write('250 OK\r\n');
      }
    });
  });
  await new Promise((resolve) => smtp.listen(0, '127.0.0.1', resolve));
  t.after(async () => { for (const socket of sockets) socket.destroy(); await new Promise((resolve) => smtp.close(resolve)); });
  return { messages, port: smtp.address().port, fail() { reject = true; } };
}

async function configureMail(c, port) {
  const r = await c.json('/reportController.php', { action: 'save_email_config', config: { smtp_host: '127.0.0.1', smtp_port: port, smtp_user: '', smtp_from: 'atlas@example.test', use_tls: false } });
  assert.equal(r.status, 200, r.text);
}

test('BUG-25: SMTP lokal mencatat satu sukses atau gagal; klien tidak bisa memalsukan log email', async (t) => {
  const smtp = await smtpFixture(t), c = client(); await c.login(); await configureMail(c, smtp.port);
  sql('DELETE FROM rp_report_log');
  const mail = { action: 'send_email', to: ['reader@example.test'], subject: 'Audit email lokal', html: '<p>uji</p>', attachment: null };
  assert.equal((await c.json('/reportController.php', mail)).status, 200);
  smtp.fail();
  assert.equal((await c.json('/reportController.php', mail)).status, 502);
  assert.deepEqual(sql('SELECT action FROM rp_report_log ORDER BY id').map((r) => r.action), ['email', 'email_failed']);
  assert.equal(smtp.messages.length, 2);
  assert.equal((await c.json('/reportController.php', { action: 'log', entry: { action: 'email', reportTitle: 'palsu' } })).status, 422);
  assert.equal(sql('SELECT COUNT(*) n FROM rp_report_log')[0].n, 2);
});

test('BUG-26: lampiran invalid ditolak sebelum SMTP dan PDF valid ikut terkirim', async (t) => {
  const smtp = await smtpFixture(t), c = client(); await c.login(); await configureMail(c, smtp.port);
  fixtureFile('data/reports/not-a-pdf.pdf', 'bukan PDF');
  fixtureFile('data/reports/audit-valid.pdf', '%PDF-1.4\nuji lampiran');
  const mail = { action: 'send_email', to: ['reader@example.test'], subject: 'Lampiran', html: '<p>uji</p>' };
  for (const attachment of [{}, 'broken', { name: 'missing.pdf' }, { name: 'not-a-pdf.pdf' }, { name: ['invalid'] }]) {
    const r = await c.json('/reportController.php', { ...mail, attachment });
    assert.equal(r.status, 422, r.text);
  }
  assert.equal(smtp.messages.length, 0);
  const r = await c.json('/reportController.php', { ...mail, attachment: { name: 'audit-valid.pdf', display_name: 'laporan.pdf' } });
  assert.equal(r.status, 200, r.text);
  assert.match(smtp.messages[0], /Content-Type: application\/pdf/);
  assert.match(smtp.messages[0], /filename=laporan.pdf|filename="laporan.pdf"/);
});

test('BUG-27: public_base yang tidak dikirim dipertahankan, kosong eksplisit menghapus', async () => {
  const c = client(); await c.login();
  const cfg = { smtp_from: 'atlas@example.test', public_base: 'https://atlas.example.test/app' };
  assert.equal((await c.json('/reportController.php', { action: 'save_email_config', config: cfg })).status, 200);
  await configureMail(c, 2525);
  assert.equal((await c.request('/reportController.php?what=email_config')).data.data.public_base, cfg.public_base);
  assert.equal((await c.json('/reportController.php', { action: 'save_email_config', config: { ...cfg, public_base: '' } })).status, 200);
  assert.equal((await c.request('/reportController.php?what=email_config')).data.data.public_base, '');
});

test('BUG-31: grup terbatas tidak berubah menjadi semua scene tanpa pilihan dan konfirmasi eksplisit', async () => {
  const c = client(); await c.login();
  const payload = { id: 'audit-scope', name: 'Cakupan', sceneIds: ['999999'], scope: 'selected', emails: [] };
  assert.equal((await c.json('/reportController.php', { action: 'upsert_group', payload })).status, 200);
  for (const patch of [{ sceneIds: [] }, { scope: 'all', sceneIds: [] }]) {
    assert.equal((await c.json('/reportController.php', { action: 'upsert_group', payload: { ...payload, ...patch } })).status, 422);
  }
  const before = (await c.request('/reportController.php?what=groups')).data.data.find((g) => g.id === payload.id);
  assert.deepEqual(before.sceneIds, ['999999']); assert.equal(before.scope, 'selected');
  assert.equal((await c.json('/reportController.php', { action: 'upsert_group', payload: { ...payload, scope: 'all', sceneIds: [], confirmScopeAll: true } })).status, 200);
});

test('BUG-34: dokumen baru memiliki pembuat server; dokumen lama tetap tidak diketahui', async () => {
  const c = client(); await c.login();
  fixtureFile('data/reports/legacy-owner.pdf', '%PDF-1.4\nlegacy');
  const form = new FormData(); form.append('action', 'upload_doc'); form.append('created_by', 'palsu');
  form.append('file', new Blob(['%PDF-1.4\nuji pemilik'], { type: 'application/pdf' }), 'new-owner.pdf');
  const uploaded = await c.request('/reportController.php', { method: 'POST', body: form });
  assert.equal(uploaded.status, 200, uploaded.text);
  const docs = (await c.request('/reportController.php?what=docs')).data.data;
  assert.equal(docs.find((d) => d.name === uploaded.data.data.name).created_by, 'admin');
  assert.equal(docs.find((d) => d.name === 'legacy-owner.pdf').created_by, null);
  assert.equal((await c.json('/reportController.php', { action: 'delete_doc', ...uploaded.data.data })).status, 200);
  assert.deepEqual(sql("SELECT key FROM settings WHERE key GLOB 'rp_doc_meta:*'"), []);
});
