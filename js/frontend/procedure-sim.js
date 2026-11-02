// ==========================================
// PROCEDURE SIMULATOR — port AssetVerse procedure-sim.js
// Skenario + simulasi panorama (viewer sendiri), checklist, skoring,
// evaluasi + PDF, dan admin builder.
// Depends on: utils.js (escapeHtml, atlasToast, atlasConfirm), pannellum-viewer.js (scenesData), lib/pannellum.js
// Backend: proceduresController.php
// ==========================================
'use strict';

const PS_API = 'proceduresController.php';

let _psScenarios = {};       // { id → scenario }
let _psRuns = [];            // hasil run terbaru duluan
let _psUsers = [];           // admin: daftar user approved [{username}]
let _psActiveRun = null;
let _psViewer = null;        // viewer simulator
let _psPickViewer = null;    // viewer modal pick hotspot
let _psCurrentSceneId = null;
let _psEditingSc = null;
let _psEditingStep = null;
let _psEditStepIdx = -1;
let _psEditingExisting = false;   // editor dibuka dari daftar (skenario lama)
let _psScenarioBaseline = null;   // JSON payload saat editor dibuka
let _psTimerInterval = null;
let _psWaitInterval = null;
let _psCheckpointFired = false;
let _psDetailRunId = null;
let _psDataLoaded = false;
let _psLoading = false;

function _psId() {
  return 'ps_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
}

function _psEl(id) { return document.getElementById(id); }

function _psIsAdmin() {
  const p = _psEl('panelProcedures');
  return !!p && p.dataset.admin === '1';
}

function _psMe() {
  const p = _psEl('panelProcedures');
  return (p && p.dataset.user) || null;
}

function _psFindScene(id) {
  if (id === null || id === undefined || id === '') return null;
  const list = (typeof scenesData !== 'undefined' && Array.isArray(scenesData)) ? scenesData : [];
  return list.find(s => String(s.id) === String(id)) || null;
}

// ── Server helpers ───────────────────────────────────────────
async function _psFetch(url, options) {
  const res = await fetch(url, options);
  let result;
  try { result = await res.json(); }
  catch (e) { throw new Error('Respons server tidak valid (HTTP ' + res.status + ').'); }
  if (!res.ok || result.status !== 'success') throw new Error(result.message || ('HTTP ' + res.status));
  return result.data;
}

// Aksi tulis: kembalikan seluruh body respons (status + message backend)
// supaya pemakainya bisa meneruskan result.message ke atlasToast.
async function _psWrite(body) {
  const res = await fetch(PS_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  let result = null;
  try { result = await res.json(); } catch (e) { /* respons non-JSON */ }
  return result || { status: 'error', message: 'Respons server tidak valid (HTTP ' + res.status + ').' };
}

async function _psLoadScenarios() {
  try {
    const rows = await _psFetch(PS_API + '?what=scenarios&_=' + Date.now());
    _psScenarios = {};
    (rows || []).forEach(sc => { _psScenarios[sc.id] = sc; });
  } catch (e) {
    console.warn('[PS] load scenarios failed:', e);
    atlasToast.error('Gagal memuat daftar skenario: ' + e.message);
    _psScenarios = {};
  }
}

async function _psSaveScenario(sc) {
  const result = await _psWrite({ action: 'save_scenario', scenario: sc });
  if (result.status === 'success') _psScenarios[sc.id] = sc;
  return result;
}

async function _psDeleteScenario(id) {
  const result = await _psWrite({ action: 'delete_scenario', id });
  if (result.status === 'success') delete _psScenarios[id];
  return result;
}

async function _psLoadRuns() {
  try {
    const rows = await _psFetch(PS_API + '?what=runs&_=' + Date.now());
    (rows || []).forEach(r => { r.outOfOrderCount = r.outOfOrder || 0; });
    _psRuns = rows || [];
  } catch (e) {
    console.warn('[PS] load runs failed:', e);
    atlasToast.error('Gagal memuat hasil simulasi: ' + e.message);
    _psRuns = [];
  }
}

async function _psSaveRun(run) {
  const payload = {
    id:        run.id,
    scenarioId: run.scenarioId,
    startTime: run.startTime,
    endTime:   run.endTime,
    stepResults: run.stepResults,
    score:     run.score,
    passed:    !!run.passed,
    timedOut:  !!run.timedOut,
    outOfOrder: run.outOfOrderCount || 0
  };
  try {
    const result = await _psWrite({ action: 'save_run', run: payload });
    if (result.status === 'success') {
      _psRuns.unshift(Object.assign({}, payload, {
        username: _psMe() || 'unknown',
        outOfOrderCount: payload.outOfOrder
      }));
    }
    atlasToast.respond(result, 'Hasil simulasi gagal disimpan.');
  } catch (e) {
    atlasToast.connectionError('menyimpan hasil simulasi');
  }
}

async function _psDeleteRun(runId) {
  if (!_psIsAdmin()) return;
  if (!(await atlasConfirm({ message: 'Hasil simulasi ini akan dihapus. Lanjutkan?' }))) return;
  try {
    const result = await _psWrite({ action: 'delete_run', id: runId });
    if (result.status === 'success') {
      _psRuns = _psRuns.filter(r => r.id !== runId);
      renderPsEvaluation();
    }
    atlasToast.respond(result, 'Hasil simulasi gagal dihapus.');
  } catch (e) {
    atlasToast.connectionError('menghapus hasil simulasi');
  }
}

async function _psLoadUsers() {
  if (!_psIsAdmin()) return;
  try {
    _psUsers = await _psFetch(PS_API + '?what=users&_=' + Date.now());
  } catch (e) {
    console.warn('[PS] load users failed:', e);
    atlasToast.error('Gagal memuat daftar user: ' + e.message);
    _psUsers = [];
  }
}

// ── Page wiring + lazy load ──────────────────────────────────
function _psInitWiring() {
  document.querySelectorAll('.ps-tab-btn').forEach(btn =>
    btn.addEventListener('click', () => _psShowTab(btn.dataset.tab)));
  _psEl('psScenarioSearch')?.addEventListener('input', renderPsScenarioList);

  if (_psIsAdmin()) _psEl('psTabManageBtn')?.classList.remove('hidden');

  _psEl('btnPsAbandon')?.addEventListener('click', psAbandonSimulation);
  _psEl('btnPsAbandonHud')?.addEventListener('click', psAbandonSimulation);
  _psEl('btnPsFinish')?.addEventListener('click', psFinishSimulation);
  _psEl('btnPsFinishHud')?.addEventListener('click', psFinishSimulation);

  _psEl('psTaskPopupClose')?.addEventListener('click', () =>
    _psEl('psTaskPopup').classList.add('hidden'));

  _psEl('btnPsResultClose')?.addEventListener('click', () => {
    _psEl('psResultOverlay').classList.add('hidden');
    psAbandonSimulation();
  });

  _psEl('psDetailModalClose')?.addEventListener('click', () =>
    _psEl('psDetailModal').classList.add('hidden'));
  _psEl('psDetailModal')?.addEventListener('click', e => {
    if (e.target === _psEl('psDetailModal')) _psEl('psDetailModal').classList.add('hidden');
  });

  _psEl('btnPsNewScenario')?.addEventListener('click', () => openScenarioEditor(null));
  _psEl('btnPsEdBack')?.addEventListener('click', () => {
    _psEl('psScenarioEditor').classList.add('hidden');
    _psEl('psManageList').classList.remove('hidden');
  });
  _psEl('btnPsEdSave')?.addEventListener('click', pseSaveScenario);

  _psEl('btnPsStepEdSave')?.addEventListener('click', psSaveStepEditor);
  _psEl('btnPsStepEdCancel')?.addEventListener('click', () =>
    _psEl('psStepEdModal').classList.add('hidden'));
  _psEl('btnPsStepEdCancel2')?.addEventListener('click', () =>
    _psEl('psStepEdModal').classList.add('hidden'));
  _psEl('btnPsAddTask')?.addEventListener('click', psAddTaskRow);
  _psEl('btnPsAddStep')?.addEventListener('click', () => openStepEditor(-1));

  _psEl('btnPsPickHotspot')?.addEventListener('click', psOpenPickModal);
  _psEl('psPickModalClose')?.addEventListener('click', psClosePickModal);
  _psEl('psPickModalClose2')?.addEventListener('click', psClosePickModal);
  _psEl('btnPsPickCapture')?.addEventListener('click', psHandlePickCapture);
  _psEl('psPickModal')?.addEventListener('click', e => {
    if (e.target === _psEl('psPickModal')) psClosePickModal();
  });

  _psEl('psEvalScenarioFilter')?.addEventListener('change', renderPsEvaluation);
  _psEl('psEvalUserFilter')?.addEventListener('change', renderPsEvaluation);

  _psEl('btnPsDetailPdf')?.addEventListener('click', _psDownloadRunPdf);

  _psEl('tabProcedures')?.addEventListener('click', () => {
    const first = !_psDataLoaded;
    _psEnsureData().then(() => {
      if (first) _psShowTab('run');
      renderPsScenarioList();
      renderPsEvaluation();
      if (_psIsAdmin()) renderPsManage();
    });
  });
}

async function _psEnsureData() {
  if (_psDataLoaded || _psLoading) return;
  _psLoading = true;
  try {
    await _psLoadScenarios();
    await _psLoadRuns();
    if (_psIsAdmin()) await _psLoadUsers();
    _psDataLoaded = true;
  } finally {
    _psLoading = false;
  }
}

function _psShowTab(tab) {
  document.querySelectorAll('.ps-tab-btn').forEach(b =>
    b.classList.toggle('psTabActive', b.dataset.tab === tab));
  document.querySelectorAll('.ps-tab-panel').forEach(p => p.classList.add('hidden'));
  const panel = _psEl('psTab' + tab.charAt(0).toUpperCase() + tab.slice(1));
  if (panel) panel.classList.remove('hidden');
}

// ── Run tab – scenario list ───────────────────────────────────
function renderPsScenarioList() {
  const grid = _psEl('psScenarioGrid');
  if (!grid) return;

  const me = _psMe();

  const all = Object.values(_psScenarios);
  const q = (_psEl('psScenarioSearch')?.value || '').trim().toLowerCase();
  const visible = q
      ? all.filter(sc => ((sc.title || '') + ' ' + (sc.description || '')).toLowerCase().includes(q))
      : all;
  if (!all.length) {
    grid.innerHTML = `<div class="ps-empty">
      <div class="ps-empty-icon">🧪</div>
      <p>${_psIsAdmin()
        ? 'No scenarios yet. Create one in the <strong>Manage Scenarios</strong> tab.'
        : 'You have not been enrolled in any procedure scenarios yet. Ask an admin to enroll you.'}</p>
    </div>`;
    return;
  }
  if (!visible.length) {
    grid.innerHTML = `<div class="ps-empty">
      <div class="ps-empty-icon">🔍</div>
      <p>Tidak ada skenario yang cocok dengan “${escapeHtml(q)}”.</p>
    </div>`;
    return;
  }

  grid.innerHTML = visible.map(sc => {
    const myRuns = _psRuns.filter(r => r.scenarioId === sc.id && r.username === me);
    const best   = myRuns.length ? Math.max(...myRuns.map(r => r.score)) : null;
    const pass   = sc.grading?.passingScore ?? 80;
    return `<div class="ps-scenario-card">
      <div class="ps-sc-icon">📋</div>
      <div class="ps-sc-body">
        <h3>${escapeHtml(sc.title)}</h3>
        ${sc.description ? `<p class="ps-sc-desc">${escapeHtml(sc.description)}</p>` : ''}
        <div class="ps-sc-meta">
          <span>🔢 ${(sc.steps || []).length} steps</span>
          <span>✅ Pass: ${pass}%</span>
          ${sc.grading?.wrongPenalty ? `<span>⚠ -${sc.grading.wrongPenalty}% per wrong action</span>` : ''}
          ${sc.grading?.sequencePenalty ? `<span>🔢 -${sc.grading.sequencePenalty}% per out-of-sequence step</span>` : ''}
          ${sc.timing?.limitMinutes ? `<span>⏱ ${sc.timing.limitMinutes}m limit${sc.grading?.timePenalty ? ` (-${sc.grading.timePenalty}% if overtime)` : ''}</span>` : ''}
          ${best !== null ? `<span class="ps-best-score ${best >= pass ? 'pass' : 'fail'}">Best: ${best}%</span>` : ''}
        </div>
      </div>
      <button type="button" class="btnPrimary ps-btn-start" data-id="${escapeHtml(sc.id)}">▶ Start Simulation</button>
    </div>`;
  }).join('');

  grid.querySelectorAll('.ps-btn-start').forEach(btn =>
    btn.addEventListener('click', () => psStartSimulation(btn.dataset.id)));
}

// ── Simulation engine ────────────────────────────────────────
function psStartSimulation(scenarioId) {
  const sc = _psScenarios[scenarioId];
  if (!sc) { atlasToast.error('Skenario tidak ditemukan.'); return; }
  if (!sc.steps || !sc.steps.length) { atlasToast.warning('Skenario ini belum memiliki langkah yang dikonfigurasi.'); return; }

  _psActiveRun = {
    id:            _psId(),
    scenarioId,
    username:      _psMe() || 'unknown',
    startTime:     new Date().toISOString(),
    endTime:       null,
    stepResults:   (sc.steps || []).map(s => ({
      stepId:        s.id,
      visited:       false,
      completed:     false,
      wrongAttempts: 0,
      completedOrder: null,
      inOrder:       null
    })),
    currentStepIdx:    0,
    completionCounter: 0,
    score:          0,
    passed:         false,
    timedOut:       false
  };

  _psEl('psScenarioGrid').classList.add('hidden');
  _psEl('psSimulator').classList.remove('hidden');
  _psEl('btnPsFinish').classList.add('hidden');
  _psEl('btnPsFinishHud').classList.add('hidden');
  _psEl('psTaskPopup').classList.add('hidden');
  _psEl('psTimeLimitWarning').classList.add('hidden');
  _psEl('psWaitDelayOverlay').classList.add('hidden');

  // Admin melihat checklist penuh; user biasa hanya HUD minimal
  const adminMode = _psIsAdmin();
  _psEl('psChecklist').classList.toggle('hidden', !adminMode);
  _psEl('psSimHud').classList.toggle('hidden', adminMode);

  _psInitSimViewer(sc);
  _psRenderChecklist(sc);
  _psActiveRun.currentStepIdx = 0;  // set index tapi jangan auto-navigate kamera
  _psStartTimer(sc);
}

// ── Simulation timer ─────────────────────────────────────────
function _psStartTimer(sc) {
  _psStopTimer();
  _psCheckpointFired = false;
  const limitMs = sc.timing?.limitMinutes ? sc.timing.limitMinutes * 60_000 : null;
  const checkMs = sc.timing?.checkpointMinutes ? sc.timing.checkpointMinutes * 60_000 : null;

  const timerEl   = _psEl('psSimHudTimer');
  const timerClEl = _psEl('psChecklistTimer');
  const warnEl    = _psEl('psTimeLimitWarning');

  if (!limitMs) {
    if (timerEl)   timerEl.classList.add('hidden');
    if (timerClEl) timerClEl.classList.add('hidden');
    return;
  }

  if (timerEl)   timerEl.classList.remove('hidden');
  if (timerClEl) timerClEl.classList.remove('hidden');

  _psTimerInterval = setInterval(() => {
    if (!_psActiveRun) { _psStopTimer(); return; }
    const elapsed = Date.now() - new Date(_psActiveRun.startTime).getTime();
    const remaining = Math.max(0, limitMs - elapsed);
    const remSec    = Math.ceil(remaining / 1000);
    const remLabel  = `⏱ ${_psFmtTime(elapsed)} / ${_psFmtSec(Math.floor(limitMs / 1000))} (${_psFmtSec(remSec)} left)`;

    const urgency = remaining < 60_000 ? 'danger' : remaining < 3 * 60_000 ? 'warning' : '';

    if (timerEl) {
      timerEl.textContent = remLabel;
      timerEl.className   = 'ps-hud-timer' + (urgency ? ' ' + urgency : '');
    }
    if (timerClEl) {
      timerClEl.textContent = remLabel;
      timerClEl.className   = 'ps-checklist-timer' + (urgency ? ' ' + urgency : '');
    }

    if (checkMs && !_psCheckpointFired && elapsed >= checkMs) {
      _psCheckpointFired = true;
      const remAtCheck = Math.round((limitMs - checkMs) / 60_000);
      warnEl.textContent = `⚠ Checkpoint reached! ${remAtCheck} minute(s) remaining to complete the procedure.`;
      warnEl.classList.remove('hidden');
      setTimeout(() => warnEl.classList.add('hidden'), 12_000);
    }

    if (remaining <= 0) {
      _psStopTimer();
      _psActiveRun.timedOut = true;
      psFinishSimulation();
    }
  }, 1000);
}

function _psStopTimer() {
  if (_psTimerInterval) { clearInterval(_psTimerInterval); _psTimerInterval = null; }
}

function _psFmtSec(totalSec) {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

function _psFmtTime(ms) {
  return _psFmtSec(Math.floor(ms / 1000));
}

function _psInitSimViewer(sc) {
  _psCurrentSceneId = null;
  const firstSceneId = sc.steps?.find(s => s.sceneId)?.sceneId || '';
  _psLoadSimScene(firstSceneId, sc);
}

function _psLoadSimScene(sceneId, sc) {
  const scene = _psFindScene(sceneId);
  const msgEl = _psEl('psSimViewerMsg');

  if (_psViewer) { try { _psViewer.destroy(); } catch (e) {} _psViewer = null; }

  if (!scene) {
    if (msgEl) {
      msgEl.textContent = sceneId
        ? `Panorama scene "${sceneId}" not found.`
        : 'No scene assigned to this step. Edit the scenario to set a scene per step.';
      msgEl.classList.remove('hidden');
    }
    _psCurrentSceneId = sceneId;
    return;
  }
  msgEl.classList.add('hidden');

  _psCurrentSceneId = sceneId;

  // Hotspot hanya untuk langkah di scene ini
  const hotspots = (sc.steps || []).map((step, i) => {
    if ((step.sceneId || '') !== sceneId) return null;
    const done    = _psActiveRun?.stepResults[i]?.completed;
    const hasWarn = _psGetUndonePrevSteps(i, sc).length > 0;
    const cls = done ? 'ps-hs-done' : (hasWarn ? 'ps-hs-warn' : '');
    return {
      id:               'ps-hs-' + i,
      pitch:            step.hotspot?.pitch ?? 0,
      yaw:              step.hotspot?.yaw   ?? 0,
      type:             'info',
      // Label netral supaya user tidak menebak urutan dari hover text
      text:             `${step.title || 'Task'}`,
      cssClass:         `ps-sim-hotspot ps-sim-hs-${i}${cls ? ' ' + cls : ''}`,
      clickHandlerFunc: () => _psStepHotspotClick(i)
    };
  }).filter(Boolean);

  // Mulai dari orientasi default scene — sengaja TIDAK aim ke hotspot
  _psViewer = pannellum.viewer('psPanoDiv', {
    type:              'equirectangular',
    escapeHTML:        true, // teks hotspot (judul step) di-escape
    panorama:          scene.panorama,
    yaw:               parseFloat(scene.default_yaw) || 0,
    pitch:             parseFloat(scene.default_pitch) || 0,
    hfov:              parseFloat(scene.h_fov) || 110,
    northOffset:       parseFloat(scene.north_offset) || 0,
    autoLoad:          true,
    showZoomCtrl:      false,
    showFullscreenCtrl: false
  });

  _psViewer.on('load', () => {
    if (!_psViewer || typeof _psViewer.addHotSpot !== 'function') return;
    hotspots.forEach(h => {
      try { _psViewer.addHotSpot(h); } catch (e) { console.warn('[PS] addHotSpot failed:', e); }
    });
  });
}

function _psGetUndonePrevSteps(stepIdx, sc) {
  if (!_psActiveRun || stepIdx === 0) return [];
  const step = sc.steps[stepIdx];
  if (!step || step.execution === 'parallel') return [];
  const undone = [];
  for (let j = 0; j < stepIdx; j++) {
    if (!_psActiveRun.stepResults[j]?.completed) {
      undone.push({ idx: j, title: sc.steps[j]?.title || `Step ${j + 1}` });
    }
  }
  return undone;
}

// Segarkan kelas visual hotspot di scene aktif setelah progres berubah.
// Tanpa ini, hotspot yang tadinya "warn" tetap kuning meski prasyaratnya sudah selesai.
function _psRefreshHotspotStates() {
  if (!_psActiveRun) return;
  const sc = _psScenarios[_psActiveRun.scenarioId];
  if (!sc) return;
  (sc.steps || []).forEach((step, i) => {
    if ((step.sceneId || '') !== _psCurrentSceneId) return;
    const done = !!_psActiveRun.stepResults[i]?.completed;
    const warn = !done && _psGetUndonePrevSteps(i, sc).length > 0;
    document.querySelectorAll(`.ps-sim-hs-${i}`).forEach(el => {
      el.classList.toggle('ps-hs-done', done);
      el.classList.toggle('ps-hs-warn', warn);
    });
  });
}

function _psShowStepWarning(_undone, onProceed) {
  const modal = _psEl('psStepWarnModal');
  modal.classList.remove('hidden');
  _psEl('btnPsStepWarnBack').onclick = () => modal.classList.add('hidden');
  _psEl('btnPsStepWarnProceed').onclick = () => {
    modal.classList.add('hidden');
    onProceed();
  };
}

function _psStepHotspotClick(stepIdx) {
  if (!_psActiveRun) return;
  if (_psWaitInterval) {
    const box = _psEl('psWaitDelayOverlay')?.querySelector('.ps-wait-box');
    if (box) {
      box.style.animation = 'ps-shake .3s ease';
      setTimeout(() => { box.style.animation = ''; }, 350);
    }
    return;
  }
  const sc   = _psScenarios[_psActiveRun.scenarioId];
  const step = sc?.steps?.[stepIdx];
  if (!step) return;
  _psActiveRun.stepResults[stepIdx].visited = true;

  const undone = _psGetUndonePrevSteps(stepIdx, sc);
  if (undone.length) {
    _psShowStepWarning(undone, () => _psShowTaskPopup(step, stepIdx));
    return;
  }

  _psShowTaskPopup(step, stepIdx);
}

function _psShowTaskPopup(step, stepIdx) {
  const result = _psActiveRun.stepResults[stepIdx];

  // Judul popup sengaja tidak menampilkan indeks langkah
  _psEl('psTaskTitle').textContent        = step.title || 'Task';
  _psEl('psTaskInstructions').textContent = step.instructions || '';

  const actionsEl  = _psEl('psTaskActions');
  const feedbackEl = _psEl('psTaskFeedback');
  feedbackEl.textContent = '';
  feedbackEl.className   = 'ps-task-feedback hidden';

  if (result.completed) {
    actionsEl.innerHTML = `<div class="ps-task-done-msg">✓ This step has already been completed.</div>`;
  } else if (!step.tasks || !step.tasks.length) {
    actionsEl.innerHTML = `<button type="button" class="ps-task-btn correct" id="btnPsAck">✓ Mark as Done</button>`;
    _psEl('btnPsAck').addEventListener('click', () =>
      _psHandleTaskAction(stepIdx, null, true, '✓ Step acknowledged.', actionsEl, feedbackEl));
  } else {
    actionsEl.innerHTML = step.tasks.map(t =>
      `<button type="button" class="ps-task-btn${t.correct ? ' correct' : ''}"
               data-task-id="${escapeHtml(t.id)}"
               data-correct="${t.correct ? '1' : '0'}"
               data-feedback="${escapeHtml(t.feedback || '')}">
        ${escapeHtml(t.label)}
      </button>`).join('');
    actionsEl.querySelectorAll('.ps-task-btn').forEach(btn =>
      btn.addEventListener('click', () =>
        _psHandleTaskAction(
          stepIdx, btn.dataset.taskId,
          btn.dataset.correct === '1', btn.dataset.feedback,
          actionsEl, feedbackEl)));
  }
  _psEl('psTaskPopup').classList.remove('hidden');
}

function _psHandleTaskAction(stepIdx, taskId, correct, feedback, actionsEl, feedbackEl) {
  const sc     = _psScenarios[_psActiveRun.scenarioId];
  const result = _psActiveRun.stepResults[stepIdx];

  if (!correct) {
    result.wrongAttempts++;
    feedbackEl.textContent = feedback || '✗ Incorrect. Try a different action.';
    feedbackEl.className   = 'ps-task-feedback error';
    _psRenderChecklist(sc);
    return;
  }

  const _step = sc.steps[stepIdx];
  const _isSeq = !_step.execution || _step.execution === 'sequential';
  if (_isSeq) {
    const allPrevDone = sc.steps.slice(0, stepIdx).every((s, j) =>
      _psActiveRun.stepResults[j]?.completed
    );
    result.inOrder = allPrevDone;
  } else {
    result.inOrder = true;
  }
  _psActiveRun.completionCounter++;
  result.completedOrder = _psActiveRun.completionCounter;
  result.completed = true;
  feedbackEl.textContent = feedback || '✓ Correct! Step completed.';
  feedbackEl.className   = 'ps-task-feedback success';
  actionsEl.querySelectorAll('.ps-task-btn').forEach(b => { b.disabled = true; });

  _psRefreshHotspotStates();

  _psRenderChecklist(sc);

  const waitDelay = (sc.steps[stepIdx]?.waitDelay) || 0;
  const waitMsg   = (sc.steps[stepIdx]?.waitMessage) || '';

  setTimeout(() => {
    _psEl('psTaskPopup').classList.add('hidden');

    const afterWait = () => {
      const next = _psActiveRun.stepResults.findIndex((r, i) => i > stepIdx && !r.completed);
      if (next >= 0) _psHighlightStep(next);

      const allDone = _psActiveRun.stepResults.every((r, i) =>
        sc.steps[i]?.required === false || r.completed);
      if (allDone) {
        _psEl('btnPsFinish').classList.remove('hidden');
        _psEl('btnPsFinishHud').classList.remove('hidden');
      }
    };

    if (waitDelay > 0) {
      _psShowWaitDelay(waitDelay, waitMsg, afterWait);
    } else {
      afterWait();
    }
  }, 1200);
}

// ── Wait-delay countdown popup ────────────────────────────────
function _psShowWaitDelay(seconds, message, onDone) {
  if (_psWaitInterval) { clearInterval(_psWaitInterval); _psWaitInterval = null; }

  const overlay     = _psEl('psWaitDelayOverlay');
  const msgEl       = _psEl('psWaitDelayMsg');
  const countdownEl = _psEl('psWaitCountdown');
  const barEl       = _psEl('psWaitBar');

  msgEl.textContent = message || 'Please wait before proceeding to the next step.';
  countdownEl.textContent = _psFmtSec(seconds);
  barEl.style.transition = 'none';
  barEl.style.width = '100%';
  overlay.classList.remove('hidden');
  _psEl('psSimulator')?.classList.add('ps-waiting');

  let remaining = seconds;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    barEl.style.transition = `width ${seconds}s linear`;
    barEl.style.width = '0%';
  }));

  _psWaitInterval = setInterval(() => {
    remaining--;
    countdownEl.textContent = _psFmtSec(remaining);
    if (remaining <= 0) {
      clearInterval(_psWaitInterval);
      _psWaitInterval = null;
      overlay.classList.add('hidden');
      _psEl('psSimulator')?.classList.remove('ps-waiting');
      onDone();
    }
  }, 1000);
}

function _psHighlightStep(idx) {
  if (!_psActiveRun) return;
  _psActiveRun.currentStepIdx = idx;
  const sc   = _psScenarios[_psActiveRun.scenarioId];
  _psRenderChecklist(sc);
  const step = sc?.steps?.[idx];
  if (!step) return;

  const stepScene = step.sceneId || '';
  if (stepScene !== _psCurrentSceneId) {
    _psLoadSimScene(stepScene, sc);
  }
  // Tidak lookAt — biar user menemukan hotspot sendiri
}

function _psRenderChecklist(sc) {
  const list = _psEl('psStepsList');
  if (!list || !_psActiveRun) return;

  _psEl('psChecklistTitle').textContent = sc.title;

  const reqSteps = (sc.steps || []).filter(s => s.required !== false);
  const doneReq  = _psActiveRun.stepResults.filter((r, i) =>
    sc.steps[i]?.required !== false && r.completed).length;
  const pct = reqSteps.length ? Math.round(doneReq / reqSteps.length * 100) : 100;

  _psEl('psProgressBar').style.width  = pct + '%';
  _psEl('psProgressText').textContent = `${doneReq} / ${reqSteps.length} required`;

  const hudTitle = _psEl('psSimHudTitle');
  const hudBar   = _psEl('psSimHudBar');
  const hudText  = _psEl('psSimHudText');
  if (hudTitle) hudTitle.textContent = sc.title;
  if (hudBar)   hudBar.style.width   = pct + '%';
  if (hudText)  hudText.textContent  = `${doneReq} / ${reqSteps.length} steps done`;

  list.innerHTML = (sc.steps || []).map((step, i) => {
    const result    = _psActiveRun.stepResults[i];
    const isCurrent = i === _psActiveRun.currentStepIdx;
    const undonePrev = _psGetUndonePrevSteps(i, sc);
    const hasWarning = undonePrev.length > 0;
    const execIcon   = step.execution === 'parallel' ? '⚡' : '';
    const cls = result.completed ? 'ps-cl-step done'
              : hasWarning      ? 'ps-cl-step warning'
              : isCurrent       ? 'ps-cl-step current'
                                : 'ps-cl-step';
    return `<div class="${cls}" data-idx="${i}" title="${hasWarning ? 'Some previous steps are not done — proceeding will deduct score' : 'Click to navigate'}">
      <div class="ps-cl-num">${result.completed ? '✓' : (hasWarning ? '⚠' : (i + 1))}</div>
      <div class="ps-cl-body">
        <div class="ps-cl-title">${escapeHtml(step.title)}</div>
        ${execIcon ? `<div class="ps-cl-hint">${execIcon} Parallel step</div>` : ''}
        ${hasWarning ? `<div class="ps-cl-hint ps-cl-hint-warn">⚠ ${undonePrev.length} previous step(s) not done</div>` : ''}
        ${result.wrongAttempts > 0
          ? `<div class="ps-cl-hint">⚠ ${result.wrongAttempts} wrong attempt(s)</div>` : ''}
      </div>
      ${step.required === false ? '<span class="ps-cl-optional">opt</span>' : ''}
    </div>`;
  }).join('');

  list.querySelectorAll('.ps-cl-step').forEach(elm =>
    elm.addEventListener('click', () => {
      if (_psWaitInterval) {
        const box = _psEl('psWaitDelayOverlay')?.querySelector('.ps-wait-box');
        if (box) {
          box.style.animation = 'ps-shake .3s ease';
          setTimeout(() => { box.style.animation = ''; }, 350);
        }
        return;
      }
      const idx  = parseInt(elm.dataset.idx);
      const step = sc.steps[idx];
      if (!step) return;
      const undone = _psGetUndonePrevSteps(idx, sc);
      if (undone.length) {
        _psShowStepWarning(undone, () => {
          _psHighlightStep(idx);
          _psShowTaskPopup(step, idx);
        });
        return;
      }
      _psHighlightStep(idx);
      _psShowTaskPopup(step, idx);
    }));
}

async function psFinishSimulation() {
  if (!_psActiveRun) return;
  _psStopTimer();
  if (_psWaitInterval) { clearInterval(_psWaitInterval); _psWaitInterval = null; }
  _psEl('psWaitDelayOverlay').classList.add('hidden');
  _psEl('psTimeLimitWarning').classList.add('hidden');
  _psEl('psSimulator')?.classList.remove('ps-waiting');

  const sc = _psScenarios[_psActiveRun.scenarioId];
  _psActiveRun.endTime = new Date().toISOString();

  const steps    = sc.steps || [];
  const reqSteps = steps.filter((s, i) => s.required !== false);
  const doneReq  = _psActiveRun.stepResults.filter((r, i) =>
    steps[i]?.required !== false && r.completed).length;

  let score = reqSteps.length ? Math.round(doneReq / reqSteps.length * 100) : 100;
  const wrongTotal = _psActiveRun.stepResults.reduce((a, r) => a + (r.wrongAttempts || 0), 0);
  const penalty    = sc.grading?.wrongPenalty ?? 0;
  score = Math.max(0, score - wrongTotal * penalty);

  const seqPenalty = sc.grading?.sequencePenalty ?? 0;
  const outOfOrder = _psActiveRun.stepResults.filter((r, i) =>
    r.completed && steps[i]?.required !== false &&
    steps[i]?.execution !== 'parallel' && r.inOrder === false
  ).length;
  score = Math.max(0, score - outOfOrder * seqPenalty);

  if (_psActiveRun.timedOut && sc.timing?.limitMinutes) {
    const timePenalty = sc.grading?.timePenalty ?? 0;
    score = Math.max(0, score - timePenalty);
  }

  _psActiveRun.outOfOrderCount = outOfOrder;
  _psActiveRun.score  = score;
  const timedOutFail = _psActiveRun.timedOut && !!sc.timing?.limitMinutes;
  _psActiveRun.passed = !timedOutFail && score >= (sc.grading?.passingScore ?? 80);

  await _psSaveRun({ ..._psActiveRun });
  renderPsEvaluation();
  _psShowResultScreen(_psActiveRun, sc);
}

function _psShowResultScreen(run, sc) {
  const steps   = sc.steps || [];
  const doneReq = run.stepResults.filter((r, i) => steps[i]?.required !== false && r.completed).length;
  const totReq  = steps.filter(s => s.required !== false).length;
  const wrong   = run.stepResults.reduce((a, r) => a + (r.wrongAttempts || 0), 0);

  _psEl('psResultTitle').textContent   = run.timedOut ? '⌛ Time Limit Exceeded' : (run.passed ? '🎉 Procedure Passed!' : '❌ Did Not Pass');
  _psEl('psResultScore').textContent   = run.score + '%';
  _psEl('psResultScore').className     = 'ps-result-score ' + (run.passed ? 'pass' : 'fail');
  const outOfOrder = run.outOfOrderCount || 0;
  _psEl('psResultSummary').textContent =
    `${run.timedOut ? 'Time limit exceeded. Auto-submitted. ' : ''}Completed ${doneReq} of ${totReq} required steps.${
      wrong > 0 ? ` ${wrong} wrong action(s) incurred deductions.` : ''}${
      outOfOrder > 0 ? ` ${outOfOrder} sequential step(s) completed out of order.` : ''}`;

  _psEl('psResultDetails').innerHTML = steps.map((step, i) => {
    const r = run.stepResults[i];
    const isSeq = !step.execution || step.execution === 'sequential';
    const outOfSeq = r.completed && isSeq && r.inOrder === false;
    return `<div class="ps-result-step ${r.completed ? 'done' : 'miss'}">
      <span class="ps-res-icon">${r.completed ? '✓' : '✗'}</span>
      <span class="ps-res-name">${escapeHtml(step.title)}</span>
      ${r.wrongAttempts ? `<span class="ps-res-wrong">⚠ ${r.wrongAttempts} wrong</span>` : ''}
      ${outOfSeq ? `<span class="ps-res-wrong">⚠ out of sequence</span>` : ''}
      ${step.required === false ? '<span class="ps-cl-optional">optional</span>' : ''}
    </div>`;
  }).join('');

  _psEl('psResultOverlay').classList.remove('hidden');
}

function psAbandonSimulation() {
  _psStopTimer();
  if (_psWaitInterval) { clearInterval(_psWaitInterval); _psWaitInterval = null; }
  _psEl('psSimulator')?.classList.remove('ps-waiting');
  _psEl('psStepWarnModal')?.classList.add('hidden');
  if (_psViewer) { try { _psViewer.destroy(); } catch (e) {} _psViewer = null; }
  _psActiveRun = null;
  _psEl('psSimulator').classList.add('hidden');
  _psEl('psScenarioGrid').classList.remove('hidden');
  _psEl('btnPsFinish').classList.add('hidden');
  _psEl('psTaskPopup').classList.add('hidden');
  _psEl('psResultOverlay').classList.add('hidden');
  _psEl('psWaitDelayOverlay').classList.add('hidden');
  _psEl('psTimeLimitWarning').classList.add('hidden');
  renderPsScenarioList();
}

// ── Evaluation tab ────────────────────────────────────────────
function renderPsEvaluation() {
  const body       = _psEl('psEvalBody');
  const filter     = _psEl('psEvalScenarioFilter');
  const userFilter = _psEl('psEvalUserFilter');
  if (!body) return;

  const me    = _psMe();
  const admin = _psIsAdmin();

  if (filter) {
    const cur = filter.value;
    filter.innerHTML = '<option value="">All Scenarios</option>' +
      Object.values(_psScenarios).map(sc =>
        `<option value="${escapeHtml(sc.id)}" ${cur === sc.id ? 'selected' : ''}>${escapeHtml(sc.title)}</option>`
      ).join('');
    if (cur) filter.value = cur;
  }

  if (userFilter) {
    if (!admin) {
      userFilter.style.display = 'none';
    } else {
      userFilter.style.display = '';
      const curUser = userFilter.value;
      const users = [...new Set(_psRuns.map(r => r.username))].sort();
      userFilter.innerHTML = '<option value="">All Users</option>' +
        users.map(u =>
          `<option value="${escapeHtml(u)}" ${curUser === u ? 'selected' : ''}>${escapeHtml(u)}</option>`
        ).join('');
      if (curUser) userFilter.value = curUser;
    }
  }

  const selSc   = filter?.value || '';
  const selUser = (admin && userFilter?.value) ? userFilter.value : '';

  let runs = admin ? [..._psRuns] : _psRuns.filter(r => r.username === me);
  if (selSc)   runs = runs.filter(r => r.scenarioId === selSc);
  if (selUser) runs = runs.filter(r => r.username   === selUser);

  if (!runs.length) {
    body.innerHTML = `<div class="ps-empty"><div class="ps-empty-icon">📊</div><p>No simulation runs yet.</p></div>`;
    return;
  }

  body.innerHTML = `<table class="ps-eval-table">
    <thead><tr>
      ${admin ? '<th>User</th>' : ''}
      <th>Scenario</th><th>Date</th><th>Duration</th>
      <th>Score</th><th>Result</th><th></th>
    </tr></thead>
    <tbody>
      ${runs.map(r => {
        const sc  = _psScenarios[r.scenarioId];
        const dur = r.endTime ? _psDuration(r.startTime, r.endTime) : '—';
        return `<tr>
          ${admin ? `<td>${escapeHtml(r.username)}</td>` : ''}
          <td>${escapeHtml(sc?.title || r.scenarioId)}</td>
          <td>${new Date(r.startTime).toLocaleString()}</td>
          <td>${dur}</td>
          <td class="${r.passed ? 'ps-score-pass' : 'ps-score-fail'} ps-score-cell">${r.score}%</td>
          <td><span class="ps-chip ${r.passed ? 'pass' : 'fail'}">${r.passed ? 'PASSED' : 'FAILED'}</span></td>
          <td style="white-space:nowrap">
            <button type="button" class="btnSecondary ps-btn-detail" data-run-id="${escapeHtml(r.id)}">Details</button>
            ${admin ? `<button type="button" class="btnDanger ps-btn-del-run" data-run-id="${escapeHtml(r.id)}">🗑</button>` : ''}
          </td>
        </tr>`;
      }).join('')}
    </tbody>
  </table>`;

  body.querySelectorAll('.ps-btn-detail').forEach(btn =>
    btn.addEventListener('click', () => _psShowRunDetail(btn.dataset.runId)));

  if (admin) {
    body.querySelectorAll('.ps-btn-del-run').forEach(btn =>
      btn.addEventListener('click', () => _psDeleteRun(btn.dataset.runId)));
  }
}

function _psDuration(start, end) {
  const ms = new Date(end) - new Date(start);
  if (ms < 0) return '—';
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${s % 60}s` : `${s}s`;
}

function _psShowRunDetail(runId) {
  _psDetailRunId = runId;
  const run = _psRuns.find(r => r.id === runId);
  if (!run) return;
  const sc    = _psScenarios[run.scenarioId];
  const steps = sc?.steps || [];

  _psEl('psDetailTitle').textContent = `Run Detail — ${sc?.title || run.scenarioId}`;
  _psEl('psDetailBody').innerHTML = `
    <div class="ps-detail-header">
      <div><strong>User:</strong> ${escapeHtml(run.username)}</div>
      <div><strong>Started:</strong> ${new Date(run.startTime).toLocaleString()}</div>
      <div><strong>Duration:</strong> ${run.endTime ? _psDuration(run.startTime, run.endTime) : 'Left early'}</div>
      <div><strong>Score:</strong> <span class="${run.passed ? 'ps-score-pass' : 'ps-score-fail'}">${run.score}%</span></div>
      <div><strong>Result:</strong> <span class="ps-chip ${run.passed ? 'pass' : 'fail'}">${run.passed ? 'PASSED' : 'FAILED'}</span></div>
      ${run.outOfOrderCount > 0 ? `<div><strong>Out-of-sequence steps:</strong> ${run.outOfOrderCount}</div>` : ''}
    </div>
    <table class="ps-detail-table">
      <thead><tr>
        <th>#</th><th>Step</th><th>Required</th><th>Completed</th><th>Wrong Attempts</th><th>Sequence</th>
      </tr></thead>
      <tbody>
        ${(run.stepResults || []).map((r, i) => {
          const step  = steps[i];
          const isSeq = !step?.execution || step?.execution === 'sequential';
          const seqLabel = !r.completed ? '—'
            : !isSeq ? 'Parallel'
            : r.inOrder === false ? '⚠ Out of order'
            : '✓ In order';
          return `
          <tr class="${r.completed ? '' : 'ps-miss-row'}">
            <td>${i + 1}</td>
            <td>${escapeHtml(step?.title || r.stepId)}</td>
            <td>${step?.required === false ? 'Optional' : 'Required'}</td>
            <td>${r.completed ? '✓ Yes' : '✗ No'}</td>
            <td>${r.wrongAttempts || 0}</td>
            <td class="${r.inOrder === false ? 'ps-score-fail' : ''}">${seqLabel}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>`;

  _psEl('psDetailModal').classList.remove('hidden');
}

// ── Admin – Manage Scenarios ──────────────────────────────────
function renderPsManage() {
  const cards = _psEl('psManageCards');
  if (!cards || !_psIsAdmin()) return;

  const scenarios = Object.values(_psScenarios);
  if (!scenarios.length) {
    cards.innerHTML = `<div class="ps-empty">
      <div class="ps-empty-icon">⚙</div>
      <p>No scenarios yet. Click <strong>+ New Scenario</strong> to create one.</p>
    </div>`;
    return;
  }

  cards.innerHTML = scenarios.map(sc => `
    <div class="ps-manage-card">
      <div class="ps-manage-info">
        <strong>${escapeHtml(sc.title)}</strong>
        ${sc.description ? `<span class="ps-manage-desc">${escapeHtml(sc.description)}</span>` : ''}
        <div class="ps-manage-meta">
          <span>📍 ${[...new Set((sc.steps || []).map(s => s.sceneId).filter(Boolean))].map(id => escapeHtml(_psFindScene(id)?.title || id)).join(', ') || '—'}</span>
          <span>🔢 ${sc.steps?.length || 0} steps</span>
          <span>✅ Pass: ${sc.grading?.passingScore ?? 80}%</span>
          <span>👥 ${(sc.enrolled || []).length} enrolled</span>
        </div>
      </div>
      <div class="ps-manage-actions">
        <button type="button" class="btnSecondary ps-btn-ed" data-id="${escapeHtml(sc.id)}">✏ Edit</button>
        <button type="button" class="btnDanger ps-btn-del" data-id="${escapeHtml(sc.id)}">🗑 Delete</button>
      </div>
    </div>`).join('');

  cards.querySelectorAll('.ps-btn-ed').forEach(btn =>
    btn.addEventListener('click', () => openScenarioEditor(btn.dataset.id)));
  cards.querySelectorAll('.ps-btn-del').forEach(btn =>
    btn.addEventListener('click', async () => {
      const title = _psScenarios[btn.dataset.id]?.title || '';
      if (!(await atlasConfirm({ message: `Skenario "${title}" akan dihapus. Tindakan ini tidak bisa dibatalkan.` }))) return;
      try {
        const result = await _psDeleteScenario(btn.dataset.id);
        if (result.status === 'success') {
          renderPsManage();
          renderPsScenarioList();
        }
        atlasToast.respond(result, 'Skenario gagal dihapus.');
      } catch (e) { atlasToast.connectionError('menghapus skenario'); }
    }));
}

// ── Scenario editor ───────────────────────────────────────────
function openScenarioEditor(id) {
  if (!_psIsAdmin()) return;
  const existing = id ? _psScenarios[id] : null;
  _psEditingSc = existing ? {
    ...existing,
    steps:    JSON.parse(JSON.stringify(existing.steps || [])),
    enrolled: [...(existing.enrolled || [])]
  } : {
    id:        _psId(),
    title:     '',
    description: '',
    steps:     [],
    grading:   { passingScore: 80, wrongPenalty: 5 },
    enrolled:  [],
    createdBy: _psMe() || 'admin',
    createdAt: new Date().toISOString()
  };

  _psEl('psEditorHeading').textContent = id ? 'Edit Scenario' : 'New Scenario';
  _psEl('psEdTitle').value      = _psEditingSc.title;
  _psEl('psEdDesc').value       = _psEditingSc.description || '';
  _psEl('psEdPassScore').value  = _psEditingSc.grading?.passingScore  ?? 80;
  _psEl('psEdPenalty').value    = _psEditingSc.grading?.wrongPenalty  ?? 5;
  _psEl('psEdSeqPenalty').value = _psEditingSc.grading?.sequencePenalty ?? 20;
  _psEl('psEdTimeLimit').value  = _psEditingSc.timing?.limitMinutes ?? '';
  _psEl('psEdCheckpoint').value = _psEditingSc.timing?.checkpointMinutes ?? '';
  _psEl('psEdTimePenalty').value = _psEditingSc.grading?.timePenalty ?? 20;

  _psRenderEnrollPanel();
  _psRenderEditorSteps();

  _psEl('psManageList').classList.add('hidden');
  _psEl('psScenarioEditor').classList.remove('hidden');

  // Snapshot kondisi awal editor → dipakai deteksi no-change (hanya skenario lama)
  _psEditingExisting = !!existing;
  _psCaptureScenarioBaseline();

  if (!_psUsers.length) {
    _psLoadUsers().then(() => {
      _psRenderEnrollPanel();
      _psCaptureScenarioBaseline();   // daftar enroll baru terisi setelah user dimuat
    });
  }
}

// Snapshot payload skenario apa adanya saat editor dibuka.
function _psCaptureScenarioBaseline() {
  _psScenarioBaseline = _psEditingExisting ? JSON.stringify(_psCollectScenarioForm()) : null;
}

function _psRenderEnrollPanel() {
  const wrap = _psEl('psEnrollList');
  if (!wrap || !_psEditingSc) return;
  const enrolled = _psEditingSc.enrolled || [];
  if (!_psUsers.length) {
    wrap.innerHTML = `<div class="hint">No approved users found.</div>`;
    return;
  }
  wrap.innerHTML = _psUsers.map(u => `
    <label class="ps-enroll-item">
      <input type="checkbox" value="${escapeHtml(u.username)}" ${enrolled.includes(u.username) ? 'checked' : ''} />
      ${escapeHtml(u.username)}
    </label>`).join('');
}

function _psRenderEditorSteps() {
  const list = _psEl('psEdStepsList');
  if (!list) return;
  const steps = _psEditingSc?.steps || [];

  if (!steps.length) {
    list.innerHTML = `<div class="ps-empty-steps">No steps yet. Click <strong>Add Step</strong> below.</div>`;
    return;
  }

  list.innerHTML = steps.map((step, i) => `
    <div class="ps-ed-step">
      <div class="ps-ed-step-head">
        <span class="ps-ed-step-num">${i + 1}</span>
        <div class="ps-ed-step-info">
          <span class="ps-ed-step-name">${escapeHtml(step.title || 'Untitled step')}</span>
          <span class="ps-ed-step-meta">
            ${step.execution === 'parallel'
              ? `<span class="ps-exec-badge parallel">⚡ Parallel</span>`
              : `<span class="ps-exec-badge sequential">🔒 Sequential</span>`}
            ${step.sceneId
              ? ` 📍 ${escapeHtml(_psFindScene(step.sceneId)?.title || step.sceneId)}`
              : ''}
            ${step.hotspot
              ? ` &nbsp;·&nbsp; pitch ${step.hotspot.pitch?.toFixed(1)}° / yaw ${step.hotspot.yaw?.toFixed(1)}°`
              : ''}
            &nbsp;·&nbsp; ${step.tasks?.length || 0} task button(s)
            ${step.required === false ? '&nbsp;·&nbsp; <em>optional</em>' : ''}
            ${step.waitDelay ? `&nbsp;·&nbsp; ⏳ ${_psFmtSec(step.waitDelay)} wait` : ''}
          </span>
        </div>
        <div class="ps-ed-step-btns">
          ${i > 0
            ? `<button type="button" class="ps-btn-icon ps-step-up" data-idx="${i}" title="Move up">↑</button>` : ''}
          ${i < steps.length - 1
            ? `<button type="button" class="ps-btn-icon ps-step-dn" data-idx="${i}" title="Move down">↓</button>` : ''}
          <button type="button" class="btnSecondary ps-step-edit" data-idx="${i}">✏ Edit</button>
          <button type="button" class="btnDanger ps-step-del" data-idx="${i}">🗑</button>
        </div>
      </div>
    </div>`).join('');

  list.querySelectorAll('.ps-step-edit').forEach(btn =>
    btn.addEventListener('click', () => openStepEditor(parseInt(btn.dataset.idx))));
  list.querySelectorAll('.ps-step-del').forEach(btn =>
    btn.addEventListener('click', () => {
      _psEditingSc.steps.splice(parseInt(btn.dataset.idx), 1);
      _psRenderEditorSteps();
    }));
  list.querySelectorAll('.ps-step-up').forEach(btn =>
    btn.addEventListener('click', () => {
      const i = parseInt(btn.dataset.idx);
      [_psEditingSc.steps[i - 1], _psEditingSc.steps[i]] =
        [_psEditingSc.steps[i], _psEditingSc.steps[i - 1]];
      _psRenderEditorSteps();
    }));
  list.querySelectorAll('.ps-step-dn').forEach(btn =>
    btn.addEventListener('click', () => {
      const i = parseInt(btn.dataset.idx);
      [_psEditingSc.steps[i], _psEditingSc.steps[i + 1]] =
        [_psEditingSc.steps[i + 1], _psEditingSc.steps[i]];
      _psRenderEditorSteps();
    }));
}

// ── Step editor modal ─────────────────────────────────────────
function openStepEditor(idx) {
  if (!_psIsAdmin()) return;
  const isNew = idx < 0;
  _psEditStepIdx = isNew ? _psEditingSc.steps.length : idx;

  const step = isNew ? {
    id:           _psId(),
    order:        _psEditingSc.steps.length + 1,
    title:        '',
    instructions: '',
    hotspot:      null,
    tasks:        [],
    required:     true,
    execution:    'sequential'
  } : JSON.parse(JSON.stringify(_psEditingSc.steps[idx]));

  if (isNew) _psEditingSc.steps.push(step);
  else       _psEditingSc.steps[idx] = step;
  _psEditingStep = _psEditingSc.steps[_psEditStepIdx];

  _psEl('psStepEdModalTitle').textContent = isNew ? 'Add Step' : 'Edit Step';
  _psEl('psStepEdTitle').value       = step.title || '';
  _psEl('psStepEdInstr').value       = step.instructions || '';
  _psEl('psStepEdRequired').checked  = step.required !== false;
  _psEl('psStepEdExecution').value   = step.execution || 'sequential';
  _psEl('psStepEdHsPitch').value     = step.hotspot?.pitch ?? '';
  _psEl('psStepEdHsYaw').value       = step.hotspot?.yaw   ?? '';
  _psEl('psStepEdWaitDelay').value   = step.waitDelay ?? '';
  _psEl('psStepEdWaitMsg').value     = step.waitMessage ?? '';

  const sceneSel = _psEl('psStepEdScene');
  const list = (typeof scenesData !== 'undefined' && Array.isArray(scenesData)) ? scenesData : [];
  sceneSel.innerHTML = '<option value="">— Select panorama scene —</option>' +
    list.map(s => {
      const id = String(s.id);
      const label = (s.scene_id ? s.scene_id + ' — ' : '') + (s.title || ('#' + id)) + (s.area ? ` (${s.area})` : '');
      return `<option value="${escapeHtml(id)}" ${id === String(step.sceneId || '') ? 'selected' : ''}>${escapeHtml(label)}</option>`;
    }).join('');

  _psRenderTasksEditor();
  _psEl('psStepEdModal').classList.remove('hidden');
}

// Ambil nilai input yang sedang diketik ke model sebelum daftar di-render ulang,
// supaya menambah/menghapus baris tidak membuang isian yang belum disimpan.
function _psSyncTasksEditor() {
  if (!_psEditingStep) return;
  const rows = document.querySelectorAll('#psTaskEdList .ps-task-ed-row');
  rows.forEach((row, i) => {
    const task = _psEditingStep.tasks[i];
    if (!task) return;
    task.label    = row.querySelector('.ps-task-ed-label')?.value ?? task.label;
    task.correct  = !!row.querySelector('.ps-task-ed-correct')?.checked;
    task.feedback = row.querySelector('.ps-task-ed-feedback')?.value ?? task.feedback;
  });
}

function _psRenderTasksEditor() {
  const list = _psEl('psTaskEdList');
  if (!list) return;
  const tasks = _psEditingStep?.tasks || [];

  if (!tasks.length) {
    list.innerHTML = `<div class="ps-empty-steps" style="margin:8px 0">No task buttons yet. Click <strong>Add Task</strong>.</div>`;
    return;
  }

  list.innerHTML = tasks.map((t, i) => `
    <div class="ps-task-ed-row" data-idx="${i}">
      <input class="ps-task-ed-label" type="text" placeholder="Button label (e.g. Open Valve)"
             value="${escapeHtml(t.label || '')}" />
      <label class="ps-task-correct-lbl" title="Clicking this button is the correct action">
        <input type="checkbox" class="ps-task-ed-correct" ${t.correct ? 'checked' : ''} />
        <span>Correct action</span>
      </label>
      <input class="ps-task-ed-feedback" type="text"
             placeholder="Feedback shown when clicked (optional)"
             value="${escapeHtml(t.feedback || '')}" />
      <button type="button" class="btnDanger ps-task-del-btn" data-idx="${i}" title="Remove">🗑</button>
    </div>`).join('');

  list.querySelectorAll('.ps-task-del-btn').forEach(btn =>
    btn.addEventListener('click', () => {
      _psSyncTasksEditor();
      _psEditingStep.tasks.splice(parseInt(btn.dataset.idx), 1);
      _psRenderTasksEditor();
    }));
}

function psAddTaskRow() {
  if (!_psEditingStep) return;
  _psSyncTasksEditor();
  _psEditingStep.tasks.push({ id: _psId(), label: '', correct: false, feedback: '' });
  _psRenderTasksEditor();
  const rows = document.querySelectorAll('.ps-task-ed-row');
  if (rows.length) rows[rows.length - 1].querySelector('.ps-task-ed-label')?.focus();
}

function psSaveStepEditor() {
  const step = _psEditingStep;
  step.title        = _psEl('psStepEdTitle').value.trim();
  step.instructions = _psEl('psStepEdInstr').value.trim();
  step.required     = _psEl('psStepEdRequired').checked;
  step.execution    = _psEl('psStepEdExecution').value || 'sequential';
  step.sceneId      = _psEl('psStepEdScene').value;
  const waitDelaySec = parseInt(_psEl('psStepEdWaitDelay').value);
  step.waitDelay    = (!isNaN(waitDelaySec) && waitDelaySec > 0) ? waitDelaySec : null;
  step.waitMessage  = _psEl('psStepEdWaitMsg').value.trim() || null;

  const pitch = parseFloat(_psEl('psStepEdHsPitch').value);
  const yaw   = parseFloat(_psEl('psStepEdHsYaw').value);
  step.hotspot = (!isNaN(pitch) && !isNaN(yaw)) ? { pitch, yaw } : null;

  step.tasks = [];
  document.querySelectorAll('.ps-task-ed-row').forEach(row => {
    const label    = row.querySelector('.ps-task-ed-label')?.value?.trim();
    const correct  = row.querySelector('.ps-task-ed-correct')?.checked;
    const feedback = row.querySelector('.ps-task-ed-feedback')?.value?.trim();
    if (label) step.tasks.push({ id: _psId(), label, correct: !!correct, feedback: feedback || '' });
  });

  if (!step.title) { atlasToast.warning('Judul langkah wajib diisi.'); return; }

  _psEditingSc.steps[_psEditStepIdx] = step;
  _psEl('psStepEdModal').classList.add('hidden');
  _psRenderEditorSteps();
}

// ── Hotspot pick modal ────────────────────────────────────────
function psOpenPickModal() {
  const sceneId = _psEl('psStepEdScene').value;
  const scene   = _psFindScene(sceneId);
  if (!scene) {
    atlasToast.warning('Pilih scene panorama untuk langkah ini terlebih dahulu.');
    return;
  }

  if (_psPickViewer) { try { _psPickViewer.destroy(); } catch (e) {} _psPickViewer = null; }
  _psEl('psPickModal').classList.remove('hidden');

  const curPitch = parseFloat(_psEl('psStepEdHsPitch').value) || 0;
  const curYaw   = parseFloat(_psEl('psStepEdHsYaw').value)   || 0;

  _psPickViewer = pannellum.viewer('psPickPanoDiv', {
    type:              'equirectangular',
    escapeHTML:        true,
    panorama:          scene.panorama,
    yaw:               curYaw,
    pitch:             curPitch,
    hfov:              parseFloat(scene.h_fov) || 110,
    northOffset:       parseFloat(scene.north_offset) || 0,
    autoLoad:          true,
    showZoomCtrl:      false,
    showFullscreenCtrl: false
  });
}

function psClosePickModal() {
  if (_psPickViewer) { try { _psPickViewer.destroy(); } catch (e) {} _psPickViewer = null; }
  _psEl('psPickModal').classList.add('hidden');
}

function psHandlePickCapture() {
  if (!_psPickViewer) return;
  const pitch = _psPickViewer.getPitch().toFixed(2);
  const yaw   = _psPickViewer.getYaw().toFixed(2);
  _psEl('psStepEdHsPitch').value = pitch;
  _psEl('psStepEdHsYaw').value   = yaw;
  psClosePickModal();
}

// ── Save scenario form ────────────────────────────────────────
// Kumpulkan isi form editor + daftar langkah menjadi payload skenario.
// Fungsi yang sama dipakai untuk snapshot awal (deteksi no-change) dan untuk
// POST, jadi perbandingan JSON persis terhadap payload yang akan dikirim.
function _psCollectScenarioForm() {
  const sc = _psEditingSc;
  const limitVal = parseInt(_psEl('psEdTimeLimit').value);
  const checkVal = parseInt(_psEl('psEdCheckpoint').value);
  return {
    id:          sc.id,
    title:       _psEl('psEdTitle').value.trim(),
    description: _psEl('psEdDesc').value.trim(),
    steps:       sc.steps || [],
    grading: {
      passingScore:    parseInt(_psEl('psEdPassScore').value)   || 80,
      wrongPenalty:    parseInt(_psEl('psEdPenalty').value)     || 0,
      sequencePenalty: parseInt(_psEl('psEdSeqPenalty').value)  || 0,
      timePenalty:     parseInt(_psEl('psEdTimePenalty').value) || 0
    },
    timing: {
      limitMinutes:      isNaN(limitVal) || !limitVal ? null : limitVal,
      checkpointMinutes: isNaN(checkVal) || !checkVal ? null : checkVal
    },
    enrolled: Array.from(
      document.querySelectorAll('#psEnrollList input:checked')).map(elm => elm.value)
  };
}

async function pseSaveScenario() {
  if (!_psIsAdmin() || !_psEditingSc) return;
  const payload = _psCollectScenarioForm();

  if (!payload.title) { atlasToast.warning('Judul skenario wajib diisi.'); return; }
  if (_psEditingExisting && JSON.stringify(payload) === _psScenarioBaseline) {
    atlasToast.noChange();
    return;
  }

  const sc = _psEditingSc;
  sc.title       = payload.title;
  sc.description = payload.description;
  sc.grading     = payload.grading;
  sc.timing      = payload.timing;
  sc.enrolled    = payload.enrolled;

  const btn = _psEl('btnPsEdSave');
  btn.disabled    = true;
  btn.textContent = 'Menyimpan…';
  try {
    const result = await _psSaveScenario(payload);
    if (result.status === 'success') {
      _psEl('psScenarioEditor').classList.add('hidden');
      _psEl('psManageList').classList.remove('hidden');
      renderPsManage();
      renderPsScenarioList();
      _psEditingExisting = false;
      _psScenarioBaseline = null;
    }
    atlasToast.respond(result, 'Skenario gagal disimpan.');
  } catch (e) {
    atlasToast.connectionError('menyimpan skenario');
  } finally {
    btn.disabled    = false;
    btn.textContent = '💾 Save Scenario';
  }
}

// ── PDF Download ──────────────────────────────────────────────
async function _psDownloadRunPdf() {
  const runId = _psDetailRunId;
  if (!runId) return;
  const run   = _psRuns.find(r => r.id === runId);
  if (!run) return;
  const sc    = _psScenarios[run.scenarioId];
  const steps = sc?.steps || [];

  if (!window.jspdf) {
    try { await _psLoadScript('lib/jspdf.umd.min.js'); }
    catch (e) { atlasToast.error('Gagal memuat pustaka PDF: ' + e.message); return; }
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const W = doc.internal.pageSize.getWidth();
  let y = 18;

  const addLine = (text, opts = {}) => {
    const { size = 11, bold = false, color = [30, 41, 59], indent = 0 } = opts;
    doc.setFontSize(size);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, W - 28 - indent);
    lines.forEach(line => {
      if (y > 275) { doc.addPage(); y = 18; }
      doc.text(line, 14 + indent, y);
      y += size * 0.45;
    });
    y += 2;
  };

  const addRule = () => {
    if (y > 275) { doc.addPage(); y = 18; }
    doc.setDrawColor(217, 225, 229);
    doc.line(14, y, W - 14, y);
    y += 4;
  };

  // Header bar
  doc.setFillColor(22, 48, 59);
  doc.rect(0, 0, W, 14, 'F');
  doc.setFontSize(13); doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 255, 255);
  doc.text('Simulation Run Report', 14, 9.5);
  doc.setFontSize(9); doc.setFont('helvetica', 'normal');
  doc.text('ATLAS 3SIXTY | Procedure Training Platform', W - 14, 9.5, { align: 'right' });
  y = 22;

  addLine(sc?.title || run.scenarioId, { size: 16, bold: true, color: [22, 48, 59] });
  addRule();

  const meta = [
    ['User',     run.username],
    ['Started',  new Date(run.startTime).toLocaleString()],
    ['Duration', run.endTime ? _psDuration(run.startTime, run.endTime) : 'Left early'],
    ['Score',    run.score + '%'],
    ['Result',   run.passed ? 'PASSED' : (run.timedOut ? 'TIMED OUT' : 'FAILED')],
    ...(run.timedOut ? [['Note', 'Auto-submitted: time limit exceeded']] : []),
    ...(run.outOfOrderCount > 0 ? [['Out-of-sequence', String(run.outOfOrderCount) + ' step(s)']] : [])
  ];
  meta.forEach(([k, v]) => {
    if (y > 275) { doc.addPage(); y = 18; }
    doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.setTextColor(22, 48, 59);
    doc.text(k + ':', 14, y);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 41, 59);
    doc.text(v, 58, y);
    y += 6;
  });
  y += 4;
  addRule();

  addLine('Step-by-Step Results', { size: 12, bold: true, color: [22, 48, 59] });

  run.stepResults.forEach((r, i) => {
    if (y > 268) { doc.addPage(); y = 18; }
    const step    = steps[i];
    const isSeq   = !step?.execution || step?.execution === 'sequential';
    const status  = r.completed ? 'DONE' : 'MISSED';
    // ASCII-only labels — font bawaan jsPDF tidak mendukung simbol Unicode
    const seqNote = !r.completed ? '' : !isSeq ? 'Parallel (any order)'
      : r.inOrder === false ? 'Sequential - OUT OF ORDER' : 'Sequential - in order';
    const statusColor = r.completed ? [47, 125, 91] : [184, 58, 58];
    doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.setTextColor(...statusColor);
    doc.text(`[${status}]`, 14, y);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(30, 41, 59);
    const title = `${i + 1}. ${step?.title || r.stepId}`;
    doc.text(title, 30, y);
    y += 5;
    const notes = [];
    if (seqNote)              notes.push(`Sequence: ${seqNote}`);
    if (r.wrongAttempts > 0) notes.push(`Wrong attempts: ${r.wrongAttempts}`);
    if (r.inOrder === false)  notes.push('Score deducted: out-of-sequence penalty applied');
    if (step?.waitDelay)      notes.push(`Wait delay required: ${_psFmtSec(step.waitDelay)}`);
    if (!r.completed)         notes.push('No points awarded for this step');
    notes.forEach(n => addLine(n, { size: 9, color: r.inOrder === false && n.startsWith('Score') ? [220, 38, 38] : [100, 116, 139], indent: 16 }));
    y += 1;
  });

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(148, 163, 184);
    doc.text(
      `Page ${p} of ${pageCount}  |  Generated ${new Date().toLocaleString()}`,
      W / 2, 290, { align: 'center' }
    );
    doc.text('Powered by RUVision', W - 14, 290, { align: 'right' });
  }

  const filename = `SimRun_${(sc?.title || run.scenarioId).replace(/[^a-z0-9]/gi, '_')}_${new Date(run.startTime).toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
}

function _psLoadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = () => reject(new Error(src));
    document.head.appendChild(s);
  });
}

document.addEventListener('DOMContentLoaded', _psInitWiring);

Object.defineProperty(window, '_psRuns',      { get: () => _psRuns });
Object.defineProperty(window, '_psScenarios', { get: () => _psScenarios });
