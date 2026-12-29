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

// Instrument only page API calls, after the initial eight datasets have loaded.
async function trackRequests() {
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1', { timeout: 20000 });
  await page.eval(() => {
    const api = window.atlasApi;
    window.rpGets = []; window.rpPosts = [];
    window.rpOriginalApi = api;
    window.atlasApi = (...args) => {
      if (!args[1]?.method || args[1].method === 'GET') window.rpGets.push(args[0]);
      else window.rpPosts.push(args[1].json?.action || args[1].form?.action);
      return api(...args);
    };
    window.rpSheet = document.querySelector('#appSheet');
    window.rpHead = document.querySelector('.rp-head');
    window.rpTabs = document.querySelector('[role=tablist]');
  });
}
async function expectGets(names) {
  assert.deepEqual(await page.eval(() => window.rpGets.splice(0).sort()), names.map((name) => 'reportController.php?what=' + name).sort());
  assert.equal(await page.eval(() => window.rpSheet === document.querySelector('#appSheet') && window.rpHead === document.querySelector('.rp-head') && window.rpTabs === document.querySelector('[role=tablist]')), true);
}

test('REP-local: memilih template mempertahankan sheet, header, kontrol, iframe dan tidak GET ulang', async () => {
  await trackRequests();
  await page.eval(() => {
    const selectors = ['#appSheet', '.rp-head', '[role=tablist]', '#rpBody', '#rpTplList', '.rp-side', '#rpTitle', '#rpGroup', '#rpTo', '#rpAttach', '#rpSend', '#rpSave', '#rpPdf', '#rpPrint', '#rpPreview'];
    window.rpNodes = selectors.map((selector) => [selector, document.querySelector(selector)]);
    window.rpSubtitleNode = document.querySelector('.rp-head .sub').firstChild;
    const to = document.querySelector('#rpTo'); to.value = 'keep@example.test'; to.dispatchEvent(new Event('input'));
    const attach = document.querySelector('#rpAttach'); attach.checked = false; attach.dispatchEvent(new Event('change'));
    to.focus(); to.setSelectionRange(2, 6);
    const buttons = [...document.querySelectorAll('[data-tpl]')];
    if (buttons.length < 2) throw new Error('Fixture requires multiple report templates');
    window.rpSelected = buttons.find((b) => b.getAttribute('aria-pressed') !== 'true').dataset.tpl;
    document.querySelector(`[data-tpl="${window.rpSelected}"]`).click();
  });
  await page.waitFor(() => document.querySelector('#rpPreview').dataset.ready === '1');
  const result = await page.eval(() => ({
    same: window.rpNodes.every(([selector, node]) => document.querySelector(selector) === node),
    to: document.querySelector('#rpTo').value, attach: document.querySelector('#rpAttach').checked,
    focus: document.activeElement.id, selection: [document.querySelector('#rpTo').selectionStart, document.querySelector('#rpTo').selectionEnd],
    selected: document.querySelector('[data-tpl][aria-pressed=true]').dataset.tpl,
    expected: window.rpSelected,
    title: document.querySelector('#rpTitle').value, preview: document.querySelector('#rpPreview').contentDocument.querySelector('h1').textContent,
  }));
  assert.equal(result.same, true); assert.equal(result.to, 'keep@example.test'); assert.equal(result.attach, false);
  assert.equal(result.focus, 'rpTo'); assert.deepEqual(result.selection, [2, 6]);
  assert.equal(result.selected, result.expected); assert.equal(result.title, result.preview);
  await expectGets([]);
  for (const tab of ['kelola', 'pustaka', 'riwayat', 'susun']) {
    await page.click(`[data-rtab="${tab}"]`);
    assert.equal(await page.eval((tab) => document.querySelector(`[data-rtab="${tab}"]`).getAttribute('aria-selected'), tab), 'true');
  }
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1');
  assert.equal(await page.eval(() => document.querySelector('#rpTo').value), 'keep@example.test');
  assert.equal(await page.eval(() => document.querySelector('#rpAttach').checked), false);
  assert.equal(await page.eval(() => document.querySelector('.rp-head .sub').firstChild === window.rpSubtitleNode), true);
  await expectGets([]);
  assert.deepEqual(errors(), []);
});

test('REP-local: editor batal memakai daftar cache dan tidak mengubah panel lain', async () => {
  await trackRequests();
  await page.click('[data-rtab="kelola"]');
  await page.eval(() => {
    window.rpCards = [...document.querySelectorAll('.rp-card')];
    window.rpSearches = [...document.querySelectorAll('.rp-card .filter input')];
    window.rpRows = [...document.querySelectorAll('.rp-rows')];
    const q = document.querySelector('#rpSnipQ'); q.value = 'stat'; q.dispatchEvent(new Event('input'));
    const rows = document.querySelector('#rpSnipRows'); rows.style.maxHeight = '30px'; rows.scrollTop = 20;
    window.rpListScroll = rows.scrollTop;
  });
  assert.ok(await page.eval(() => window.rpListScroll > 0));
  for (const [button, form, cancel] of [['#rpTplNew', '#tplForm', '#tfCancel'], ['#rpSnipNew', '#snipForm', '#snCancel'], ['#rpGrpNew', '#grpForm', '#gfCancel']]) {
    await page.click(button);
    assert.equal(await page.eval((s) => !!document.querySelector(s), form), true);
    await page.click(cancel);
    assert.equal(await page.eval(() => window.rpCards.every((el) => el.isConnected) && window.rpSearches.every((el) => el.isConnected) && window.rpRows.every((el) => el.isConnected)), true);
    assert.equal(await page.eval(() => document.querySelector('#rpSnipRows').scrollTop === window.rpListScroll), true);
  }
  await page.click('[data-tpl-edit]'); await page.click('#tfCancel');
  assert.equal(await page.eval(() => document.querySelector('#rpSnipQ').value), 'stat');
  await page.click('[data-rtab="riwayat"]'); await page.click('[data-rtab="kelola"]');
  assert.equal(await page.eval(() => document.querySelector('#rpSnipQ').value), 'stat');
  await expectGets([]);
  assert.deepEqual(errors(), []);
});

test('REP-local: simpan/hapus memperbarui hanya daftar terkait, termasuk dependensi bagian-template', async () => {
  await trackRequests();
  await page.click('[data-rtab="kelola"]');
  await page.eval(() => { atlasDialog.open = async () => true; });
  for (const [kind, button, form, name, what, editAttr, delAttr] of [
    ['template', '#rpTplNew', '#tplForm', '#tf-name', 'templates', 'data-tpl-edit', 'data-tpl-del'],
    ['snippet', '#rpSnipNew', '#snipForm', '#sn-title', 'snippets', 'data-snip-edit', 'data-snip-del'],
    ['group', '#rpGrpNew', '#grpForm', '#gf-name', 'groups', 'data-grp-edit', 'data-grp-del'],
  ]) {
    await page.click(button);
    await page.type(name, 'Lokal audit ' + kind);
    await page.eval(({ form, kind }) => {
      if (kind === 'group') document.querySelector('#grpForm [name=scene]').checked = true;
      document.querySelector(form).requestSubmit();
    }, { form, kind });
    await page.waitFor((s) => !document.querySelector(s), {}, form);
    const id = await page.eval(({ editAttr, kind }) => [...document.querySelectorAll(`[${editAttr}]`)].find((b) => b.closest('li').textContent.includes('Lokal audit ' + kind)).getAttribute(editAttr), { editAttr, kind });
    await expectGets([what]);
    await page.click(`[${editAttr}="${id}"]`);
    await page.type(name, 'Nilai disimpan ' + kind);
    await page.eval((s) => document.querySelector(s).requestSubmit(), form);
    await page.waitFor((s) => !document.querySelector(s), {}, form);
    assert.match(await page.eval(({ editAttr, id }) => document.querySelector(`[${editAttr}="${id}"]`).closest('li').textContent, { editAttr, id }), /Nilai disimpan/);
    await expectGets([what]);
    await page.click(`[${delAttr}="${id}"]`);
    await page.waitFor(({ editAttr, id }) => !document.querySelector(`[${editAttr}="${id}"]`), {}, { editAttr, id });
    await expectGets(kind === 'snippet' ? ['snippets', 'templates'] : [what]);
  }
  // Deleting a used snippet updates the template's count and its next editor choices.
  const dependency = await page.eval(async () => {
    const templates = atlasRequire(await window.rpOriginalApi('reportController.php?what=templates'));
    const t = templates.find((t) => t.snippetIds.length);
    return { tpl: t.id, snip: t.snippetIds[0], count: t.snippetIds.length };
  });
  await page.click(`[data-snip-del="${dependency.snip}"]`);
  await page.waitFor((id) => !document.querySelector(`[data-snip-del="${id}"]`), {}, dependency.snip);
  assert.match(await page.eval((id) => document.querySelector(`[data-tpl-edit="${id}"]`).closest('li').textContent, dependency.tpl), new RegExp(`(?<!\\d)${dependency.count - 1} sections?\\b`));
  await page.click(`[data-tpl-edit="${dependency.tpl}"]`);
  assert.equal(await page.eval((id) => !!document.querySelector(`#tplForm [name=snip][value="${id}"]`), dependency.snip), false);
  await expectGets(['snippets', 'templates']);
  assert.deepEqual(errors(), []);
});

test('REP-local: refresh gagal mempertahankan editor/daftar baik; retry tetap satu ID', async () => {
  await trackRequests();
  await page.click('[data-rtab="kelola"]');
  await page.eval(() => {
    window.rpUntouched = [document.querySelector('#rpTplQ'), document.querySelector('#rpTplRows'), document.querySelector('#rpGrpQ'), document.querySelector('#rpGrpRows')];
    window.rpGoodRows = document.querySelector('#rpTplRows').innerHTML;
    window.rpToasts = [];
    const toast = atlasToast.error; atlasToast.error = (message) => { window.rpToasts.push(message); toast(message); };
    const api = window.atlasApi;
    window.rpFailRefresh = true;
    window.atlasApi = (...args) => args[0] === 'reportController.php?what=snippets' && window.rpFailRefresh
      ? (window.rpGets.push(args[0]), Promise.resolve({ status: 'error', message: 'Refresh lokal sengaja gagal' })) : api(...args);
  });
  await page.click('#rpSnipNew'); await page.type('#sn-title', 'Retry lokal');
  await page.eval(() => { window.rpForm = document.querySelector('#snipForm'); window.rpForm.requestSubmit(); });
  await page.waitFor(() => window.rpToasts.length && document.querySelector('#snipForm')?.dataset.saving === '0');
  assert.equal(await page.eval(() => document.querySelector('#snipForm') === window.rpForm && window.rpUntouched.every((el) => el.isConnected) && document.querySelector('#rpTplRows').innerHTML === window.rpGoodRows && !document.querySelector('[data-retry]')), true);
  assert.equal(await page.eval(() => document.querySelector('#sn-title').value), 'Retry lokal');
  await expectGets(['snippets']);
  await page.eval(() => { window.rpFailRefresh = false; document.querySelector('#snipForm').requestSubmit(); });
  await page.waitFor(() => !document.querySelector('#snipForm'));
  assert.equal(await page.eval(() => [...document.querySelectorAll('#rpSnipRows li')].filter((li) => li.textContent.includes('Retry lokal')).length), 1);
  await expectGets(['snippets']);
  await page.eval(() => {
    window.rpFailRefresh = true; atlasDialog.open = async () => true;
    window.rpKeptRows = document.querySelector('#rpSnipRows');
    window.rpDeletedButton = [...document.querySelectorAll('#rpSnipRows [data-snip-del]')].find((b) => b.closest('li').textContent.includes('Retry lokal'));
    window.rpDeletedButton.click();
  });
  await page.waitFor(() => window.rpToasts.length === 2 && !window.rpDeletedButton.disabled);
  assert.equal(await page.eval(() => window.rpKeptRows === document.querySelector('#rpSnipRows') && window.rpDeletedButton.isConnected && !document.querySelector('[data-retry]')), true);
  await expectGets(['snippets', 'templates']);
  assert.deepEqual(errors(), []);
});

test('REP-local: simpan PDF dan unggah/hapus dokumen hanya memperbarui pustaka/riwayat', async () => {
  await trackRequests();
  const before = await page.eval(() => {
    window.rpCompose = ['#rpTitle', '#rpTo', '#rpGroup', '#rpAttach', '#rpPreview', '#rpSave'].map((s) => [s, document.querySelector(s)]);
    const input = document.querySelector('#rpTitle'); input.value = 'Judul PDF lokal terbaru'; input.dispatchEvent(new Event('input'));
    document.querySelector('#rpSave').click();
    return Number(document.querySelector('[data-rtab=pustaka] .n').textContent);
  });
  await page.waitFor((before) => Number(document.querySelector('[data-rtab=pustaka] .n').textContent) === before + 1 && !document.querySelector('#rpSave').disabled, { timeout: 30000 }, before);
  assert.equal(await page.eval(() => window.rpCompose.every(([s, el]) => document.querySelector(s) === el)), true);
  await expectGets(['docs', 'log']);
  await page.click('[data-rtab=riwayat]');
  assert.match(await page.eval(() => document.querySelector('#logBody').textContent), /Judul PDF lokal terbaru/);
  await page.click('[data-rtab=pustaka]');
  assert.match(await page.eval(() => document.querySelector('#docTable').textContent), /Judul_PDF_lokal_terbaru/);
  await expectGets([]);
  await page.eval(() => {
    window.rpDocControls = ['#docDrop', '#docFolder', '#docFile', '#docQ', '#docTable'].map((s) => [s, document.querySelector(s)]);
    const folder = document.querySelector('#docFolder'); folder.value = 'Folder lokal'; folder.dispatchEvent(new Event('input'));
    const q = document.querySelector('#docQ'); q.value = 'lokal'; q.dispatchEvent(new Event('input')); q.focus(); q.setSelectionRange(1, 3);
    const transfer = new DataTransfer(); transfer.items.add(new File(['Isi audit lokal'], 'audit-lokal.txt', { type: 'text/plain' }));
    document.querySelector('#docDrop').dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: transfer }));
  });
  await page.waitFor(() => document.querySelector('#docTable').textContent.includes('audit-lokal.txt') && document.querySelector('#docDrop').dataset.uploading === '0');
  assert.equal(await page.eval(() => window.rpDocControls.every(([s, el]) => document.querySelector(s) === el) && document.querySelector('#docFolder').value === 'Folder lokal' && document.querySelector('#docQ').value === 'lokal' && document.activeElement.id === 'docQ'), true);
  await expectGets(['docs']);
  await page.eval(() => {
    atlasDialog.open = async () => true;
    const row = [...document.querySelectorAll('#docTable tbody tr')].find((row) => row.textContent.includes('audit-lokal.txt'));
    row.querySelector('[data-doc-del]').click();
  });
  await page.waitFor(() => !document.querySelector('#docTable').textContent.includes('audit-lokal.txt'));
  assert.equal(await page.eval(() => window.rpDocControls.every(([s, el]) => document.querySelector(s) === el) && document.querySelector('#docQ').value === 'lokal'), true);
  await expectGets(['docs']);
  assert.deepEqual(errors(), []);
});

test('REP-local: hasil tertunda tidak menutup editor baru atau mengganti tab/rute', async () => {
  await trackRequests();
  await page.click('[data-rtab=kelola]');
  await page.click('#rpSnipNew'); await page.type('#sn-title', 'Simpan tertunda');
  await page.eval(() => {
    const api = window.atlasApi;
    window.atlasApi = async (...args) => {
      const result = await api(...args);
      if (args[0] === 'reportController.php?what=snippets') await new Promise((resolve) => { window.rpRelease = resolve; });
      return result;
    };
    document.querySelector('#snipForm').requestSubmit();
  });
  await page.waitFor(() => !!window.rpRelease);
  await page.click('[data-rtab=susun]'); await page.click('[data-rtab=kelola]');
  await page.click('#rpGrpNew'); await page.type('#gf-name', 'Jangan hilangkan draf');
  await page.eval(() => { window.rpNewForm = document.querySelector('#grpForm'); window.rpRelease(); });
  await page.waitFor(() => document.querySelector('#rpSnipRows').textContent.includes('Simpan tertunda'));
  assert.equal(await page.eval(() => document.querySelector('#grpForm') === window.rpNewForm && document.querySelector('#gf-name').value === 'Jangan hilangkan draf' && document.querySelector('[data-rtab=kelola]').getAttribute('aria-selected') === 'true'), true);
  await expectGets(['snippets']);
  // Cancel a preview promise immediately when its iframe is removed by a tab change.
  await page.click('[data-rtab=susun]');
  await page.eval(() => { document.querySelector('#rpPrint').click(); document.querySelector('[data-rtab=pustaka]').click(); });
  await page.click('[data-rtab=susun]');
  await page.waitFor(() => !document.querySelector('#rpPrint').disabled);
  await expectGets([]);
  // A completed request from an unmounted sheet must not repaint the new route.
  await page.click('[data-rtab=kelola]'); await page.click('#rpSnipNew'); await page.type('#sn-title', 'Rute sudah ditinggal');
  await page.eval(() => { window.rpRelease = null; window.rpPendingForm = document.querySelector('#snipForm'); window.rpPendingForm.requestSubmit(); });
  await page.waitFor(() => !!window.rpRelease);
  await page.eval(() => { location.hash = '#ringkasan'; });
  await page.waitFor(() => document.querySelector('#appSheet')?.dataset.route === 'ringkasan');
  await page.eval(() => { window.rpNextSheet = document.querySelector('#appSheet'); window.rpRelease(); });
  await page.waitFor(() => window.rpPendingForm.dataset.saving === '0');
  assert.equal(await page.eval(() => window.rpNextSheet === document.querySelector('#appSheet') && !document.querySelector('#rpBody')), true);
  assert.deepEqual(errors(), []);
});

test('REP-local: tab/cache tetap mengikuti akses pengunjung dan kontributor', async () => {
  for (const as of ['visitor', 'contributor']) {
    await page.goto('about:blank'); await fresh(page, server, { as, route: 'laporan' });
    await trackRequests();
    assert.equal(await page.eval(() => !!document.querySelector('[data-rtab=kelola], #rpSave')), false);
    assert.equal(await page.eval(() => !!document.querySelector('#rpSend')), as === 'contributor');
    await page.eval(() => document.querySelector('[data-tpl][aria-pressed=false]').click());
    await page.click('[data-rtab=pustaka]');
    assert.equal(await page.eval(() => !!document.querySelector('#docDrop, [data-doc-del]')), false);
    await page.click('[data-rtab=riwayat]');
    assert.equal(await page.eval(() => [...document.querySelectorAll('#logTable th')].some((th) => th.textContent === 'Tujuan')), false);
    await page.click('[data-rtab=susun]');
    await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1');
    await expectGets([]);
    assert.deepEqual(errors(), []);
  }
});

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
  assert.match(await page.eval(() => document.querySelector('#rpPreview').contentDocument.body.textContent), /\(0 scenes\)/);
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
    const original = window.html2canvas;
    window.html2canvas = () => { throw new Error('PDF laporan tidak boleh memakai tangkapan layar'); };
    let pdf;
    try { pdf = await atlasReportPdf(data, opts); } finally { window.html2canvas = original; }
    const raw = new TextDecoder('latin1').decode(new Uint8Array(await pdf.blob.arrayBuffer()));
    return {
      valid, heads, statOneRow: new Set(statTops).size === 1, rows, preview: texts.length,
      pdfPages: (raw.match(/\/Type \/Page\b/g) || []).length,
      fonts: (raw.match(/\/FontFile2\b/g) || []).length,
      images: (raw.match(/\/Subtype \/Image\b/g) || []).length,
      jpeg: (raw.match(/\/DCTDecode\b/g) || []).length,
      size: pdf.blob.size,
    };
  });
  assert.ok(result.valid); assert.ok(result.heads); assert.ok(result.statOneRow);
  assert.equal(result.rows.length, 100); assert.equal(new Set(result.rows).size, 100);
  assert.ok(result.preview > 1);
  assert.equal(result.pdfPages, result.preview, 'jumlah halaman PDF = halaman pratinjau');
  assert.equal(result.images, 0, 'tidak ada gambar raster');
  assert.equal(result.jpeg, 0, 'tidak ada JPEG');
  assert.ok(result.fonts >= 2, 'font teks tertanam');
  assert.ok(result.size > 10000);
  assert.deepEqual(errors(), []);
});

test('REP-09: pratinjau mengisi panel, margin file 64 px, dan warna lencana mengikuti statistik', async () => {
  await page.waitFor(() => {
    const frame = document.querySelector('#rpPreview'), box = frame?.contentDocument?.querySelector('.doc');
    if (!box) return false;
    const zoom = parseFloat(box.style.zoom) || 0;
    return Math.abs(zoom * 794 - frame.clientWidth) <= 2;
  });
  const shape = await page.eval(() => {
    const frame = document.querySelector('#rpPreview'), doc = frame.contentDocument;
    const box = doc.querySelector('.doc'), page1 = doc.querySelector('.report-page');
    const zoom = parseFloat(box.style.zoom) || 1;
    const content = page1.querySelector('.report-content').getBoundingClientRect().width / zoom;
    const cs = getComputedStyle(page1);
    return { frameW: frame.clientWidth, boxW: box.getBoundingClientRect().width, zoom, content, padL: cs.paddingLeft, padR: cs.paddingRight };
  });
  assert.ok(Math.abs(shape.zoom - shape.frameW / 794) < 0.01, `zoom ${shape.zoom} vs panel ${shape.frameW}`);
  assert.ok(Math.abs(shape.boxW - shape.frameW) <= 2, `dokumen ${shape.boxW} vs panel ${shape.frameW}`);
  assert.ok(Math.abs(shape.content - 666) <= 1, `lebar isi ${shape.content}`);
  assert.equal(shape.padL, '64px'); assert.equal(shape.padR, '64px');

  const tone = await page.eval(async () => {
    const data = {
      templates: [{ id: 'tone', name: 'Warna', snippetIds: ['stats', 'list'] }],
      snippets: [{ id: 'stats', title: 'Statistik', widgetType: 'obs_stats' }, { id: 'list', title: 'Temuan', widgetType: 'obs_list' }],
      groups: [], tags: [], scenes: [{ id: 1, scene_id: 'scene_hsc_1306', title: 'Scene' }],
      observations: [
        { scene_id: 1, scene_code: 'scene_hsc_1306', title: 'Indikasi ampere tidak akurat pada panel utama', status: 'In Progress', type: 'unsafe_condition', pic: 'Mendor Wakif', due_date: '2026-04-30' },
        { scene_id: 1, scene_code: 'scene_hsc_1306', title: 'Seal flush terindikasi buntu', status: 'Open', type: 'housekeeping', pic: 'MA2-STA', due_date: '2026-04-30' },
        { scene_id: 1, scene_code: 'scene_hsc_001', title: 'Baut pengikat longgar', status: 'Closed', type: 'integrity', pic: 'HSC', due_date: '2026-06-19' },
      ],
    };
    const opts = { templateId: 'tone', groupId: '', title: 'Uji warna', by: 'admin', now: '2026-11-14T10:00:00' };
    const frame = document.querySelector('#rpPreview');
    await new Promise((resolve) => { frame.onload = resolve; frame.srcdoc = atlasBuildReportHtml(data, opts); });
    await frame.contentDocument.fonts.ready;
    const doc = frame.contentDocument;
    const page = atlasPaginateReport(doc, opts)[0];
    const cards = Object.fromEntries([...page.querySelectorAll('table:not(:has(thead)) tr td')].map((td) => {
      const box = td.firstElementChild;
      return [box.lastElementChild.textContent.trim(), getComputedStyle(box).borderTopColor];
    }));
    const badges = [...page.querySelectorAll('table:has(thead) tbody td span')]
      .filter((s) => getComputedStyle(s).backgroundColor !== 'rgba(0, 0, 0, 0)')
      .map((s) => [s.textContent, getComputedStyle(s).color]);
    const overflow = [...page.querySelectorAll('table:has(thead) th, table:has(thead) td')].filter((c) => c.scrollWidth > c.clientWidth).length;
    return { cards, badges, overflow };
  });
  // ATLAS_RP_INK Furrow: brand #245877, amber #b53900, ok #1d6835.
  const want = { terbuka: 'rgb(36, 88, 119)', dikerjakan: 'rgb(181, 57, 0)', selesai: 'rgb(29, 104, 53)' };
  assert.equal(tone.cards.open, want.terbuka);
  assert.equal(tone.cards['in progress'], want.dikerjakan);
  assert.equal(tone.cards.closed, want.selesai);
  assert.deepEqual(tone.badges, [['In progress', want.dikerjakan], ['Open', want.terbuka], ['Closed', want.selesai]]);
  assert.equal(tone.overflow, 0, 'tidak ada teks sel yang meluber');
});

test('BUG-21/25: error Reports tidak menjadi daftar kosong dan pengiriman tidak menulis log email kedua', async () => {
  await trackRequests();
  await page.eval(() => {
    window.rpMailControls = ['#rpTitle', '#rpTo', '#rpGroup', '#rpAttach', '#rpPreview', '#rpSend'].map((s) => [s, document.querySelector(s)]);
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
  assert.equal(await page.eval(() => window.rpMailControls.every(([s, el]) => document.querySelector(s) === el) && document.querySelector('#rpTo').value === 'reader@example.test' && !document.querySelector('#rpAttach').checked), true);
  assert.equal(await page.eval(() => { const els = [...document.querySelectorAll('.atlas-toast.success .atlas-toast-msg')]; return els.length ? els[els.length - 1].textContent : null; }), 'Report sent');
  await page.eval(() => {
    const original = window.atlasApi;
    window.atlasApi = (...args) => args[1]?.json?.action === 'send_email'
      ? Promise.resolve({ status: 'error', message: 'Email could not be sent: SMTP uji ditolak.', code: 'E-709' })
      : original(...args);
  });
  await page.waitFor(() => !document.querySelector('#rpSend')?.disabled);
  await page.eval(() => { window.rpGets = []; });
  await page.click('#rpSend');
  await page.waitFor(() => [...document.querySelectorAll('.atlas-toast.error .atlas-toast-msg')].some((el) => /The report could not be sent/.test(el.textContent)), { timeout: 10000 });
  assert.match(await page.eval(() => { const els = [...document.querySelectorAll('.atlas-toast.error .atlas-toast-msg')]; return els.length ? els[els.length - 1].textContent : ''; }), /^The report could not be sent\. Email could not be sent: SMTP uji ditolak\. \(Code E-709\)$/);
  await page.waitFor(() => !document.querySelector('#rpSend')?.disabled);
  await expectGets(['docs', 'log']);
  await page.eval(() => {
    const original = window.atlasApi;
    window.atlasApi = (...args) => args[0] === 'reportController.php?what=templates' ? Promise.resolve({ status: 'error', message: 'Laporan uji gagal dimuat' }) : original(...args);
    AtlasShell.refresh();
  });
  await page.waitFor(() => !!document.querySelector('[data-retry]'));
  assert.match(await page.eval(() => document.querySelector('#appSheet').textContent), /Laporan uji gagal dimuat/);
});

test('CA-15/CA-16: pratinjau ukuran penuh di dialog, urutan pratinjau sebelum Send and save di layar sempit, label Templates and groups', async () => {
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1', { timeout: 20000 });
  const labels = await page.eval(() => ({
    tab: document.querySelector('[data-rtab="kelola"]')?.textContent.trim(),
    edits: [...document.querySelectorAll('#rpBody [data-rtab-go="kelola"]')].map((b) => b.textContent.trim()),
  }));
  assert.equal(labels.tab, 'Templates and groups');
  assert.deepEqual(labels.edits, ['Edit templates', 'Edit groups']);

  await page.click('#rpPreviewFull');
  await page.waitFor(() => document.querySelector('#rpFullFrame')?.dataset.ready === '1', { timeout: 20000 });
  const full = await page.eval(() => {
    const frame = document.querySelector('#rpFullFrame'), doc = frame.contentDocument.querySelector('.doc');
    return {
      modal: document.querySelector('#rpFullPreview')?.getAttribute('aria-modal'),
      focus: document.activeElement?.matches('[data-full-close]'),
      zoom: doc.style.zoom, docWidth: Math.round(doc.getBoundingClientRect().width),
      frameWidth: frame.clientWidth, pages: frame.contentDocument.querySelectorAll('.report-page').length,
      title: document.querySelector('#rpFullTitle').textContent, docTitle: document.querySelector('#rpTitle').value,
    };
  });
  assert.equal(full.modal, 'true');
  assert.equal(full.focus, true, 'fokus pindah ke tombol Close');
  assert.equal(full.zoom, '', 'dokumen ukuran penuh tidak diperkecil');
  assert.equal(full.docWidth, 794);
  assert.ok(full.frameWidth >= 794, `bingkai ${full.frameWidth}px memuat lebar A4`);
  assert.ok(full.pages >= 1);
  assert.equal(full.title, full.docTitle);
  await page.key('Escape', 'Escape', 27);
  assert.equal(await page.eval(() => !document.querySelector('#rpFullPreview') && document.activeElement?.id === 'rpPreviewFull'), true, 'Esc menutup dialog dan fokus kembali ke tombol');

  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.waitFor(() => document.querySelector('.report-layout') && getComputedStyle(document.querySelector('.report-layout')).gridTemplateColumns.split(' ').length === 1);
    const order = await page.eval(() => ['.rp-left', '.paper-wrap', '.rp-side'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top)));
    assert.ok(order[0] < order[1] && order[1] < order[2], `urutan Template, pratinjau, Send and save: ${order.join(', ')}`);
  } finally {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  }
  assert.deepEqual(errors(), []);
});

// Data laporan panjang (100 temuan) seperti BUG-28, untuk menguji pilihan halaman.
const LONG_REPORT = () => ({
  templates: [{ id: 'long', name: 'Tabel panjang', snippetIds: ['stats', 'list'] }],
  snippets: [{ id: 'stats', title: 'Statistik', widgetType: 'obs_stats' }, { id: 'list', title: 'Temuan', widgetType: 'obs_list' }],
  groups: [], tags: [], scenes: [{ id: 1, scene_id: 'S-1', title: 'Scene' }],
  observations: Array.from({ length: 100 }, (_, i) => ({ scene_id: 1, scene_code: 'S-1', title: `Baris ${String(i).padStart(3, '0')} judul panjang untuk membuktikan pemisahan halaman tetap utuh`, status: 'Open', type: 'unsafe_condition', pic: 'Penguji' })),
});
// Halaman laporan di UI dibuat panjang: daftar temuan diperbanyak di browser (database tidak disentuh).
async function longPreview() {
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1', { timeout: 20000 });
  await page.eval(() => {
    const original = window.atlasApi;
    window.atlasApi = async (url, ...rest) => {
      const r = await original(url, ...rest);
      if (url !== 'observationController.php' || r.status !== 'success' || !r.data.length) return r;
      return { ...r, data: Array.from({ length: 150 }, (_, i) => ({ ...r.data[i % r.data.length], id: 800000 + i, title: `REV-6 baris ${i} judul panjang untuk mengisi beberapa halaman laporan` })) };
    };
  });
  await refresh();
  return page.eval(() => document.querySelector('#rpPreview').contentDocument.querySelectorAll('.report-page').length);
}
const setPages = (v) => page.eval((x) => { const el = document.querySelector('#rpPages'); el.value = x; el.dispatchEvent(new Event('input', { bubbles: true })); }, v);

test('REV-6: PDF hanya berisi halaman terpilih', async () => {
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1');
  const r = await page.eval(async (data) => {
    const opts = { templateId: 'long', groupId: '', title: 'Laporan panjang', by: 'admin', now: '2026-11-12T10:00:00' };
    const frame = document.querySelector('#rpPreview');
    await new Promise((resolve) => { frame.onload = resolve; frame.srcdoc = atlasBuildReportHtml(data, opts); });
    await frame.contentDocument.fonts.ready;
    const preview = atlasPaginateReport(frame.contentDocument, opts).length;
    const pdf = await atlasReportPdf(data, opts, '2');
    const raw = new TextDecoder('latin1').decode(new Uint8Array(await pdf.blob.arrayBuffer()));
    let bad = '';
    try { await atlasReportPdf(data, opts, '99'); } catch (e) { bad = e.message; }
    return { preview, pdfPages: (raw.match(/\/Type \/Page\b/g) || []).length, filename: pdf.filename, pages: pdf.pages, total: pdf.total, bad };
  }, LONG_REPORT());
  assert.ok(r.preview > 2, `pratinjau ${r.preview} halaman`);
  assert.equal(r.pdfPages, 1);
  assert.ok(r.filename.endsWith('_p2.pdf'), r.filename);
  assert.deepEqual(r.pages, [2]);
  assert.equal(r.total, r.preview);
  assert.equal(r.bad, `The report has only ${r.preview} pages.`);
  assert.deepEqual(errors(), []);
});

test('REV-6: halaman di luar laporan ditolak', async () => {
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1', { timeout: 20000 });
  const n = await page.eval(() => document.querySelector('#rpPreview').contentDocument.querySelectorAll('.report-page').length);
  assert.equal(await page.eval(() => document.querySelector('#rpPagesHint').textContent), `Leave empty for all pages (${n} in this report), or enter pages like 1-2, 4.`);
  await page.eval(() => { window.rpDownloads = []; window.atlasDownload = (...a) => { window.rpDownloads.push(a[0]); }; });
  await setPages('99');
  await page.click('#rpPdf');
  await page.waitFor(() => !document.querySelector('#rpPagesErr').hidden, { timeout: 10000 });
  assert.equal(await page.eval(() => document.querySelector('#rpPagesErr').textContent), `The report has only ${n} ${n === 1 ? 'page' : 'pages'}.`);
  assert.equal(await page.eval(() => document.activeElement === document.querySelector('#rpPages')), true);
  assert.deepEqual(await page.eval(() => window.rpDownloads), []);
  assert.deepEqual(errors(), []);
});

test('REV-6: Print dan Send mengikuti halaman', async () => {
  const n = await longPreview();
  assert.ok(n >= 2, `pratinjau ${n} halaman`);
  await setPages('2');
  // Print: hanya halaman 2 yang terlihat saat dialog cetak, lalu semua kembali setelah afterprint.
  await page.eval(() => {
    const frame = document.querySelector('#rpPreview');
    frame.addEventListener('load', () => {
      frame.contentWindow.print = () => {
        const shown = [...frame.contentDocument.querySelectorAll('.report-page:not([hidden])')];
        window.rpPrinted = { n: shown.length, foot: shown.map((x) => x.querySelector('.report-foot').textContent) };
      };
    });
    document.querySelector('#rpPrint').click();
  });
  await page.waitFor(() => !!window.rpPrinted, { timeout: 20000 });
  const printed = await page.eval(() => window.rpPrinted);
  assert.equal(printed.n, 1);
  assert.match(printed.foot[0], /^Page 2 of /);
  await page.eval(() => document.querySelector('#rpPreview').contentWindow.dispatchEvent(new Event('afterprint')));
  assert.equal(await page.eval(() => document.querySelector('#rpPreview').contentDocument.querySelectorAll('.report-page:not([hidden])').length), n);

  // Send: PDF selalu dilampirkan dan email hanya berisi catatan halaman, bukan isi laporan.
  await page.waitFor(() => !document.querySelector('#rpSend')?.disabled, { timeout: 20000 });
  assert.deepEqual(await page.eval(() => { const a = document.querySelector('#rpAttach'); return { disabled: a.disabled, checked: a.checked }; }), { disabled: true, checked: true });
  await page.eval(() => {
    const original = window.atlasApi;
    window.rpMail = {};
    window.atlasApi = (url, o = {}, ...rest) => {
      if (o.form?.action === 'save_report_pdf') {
        window.rpMail.pdf = o.form.display_name;
        return Promise.resolve({ status: 'success', data: { name: 'x.pdf', folder: o.form.folder, display_name: o.form.display_name, download_url: '' } });
      }
      if (o.json?.action === 'send_email') { window.rpMail.html = o.json.html; return Promise.resolve({ status: 'success', message: 'SMTP dimock', data: { sent: 1 } }); }
      return original(url, o, ...rest);
    };
  });
  await page.type('#rpTo', 'reader@example.test');
  await page.click('#rpSend');
  await page.waitFor(() => !!window.rpMail.html, { timeout: 30000 });
  const mail = await page.eval(() => window.rpMail);
  assert.ok(mail.pdf.endsWith('_p2.pdf'), mail.pdf);
  assert.match(mail.html, new RegExp(`Page 2 of ${n} attached`));
  assert.ok(!mail.html.includes('REV-6 baris'), 'isi laporan tidak ikut di badan email');
  assert.deepEqual(errors(), []);
});
test('REV-6: Pages berisi semua halaman mengikuti Attach PDF, dan kosong lagi saat template diganti', async () => {
  await page.waitFor(() => document.querySelector('#rpPreview')?.dataset.ready === '1', { timeout: 20000 });
  const n = await page.eval(() => document.querySelector('#rpPreview').contentDocument.querySelectorAll('.report-page').length);
  // Semua halaman ditulis eksplisit: Attach PDF tetap bisa dimatikan, dan bila dimatikan tidak ada PDF.
  await setPages(n === 1 ? '1' : `1-${n}`);
  assert.equal(await page.eval(() => document.querySelector('#rpAttach').disabled), false);
  await page.eval(() => {
    const a = document.querySelector('#rpAttach'); a.checked = false; a.dispatchEvent(new Event('change', { bubbles: true }));
    const original = window.atlasApi;
    window.rpMail = { pdf: null };
    window.atlasApi = (url, o = {}, ...rest) => {
      if (o.form?.action === 'save_report_pdf') {
        window.rpMail.pdf = o.form.display_name;
        return Promise.resolve({ status: 'success', data: { name: 'x.pdf', folder: o.form.folder, display_name: o.form.display_name, download_url: '' } });
      }
      if (o.json?.action === 'send_email') { window.rpMail.html = o.json.html; return Promise.resolve({ status: 'success', message: 'SMTP dimock', data: { sent: 1 } }); }
      return original(url, o, ...rest);
    };
  });
  await page.waitFor(() => !document.querySelector('#rpSend')?.disabled, { timeout: 20000 });
  await page.type('#rpTo', 'reader@example.test');
  await page.click('#rpSend');
  await page.waitFor(() => !!window.rpMail.html, { timeout: 30000 });
  assert.equal(await page.eval(() => window.rpMail.pdf), null);

  // Nomor halaman milik template lama tidak terbawa ke template lain.
  await page.waitFor(() => !document.querySelector('#rpPages')?.disabled, { timeout: 20000 });
  await setPages('2');
  const other = await page.eval(() => [...document.querySelectorAll('[data-tpl]')].find((b) => b.getAttribute('aria-pressed') !== 'true')?.dataset.tpl);
  assert.ok(other, 'data demo punya dua template');
  await page.click(`[data-tpl="${other}"]`);
  await page.waitFor((t) => document.querySelector(`[data-tpl="${t}"]`)?.getAttribute('aria-pressed') === 'true', { timeout: 10000 }, other);
  assert.equal(await page.eval(() => document.querySelector('#rpPages').value), '');
  assert.deepEqual(errors(), []);
});
