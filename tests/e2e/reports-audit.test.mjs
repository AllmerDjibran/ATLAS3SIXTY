import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh } from './lib/app.mjs';

let server, page;
before(async () => { ({ server, page } = await setup()); });
beforeEach(async () => { await page.goto('about:blank'); await fresh(page, server, { as: 'admin', route: 'laporan' }); });
after(async () => { await page?.close(); await server?.stop(); });
const errors = () => page.consoleErrors().filter((e) => !/favicon\.ico/.test(e));
async function refresh() {
  await page.eval(() => AtlasShell.refresh());
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1', { timeout: 20000 });
}

test('BUG-30: mengubah nama template tidak mengurutkan ulang bagian', async () => {
  const ids = await page.eval(async () => {
    const snippets = atlasRequire(await atlasApi('reportController.php?what=snippets'));
    const ids = snippets.slice(0, 3).map((s) => s.id).reverse();
    const tpl = atlasRequire(await atlasApi('reportController.php?what=templates'))[0];
    atlasRequire(await atlasApi('reportController.php', { method: 'POST', json: { action: 'upsert_template', payload: { ...tpl, snippetIds: ids } } }));
    return ids;
  });
  await refresh();
  await page.click('[data-rtab="kelola"]');
  await page.waitFor(() => !!document.querySelector('[data-tpl-edit]'));
  await page.click('[data-tpl-edit]');
  await page.waitFor(() => !!document.querySelector('#tplForm'));
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll('#tplForm [name=snip]:checked')].map((i) => i.value)), ids);
  await page.type('#tf-desc', 'Keterangan diperbarui');
  await page.eval(() => document.querySelector('#tplForm').requestSubmit());
  await page.waitFor(() => !document.querySelector('#tplForm'));
  assert.deepEqual(await page.eval(() => atlasApi('reportController.php?what=templates').then((r) => r.data[0].snippetIds)), ids);
  assert.deepEqual(errors(), []);
});

test('BUG-32: submit ganda dan retry respons hilang memakai satu ID untuk setiap jenis entitas', async () => {
  await page.click('[data-rtab="kelola"]');
  await page.waitFor(() => !!document.querySelector('#rpTplNew'));
  for (const [kind, button, form, name, what] of [
    ['template', '#rpTplNew', '#tplForm', '#tf-name', 'templates'],
    ['snippet', '#rpSnipNew', '#snipForm', '#sn-title', 'snippets'],
    ['group', '#rpGrpNew', '#grpForm', '#gf-name', 'groups'],
  ]) {
    await page.click(button); await page.waitFor((s) => !!document.querySelector(s), {}, form);
    await page.type(name, 'Audit ganda ' + kind);
    const result = await page.eval(async ({ form, kind }) => {
      const el = document.querySelector(form), original = window.atlasApi;
      if (kind === 'group') el.querySelector('[name=scene]').checked = true;
      window.submitCalls = [];
      window.atlasApi = async (...args) => {
        if (args[1]?.json?.action === 'upsert_' + kind) {
          window.submitCalls.push(args[1].json.payload.id);
          const result = await original(...args);
          if (window.submitCalls.length === 1) {
            await new Promise((resolve) => { window.releaseSubmit = resolve; });
            return { status: 'error', message: 'Respons uji hilang setelah tersimpan' };
          }
          return result;
        }
        return original(...args);
      };
      window.restoreSubmitApi = () => { window.atlasApi = original; };
      el.requestSubmit(); el.requestSubmit();
      return true;
    }, { form, kind });
    assert.equal(result, true);
    await page.waitFor(() => typeof window.releaseSubmit === 'function');
    assert.equal(await page.eval(() => window.submitCalls.length), 1);
    await page.eval(() => { window.releaseSubmit(); window.releaseSubmit = null; });
    await page.waitFor((s) => document.querySelector(s)?.dataset.saving === '0', {}, form);
    await page.eval((s) => document.querySelector(s).requestSubmit(), form);
    await page.waitFor((s) => !document.querySelector(s), {}, form);
    const calls = await page.eval(() => { window.restoreSubmitApi(); return window.submitCalls; });
    assert.equal(calls.length, 2); assert.equal(calls[0], calls[1]);
    const matches = await page.eval(({ what, id }) => atlasApi('reportController.php?what=' + what).then((r) => r.data.filter((x) => x.id === id).length), { what, id: calls[0] });
    assert.equal(matches, 1);
  }
  assert.deepEqual(errors(), []);
});

test('BUG-31: scene yang sudah dihapus tetap membatasi grup; perlu konfirmasi untuk semua scene', async () => {
  await page.eval(async () => atlasApi('reportController.php', { method: 'POST', json: { action: 'upsert_group', payload: { id: 'scope-deleted', name: 'Scene dihapus', sceneIds: ['999999'], scope: 'selected', emails: [] } } }));
  await refresh();
  await page.click('[data-rtab="kelola"]');
  await page.waitFor(() => !!document.querySelector('[data-grp-edit="scope-deleted"]'));
  await page.click('[data-grp-edit="scope-deleted"]');
  await page.waitFor(() => !!document.querySelector('#grpForm'));
  assert.equal(await page.eval(() => document.querySelector('[name=scene][value="999999"]').checked), true);
  await page.type('#gf-emails', 'reader@example.test');
  await page.eval(() => document.querySelector('#grpForm').requestSubmit());
  await page.waitFor(() => !document.querySelector('#grpForm'));
  const group = await page.eval(() => atlasApi('reportController.php?what=groups').then((r) => r.data.find((g) => g.id === 'scope-deleted')));
  assert.equal(group.scope, 'selected'); assert.deepEqual(group.sceneIds, ['999999']);
  await page.click('[data-rtab="susun"]');
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1');
  assert.match(await page.eval(() => document.querySelector('#rpPreview').contentDocument.body.textContent), /\(0 scene\)/);
  await page.click('[data-rtab="kelola"]');
  await page.waitFor(() => !!document.querySelector('[data-grp-edit="scope-deleted"]'));
  await page.click('[data-grp-edit="scope-deleted"]');
  await page.waitFor(() => !!document.querySelector('#grpForm'));
  await page.click('#gf-all');
  await page.eval(() => { window.confirmations = 0; atlasDialog.open = async () => { window.confirmations++; return false; }; document.querySelector('#grpForm').requestSubmit(); });
  await page.waitFor(() => window.confirmations === 1 && document.querySelector('#grpForm').dataset.saving === '0');
  assert.equal(await page.eval(() => atlasApi('reportController.php?what=groups').then((r) => r.data.find((g) => g.id === 'scope-deleted').scope)), 'selected');
  await page.eval(() => { atlasDialog.open = async () => true; document.querySelector('#grpForm').requestSubmit(); });
  await page.waitFor(() => !document.querySelector('#grpForm'));
  assert.equal(await page.eval(() => atlasApi('reportController.php?what=groups').then((r) => r.data.find((g) => g.id === 'scope-deleted').scope)), 'all');
  assert.deepEqual(errors(), []);
});

test('BUG-29: cetak segera setelah edit judul menunggu dokumen terbaru, tanpa dialog native saat uji', async () => {
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1');
  await page.eval(() => {
    const frame = document.querySelector('#rpPreview');
    frame.addEventListener('load', () => { frame.contentWindow.print = () => { window.printedTitle = frame.contentDocument.querySelector('h1').textContent; }; });
    const input = document.querySelector('#rpTitle'); input.value = 'Judul cetak terbaru'; input.dispatchEvent(new Event('input'));
    document.querySelector('#rpPrint').click();
  });
  await page.waitFor(() => !!window.printedTitle);
  assert.equal(await page.eval(() => window.printedTitle), 'Judul cetak terbaru');
  assert.deepEqual(errors(), []);
});

test('BUG-28: preview dan PDF tabel panjang memakai halaman identik, header berulang, tanpa baris terpotong', async () => {
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1');
  const result = await page.eval(async () => {
    const data = {
      templates: [{ id: 'long', name: 'Tabel panjang', snippetIds: ['stats', 'list'] }],
      snippets: [{ id: 'stats', title: 'Statistik', widgetType: 'obs_stats' }, { id: 'list', title: 'Temuan', widgetType: 'obs_list' }],
      groups: [], tags: [], scenes: [{ id: 1, scene_id: 'S-1', title: 'Scene' }],
      observations: Array.from({ length: 100 }, (_, i) => ({ scene_id: 1, scene_code: 'S-1', title: `Baris ${String(i).padStart(3, '0')} judul panjang untuk membuktikan pemisahan halaman tetap utuh`, status: 'Open', type: 'unsafe_condition', pic: 'Penguji' })),
    };
    const opts = { templateId: 'long', groupId: '', title: 'Laporan panjang', by: 'admin', now: '2026-11-12T10:00:00' };
    const frame = document.querySelector('#rpPreview');
    await new Promise((resolve) => { frame.onload = resolve; frame.srcdoc = atlasBuildReportHtml(data, opts); });
    await frame.contentDocument.fonts.ready;
    const preview = atlasPaginateReport(frame.contentDocument, opts);
    const texts = preview.map((el) => el.textContent);
    const valid = preview.every((el) => el.querySelector('.report-content').getBoundingClientRect().height <= 1004);
    const rows = preview.flatMap((el) => [...el.querySelectorAll('table:has(thead) tbody tr')].map((tr) => tr.cells[1].textContent));
    const heads = preview.filter((el) => el.querySelector('table:has(thead)')).every((el) => [...el.querySelectorAll('table:has(thead)')].every((table) => table.tHead.rows[0].cells.length === 6));
    const statRow = preview[0].querySelector('table:not(:has(thead)) tr');
    const statTops = [...statRow.cells].map((td) => td.getBoundingClientRect().top);
    await window.atlasEnsureLib('pdf');
    const captured = [], original = window.html2canvas;
    window.html2canvas = async (el, options) => { captured.push(el.textContent); return original(el, options); };
    let pdf;
    try { pdf = await atlasReportPdf(data, opts); } finally { window.html2canvas = original; }
    const raw = await pdf.blob.text();
    return { valid, heads, statOneRow: new Set(statTops).size === 1, rows, preview: texts, pdf: captured, pdfPages: (raw.match(/\/Type \/Page\b/g) || []).length, size: pdf.blob.size };
  });
  assert.ok(result.valid); assert.ok(result.heads); assert.ok(result.statOneRow);
  assert.equal(result.rows.length, 100); assert.equal(new Set(result.rows).size, 100);
  assert.ok(result.preview.length > 1); assert.deepEqual(result.pdf, result.preview);
  assert.equal(result.pdfPages, result.preview.length); assert.ok(result.size > 10000);
  assert.deepEqual(errors(), []);
});

test('BUG-21/25: error Reports tidak menjadi daftar kosong dan pengiriman tidak menulis log email kedua', async () => {
  await page.eval(() => {
    const original = window.atlasApi;
    window.mailCalls = [];
    window.atlasApi = (...args) => {
      if (args[1]?.json) {
        window.mailCalls.push(args[1].json.action);
        if (args[1].json.action === 'send_email') return Promise.resolve({ status: 'success', message: 'SMTP dimock', data: { sent: 1 } });
      }
      return original(...args);
    };
  });
  await page.type('#rpTo', 'reader@example.test');
  await page.click('#rpAttach');
  await page.click('#rpSend');
  await page.waitFor(() => window.mailCalls.includes('send_email'));
  await page.waitFor(() => !document.querySelector('#rpSend')?.disabled);
  assert.deepEqual(await page.eval(() => window.mailCalls), ['send_email']);
  await page.eval(() => {
    const original = window.atlasApi;
    window.atlasApi = (...args) => args[0] === 'reportController.php?what=templates' ? Promise.resolve({ status: 'error', message: 'Laporan uji gagal dimuat' }) : original(...args);
    AtlasShell.refresh();
  });
  await page.waitFor(() => !!document.querySelector('[data-retry]'));
  assert.match(await page.eval(() => document.querySelector('#appSheet').textContent), /Laporan uji gagal dimuat/);
});
