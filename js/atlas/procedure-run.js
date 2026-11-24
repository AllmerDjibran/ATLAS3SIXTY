// ==========================================
// SIMULASI PROSEDUR DI VIEWER (setara bagian simulator procedure-sim.js aplikasi).
// Peserta mengklik hotspot langkah lalu memilih tindakan; salah pilih menambah wrongAttempts, langkah yang
// diselesaikan sebelum langkah sebelumnya selesai dicatat tidak berurutan. Selesai atau waktu habis -> psScore
// -> save_run. Run yang belum selesai tidak disimpan (pindah layar diminta konfirmasi, muat ulang membuangnya).
// ==========================================
const AtlasProcedureRun = (() => {
  const V = AtlasViewer;
  let active = null;   // { scenario, run, awaiting, feedback, finished, result }
  let timer = 0, starting = false;
  const post = (json) => atlasApi('proceduresController.php', { method: 'POST', json });
  const serverNow = () => AtlasClock.now().getTime() + (active?.clockOffset || 0);

  async function start(scenario) {
    if (starting) return false;
    starting = true;
    const route = AtlasShell.current();
    try {
      const response = await post({ action: 'start_run', scenarioId: scenario.id });
      if (!atlasToast.respond(response) || AtlasShell.current() !== route) return false;
      const { run, serverNow: now } = response.data;
      AtlasShell.setLeaveGuard(null);
      active = {
        scenario: run.scenarioSnapshot, run, awaiting: null, feedback: null, finished: false, result: null,
        saved: false, busy: false, pendingChoice: null, error: '', launching: true,
        clockOffset: now - AtlasClock.now().getTime(), checkpointFired: false, checkpointMsg: null, wait: null,
      };
      V.queue({ sceneId: Number(active.scenario.steps[0].sceneId) });
      AtlasShell.go('viewer');
      return true;
    } finally { starting = false; }
  }
  const limitMs = () => (active.scenario.timing?.limitMinutes ? active.scenario.timing.limitMinutes * 60000 : null);
  const remainingMs = () => { const l = limitMs(); return l === null ? null : new Date(active.run.startTime).getTime() + l - serverNow(); };
  // Langkah bisa berada di scene berbeda; hotspot hanya tampil di scene langkahnya.
  const sceneIdOf = (st) => String(st?.sceneId ?? active?.scenario?.steps?.[0]?.sceneId ?? '');
  const inScene = (st) => !!active && sceneIdOf(st) === String(V.state.scene?.id ?? '');
  const sceneLabel = (st) => { const sc = V.state.scenes.find((x) => String(x.id) === sceneIdOf(st)); return sc ? `${sc.scene_id} · ${sc.title}` : (sceneIdOf(st) || 'Scene'); };
  const multiScene = () => new Set(active.scenario.steps.map(sceneIdOf)).size > 1;
  // Setelah langkah di scene ini selesai, buka scene langkah wajib berikutnya yang belum dikerjakan.
  function maybeAdvanceScene() {
    if (!active || active.finished || active.wait) return;
    const sc = active.scenario, res = active.run.stepResults;
    if (sc.steps.some((st, k) => st.required !== false && !res[k].completed && inScene(st))) return;
    const next = sc.steps.findIndex((st, k) => st.required !== false && !res[k].completed && !inScene(st));
    if (next === -1) return;
    const st = sc.steps[next];
    V.open(Number(sceneIdOf(st)), { yaw: Number(st.hotspot?.yaw || 0), pitch: Number(st.hotspot?.pitch || 0) });
  }

  // ---------- integrasi Viewer ----------
  V.on('mounted', () => {
    if (!active) return;
    active.launching = false;
    V.simulation = true;
    V.extraHotspots = (make) => active.scenario.steps.flatMap((st, i) => inScene(st)
      ? [make('step', { id: i, pitch: st.hotspot?.pitch, yaw: st.hotspot?.yaw }, String(i + 1), 'step' + (active.run.stepResults[i].completed ? ' done' : ''))]
      : []);
    V.extraMarks = () => active.scenario.steps.map((st, i) => ({ st, i })).filter(({ st }) => inScene(st)).map(({ st, i }) => ({ kind: 'step', yaw: Number(st.hotspot?.yaw || 0), label: String(i + 1) }));
    V.setInspector(panel);
    AtlasShell.setLeaveGuard(() => (active && !active.saved ? (active.finished ? 'The simulation result is not saved yet. Leaving gives up the chance to try saving again.' : 'The running simulation is not saved if you leave.') : null));
    clearInterval(timer);
    timer = setInterval(tick, 500);
  });
  V.on('unmounted', () => {
    clearInterval(timer); timer = 0;
    V.simulation = false; V.extraHotspots = null; V.extraMarks = null;
    if (active && !active.launching) active = null;
    AtlasShell.setLeaveGuard(null);
  });
  V.on('step-click', async (item) => {
    if (!active || active.finished || active.busy || active.pendingChoice) return;
    const current = active;
    // Selama jeda setelah langkah, klik langkah lain diabaikan dan pesan jeda bergetar (seperti aplikasi).
    if (active.wait) { const w = document.getElementById('runWait'); if (w) { w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake'); } return; }
    const i = item.id, sc = active.scenario, st = sc.steps[i], res = active.run.stepResults;
    res[i].visited = true;
    // Langkah wajib berurutan yang dikerjakan sebelum langkah wajib sebelumnya selesai: minta konfirmasi (psStepWarnModal).
    const early = st.required !== false && st.execution !== 'parallel' && !res[i].completed
      && sc.steps.slice(0, i).some((s, k) => s.required !== false && !res[k].completed);
    if (early && !(await atlasConfirm({ title: 'Confirm action', message: 'This action may affect your score. Continue if you are sure.', confirmText: 'Continue' }))) return;
    if (active !== current || active.finished || active.busy) return;
    active.awaiting = i; active.feedback = null;
    V.renderInspector();
  });

  function tick() {
    if (!active || active.finished || active.busy || active.pendingChoice) return;
    const now = serverNow();
    // Checkpoint: sekali per run, peringatan sisa waktu (timing.checkpointMinutes).
    const cp = active.scenario.timing?.checkpointMinutes, lim = active.scenario.timing?.limitMinutes;
    if (cp && lim && !active.checkpointFired && now - new Date(active.run.startTime).getTime() >= cp * 60000) {
      active.checkpointFired = true;
      active.checkpointMsg = `Checkpoint: ${atlasPlural(lim - cp, 'minute', 'minutes')} left to finish the procedure.`;
      atlasToast.warning(active.checkpointMsg);
      V.renderInspector();
      return;
    }
    if (active.wait) {
      const left = Math.ceil((active.wait.until - now) / 1000);
      if (left <= 0) { active.wait = null; V.renderInspector(); maybeAdvanceScene(); return; }
      const c = document.getElementById('runWaitCount'); if (c) c.textContent = atlasPlural(left, 'second', 'seconds');
    }
    const rem = remainingMs();
    const el = document.getElementById('runTimer');
    if (rem !== null && el) el.textContent = rem > 0 ? `Time left ${Math.floor(rem / 60000)}:${String(Math.floor((rem % 60000) / 1000)).padStart(2, '0')}` : 'Time is up';
    if (rem !== null && rem <= 0) finish(true);
  }

  function acceptResult(current, data) {
    current.run = data.run;
    current.clockOffset = data.serverNow - AtlasClock.now().getTime();
    if (data.run.state === 'complete') {
      current.finished = true; current.saved = true; current.result = data.run;
      clearInterval(timer);
      AtlasShell.setLeaveGuard(null);
      AtlasShell.dataChanged();
    }
  }

  async function choose(taskIdx) {
    if (!active || active.finished || active.busy) return;
    const current = active, i = current.awaiting, st = current.scenario.steps[i];
    if (!st || current.run.stepResults[i].completed) return;
    if (!current.pendingChoice) current.pendingChoice = { stepIndex: i, taskIndex: taskIdx, requestId: Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16)).join('') };
    current.busy = true; current.error = '';
    V.renderInspector();
    try {
      const r = await post({ action: 'choose_task', runId: current.run.id, ...current.pendingChoice });
      if (active !== current) return;
      if (r.status !== 'success') { current.error = atlasErrText(r, 'The action is not confirmed yet. Try again.'); return; }
      current.pendingChoice = null;
      acceptResult(current, r.data);
      current.feedback = r.data.feedback;
      if (current.run.stepResults[i].completed) {
        current.awaiting = null;
        if (current.run.waitUntil > serverNow()) current.wait = { until: current.run.waitUntil, msg: st.waitMessage || '' };
      }
      V.refreshHotspots();
      if (current.run.stepResults[i].completed && !current.wait) maybeAdvanceScene();
    } finally {
      current.busy = false;
      if (active === current) V.renderInspector();
    }
  }

  async function saveResult() {
    if (!active || active.busy || active.saved) return;
    const current = active;
    current.busy = true; current.error = '';
    V.renderInspector();
    try {
      const r = await post({ action: 'save_run', runId: current.run.id });
      if (active !== current) return;
      if (r.status !== 'success') { current.error = atlasErrText(r, 'The result is not saved yet. Try again.'); return; }
      acceptResult(current, r.data);
      atlasToast.respond(r);
    } finally {
      current.busy = false;
      if (active === current) V.renderInspector();
    }
  }

  function finish(timedOut) {
    if (!active || active.finished || active.busy || active.pendingChoice) return;
    active.finished = true;
    clearInterval(timer);
    active.result = { ...active.run, ...psScore(active.scenario, active.run.stepResults, timedOut), timedOut: !!timedOut };
    saveResult();
  }

  // Judul langkah ditampilkan bila diisi khusus (bukan "Step N"/"Langkah N" bawaan), diikuti instruksinya.
  const stepLabel = (s) => `${s.title && !/^(Langkah|Step) \d+$/.test(s.title.trim()) ? `<b>${escapeHtml(s.title)}</b> ` : ''}${escapeHtml(s.instructions || '')}`;

  // ---------- panel kanan ----------
  async function panel(el) {
    if (!active) { el.innerHTML = ''; return; }
    const current = active, sc = active.scenario, res = active.run.stepResults;
    if (active.finished) {
      const r = active.result, req = sc.steps.filter((s) => s.required !== false).length;
      const doneReq = res.filter((x, i) => sc.steps[i].required !== false && x.completed).length;
      const wrong = res.reduce((a, x) => a + x.wrongAttempts, 0);
      el.innerHTML = `<section id="runPanel"><div id="runResult">
        <p class="muted">${escapeHtml(sc.title)}</p>
        <div class="run-score"><span class="num">${r.score}%</span>${r.passed ? '<span class="pill pos">Passed</span>' : `<span class="pill neg">${r.timedOut ? 'Time is up' : 'Not passed'}</span>`}</div>
        <p role="status">${active.saved ? 'Result saved.' : active.busy ? 'Saving result...' : 'Result not saved yet; provisional score.'}</p>
        ${active.error ? `<p class="err" role="alert">${escapeHtml(active.error)}</p>` : ''}
        <p>${r.timedOut ? 'Time is up. ' : ''}${doneReq} of ${atlasPlural(req, 'required step', 'required steps')} completed.${wrong ? ` ${atlasPlural(wrong, 'wrong action choice', 'wrong action choices')}.` : ''}${r.outOfOrder ? ` ${atlasPlural(r.outOfOrder, 'step', 'steps')} out of order.` : ''}</p>
        <ol class="run-steps">${sc.steps.map((st, i) => `<li class="${res[i].completed ? 'done' : ''}"><span>${escapeHtml(st.instructions)}</span><span class="small muted">${res[i].completed ? (res[i].inOrder === false ? 'Done, out of order' : 'Done') : 'Not done'}${res[i].wrongAttempts ? ` · ${res[i].wrongAttempts} wrong` : ''}</span></li>`).join('')}</ol>
        <div class="sel-actions">${!active.saved ? `<button type="button" class="btn primary" id="runRetry" ${active.busy ? 'disabled' : ''}>Try saving again</button>` : ''}<button type="button" class="btn" id="runAgain" ${active.busy ? 'disabled' : ''}>Repeat</button><button type="button" class="btn" id="runBack">Back to Procedures</button></div>
      </div></section>`;
      el.querySelector('#runRetry')?.addEventListener('click', saveResult);
      el.querySelector('#runAgain').addEventListener('click', async () => {
        const current = active;
        if (!current.saved && !(await atlasConfirm({ title: 'Repeat without saving?', message: 'This result is not saved yet. You can try saving it again first.', confirmText: 'Repeat' }))) return;
        if (active === current) await start(current.scenario);
      });
      el.querySelector('#runBack').addEventListener('click', () => AtlasShell.go('prosedur'));
      return;
    }
    const i = active.awaiting, st = i === null ? null : sc.steps[i];
    const rem = remainingMs();
    const multi = multiScene();
    el.innerHTML = `<section id="runPanel">
      <div class="run-head"><span class="pill">Simulation</span><span id="runTimer" class="num muted">${rem === null ? 'No time limit' : ''}</span></div>
      <h2 class="sel-title">${escapeHtml(sc.title)}</h2>
      <p class="small muted">Click a step number in the panorama, then choose the correct action.${multi ? ' This scenario uses several scenes; click a step to go to its scene.' : ''}</p>
      ${active.checkpointMsg ? `<p class="run-checkpoint" id="runCheckpoint" role="status">${escapeHtml(active.checkpointMsg)}</p>` : ''}
      ${active.wait ? `<div class="run-wait" id="runWait" role="status"><b>Please wait</b>${active.wait.msg ? `<p>${escapeHtml(active.wait.msg)}</p>` : ''}<span class="num" id="runWaitCount">${atlasPlural(Math.max(1, Math.ceil((active.wait.until - serverNow()) / 1000)), 'second', 'seconds')}</span></div>` : ''}
      <ol class="run-steps">${sc.steps.map((s, k) => { const status = res[k].completed ? 'Done' : s.required === false ? 'Optional' : ''; return `<li class="${res[k].completed ? 'done' : ''}${k === i ? ' current' : ''}"><button type="button" class="link" data-look="${k}">${stepLabel(s)}</button><span class="small muted">${multi ? `${escapeHtml(sceneLabel(s))}${status ? ' · ' : ''}` : ''}${status}</span></li>`; }).join('')}</ol>
      ${st && inScene(st) ? `<div class="run-task"><h3 class="section-title">Step ${i + 1}: choose an action</h3><div id="runTasks" class="run-tasks">${st.tasks.map((t, j) => `<button type="button" class="btn" data-task="${j}" ${active.busy || active.pendingChoice ? 'disabled' : ''}>${escapeHtml(t.label)}</button>`).join('')}</div></div>`
        : st ? `<p class="small muted">Open scene ${escapeHtml(sceneLabel(st))} again to continue step ${i + 1}.</p>` : ''}
      ${active.feedback ? `<p id="runFeedback" class="${active.feedback.ok ? 'pos' : 'neg'}" role="status">${escapeHtml(active.feedback.text)}</p>` : ''}
      ${active.error ? `<p class="err" role="alert">${escapeHtml(active.error)}</p>` : ''}
      ${active.pendingChoice ? `<button type="button" class="btn" id="runActionRetry" ${active.busy ? 'disabled' : ''}>${active.busy ? 'Recording action...' : 'Try sending the action again'}</button>` : ''}
      <div class="sel-actions"><button type="button" class="btn primary" id="runFinish" ${active.busy || active.pendingChoice ? 'disabled' : ''}>Finish simulation</button><button type="button" class="btn text danger" id="runCancel" ${active.busy ? 'disabled' : ''}>Cancel</button></div>
    </section>`;
    el.querySelector('#runActionRetry')?.addEventListener('click', () => choose(active.pendingChoice.taskIndex));
    el.querySelectorAll('[data-task]').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.task))));
    el.querySelectorAll('[data-look]').forEach((b) => b.addEventListener('click', () => {
      const s = sc.steps[Number(b.dataset.look)], yaw = Number(s.hotspot?.yaw || 0), pitch = Number(s.hotspot?.pitch || 0);
      if (inScene(s)) V.lookAt(yaw, pitch);
      else V.open(Number(sceneIdOf(s)), { yaw, pitch });
    }));
    el.querySelector('#runFinish').addEventListener('click', async () => {
      const left = sc.steps.filter((s, k) => s.required !== false && !res[k].completed).length;
      if (left && !(await atlasConfirm({ title: 'Finish now?', message: `${atlasPlural(left, 'required step is', 'required steps are')} not done and will lower the score.`, confirmText: 'Finish' }))) return;
      if (active === current) finish(false);
    });
    el.querySelector('#runCancel').addEventListener('click', async () => {
      if (!(await atlasConfirm({ title: 'Cancel simulation?', message: 'This simulation result will not be saved.', confirmText: 'Cancel simulation', danger: true }))) return;
      if (active !== current) return;
      active = null; AtlasShell.setLeaveGuard(null); location.hash = '#prosedur';
    });
    tick();
  }

  return {
    start,
    current: () => (active ? { scenario: active.scenario, run: active.run, finished: active.finished } : null),
  };
})();
window.AtlasProcedureRun = AtlasProcedureRun;
