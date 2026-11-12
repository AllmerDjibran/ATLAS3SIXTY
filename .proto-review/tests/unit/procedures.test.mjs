import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadServer } from '../lib/load-server.mjs';

const load = () => loadServer({ extraFiles: ['prototype/js/frontend/procedure-score.js'] });
const SC = (n = 6, exec = 'sequential') => ({ steps: Array.from({ length: n }, (_, i) => ({ id: 's' + i, required: true, execution: exec })), grading: { passingScore: 80, wrongPenalty: 5, sequencePenalty: 20, timePenalty: 20 }, timing: { limitMinutes: 6 } });
const done = (n) => Array.from({ length: n }, () => ({ completed: true, wrongAttempts: 0, inOrder: true }));
async function as(user, pass) {
  const s = await load();
  await s.atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: user, inputPass: pass } });
  return s;
}
const score = (run, sc, results, timedOut) => { run.ctx.__a = [sc, results, timedOut]; return run.run('psScore(...__a)'); };

test('scoreAllCorrectIs100', async () => {
  const s = await load();
  assert.deepEqual({ ...score(s, SC(), done(6), false) }, { score: 100, passed: true, outOfOrder: 0 });
});

test('scoreWrongPenalty', async () => {
  const s = await load();
  const r = done(6); r[4].wrongAttempts = 1;
  assert.equal(score(s, SC(), r, false).score, 95);
});

test('scoreOutOfOrder', async () => {
  const s = await load();
  const r = done(6); r[4].inOrder = false;
  assert.deepEqual({ ...score(s, SC(), r, false) }, { score: 80, passed: true, outOfOrder: 1 });
});

test('scoreTimedOutFails', async () => {
  const s = await load();
  const r = done(6); r[4] = { completed: false, wrongAttempts: 0, inOrder: null }; r[5] = { completed: false, wrongAttempts: 0, inOrder: null };
  assert.deepEqual({ ...score(s, SC(), r, true) }, { score: 47, passed: false, outOfOrder: 0 });
});

test('parallelStepsNeverOutOfOrder', async () => {
  const s = await load();
  const r = done(3); r[1].inOrder = false;
  assert.equal(score(s, SC(3, 'parallel'), r, false).outOfOrder, 0);
});

test('optionalStepsDoNotCount', async () => {
  const s = await load();
  const sc = SC(4); sc.steps[3].required = false;
  const r = done(4); r[3] = { completed: false, wrongAttempts: 0, inOrder: null };
  assert.equal(score(s, sc, r, false).score, 100);
});

test('seedRunsMatchStoredScores', async () => {
  const s = await load();
  for (const run of s.seed.procedure_runs) {
    const p = s.seed.procedures.find((x) => x.id === run.scenario_id);
    const sc = { steps: JSON.parse(p.steps), grading: JSON.parse(p.grading), timing: JSON.parse(p.timing) };
    const r = score(s, sc, JSON.parse(run.step_results), !!run.timed_out);
    assert.equal(r.score, run.score, run.id);
    assert.equal(r.passed, !!run.passed, run.id);
  }
});

test('listScenariosDecoded', async () => {
  const { atlasApi } = await as('opr.cdu03', 'Pengunjung-2026');
  const r = await atlasApi('proceduresController.php?what=scenarios');
  assert.equal(r.status, 'success');
  assert.equal(r.data.length, 3);
  assert.ok(Array.isArray(r.data[0].steps) && r.data[0].grading.passingScore === 80);
});

test('visitorSeesOnlyOwnRuns', async () => {
  const { atlasApi } = await as('opr.cdu03', 'Pengunjung-2026');
  const r = await atlasApi('proceduresController.php?what=runs');
  assert.ok(r.data.length > 0 && r.data.every((x) => x.username === 'opr.cdu03'));
  assert.equal(typeof r.data[0].passed, 'boolean');
  assert.ok(Array.isArray(r.data[0].stepResults));
});

test('adminSeesAllRunsAndUsers', async () => {
  const { atlasApi } = await as('admin', 'Admin-Atlas-2026');
  assert.equal((await atlasApi('proceduresController.php?what=runs')).data.length, 12);
  assert.ok((await atlasApi('proceduresController.php?what=users')).data.some((u) => u.username === 'opr.cdu03'));
});

test('contributorCannotSaveScenario', async () => {
  const { atlasApi } = await as('insp.statik01', 'Kontributor-2026');
  const r = await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'save_scenario', scenario: { id: 'x', title: 'X', steps: [] } } });
  assert.equal(r.message, 'Hanya admin yang dapat menyimpan skenario.');
});

test('adminSavesAndDeletesScenario', async () => {
  const { atlasApi, store } = await as('admin', 'Admin-Atlas-2026');
  const sc = { id: 'SIM-09', title: 'Uji', description: '', steps: [{ id: 'a', instructions: 'x', tasks: [] }], grading: { passingScore: 80 }, timing: { limitMinutes: 3 }, enrolled: [] };
  assert.equal((await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'save_scenario', scenario: sc } })).message, 'Skenario berhasil ditambahkan.');
  assert.equal((await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'save_scenario', scenario: { ...sc, title: 'Uji 2' } } })).message, 'Skenario berhasil diperbarui.');
  assert.equal(JSON.parse(store.table('procedures').get('SIM-09').steps).length, 1);
  assert.equal((await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'save_scenario', scenario: { id: '', title: '' } } })).message, 'ID dan judul skenario wajib diisi.');
  assert.equal((await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'delete_scenario', id: 'SIM-09' } })).message, 'Skenario berhasil dihapus.');
  assert.equal((await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'delete_scenario', id: 'SIM-09' } })).message, 'Data tidak ditemukan (mungkin sudah dihapus).');
});

test('visitorCanSaveOwnRun', async () => {
  const { atlasApi, store } = await as('opr.cdu03', 'Pengunjung-2026');
  const run = { id: 'run_x1', scenarioId: 'SIM-03', startTime: '2026-10-29T08:00:00Z', endTime: '2026-10-29T08:02:00Z', stepResults: done(4), score: 100, passed: true, timedOut: false, outOfOrder: 0 };
  assert.equal((await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'save_run', run } })).message, 'Hasil simulasi berhasil disimpan.');
  const row = store.table('procedure_runs').get('run_x1');
  assert.equal(row.username, 'opr.cdu03');
  assert.equal(row.passed, 1);
});

test('cannotSaveRunForOtherUser', async () => {
  const { atlasApi } = await as('opr.nht05', 'Pengunjung-2026');
  const r = await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'save_run', run: { id: 'run_01', scenarioId: 'SIM-01', stepResults: [], score: 0 } } });
  assert.equal(r.message, 'Hasil simulasi ini milik user lain.');
});

test('onlyAdminDeletesRun', async () => {
  const v = await as('opr.cdu03', 'Pengunjung-2026');
  assert.equal((await v.atlasApi('proceduresController.php', { method: 'POST', json: { action: 'delete_run', id: 'run_01' } })).message, 'Hanya admin yang dapat menghapus.');
  const a = await as('admin', 'Admin-Atlas-2026');
  assert.equal((await a.atlasApi('proceduresController.php', { method: 'POST', json: { action: 'delete_run', id: 'run_01' } })).message, 'Hasil simulasi berhasil dihapus.');
});
