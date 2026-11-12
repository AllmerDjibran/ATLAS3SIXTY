import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup, fresh, toastText } from '../lib/app.mjs';
import { PROTO_DIR } from '../lib/server.mjs';

let ctx, page;
before(async () => { ctx = await setup(); page = ctx.page; });
after(async () => { await page?.close(); await ctx?.server.stop(); });
beforeEach(() => page.clearErrors());
const noErrors = () => assert.deepEqual(page.consoleErrors(), []);
const previewReady = () => page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1', { timeout: 15000 });
const previewText = () => page.eval(() => document.querySelector('#rpPreview').contentDocument.body.textContent);
const tab = async (t) => { await page.click(`[data-rtab="${t}"]`); await page.waitFor((t) => document.querySelector(`[data-rtab="${t}"]`)?.getAttribute('aria-selected') === 'true', {}, t); };

async function download(trigger) {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-rp-'));
  await page.allowDownloads(dir);
  await trigger();
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    // Chrome bisa menulis nama sementara (mis. downloads.htm) lalu mengganti namanya: tunggu nama final yang bisa dibaca.
    const f = readdirSync(dir).filter((x) => !x.endsWith('.crdownload') && x !== 'downloads.htm');
    if (f.length) {
      await new Promise((r) => setTimeout(r, 300));
      const p = join(dir, f[0]);
      try { return { name: f[0], size: statSync(p).size, head: readFileSync(p).subarray(0, 5).toString('latin1') }; } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('unduhan tidak muncul');
}

test('previewReflectsCurrentData', async () => {
  await fresh(page, { as: 'admin', route: 'ringkasan' });
  await page.eval(async () => {
    const r = await atlasApi('observationController.php', { method: 'POST', form: { action: 'save', id: '', title: 'Kebocoran gland pompa P-301', description: '', scene_id: '4', pitch: '0', yaw: '10', status: 'Open', type: 'Leak / Spill', pic: 'Tim Rotating', due_date: '2026-11-05' } });
    if (r.status !== 'success') throw new Error(r.message);
    location.hash = '#laporan';
  });
  await previewReady();
  const t = await previewText();
  assert.match(t, /Kebocoran gland pompa P-301/);
  assert.match(t, /Laporan temuan mingguan/);
  // Cakupan grup membatasi baris: temuan di scene 4 (area proses) tetap ada, scene di luar grup hilang.
  noErrors();
});

test('downloadPdfProducesValidPdf', async () => {
  await fresh(page, { as: 'visitor', route: 'laporan' });
  await previewReady();
  assert.equal(await page.eval(() => !!document.querySelector('#rpSend') || !!document.querySelector('#rpSave')), false);
  const f = await download(() => page.click('#rpPdf'));
  assert.equal(f.head, '%PDF-');
  assert.ok(f.size > 10 * 1024, 'ukuran PDF ' + f.size);
  assert.match(f.name, /\.pdf$/);
  noErrors();
});

test('saveToLibraryThenDownloadAndDelete', async () => {
  await fresh(page, { as: 'admin', route: 'laporan' });
  await previewReady();
  await page.click('#rpSave');
  assert.match(await toastText(page, { timeout: 30000 }), /^Dokumen ".+\.pdf" berhasil diunggah\.$/);
  await tab('pustaka');
  await page.waitFor(() => document.querySelectorAll('#docTable tbody tr').length === 1 && document.querySelector('#docTable [data-doc-dl]')?.href.startsWith('blob:'));
  const f = await download(() => page.click('#docTable [data-doc-dl]'));
  assert.equal(f.head, '%PDF-');
  await page.click('#docTable [data-doc-del]');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  await page.click('.atlas-dialog [data-dialog-ok]');
  assert.equal(await toastText(page), 'Dokumen berhasil dihapus.');
  await page.waitFor(() => !document.querySelector('#docTable') && document.querySelector('#docEmpty'));
  noErrors();
});

test('sendEmailAppearsInOutboxWithAttachment', async () => {
  await fresh(page, { as: 'contributor', route: 'laporan' });
  await previewReady();
  await page.eval(() => { const t = document.querySelector('#rpTo'); t.value = 'kepala.seksi@contoh.local, hse.lapangan@contoh.local'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await page.eval(() => document.querySelector('#rpAttach').checked), true);
  await page.click('#rpSend');
  assert.match(await toastText(page, { timeout: 30000 }), /^Email berhasil dikirim ke 2 penerima \(dengan lampiran .+\.pdf\) \(simulasi\)\.$/);
  await tab('kotak');
  await page.waitFor(() => document.querySelectorAll('#outTable tbody tr').length === 1);
  await page.click('#outTable tbody tr');
  await page.waitFor(() => document.querySelector('#outDetail') && document.querySelector('#outAttach')?.href.startsWith('blob:'));
  const d = await page.eval(() => document.querySelector('#outDetail').textContent);
  assert.match(d, /kepala\.seksi@contoh\.local/);
  assert.match(d, /\.pdf/);
  await page.waitFor(() => document.querySelector('#outBody')?.contentDocument?.body?.textContent.includes('Laporan temuan mingguan'));
  await tab('riwayat');
  assert.match(await page.eval(() => document.querySelector('#logTable tbody tr').textContent), /Dikirim/);
  noErrors();
});

test('invalidRecipientShowsError', async () => {
  await fresh(page, { as: 'admin', route: 'laporan' });
  await previewReady();
  const docsBefore = await page.eval(() => AtlasStore.table('rp_docs').all().length);
  await page.eval(() => { const t = document.querySelector('#rpTo'); t.value = 'a@contoh.local, bukan-email'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('#rpSend');
  await page.waitFor(() => !document.querySelector('#rpToErr').hidden);
  assert.equal(await page.eval(() => document.querySelector('#rpToErr').textContent), 'Alamat tidak valid: bukan-email');
  assert.equal(await page.eval(() => AtlasStore.table('rp_outbox').all().length), 0);
  assert.equal(await page.eval(() => AtlasStore.table('rp_docs').all().length), docsBefore);
  // Error hilang begitu alamat diperbaiki.
  await page.eval(() => { const t = document.querySelector('#rpTo'); t.value = 'a@contoh.local'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitFor(() => document.querySelector('#rpToErr').hidden);
});

test('createTemplateAndGroup', async () => {
  await fresh(page, { as: 'admin', route: 'laporan' });
  await previewReady();
  await page.click('#rpTplNew');
  await page.waitFor(() => document.querySelector('#tplForm'));
  await page.type('#tf-name', 'Rekap tag per area');
  await page.click('#tplForm input[name="snip"][value="snip_tags"]');
  await page.click('#tplForm input[name="snip"][value="snip_note"]');
  await page.click('#tplForm button[type=submit]');
  assert.equal(await toastText(page), 'Template berhasil ditambahkan.');
  await page.waitFor(() => document.querySelector('#rpTplList [aria-pressed="true"]')?.textContent.includes('Rekap tag per area'));
  await previewReady();
  assert.match(await previewText(), /Rekap tag per area[\s\S]*Ringkasan tag peralatan/);

  await page.click('#rpGrpNew');
  await page.waitFor(() => document.querySelector('#grpForm'));
  await page.type('#gf-name', 'Tangki timbun');
  await page.click('#grpForm input[name="scene"][value="1"]');
  await page.type('#gf-emails', 'tangki@contoh.local');
  await page.click('#grpForm button[type=submit]');
  assert.equal(await toastText(page), 'Grup laporan berhasil ditambahkan.');
  await page.waitFor(() => [...document.querySelectorAll('#rpGroup option')].some((o) => o.selected && o.textContent.includes('Tangki timbun')));
  assert.equal(await page.eval(() => document.querySelector('#rpTo').value), 'tangki@contoh.local');
  await previewReady();
  assert.match(await previewText(), /Tangki timbun/);

  // Hapus template yang baru dibuat
  await page.click('#rpTplDelete');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  await page.click('.atlas-dialog [data-dialog-ok]');
  assert.equal(await toastText(page), 'Template berhasil dihapus.');
  await page.waitFor(() => !document.querySelector('#rpTplList').textContent.includes('Rekap tag per area'));
  noErrors();
});

test('printOpensWithoutError', async () => {
  await fresh(page, { as: 'visitor', route: 'laporan' });
  await previewReady();
  await page.eval(() => { window.__printed = 0; document.querySelector('#rpPreview').contentWindow.print = () => { window.__printed++; }; });
  await page.click('#rpPrint');
  await page.waitFor(() => window.__printed === 1);
  noErrors();
});

test('visitorSeesNoOutbox', async () => {
  await fresh(page, { as: 'visitor', route: 'laporan' });
  await previewReady();
  assert.equal(await page.eval(() => !!document.querySelector('[data-rtab="kotak"]')), false);
  assert.equal(await page.eval(() => !!document.querySelector('#rpTplNew')), false);
});

// ---------- Paritas Task 8: editor bagian laporan dan unggah dokumen bebas ----------
const FX = (n) => join(PROTO_DIR, 'tests/fixtures', n);
const PDF = join(PROTO_DIR, 'assets/datasheet-contoh.pdf');
const confirmOk = async () => { await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden); await page.click('.atlas-dialog [data-dialog-ok]'); };

test('createSnippetAppearsInTemplateForm', async () => {
  await fresh(page, { as: 'admin', route: 'laporan' });
  await previewReady();
  await page.click('#rpSnipNew');
  await page.waitFor(() => document.querySelector('#snipForm'));
  await page.click('#snipForm button[type=submit]');
  await page.waitFor(() => !document.querySelector('#snErr').hidden);
  assert.equal(await page.eval(() => document.querySelector('#snErr').textContent), 'Judul bagian wajib diisi.');
  await page.type('#sn-title', 'Temuan korosi');
  await page.eval(() => { const s = document.querySelector('#sn-type'); s.value = 'obs_list'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitFor(() => !document.querySelector('#sn-typefilter').closest('.field').hidden && document.querySelector('#sn-text').closest('.field').hidden);
  await page.eval(() => { const s = document.querySelector('#sn-typefilter'); s.value = 'Corrosion'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.click('#snipForm button[type=submit]');
  assert.equal(await toastText(page), 'Snippet berhasil ditambahkan.');
  const sn = await page.eval(() => AtlasStore.table('rp_snippets').all().map((r) => JSON.parse(r.data)).find((x) => x.title === 'Temuan korosi'));
  assert.deepEqual([sn.widgetType, sn.filterType, sn.filterStatus, sn.color], ['obs_list', 'Corrosion', '', '#131416']);
  // Bagian baru tersedia di formulir template, dan template yang memakainya menampilkan isinya di pratinjau.
  await page.waitFor(() => document.querySelector('#rpTplEdit'));
  await page.click('#rpTplEdit');
  await page.waitFor((id) => document.querySelector(`#tplForm input[name="snip"][value="${id}"]`), {}, sn.id);
  await page.click(`#tplForm input[name="snip"][value="${sn.id}"]`);
  await page.click('#tplForm button[type=submit]');
  assert.equal(await toastText(page), 'Template berhasil diperbarui.');
  await previewReady();
  assert.match(await previewText(), /Temuan korosi[\s\S]*Korosi eksternal di kaki tangki T-22/);
  noErrors();
});

test('deleteSnippetRemovesFromTemplates', async () => {
  await fresh(page, { as: 'admin', route: 'laporan' });
  await previewReady();
  await page.click('[data-snip-del="snip_note"]');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  assert.match(await page.eval(() => document.querySelector('.atlas-dialog-msg').textContent), /dipakai 1 template/);
  await page.click('.atlas-dialog [data-dialog-ok]');
  assert.equal(await toastText(page), 'Snippet berhasil dihapus.');
  await page.waitFor(() => !document.querySelector('[data-snip-del="snip_note"]'));
  const tpl = await page.eval(() => JSON.parse(AtlasStore.table('rp_templates').get('tpl_mingguan').data));
  assert.equal(tpl.snippetIds.includes('snip_note'), false);
  await previewReady();
  assert.equal(/Catatan pembuka/.test(await previewText()), false);
  noErrors();
});

test('uploadDocsByInput', async () => {
  await fresh(page, { as: 'admin', route: 'laporan' });
  await tab('pustaka');
  await page.waitFor(() => document.querySelector('#docFile'));
  await page.type('#docFolder', 'Datasheet');
  await page.setFiles('#docFile', [PDF, FX('rekap-contoh.csv')]);
  await page.waitFor(() => document.querySelectorAll('#docTable tbody tr').length === 2, { timeout: 15000 });
  assert.ok(await page.eval(() => [...document.querySelectorAll('#docTable tbody tr')].every((tr) => tr.textContent.includes('Datasheet'))));
  await page.type('#docQ', 'csv');
  await page.waitFor(() => document.querySelectorAll('#docTable tbody tr:not([hidden])').length === 1);
  assert.match(await page.eval(() => document.querySelector('#docTable tbody tr:not([hidden])').textContent), /rekap-contoh\.csv/);
  noErrors();
});

test('uploadRejectsBadType', async () => {
  await fresh(page, { as: 'admin', route: 'laporan' });
  await tab('pustaka');
  await page.waitFor(() => document.querySelector('#docFile'));
  await page.setFiles('#docFile', [FX('not-image.jpg')]);
  assert.equal(await toastText(page), 'Ekstensi tidak diizinkan: jpg');
  assert.equal(await page.eval(() => AtlasStore.table('rp_docs').all().length), 0);
});

test('nonAdminCannotUploadOrEditSnippets', async () => {
  await fresh(page, { as: 'contributor', route: 'laporan' });
  await previewReady();
  assert.equal(await page.eval(() => !!document.querySelector('#rpSnipNew') || !!document.querySelector('[data-snip-del]')), false);
  await tab('pustaka');
  assert.equal(await page.eval(() => !!document.querySelector('#docFile')), false);
});
