// ==========================================
// SIMULASI PROSEDUR DI VIEWER (setara bagian simulator procedure-sim.js aplikasi).
// Peserta mengklik hotspot langkah lalu memilih tindakan; salah pilih menambah wrongAttempts, langkah yang
// diselesaikan sebelum langkah sebelumnya selesai dicatat tidak berurutan. Selesai atau waktu habis -> psScore
// -> save_run. Run yang belum selesai tidak disimpan (pindah layar diminta konfirmasi, muat ulang membuangnya).
// ==========================================
const AtlasProcedureRun = (() => {
  const V = AtlasViewer;
  let active = null;   // { scenario, run, awaiting, feedback, finished, result }
  let timer = 0;
  const psId = () => 'ps_' + AtlasClock.now().getTime() + '_' + Math.random().toString(36).slice(2, 7);

  function start(scenario) {
    active = {
      scenario: structuredClone(scenario), awaiting: null, feedback: null, finished: false, result: null,
      checkpointFired: false, checkpointMsg: null, wait: null,   // wait = { until (ms), msg } selama jeda setelah langkah
      run: { id: psId(), scenarioId: scenario.id, startTime: AtlasClock.now().toISOString(), endTime: null,
        stepResults: scenario.steps.map((s) => ({ stepId: s.id, visited: false, completed: false, wrongAttempts: 0, completedOrder: null, inOrder: null })) },
    };
    V.queue({ sceneId: Number(scenario.steps[0].sceneId) });
    location.hash = '#viewer';
  }
  const limitMs = () => (active.scenario.timing?.limitMinutes ? active.scenario.timing.limitMinutes * 60000 : null);
  const remainingMs = () => { const l = limitMs(); return l === null ? null : new Date(active.run.startTime).getTime() + l - AtlasClock.now().getTime(); };

  // ---------- integrasi Viewer ----------
  V.on('mounted', () => {
    if (!active || active.finished) { active = null; return; }
    V.simulation = true;
    V.extraHotspots = (make) => active.scenario.steps.map((st, i) => make('step', { id: i, pitch: st.hotspot?.pitch, yaw: st.hotspot?.yaw }, String(i + 1), 'step' + (active.run.stepResults[i].completed ? ' done' : '')));
    V.extraMarks = () => active.scenario.steps.map((st, i) => ({ kind: 'step', yaw: Number(st.hotspot?.yaw || 0), label: String(i + 1) }));
    V.setInspector(panel);
    AtlasShell.setLeaveGuard(() => (active && !active.finished ? 'Simulasi yang sedang berjalan tidak disimpan bila Anda keluar.' : null));
    clearInterval(timer);
    timer = setInterval(tick, 500);
  });
  V.on('unmounted', () => {
    clearInterval(timer); timer = 0;
    V.simulation = false; V.extraHotspots = null; V.extraMarks = null;
    if (active && !active.finished) active = null;   // keluar di tengah run: tidak disimpan
    AtlasShell.setLeaveGuard(null);
  });
  V.on('step-click', async (item) => {
    if (!active || active.finished) return;
    // Selama jeda setelah langkah, klik langkah lain diabaikan dan pesan jeda bergetar (seperti aplikasi).
    if (active.wait) { const w = document.getElementById('runWait'); if (w) { w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake'); } return; }
    const i = item.id, sc = active.scenario, st = sc.steps[i], res = active.run.stepResults;
    res[i].visited = true;
    // Langkah wajib berurutan yang dikerjakan sebelum langkah wajib sebelumnya selesai: minta konfirmasi (psStepWarnModal).
    const early = st.required !== false && st.execution !== 'parallel' && !res[i].completed
      && sc.steps.slice(0, i).some((s, k) => s.required !== false && !res[k].completed);
    if (early && !(await atlasConfirm({ title: 'Konfirmasi tindakan', message: 'Tindakan ini bisa memengaruhi nilai penilaian Anda. Lanjutkan bila Anda yakin.', confirmText: 'Lanjutkan' }))) return;
    if (!active || active.finished) return;
    active.awaiting = i; active.feedback = null;
    V.renderInspector();
  });

  function tick() {
    if (!active || active.finished) return;
    const now = AtlasClock.now().getTime();
    // Checkpoint: sekali per run, peringatan sisa waktu (timing.checkpointMinutes).
    const cp = active.scenario.timing?.checkpointMinutes, lim = active.scenario.timing?.limitMinutes;
    if (cp && lim && !active.checkpointFired && now - new Date(active.run.startTime).getTime() >= cp * 60000) {
      active.checkpointFired = true;
      active.checkpointMsg = `Checkpoint: sisa ${lim - cp} menit untuk menyelesaikan prosedur.`;
      atlasToast.warning(active.checkpointMsg);
      V.renderInspector();
      return;
    }
    if (active.wait) {
      const left = Math.ceil((active.wait.until - now) / 1000);
      if (left <= 0) { active.wait = null; V.renderInspector(); return; }
      const c = document.getElementById('runWaitCount'); if (c) c.textContent = `${left} detik`;
    }
    const rem = remainingMs();
    const el = document.getElementById('runTimer');
    if (rem !== null && el) el.textContent = rem > 0 ? `Sisa waktu ${Math.floor(rem / 60000)}:${String(Math.floor((rem % 60000) / 1000)).padStart(2, '0')}` : 'Waktu habis';
    if (rem !== null && rem <= 0) finish(true);
  }

  function choose(taskIdx) {
    const i = active.awaiting, st = active.scenario.steps[i], res = active.run.stepResults[i], task = st.tasks[taskIdx];
    if (!task || res.completed) return;
    if (!task.correct) {
      res.wrongAttempts++;
      active.feedback = { ok: false, text: task.feedback || 'Tindakan ini tidak sesuai prosedur.' };
    } else {
      res.completed = true;
      res.completedOrder = active.run.stepResults.filter((r) => r.completed).length;
      res.inOrder = st.execution === 'parallel' ? true : active.run.stepResults.slice(0, i).every((r) => r.completed);
      active.feedback = { ok: true, text: task.feedback || 'Benar.' };
      active.awaiting = null;
      if (Number(st.waitDelay) > 0) active.wait = { until: AtlasClock.now().getTime() + Number(st.waitDelay) * 1000, msg: st.waitMessage || '' };
      V.refreshHotspots();
    }
    V.renderInspector();
  }

  async function finish(timedOut) {
    if (!active || active.finished) return;
    active.finished = true;
    clearInterval(timer);
    const sc = active.scenario, run = active.run;
    run.endTime = AtlasClock.now().toISOString();
    const s = psScore(sc, run.stepResults, timedOut);
    Object.assign(run, { score: s.score, passed: s.passed, timedOut: !!timedOut, outOfOrder: s.outOfOrder });
    active.result = run;
    AtlasShell.setLeaveGuard(null);
    V.renderInspector();
    const r = await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'save_run', run } });
    atlasToast.respond(r);
    AtlasShell.dataChanged();
  }

  // Judul langkah ditampilkan bila diisi khusus (bukan "Langkah N" bawaan), diikuti instruksinya.
  const stepLabel = (s) => `${s.title && !/^Langkah \d+$/.test(s.title.trim()) ? `<b>${escapeHtml(s.title)}</b> ` : ''}${escapeHtml(s.instructions || '')}`;

  // ---------- panel kanan ----------
  async function panel(el) {
    if (!active) { el.innerHTML = ''; return; }
    const sc = active.scenario, res = active.run.stepResults;
    if (active.finished) {
      const r = active.result, req = sc.steps.filter((s) => s.required !== false).length;
      const doneReq = res.filter((x, i) => sc.steps[i].required !== false && x.completed).length;
      const wrong = res.reduce((a, x) => a + x.wrongAttempts, 0);
      el.innerHTML = `<section id="runPanel"><div id="runResult">
        <p class="muted">${escapeHtml(sc.title)}</p>
        <div class="run-score"><span class="num">${r.score}%</span>${r.passed ? '<span class="pill pos">Lulus</span>' : `<span class="pill neg">${r.timedOut ? 'Waktu habis' : 'Belum lulus'}</span>`}</div>
        <p>${r.timedOut ? 'Waktu habis, hasil dikirim otomatis. ' : ''}${doneReq} dari ${req} langkah wajib selesai.${wrong ? ` ${wrong} kali salah pilih tindakan.` : ''}${r.outOfOrder ? ` ${r.outOfOrder} langkah tidak berurutan.` : ''}</p>
        <ol class="run-steps">${sc.steps.map((st, i) => `<li class="${res[i].completed ? 'done' : ''}"><span>${escapeHtml(st.instructions)}</span><span class="small muted">${res[i].completed ? (res[i].inOrder === false ? 'Selesai, tidak berurutan' : 'Selesai') : 'Belum selesai'}${res[i].wrongAttempts ? ` · ${res[i].wrongAttempts} salah` : ''}</span></li>`).join('')}</ol>
        <div class="sel-actions"><button type="button" class="btn primary" id="runAgain">Ulangi</button><button type="button" class="btn" id="runBack">Kembali ke Prosedur</button></div>
      </div></section>`;
      el.querySelector('#runAgain').addEventListener('click', () => { const s2 = active.scenario; active = null; start(s2); AtlasShell.refresh(); });
      el.querySelector('#runBack').addEventListener('click', () => { active = null; location.hash = '#prosedur'; });
      return;
    }
    const i = active.awaiting, st = i === null ? null : sc.steps[i];
    const rem = remainingMs();
    el.innerHTML = `<section id="runPanel">
      <div class="run-head"><span class="pill">Simulasi</span><span id="runTimer" class="num muted">${rem === null ? 'Tanpa batas waktu' : ''}</span></div>
      <h2 class="sel-title">${escapeHtml(sc.title)}</h2>
      <p class="small muted">Klik nomor langkah di panorama, lalu pilih tindakan yang benar.</p>
      ${active.checkpointMsg ? `<p class="run-checkpoint" id="runCheckpoint" role="status">${escapeHtml(active.checkpointMsg)}</p>` : ''}
      ${active.wait ? `<div class="run-wait" id="runWait" role="status"><b>Mohon tunggu</b>${active.wait.msg ? `<p>${escapeHtml(active.wait.msg)}</p>` : ''}<span class="num" id="runWaitCount">${Math.max(1, Math.ceil((active.wait.until - AtlasClock.now().getTime()) / 1000))} detik</span></div>` : ''}
      <ol class="run-steps">${sc.steps.map((s, k) => `<li class="${res[k].completed ? 'done' : ''}${k === i ? ' current' : ''}"><button type="button" class="link" data-look="${k}">${stepLabel(s)}</button><span class="small muted">${res[k].completed ? 'Selesai' : s.required === false ? 'Opsional' : ''}</span></li>`).join('')}</ol>
      ${st ? `<div class="run-task"><h3 class="section-title">Langkah ${i + 1}: pilih tindakan</h3><div id="runTasks" class="run-tasks">${st.tasks.map((t, j) => `<button type="button" class="btn" data-task="${j}">${escapeHtml(t.label)}</button>`).join('')}</div></div>` : ''}
      ${active.feedback ? `<p id="runFeedback" class="${active.feedback.ok ? 'pos' : 'neg'}" role="status">${escapeHtml(active.feedback.text)}</p>` : ''}
      <div class="sel-actions"><button type="button" class="btn primary" id="runFinish">Selesaikan simulasi</button><button type="button" class="btn text danger" id="runCancel">Batalkan</button></div>
    </section>`;
    tick();
    el.querySelectorAll('[data-task]').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.task))));
    el.querySelectorAll('[data-look]').forEach((b) => b.addEventListener('click', () => { const s = sc.steps[Number(b.dataset.look)]; V.lookAt(Number(s.hotspot.yaw), Number(s.hotspot.pitch)); }));
    el.querySelector('#runFinish').addEventListener('click', async () => {
      const left = sc.steps.filter((s, k) => s.required !== false && !res[k].completed).length;
      if (left && !(await atlasConfirm({ title: 'Selesaikan sekarang?', message: `${left} langkah wajib belum selesai dan akan mengurangi skor.`, confirmText: 'Selesaikan' }))) return;
      finish(false);
    });
    el.querySelector('#runCancel').addEventListener('click', async () => {
      if (!(await atlasConfirm({ title: 'Batalkan simulasi?', message: 'Hasil simulasi ini tidak disimpan.', confirmText: 'Batalkan simulasi', danger: true }))) return;
      active = null; AtlasShell.setLeaveGuard(null); location.hash = '#prosedur';
    });
  }

  return {
    start,
    current: () => (active ? { scenario: active.scenario, run: active.run, finished: active.finished } : null),
  };
})();
window.AtlasProcedureRun = AtlasProcedureRun;
