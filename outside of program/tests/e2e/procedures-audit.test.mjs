import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh } from './lib/app.mjs';

let server, page;
before(async () => { ({ server, page } = await setup()); });
beforeEach(async () => { await page.goto('about:blank'); await fresh(page, server, { as: 'admin', route: 'prosedur' }); });
after(async () => { await page?.close(); await server?.stop(); });

const errors = () => page.consoleErrors().filter((e) => !/favicon\.ico/.test(e));
const runPanel = () => page.eval(() => document.querySelector('#runResult')?.textContent || '');

async function watchProcedures() {
  await page.waitFor(() => !!document.querySelector('#psTable [data-sel]'));
  await page.eval(() => {
    const api = window.atlasApi, refresh = AtlasShell.refresh;
    window.__psCalls = []; window.__psRefreshes = 0;
    window.atlasApi = (path, opts) => {
      window.__psCalls.push({ path, method: opts?.method || 'GET', action: opts?.json?.action });
      return api(path, opts);
    };
    AtlasShell.refresh = (...args) => { window.__psRefreshes++; return refresh(...args); };
    window.__psNodes = Object.fromEntries(['#appSheet', '#psQ', '#psTable', '#psSummary', '.detail-col'].map((s) => [s, document.querySelector(s)]));
  });
}
async function assertLocal(gets = [], actions = []) {
  assert.deepEqual(await page.eval(() => window.__psCalls.filter((r) => r.method === 'GET').map((r) => r.path)), gets);
  assert.deepEqual(await page.eval(() => window.__psCalls.filter((r) => r.method === 'POST').map((r) => r.action)), actions);
  assert.equal(await page.eval(() => window.__psRefreshes), 0);
  assert.equal(await page.eval(() => Object.entries(window.__psNodes).every(([s, node]) => node === document.querySelector(s))), true, 'sheet dan panel yang tidak terpengaruh tetap sama');
}
async function confirmDelete() {
  await page.waitFor(() => !!document.querySelector('.atlas-dialog-backdrop:not([hidden]) [data-dialog-ok]'));
  await page.click('.atlas-dialog-backdrop:not([hidden]) [data-dialog-ok]');
}

async function createScenario(sceneId) {
  const scenario = {
    id: 'sc-e2e',
    title: 'Skenario E2E',
    description: '',
    grading: { passingScore: 80 },
    timing: null,
    enrolledIds: [],
    enrollmentScope: 'all',
    steps: [
      { id: 'o1', title: '', instructions: 'Langkah opsional', required: false, execution: 'sequential', waitDelay: null, hotspot: { pitch: 0, yaw: 0 }, sceneId: String(sceneId), tasks: [{ label: 'A opsional', correct: true }, { label: 'B opsional', correct: false }] },
      { id: 'o2', title: '', instructions: 'Wajib satu', required: true, execution: 'sequential', waitDelay: null, hotspot: { pitch: 0, yaw: 10 }, sceneId: String(sceneId), tasks: [{ label: 'A satu', correct: true }, { label: 'B satu', correct: false }] },
      { id: 'o3', title: '', instructions: 'Wajib dua', required: true, execution: 'sequential', waitDelay: null, hotspot: { pitch: 0, yaw: 20 }, sceneId: String(sceneId), tasks: [{ label: 'A dua', correct: true }, { label: 'B dua', correct: false }] },
    ],
  };
  const created = await page.eval(async (sc) => atlasApi('proceduresController.php', { method: 'POST', json: { action: 'save_scenario', scenario: sc } }), scenario);
  assert.equal(created.status, 'success', created.message);
  await page.eval(() => { AtlasShell.dataChanged(); AtlasShell.refresh(); });
  await page.waitFor(() => !!document.querySelector('#psTable tr[data-sel="sc-e2e"]'), { timeout: 15000 });
  // Pilih skenario uji (seed sudah berisi skenario lain), lalu buka detailnya.
  await page.click('#psTable tr[data-sel="sc-e2e"]');
  await page.waitFor(() => /Skenario E2E/.test(document.querySelector('.detail-col')?.textContent || ''), { timeout: 15000 });
  return scenario;
}

test('BUG-05/06/07/08: simulasi memakai run server, langkah opsional tidak menghalangi urutan, simpan gagal bisa diulang, riwayat memakai snapshot', async () => {
  const sceneId = await page.eval(async () => (await atlasApi('getScenes.php')).data[0].id);
  const scenario = await createScenario(sceneId);

  await page.click('#psStart');
  await page.waitFor(() => !!document.querySelector('#runPanel') && window.AtlasViewer?.loaded, { timeout: 20000 });
  await page.waitFor(() => document.querySelectorAll('#panoView .hs[data-kind="step"]').length === 3, { timeout: 15000 });
  assert.equal(await page.eval(() => !!document.querySelector('#runPanel')), true);
  // Lewati langkah opsional (indeks 0), kerjakan dua langkah wajib berurutan.
  await page.eval(() => AtlasViewer.emit('step-click', { id: 1 }));
  await page.waitFor(() => !!document.querySelector('#runTasks button[data-task]'));
  await page.click('#runTasks button[data-task="1"]');
  await page.waitFor(() => /does not follow the procedure/i.test(document.querySelector('#runFeedback')?.textContent || ''));
  await page.click('#runTasks button[data-task="0"]');
  await page.waitFor(() => document.querySelectorAll('.run-steps li.done').length === 1 && !document.querySelector('#runWait'));
  await page.eval(() => AtlasViewer.emit('step-click', { id: 2 }));
  await page.waitFor(() => /Step 3/.test(document.querySelector('.run-task h3')?.textContent || ''));
  await page.click('#runTasks button[data-task="0"]');
  await page.waitFor(() => document.querySelectorAll('.run-steps li.done').length === 2 && !document.querySelector('#runWait'));

  // Simpan pertama gagal (jaringan), hasil harus dipertahankan dan bisa dicoba lagi.
  await page.eval(() => {
    const original = window.atlasApi;
    window.__failSave = true;
    window.atlasApi = async (path, opts) => {
      if (window.__failSave && path === 'proceduresController.php' && opts && opts.json && opts.json.action === 'save_run') {
        window.__failSave = false;
        return { status: 'error', message: 'Koneksi terputus (uji).' };
      }
      return original(path, opts);
    };
  });
  await page.click('#runFinish');
  await page.waitFor(() => !!document.querySelector('#runRetry'), { timeout: 15000 });
  assert.match(await runPanel(), /not saved yet/i);
  assert.equal(await page.eval(() => !!document.querySelector('#runRetry')), true);
  await page.click('#runRetry');
  await page.waitFor(() => /Result saved/.test(document.querySelector('#runResult')?.textContent || ''), { timeout: 15000 });

  const runs = await page.eval(async () => (await atlasApi('proceduresController.php?what=runs')).data);
  const mine = runs.filter((r) => r.scenarioId === 'sc-e2e');
  assert.equal(mine.length, 1);
  assert.equal(mine[0].score, 100, 'melewati langkah opsional tidak boleh menurunkan skor');
  assert.equal(mine[0].outOfOrder, 0, 'langkah opsional tidak dihitung sebagai penghalang urutan');
  assert.equal(mine[0].passed, true);
  assert.equal(mine[0].scenarioSnapshot.steps[1].instructions, 'Wajib satu');

  await page.click('#runBack');
  await page.waitFor(() => document.querySelector('#appSheet')?.dataset.route === 'prosedur', { timeout: 15000 });
  await page.waitFor(() => /100%/.test(document.querySelector('#psRuns')?.textContent || ''), { timeout: 15000 });
  assert.match(await page.eval(() => document.querySelector('#psRuns').textContent), /Wajib satu/);

  // BUG-08: mengubah skenario tidak mengubah makna run lama.
  scenario.steps[1].instructions = 'Wajib satu baru';
  const updated = await page.eval(async (sc) => atlasApi('proceduresController.php', { method: 'POST', json: { action: 'save_scenario', scenario: sc } }), scenario);
  assert.equal(updated.status, 'success', updated.message);
  await page.eval(() => { AtlasShell.dataChanged(); AtlasShell.refresh(); });
  await page.waitFor(() => /old version/.test(document.querySelector('#psRuns')?.textContent || ''), { timeout: 15000 });
  const history = await page.eval(() => document.querySelector('#psRuns').textContent);
  assert.match(history, /Wajib satu/);
  assert.doesNotMatch(history, /Wajib satu baru/);
  assert.match(await page.eval(() => document.querySelector('#psSteps').textContent), /Wajib satu baru/);

  // Menghapus definisi menyisakan snapshot; menghapus run terakhir menghilangkan arsipnya.
  await watchProcedures();
  await page.click('#psDelete');
  await confirmDelete();
  await page.waitFor(() => /Wajib satu/.test(document.querySelector('#psSteps')?.textContent || '') && !/Wajib satu baru/.test(document.querySelector('#psSteps')?.textContent || ''));
  assert.equal(await page.eval(() => !!document.querySelector('#psTable [data-sel="sc-e2e"]') && !!document.querySelector('#psRuns')), true);
  await assertLocal(['proceduresController.php?what=scenarios'], ['delete_scenario']);
  await page.click(`[data-del-run="${mine[0].id}"]`);
  await confirmDelete();
  await page.waitFor(() => !document.querySelector('#psTable [data-sel="sc-e2e"]'));
  await assertLocal(['proceduresController.php?what=scenarios', 'proceduresController.php?what=runs'], ['delete_scenario', 'delete_run']);
  assert.deepEqual(errors(), []);
});

test('BUG-07: penjaga navigasi aktif selama simulasi dan pembatalan tidak menyimpan hasil', async () => {
  const sceneId = await page.eval(async () => (await atlasApi('getScenes.php')).data[0].id);
  await createScenario(sceneId);
  await page.click('#psStart');
  await page.waitFor(() => !!document.querySelector('#runPanel') && window.AtlasViewer?.loaded, { timeout: 20000 });

  await page.eval(() => AtlasShell.go('ringkasan'));
  await page.waitFor(() => /Leave this page\?/.test(document.querySelector('.atlas-dialog-backdrop:not([hidden])')?.textContent || ''), { timeout: 5000 });
  await page.click('.atlas-dialog-backdrop:not([hidden]) [data-dialog-cancel]');
  await page.waitFor(() => document.querySelector('#appSheet')?.dataset.route === 'viewer' && !!document.querySelector('#runPanel'), { timeout: 15000 });

  await page.click('#runCancel');
  await page.waitFor(() => /Cancel simulation\?/.test(document.querySelector('.atlas-dialog-backdrop:not([hidden])')?.textContent || ''), { timeout: 5000 });
  await page.click('.atlas-dialog-backdrop:not([hidden]) [data-dialog-ok]');
  await page.waitFor(() => document.querySelector('#appSheet')?.dataset.route === 'prosedur', { timeout: 15000 });
  const runs = await page.eval(async () => (await atlasApi('proceduresController.php?what=runs')).data);
  assert.equal(runs.filter((r) => r.scenarioId === 'sc-e2e').length, 0, 'simulasi yang dibatalkan tidak boleh tercatat');
  assert.deepEqual(errors(), []);
});

test('prosedur lokal: pilihan, pencarian/caret, dan peserta tidak mengganti sheet atau mengambil data lagi', async () => {
  await watchProcedures();
  await page.click('#psTable [data-sel="SIM-02"]');
  await page.waitFor(() => document.querySelector('#psStart')?.dataset.id === 'SIM-02');
  await page.eval(() => document.querySelector('#psTable [data-sel="SIM-01"]').focus());
  await page.key('Enter', 'Enter', 13);
  await page.waitFor(() => document.querySelector('#psStart')?.dataset.id === 'SIM-01');
  await page.eval(() => document.querySelector('#psTable [data-sel="SIM-02"]').focus());
  await page.key(' ', 'Space', 32);
  await page.waitFor(() => document.querySelector('#psStart')?.dataset.id === 'SIM-02');
  await page.click('#psTable [data-sel="SIM-01"]');
  assert.equal(await page.eval(() => document.querySelectorAll('#psTable [aria-current="true"]').length), 1);

  await page.eval(() => {
    window.__psHorizon = document.querySelector('#psHorizons');
    window.__psHeading = document.querySelector('.detail-col h2');
    window.__psRow = document.querySelector('#psTable [data-sel="SIM-01"]');
    const q = document.querySelector('#psQ');
    q.focus(); q.value = '  pompa  '; q.setSelectionRange(3, 5);
    q.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.deepEqual(await page.eval(() => {
    const q = document.querySelector('#psQ');
    return { focus: document.activeElement === q, start: q.selectionStart, end: q.selectionEnd, shown: [...document.querySelectorAll('#psTable [data-sel]:not([hidden])')].map((r) => r.dataset.sel) };
  }), { focus: true, start: 3, end: 5, shown: ['SIM-01'] });
  await page.type('#psQ', '<tidak cocok>');
  assert.equal(await page.eval(() => !document.querySelector('#psEmpty').hidden && document.querySelector('#psTable').hidden), true);
  await page.type('#psQ', '');
  assert.equal(await page.eval(() => window.__psRow === document.querySelector('#psTable [data-sel="SIM-01"]')), true);

  const total = await page.eval(() => document.querySelectorAll('#psRuns tbody tr').length);
  await page.eval(() => {
    const select = window.__psParticipant = document.querySelector('#psEvalUser');
    select.focus(); select.value = 'opr.cdu03'; select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const filtered = await page.eval(() => [...document.querySelectorAll('#psRuns tbody tr')].map((r) => r.cells[0].textContent));
  assert.ok(filtered.length > 0 && filtered.length < total);
  assert.ok(filtered.every((u) => u === 'opr.cdu03'));
  assert.equal(await page.eval(() => document.activeElement === window.__psParticipant.nextElementSibling.querySelector('.combo-input')), true);
  await page.eval(() => {
    const select = document.querySelector('#psEvalUser'); select.value = ''; select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  assert.equal(await page.eval(() => document.querySelectorAll('#psRuns tbody tr').length), total);
  assert.equal(await page.eval(() => window.__psParticipant === document.querySelector('#psEvalUser') && window.__psHorizon === document.querySelector('#psHorizons') && window.__psHeading === document.querySelector('.detail-col h2')), true);
  await assertLocal();
  assert.deepEqual(errors(), []);
});

test('prosedur lokal: editor memakai scene/cache pengguna, batal mempertahankan daftar/scroll, simpan dan hapus hanya memuat skenario', async () => {
  const sceneId = await page.eval(async () => (await atlasApi('getScenes.php')).data[0].id);
  await createScenario(sceneId);
  await watchProcedures();
  await page.type('#psQ', 'E2E');
  await page.eval(() => {
    const sheet = document.querySelector('#appSheet'); sheet.style.maxHeight = '320px'; sheet.scrollTop = 90;
    window.__psListTop = sheet.scrollTop;
    window.__psListRows = document.querySelector('#psTable tbody');
    document.querySelector('#psEdit').click();
  });
  await page.waitFor(() => !!document.querySelector('#psForm'));
  assert.ok(await page.eval(() => window.__psListTop > 0));
  await page.type('#ps-title', 'Judul belum disimpan');
  await page.eval(() => { window.__psForm = document.querySelector('#psForm'); });
  await page.click('[data-step="0"] [data-add-task]');
  await page.waitFor(() => document.querySelectorAll('[data-step="0"] [data-task]').length === 3);
  assert.equal(await page.eval(() => window.__psForm === document.querySelector('#psForm') && document.querySelector('#ps-title').value === 'Judul belum disimpan'), true);
  await page.eval(() => document.querySelector('#psCancel').click());
  assert.equal(await page.eval(() => document.querySelector('#appSheet').scrollTop === window.__psListTop && document.querySelector('#psTable tbody') === window.__psListRows), true);
  assert.equal(await page.eval(() => document.querySelector('#psQ').value), 'E2E');

  await page.eval(() => document.querySelector('#psNew').click());
  await page.waitFor(() => !!document.querySelector('#psForm'));
  await page.type('#ps-title', 'Draft baru');
  await page.click('#psAddStep');
  assert.equal(await page.eval(() => document.querySelectorAll('#psStepsEd [data-step]').length), 1);
  await page.eval(() => document.querySelector('#psCancel').click());
  await assertLocal(['proceduresController.php?what=users']);

  await page.eval(() => document.querySelector('#psEdit').click());
  await page.waitFor(() => !!document.querySelector('#psForm'));
  assert.equal(await page.eval(() => document.querySelector('#ps-title').value), 'Skenario E2E');
  await page.type('#ps-title', 'Skenario E2E tersimpan');
  await page.eval(() => { const form = document.querySelector('#psForm'); form.requestSubmit(); form.requestSubmit(); });
  await page.waitFor(() => !document.querySelector('#psForm') && document.querySelector('.detail-col h2')?.textContent === 'Skenario E2E tersimpan', { timeout: 15000 });
  assert.equal(await page.eval(() => document.querySelector('#psQ').value), 'E2E');
  await assertLocal(['proceduresController.php?what=users', 'proceduresController.php?what=scenarios'], ['save_scenario']);

  await page.click('#psDelete');
  await page.click('.atlas-dialog-backdrop:not([hidden]) [data-dialog-cancel]');
  await assertLocal(['proceduresController.php?what=users', 'proceduresController.php?what=scenarios'], ['save_scenario']);
  await page.click('#psDelete');
  await confirmDelete();
  await page.waitFor(() => !document.querySelector('#psTable [data-sel="sc-e2e"]'), { timeout: 15000 });
  assert.equal(await page.eval(() => document.querySelector('#psQ').value === 'E2E' && !document.querySelector('#psEmpty').hidden), true);
  await assertLocal(['proceduresController.php?what=users', 'proceduresController.php?what=scenarios', 'proceduresController.php?what=scenarios'], ['save_scenario', 'delete_scenario']);
  assert.deepEqual(errors(), []);
});

test('editor prosedur: draft dan titik Viewer bertahan, kembali ke daftar memulihkan filter/scroll', async () => {
  await page.click('#psTable [data-sel="SIM-01"]');
  await page.type('#psQ', 'pompa');
  await page.eval(() => {
    const sheet = document.querySelector('#appSheet'); sheet.scrollTop = 80;
    window.__psPickTop = sheet.scrollTop;
    document.querySelector('#psEdit').click();
  });
  await page.waitFor(() => !!document.querySelector('#psForm'));
  await page.type('#ps-title', 'Draft melewati Viewer');
  await page.type('#ps-ins-0', 'Instruksi belum disimpan');
  await page.click('[data-step="0"] [data-place]');
  await page.waitFor(() => window.AtlasViewer?.loaded && document.querySelector('#pano')?.classList.contains('placing'), { timeout: 20000 });
  await page.key('Enter', 'Enter', 13);
  await page.waitFor(() => document.querySelector('#appSheet')?.dataset.route === 'prosedur' && !!document.querySelector('#psForm'), { timeout: 20000 });
  assert.equal(await page.eval(() => document.querySelector('#ps-title').value), 'Draft melewati Viewer');
  assert.equal(await page.eval(() => document.querySelector('#ps-ins-0').value), 'Instruksi belum disimpan');
  assert.match(await page.eval(() => document.querySelector('[data-step="0"] [data-pos]').textContent), /Pitch .*yaw/);
  await page.eval(() => { window.__psReturnedSheet = document.querySelector('#appSheet'); document.querySelector('#psCancel').click(); });
  assert.equal(await page.eval(() => document.querySelector('#appSheet') === window.__psReturnedSheet && document.querySelector('#appSheet').scrollTop === window.__psPickTop), true);
  assert.equal(await page.eval(() => document.querySelector('#psQ').value), 'pompa');
  assert.notEqual(await page.eval(() => document.querySelector('.detail-col h2').textContent), 'Draft melewati Viewer');
  assert.deepEqual(errors(), []);
});

test('prosedur lokal: hapus run mempertahankan konten saat refresh gagal dan retry hanya mengambil run', async () => {
  await page.click('#psTable [data-sel="SIM-01"]');
  await watchProcedures();
  const total = await page.eval(() => document.querySelectorAll('#psRuns tbody tr').length);
  await page.eval(() => {
    window.__psHorizon = document.querySelector('#psHorizons');
    window.__psRuns = document.querySelector('#psRuns');
    const api = window.atlasApi;
    let fail = true;
    window.atlasApi = async (path, opts) => {
      if (fail && path === 'proceduresController.php?what=runs') {
        fail = false;
        window.__psCalls.push({ path, method: 'GET' });
        return { status: 'error', message: 'Refresh run gagal (uji).' };
      }
      return api(path, opts);
    };
  });
  await page.click('[data-del-run="run_01"]');
  await confirmDelete();
  await page.waitFor(() => !document.querySelector('#psRefreshError')?.hidden);
  assert.match(await page.eval(() => document.querySelector('#psRefreshError').textContent), /Refresh run gagal/);
  assert.equal(await page.eval(() => window.__psRuns === document.querySelector('#psRuns') && !!document.querySelector('[data-del-run="run_01"]')), true);
  await assertLocal(['proceduresController.php?what=runs'], ['delete_run']);
  await page.click('[data-ps-retry]');
  await page.waitFor(() => document.querySelector('#psRefreshError')?.hidden && !document.querySelector('[data-del-run="run_01"]'));
  assert.equal(await page.eval(() => document.querySelectorAll('#psRuns tbody tr').length), total - 1);
  assert.equal(await page.eval(() => window.__psHorizon === document.querySelector('#psHorizons')), true);
  await assertLocal(['proceduresController.php?what=runs', 'proceduresController.php?what=runs'], ['delete_run']);
  assert.deepEqual(errors(), []);
});

test('prosedur lokal: refresh run yang terlambat mengikuti pilihan terkini, editor lama tidak melukis mount baru', async () => {
  await page.click('#psTable [data-sel="SIM-01"]');
  await watchProcedures();
  await page.eval(() => {
    const api = window.atlasApi;
    let hold = true;
    window.atlasApi = async (path, opts) => {
      const response = await api(path, opts);
      if (hold && path === 'proceduresController.php?what=runs') {
        hold = false;
        await new Promise((resolve) => { window.__psReleaseRuns = resolve; });
      }
      return response;
    };
  });
  await page.click('[data-del-run="run_01"]');
  await confirmDelete();
  await page.waitFor(() => !!window.__psReleaseRuns);
  await page.click('#psTable [data-sel="SIM-02"]');
  await page.eval(() => { window.__psHorizon = document.querySelector('#psHorizons'); window.__psReleaseRuns(); });
  await page.waitFor(() => /\/ 5/.test(document.querySelector('#psTable [data-sel="SIM-01"] .num')?.textContent || ''));
  assert.equal(await page.eval(() => document.querySelector('#psStart').dataset.id === 'SIM-02' && window.__psHorizon === document.querySelector('#psHorizons')), true);
  await assertLocal(['proceduresController.php?what=runs'], ['delete_run']);

  await page.eval(() => {
    const api = window.atlasApi;
    window.atlasApi = async (path, opts) => {
      const response = await api(path, opts);
      if (path === 'proceduresController.php?what=users') await new Promise((resolve) => { window.__psReleaseUsers = resolve; });
      return response;
    };
    document.querySelector('#psNew').click(); document.querySelector('#psNew').click();
  });
  await page.waitFor(() => !!window.__psReleaseUsers);
  assert.equal(await page.eval(() => window.__psCalls.filter((r) => r.path.endsWith('what=users')).length), 1);
  // Remount eksplisit dari uji, bukan interaksi halaman: respons editor lama harus diabaikan.
  await page.eval(() => AtlasShell.refresh());
  await page.eval(async () => { window.__psReleaseUsers(); await new Promise(requestAnimationFrame); });
  assert.equal(await page.eval(() => !!document.querySelector('#psTable') && !document.querySelector('#psForm')), true);
  assert.deepEqual(errors(), []);
});
