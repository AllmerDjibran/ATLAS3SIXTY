import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh } from './lib/app.mjs';

let server, page;
before(async () => { ({ server, page } = await setup()); });
beforeEach(async () => { await page.goto('about:blank'); await fresh(page, server, { as: 'admin', route: 'prosedur' }); });
after(async () => { await page?.close(); await server?.stop(); });

const errors = () => page.consoleErrors().filter((e) => !/favicon\.ico/.test(e));
const runPanel = () => page.eval(() => document.querySelector('#runResult')?.textContent || '');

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
  await page.waitFor(() => /tidak sesuai prosedur/i.test(document.querySelector('#runFeedback')?.textContent || ''));
  await page.click('#runTasks button[data-task="0"]');
  await page.waitFor(() => document.querySelectorAll('.run-steps li.done').length === 1 && !document.querySelector('#runWait'));
  await page.eval(() => AtlasViewer.emit('step-click', { id: 2 }));
  await page.waitFor(() => /Langkah 3/.test(document.querySelector('.run-task h3')?.textContent || ''));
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
  assert.match(await runPanel(), /belum tersimpan/i);
  assert.equal(await page.eval(() => !!document.querySelector('#runRetry')), true);
  await page.click('#runRetry');
  await page.waitFor(() => /Hasil tersimpan/.test(document.querySelector('#runResult')?.textContent || ''), { timeout: 15000 });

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
  await page.waitFor(() => /versi lama/.test(document.querySelector('#psRuns')?.textContent || ''), { timeout: 15000 });
  const history = await page.eval(() => document.querySelector('#psRuns').textContent);
  assert.match(history, /Wajib satu/);
  assert.doesNotMatch(history, /Wajib satu baru/);
  assert.match(await page.eval(() => document.querySelector('#psSteps').textContent), /Wajib satu baru/);

  assert.deepEqual(errors(), []);
});

test('BUG-07: penjaga navigasi aktif selama simulasi dan pembatalan tidak menyimpan hasil', async () => {
  const sceneId = await page.eval(async () => (await atlasApi('getScenes.php')).data[0].id);
  await createScenario(sceneId);
  await page.click('#psStart');
  await page.waitFor(() => !!document.querySelector('#runPanel') && window.AtlasViewer?.loaded, { timeout: 20000 });

  await page.eval(() => AtlasShell.go('ringkasan'));
  await page.waitFor(() => /Tinggalkan halaman ini\?/.test(document.querySelector('.atlas-dialog-backdrop:not([hidden])')?.textContent || ''), { timeout: 5000 });
  await page.click('.atlas-dialog-backdrop:not([hidden]) [data-dialog-cancel]');
  await page.waitFor(() => document.querySelector('#appSheet')?.dataset.route === 'viewer' && !!document.querySelector('#runPanel'), { timeout: 15000 });

  await page.click('#runCancel');
  await page.waitFor(() => /Batalkan simulasi\?/.test(document.querySelector('.atlas-dialog-backdrop:not([hidden])')?.textContent || ''), { timeout: 5000 });
  await page.click('.atlas-dialog-backdrop:not([hidden]) [data-dialog-ok]');
  await page.waitFor(() => document.querySelector('#appSheet')?.dataset.route === 'prosedur', { timeout: 15000 });
  const runs = await page.eval(async () => (await atlasApi('proceduresController.php?what=runs')).data);
  assert.equal(runs.filter((r) => r.scenarioId === 'sc-e2e').length, 0, 'simulasi yang dibatalkan tidak boleh tercatat');
  assert.deepEqual(errors(), []);
});
