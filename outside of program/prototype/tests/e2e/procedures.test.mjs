import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh, toastText } from '../lib/app.mjs';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let ctx, page;
before(async () => { ctx = await setup(); page = ctx.page; });
after(async () => { await page?.close(); await ctx?.server.stop(); });
beforeEach(() => page.clearErrors());
const noErrors = () => assert.deepEqual(page.consoleErrors(), []);
const sheetReady = (r) => page.waitFor((r) => document.getElementById('sheet')?.dataset.route === r, { timeout: 20000 }, r);
const runCount = () => page.eval(() => AtlasStore.table('procedure_runs').all().length);

async function startRun(id) {
  await page.click(`#psTable tr[data-sel="${id}"]`);
  await page.waitFor((id) => document.querySelector('#psStart')?.dataset.id === id, {}, id);
  await page.click('#psStart');
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && document.querySelector('#runPanel'), { timeout: 20000 });
}
// Menyelesaikan langkah i: klik hotspot langkah lalu pilih tindakan (benar atau salah).
async function doStep(i, correct = true) {
  await page.eval((i) => { const s = AtlasProcedureRun.current().scenario.steps[i]; AtlasViewer.lookAt(Number(s.hotspot.yaw), Number(s.hotspot.pitch)); }, i);
  await page.waitFor((i) => document.querySelector(`.hs-step[data-id="${i}"] .hot`), {}, i);
  await page.eval((i) => document.querySelector(`.hs-step[data-id="${i}"] .hot`).click(), i);
  // Langkah di luar urutan meminta konfirmasi dulu (paritas Task 7); setujui bila muncul.
  await page.waitFor(() => { const b = document.querySelector('.atlas-dialog-backdrop'); return document.querySelector('#runTasks [data-task]') || (b && !b.hidden); });
  if (await page.eval(() => { const b = document.querySelector('.atlas-dialog-backdrop'); return !!b && !b.hidden; })) await page.click('.atlas-dialog [data-dialog-ok]');
  await page.waitFor(() => document.querySelector('#runTasks [data-task]'));
  const idx = await page.eval((i, c) => AtlasProcedureRun.current().scenario.steps[i].tasks.findIndex((t) => t.correct === c), i, correct);
  await page.click(`#runTasks [data-task="${idx}"]`);
}

test('adminCreatesScenarioWithPlacedSteps', async () => {
  await fresh(page, { as: 'admin', route: 'prosedur' });
  await page.click('#psNew');
  await page.waitFor(() => document.querySelector('#psForm'));
  await page.type('#ps-title', 'Membuka katup bypass E-105');
  await page.eval(() => { const s = document.querySelector('#ps-scene'); s.value = '4'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.type('#ps-limit', '3');
  await page.click('#psAddStep');
  await page.type('[data-step="0"] [data-f="instructions"]', 'Buka katup bypass perlahan');
  await page.type('[data-step="0"] [data-task="0"] [data-f="label"]', 'Buka katup bypass perlahan');
  await page.type('[data-step="0"] [data-task="1"] [data-f="label"]', 'Tutup katup inlet');
  await page.click('[data-step="0"] [data-place]');
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded && AtlasViewer.current().scene.id === 4 && document.querySelector('.pano.placing'), { timeout: 20000 });
  const b = await page.center('#pano');
  await page.clickAt(b.x + 30, b.y - 20);
  await page.waitFor(() => document.getElementById('sheet')?.dataset.route === 'prosedur' && document.querySelector('#psForm'), { timeout: 20000 });
  assert.match(await page.eval(() => document.querySelector('[data-step="0"] .step-pos').textContent), /yaw/);
  assert.equal(await page.eval(() => document.querySelector('#ps-title').value), 'Membuka katup bypass E-105');
  await page.click('#psForm button[type=submit]');
  assert.equal(await toastText(page), 'Skenario berhasil ditambahkan.');
  await page.waitFor(() => document.querySelector('#psTable').textContent.includes('Membuka katup bypass E-105'));
  const sc = await page.eval(() => JSON.parse(AtlasStore.table('procedures').find((p) => p.title === 'Membuka katup bypass E-105').steps));
  assert.equal(sc.length, 1);
  assert.equal(sc[0].tasks[0].correct, true);
  assert.equal(typeof sc[0].hotspot.yaw, 'number');
  noErrors();
});

test('runScenarioPerfectScore', async () => {
  await fresh(page, { as: 'visitor', route: 'prosedur' });
  const before = await runCount();
  await startRun('SIM-03');
  for (let i = 0; i < 4; i++) await doStep(i, true);
  await page.click('#runFinish');
  await page.waitFor(() => document.querySelector('#runResult'));
  assert.match(await page.eval(() => document.querySelector('#runResult').textContent), /100%[\s\S]*Lulus/);
  assert.equal(await toastText(page), 'Hasil simulasi berhasil disimpan.');
  assert.equal(await runCount(), before + 1);
  await page.click('#runBack');
  await sheetReady('prosedur');
  noErrors();
});

test('runWithWrongChoiceShowsFeedbackAndPenalty', async () => {
  await fresh(page, { as: 'contributor', route: 'prosedur' });
  await startRun('SIM-03');
  await doStep(0, false);
  await page.waitFor(() => document.querySelector('#runFeedback')?.textContent.includes('Tindakan ini tidak sesuai prosedur.'));
  await page.click(`#runTasks [data-task="${await page.eval(() => AtlasProcedureRun.current().scenario.steps[0].tasks.findIndex((t) => t.correct))}"]`);
  for (let i = 1; i < 4; i++) await doStep(i, true);
  await page.click('#runFinish');
  await page.waitFor(() => document.querySelector('#runResult'));
  assert.match(await page.eval(() => document.querySelector('#runResult').textContent), /95%/);
  noErrors();
});

test('outOfOrderStepPenalised', async () => {
  await fresh(page, { as: 'contributor', route: 'prosedur' });
  await startRun('SIM-03');
  await doStep(1, true);
  await doStep(0, true);
  await doStep(2, true);
  await doStep(3, true);
  await page.click('#runFinish');
  await page.waitFor(() => document.querySelector('#runResult'));
  assert.match(await page.eval(() => document.querySelector('#runResult').textContent), /80%/);
});

test('timeoutAutoSubmits', async () => {
  await fresh(page, { as: 'visitor', route: 'prosedur', clock: '2026-10-29T09:00:00' });
  await startRun('SIM-03');
  await doStep(0, true);
  await doStep(1, true);
  await page.eval(() => AtlasClock.set('2026-10-29T09:04:01'));
  await page.waitFor(() => document.querySelector('#runResult'), { timeout: 5000 });
  const t = await page.eval(() => document.querySelector('#runResult').textContent);
  assert.match(t, /Waktu habis/);
  assert.match(t, /30%/);
  noErrors();
});

test('reloadDuringRunSavesNothing', async () => {
  await fresh(page, { as: 'visitor', route: 'prosedur' });
  const before = await runCount();
  await startRun('SIM-03');
  await doStep(0, true);
  await page.reload();
  await page.waitFor(() => window.AtlasShell && AtlasShell.ready);
  await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded, { timeout: 20000 });
  assert.equal(await page.eval(() => !!document.querySelector('#runPanel')), false);
  assert.equal(await runCount(), before);
  noErrors();
});

test('leavingRunAsksConfirmation', async () => {
  await fresh(page, { as: 'visitor', route: 'prosedur' });
  await startRun('SIM-03');
  await page.click('.nav a[data-route="ringkasan"]');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden && document.querySelector('.atlas-dialog-msg').textContent.includes('tidak disimpan'));
  await page.click('.atlas-dialog [data-dialog-cancel]');
  await page.waitFor(() => location.hash === '#viewer' && document.querySelector('#runPanel'));
  await page.click('.nav a[data-route="ringkasan"]');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  await page.click('.atlas-dialog [data-dialog-ok]');
  await sheetReady('ringkasan');
  noErrors();
});

test('evaluationShowsFirstWrongStep', async () => {
  await fresh(page, { as: 'admin', route: 'prosedur' });
  await page.click('#psTable tr[data-sel="SIM-01"]');
  await page.waitFor(() => document.querySelector('#psStart')?.dataset.id === 'SIM-01');
  const t = await page.eval(() => document.querySelector('#psSteps').textContent);
  assert.match(t, /4 dari 6/);
  assert.equal(await page.eval(() => document.querySelectorAll('#psRuns tbody tr').length), 6);
  noErrors();
});

test('visitorCanRunButNotEdit', async () => {
  await fresh(page, { as: 'visitor', route: 'prosedur' });
  assert.equal(await page.eval(() => !!document.querySelector('#psNew') || !!document.querySelector('#psEdit')), false);
  assert.equal(await page.eval(() => !!document.querySelector('#psStart')), true);
});

test('adminDeletesScenario', async () => {
  await fresh(page, { as: 'admin', route: 'prosedur' });
  await page.click('#psTable tr[data-sel="SIM-02"]');
  await page.waitFor(() => document.querySelector('#psDelete'));
  await page.click('#psDelete');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  await page.click('.atlas-dialog [data-dialog-ok]');
  assert.equal(await toastText(page), 'Skenario berhasil dihapus.');
  await page.waitFor(() => !document.querySelector('#psTable tr[data-sel="SIM-02"]'));
});

// ---------- Paritas Task 7: opsi editor, jeda tunggu, checkpoint, konfirmasi urutan, evaluasi ----------
// Mengubah satu skenario langsung di store (kolom JSON), lalu memuat ulang layar Prosedur.
async function patchScenario(id, patch) {
  await page.eval((id, patch) => {
    const row = AtlasStore.table('procedures').get(id);
    const steps = JSON.parse(row.steps);
    if (patch.step0) Object.assign(steps[0], patch.step0);
    const set = { steps: JSON.stringify(steps) };
    if (patch.timing) set.timing = JSON.stringify(patch.timing);
    AtlasStore.table('procedures').update(id, set);
    AtlasShell.refresh();
  }, id, patch);
  await page.waitFor(() => document.getElementById('sheet')?.dataset.route === 'prosedur' && document.querySelector('#psTable'));
}
const clickStep = (i) => page.eval((i) => document.querySelector(`.hs-step[data-id="${i}"] .hot`).click(), i);
async function lookStep(i) {
  await page.eval((i) => { const s = AtlasProcedureRun.current().scenario.steps[i]; AtlasViewer.lookAt(Number(s.hotspot.yaw), Number(s.hotspot.pitch)); }, i);
  await page.waitFor((i) => document.querySelector(`.hs-step[data-id="${i}"] .hot`), {}, i);
}

test('editorSavesNewOptions', async () => {
  await fresh(page, { as: 'admin', route: 'prosedur' });
  await page.click('#psTable tr[data-sel="SIM-03"]');
  await page.waitFor(() => document.querySelector('#psEdit'));
  await page.click('#psEdit');
  await page.waitFor(() => document.querySelector('#psForm') && document.querySelector('#ps-enroll input[type=checkbox]'));
  await page.eval(() => { document.querySelector('#ps-limit').value = '3'; });
  await page.type('#ps-check', '4');
  await page.click('#psForm button[type=submit]');
  await page.waitFor(() => !document.querySelector('#psForm-err').hidden);
  assert.equal(await page.eval(() => document.querySelector('#psForm-err').textContent), 'Checkpoint harus lebih kecil dari batas waktu.');
  await page.eval(() => { document.querySelector('#ps-check').value = '2'; });
  await page.click('#ps-enroll input[value="opr.cdu03"]');
  await page.eval(() => { document.querySelector('[data-step="0"] [data-f="title"]').value = ''; });
  await page.type('[data-step="0"] [data-f="title"]', 'Buka katup');
  await page.type('[data-step="0"] [data-f="waitDelay"]', '5');
  await page.type('[data-step="0"] [data-f="waitMessage"]', 'Tunggu tekanan stabil');
  await page.click('#psForm button[type=submit]');
  assert.equal(await toastText(page), 'Skenario berhasil diperbarui.');
  const row = await page.eval(() => AtlasStore.table('procedures').get('SIM-03'));
  assert.deepEqual(JSON.parse(row.timing), { limitMinutes: 3, checkpointMinutes: 2 });
  assert.deepEqual(JSON.parse(row.enrolled), ['opr.cdu03']);
  const st = JSON.parse(row.steps)[0];
  assert.deepEqual([st.title, st.waitDelay, st.waitMessage], ['Buka katup', 5, 'Tunggu tekanan stabil']);
  noErrors();
});

test('waitOverlayBlocksThenReleases', async () => {
  await fresh(page, { as: 'admin', route: 'prosedur', clock: '2026-11-07T09:00:00' });
  await patchScenario('SIM-03', { step0: { waitDelay: 5, waitMessage: 'Tunggu tekanan stabil' } });
  await startRun('SIM-03');
  await doStep(0, true);
  await page.waitFor(() => document.querySelector('#runWait')?.textContent.includes('Tunggu tekanan stabil'));
  assert.match(await page.eval(() => document.querySelector('#runWait').textContent), /Mohon tunggu[\s\S]*5 detik/);
  await lookStep(1);
  await clickStep(1);
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(await page.eval(() => !!document.querySelector('#runTasks')), false);
  await page.eval(() => AtlasClock.set('2026-11-07T09:00:06'));
  await page.waitFor(() => !document.querySelector('#runWait'), { timeout: 5000 });
  await clickStep(1);
  await page.waitFor(() => document.querySelector('#runTasks [data-task]'));
  noErrors();
});

test('checkpointFiresOnce', async () => {
  await fresh(page, { as: 'visitor', route: 'prosedur', clock: '2026-11-07T09:00:00' });
  await patchScenario('SIM-03', { timing: { limitMinutes: 4, checkpointMinutes: 2 } });
  await startRun('SIM-03');
  const seq0 = await page.eval(() => window.__atlasToastSeq || 0);
  await page.eval(() => AtlasClock.set('2026-11-07T09:02:01'));
  await page.waitFor(() => (document.querySelector('#runCheckpoint')?.textContent || '').includes('Checkpoint: sisa 2 menit untuk menyelesaikan prosedur.'), { timeout: 5000 });
  await page.eval(() => AtlasClock.set('2026-11-07T09:02:11'));
  await new Promise((r) => setTimeout(r, 1200));
  const warnings = await page.eval((s) => [...document.querySelectorAll('.atlas-toast')].filter((t) => Number(t.dataset.seq) > s && t.textContent.includes('Checkpoint')).length, seq0);
  assert.equal(warnings, 1);
  noErrors();
});

test('outOfOrderAsksConfirmation', async () => {
  await fresh(page, { as: 'contributor', route: 'prosedur' });
  await startRun('SIM-03');
  await lookStep(1);
  await clickStep(1);
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  assert.equal(await page.eval(() => document.querySelector('.atlas-dialog-msg').textContent), 'Tindakan ini bisa memengaruhi nilai penilaian Anda. Lanjutkan bila Anda yakin.');
  await page.click('.atlas-dialog [data-dialog-cancel]');
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await page.eval(() => !!document.querySelector('#runTasks')), false);
  await clickStep(1);
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  await page.click('.atlas-dialog [data-dialog-ok]');
  await page.waitFor(() => document.querySelector('#runTasks [data-task]'));
  noErrors();
});

test('evalUserFilterAndPdf', async () => {
  await fresh(page, { as: 'admin', route: 'prosedur' });
  await page.click('#psTable tr[data-sel="SIM-01"]');
  await page.waitFor(() => document.querySelector('#psEvalUser'));
  await page.eval(() => { const s = document.querySelector('#psEvalUser'); s.value = 'magang.tk01'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitFor(() => document.querySelector('#psEvalUser')?.value === 'magang.tk01');
  const users = await page.eval(() => [...document.querySelectorAll('#psRuns tbody tr td:first-child')].map((t) => t.textContent));
  assert.ok(users.length > 0 && users.every((u) => u === 'magang.tk01'), JSON.stringify(users));
  const dir = mkdtempSync(join(tmpdir(), 'atlas-run-'));
  await page.allowDownloads(dir);
  await page.click('#psRuns [data-run-pdf]');
  let f = null;
  for (let i = 0; i < 100 && !f; i++) { f = readdirSync(dir).find((x) => x.endsWith('.pdf')); if (!f) await new Promise((r) => setTimeout(r, 100)); }
  assert.ok(f, 'PDF tidak terunduh');
  assert.match(f, /^Hasil_SIM-01_magang\.tk01_\d{4}-\d{2}-\d{2}\.pdf$/);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(readFileSync(join(dir, f)).subarray(0, 5).toString('latin1'), '%PDF-');
  noErrors();
});

test('scenarioSearch', async () => {
  await fresh(page, { as: 'visitor', route: 'prosedur' });
  await page.type('#psQ', 'flange');
  await page.waitFor(() => document.querySelectorAll('#psTable tbody tr').length === 1);
  assert.match(await page.eval(() => document.querySelector('#psTable tbody tr').textContent), /flange E-105/);
});

test('leaveDuringWaitCleansUp', async () => {
  await fresh(page, { as: 'visitor', route: 'prosedur', clock: '2026-11-07T09:00:00' });
  const before = await runCount();
  await patchScenario('SIM-03', { step0: { waitDelay: 30 } });
  await startRun('SIM-03');
  await doStep(0, true);
  await page.waitFor(() => document.querySelector('#runWait'));
  await page.click('.nav a[data-route="ringkasan"]');
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop').hidden);
  await page.click('.atlas-dialog [data-dialog-ok]');
  await page.waitFor(() => document.getElementById('sheet')?.dataset.route === 'ringkasan');
  assert.equal(await page.eval(() => !!document.querySelector('#runWait')), false);
  assert.equal(await page.eval(() => AtlasProcedureRun.current()), null);
  assert.equal(await runCount(), before);
  noErrors();
});
