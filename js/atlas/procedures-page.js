// ==========================================
// PROSEDUR (setara partials/procedurePage.php + procedure-sim.js aplikasi): daftar skenario, evaluasi
// (langkah tempat peserta pertama salah, run terakhir), editor skenario (admin) dengan langkah yang ditaruh
// di panorama, dan tombol mulai simulasi (procedure-run.js).
// ==========================================
(() => {
  let sel = null;
  let draft = null;          // skenario yang sedang diedit (bertahan saat pindah ke Viewer untuk memilih titik)
  let psq = '', evalUser = '';   // pencarian skenario dan filter peserta di evaluasi
  const psId = () => 'ps_' + AtlasClock.now().getTime() + '_' + Math.random().toString(36).slice(2, 7);
  const dur = (a, b) => { const s = Math.max(0, Math.round((new Date(b) - new Date(a)) / 1000)); return `${Math.floor(s / 60)} m ${String(s % 60).padStart(2, '0')} d`; };
  const localDT = (iso) => { const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return atlasFmt.dateTime(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`); };

  async function render(sheet) {
    const [sr, rr, sc] = await Promise.all([atlasApi('proceduresController.php?what=scenarios'), atlasApi('proceduresController.php?what=runs'), atlasApi('getScenes.php')]);
    if (!sheet.isConnected) return;
    const scenarios = atlasRequire(sr), runs = atlasRequire(rr), scenes = atlasRequire(sc).slice().sort((a, b) => a.id - b.id);
    if (draft) {
      const users = AtlasShell.isAdmin() ? atlasRequire(await atlasApi('proceduresController.php?what=users')) : [];
      if (!sheet.isConnected) return;
      return renderEditor(sheet, scenes, users);
    }
    for (const run of runs) {
      if (!scenarios.some((s) => s.id === run.scenarioId)) scenarios.push({ ...(run.scenarioSnapshot || { id: run.scenarioId, title: `Skenario ${run.scenarioId} (versi tidak diketahui)`, steps: [] }), archived: true });
    }
    if (!scenarios.some((s) => s.id === sel)) sel = scenarios[0] ? scenarios[0].id : null;
    const admin = AtlasShell.isAdmin();
    const since = new Date(AtlasClock.now().getTime() - 30 * 86400000);
    const recent = runs.filter((r) => new Date(r.startTime) >= since);
    let worst = null;
    scenarios.forEach((p) => {
      const rs = runs.filter((r) => r.scenarioId === p.id && r.scenarioSnapshot?.version === p.version && p.version);
      p.steps.forEach((_, i) => { const n = rs.filter((r) => psFirstProblem(r.stepResults, p.steps) === i).length; if (n && (!worst || n > worst.n)) worst = { p, i, n }; });
    });
    const p = scenarios.find((x) => x.id === sel);
    const shown = psq ? scenarios.filter((x) => x.title.toLowerCase().includes(psq.trim().toLowerCase())) : scenarios;
    const runsOf = (id) => runs.filter((r) => r.scenarioId === id).sort((a, b) => String(b.startTime).localeCompare(String(a.startTime)));
    const pRuns = p ? runsOf(p.id) : [];
    const evalUsers = [...new Set(pRuns.map((r) => r.username))].sort();
    if (!evalUsers.includes(evalUser)) evalUser = '';
    const sceneOf = (sc2) => scenes.find((s) => String(s.id) === String(sc2.steps[0]?.sceneId)) || null;
    const stepSceneIds = (sc2) => [...new Set(sc2.steps.map((st) => String(st.sceneId ?? sc2.steps[0]?.sceneId ?? '')))];
    sheet.innerHTML = `<div class="view">
      <div class="title-row">
        <div><h1>Prosedur</h1><p class="sub">${recent.length} run dalam 30 hari, ${recent.filter((r) => r.passed).length} lulus.${worst ? ` <strong>Langkah ${worst.i + 1} di ${escapeHtml(worst.p.title)} paling sering salah (${worst.n} kali).</strong>` : ''}</p></div>
        <div class="actions">${admin ? '<button type="button" class="btn" id="psNew" data-requires="admin">Skenario baru</button>' : ''}</div>
      </div>
      ${scenarios.length ? `<div class="split" style="grid-template-columns:340px minmax(0,1fr)">
        <div><div class="toolbar"><div class="filter">${atlasIcon('cari')}<label class="sr" for="psQ">Cari skenario</label><input id="psQ" placeholder="Cari judul skenario" value="${escapeHtml(psq)}" autocomplete="off"></div></div>
        <p class="muted" id="psEmpty" ${shown.length ? 'hidden' : ''}>Tidak ada skenario yang cocok dengan "${escapeHtml(psq.trim())}".</p>
        <table class="data" id="psTable" ${shown.length ? '' : 'hidden'}><thead><tr><th>Skenario</th><th class="num">Lulus</th></tr></thead><tbody>
          ${shown.map((x) => { const rs = runs.filter((r) => r.scenarioId === x.id); const s = sceneOf(x); const ids = stepSceneIds(x); return `<tr class="row-link" tabindex="0" data-sel="${escapeHtml(x.id)}" aria-selected="${x.id === sel}"><td>${escapeHtml(x.title)}<span class="line2">${x.steps.length} langkah${ids.length > 1 ? ` · ${ids.length} scene` : s ? ` · <span class="plate">${escapeHtml(s.scene_id)}</span>` : ''}</span></td><td class="num">${rs.filter((r) => r.passed).length}<span class="muted"> / ${rs.length}</span></td></tr>`; }).join('')}
        </tbody></table></div>
        ${p ? detailHtml(p, evalUser ? pRuns.filter((r) => r.username === evalUser) : pRuns, sceneOf(p), admin, evalUsers, scenes) : ''}
      </div>` : `<div class="empty"><span class="grow">Belum ada skenario simulasi.${admin ? ' Buat skenario pertama, lalu taruh langkah-langkahnya di panorama.' : ''}</span>${admin ? '<button type="button" class="btn sm primary" id="psFirst" data-requires="admin">Skenario baru</button>' : ''}</div>`}
    </div>`;
    wire(sheet, scenarios, runs, scenes);
    if (p) {
      const used = stepSceneIds(p);
      sheet.querySelectorAll('#psHorizons [data-hz]').forEach((block) => {
        const scn = scenes.find((x) => String(x.id) === block.dataset.hz) || null;
        atlasHorizon(block.querySelector('[data-horizon]'), {
          marks: p.steps.map((st, i) => ({ scene: String(st.sceneId ?? p.steps[0]?.sceneId ?? ''), kind: 'step', yaw: Number(st.hotspot?.yaw || 0), label: String(i + 1) })).filter((m) => m.scene === block.dataset.hz),
          fov: scn ? { yaw: Number(scn.default_yaw || 0), width: 90 } : null,
          northOffset: scn ? scn.north_offset : null,
          big: true,
          label: `Posisi hotspot langkah ${p.title}${used.length > 1 && scn ? ` di scene ${scn.scene_id}` : ''}`,
        });
      });
    }
  }

  function detailHtml(p, rs, s, admin, evalUsers, scenes) {
    const versionRuns = rs.filter((r) => p.version && r.scenarioSnapshot?.version === p.version);
    const fails = p.steps.map((_, i) => versionRuns.filter((r) => psFirstProblem(r.stepResults, p.steps) === i).length);
    const top = Math.max(0, ...fails);
    const g = p.grading || {}, lim = p.timing?.limitMinutes;
    const sceneOfId = (id) => scenes.find((x) => String(x.id) === String(id)) || null;
    const stepSceneId = (st) => String(st.sceneId ?? p.steps[0]?.sceneId ?? '');
    const used = [...new Set(p.steps.map(stepSceneId))];
    const multi = used.length > 1;
    const sceneText = multi ? `${used.length} scene: ${used.map((id) => sceneOfId(id)?.scene_id || id).join(', ')}` : (s ? `${s.scene_id} · ${s.title}` : 'Scene tidak ditemukan');
    const ready = p.steps.length > 0 && used.every((id) => sceneOfId(id));
    return `<div class="detail-col">
      <section class="panel">
        <div class="panel-head"><h2>${escapeHtml(p.title)}</h2><span class="muted">${escapeHtml(sceneText)}</span>
          <span class="right">${admin ? `<button type="button" class="btn text danger" id="psDelete" data-requires="admin">Hapus</button><button type="button" class="btn" id="psEdit" data-requires="admin">Ubah</button>` : ''}<button type="button" class="btn primary" id="psStart" data-id="${escapeHtml(p.id)}" ${ready ? '' : 'disabled'}>Mulai simulasi</button></span></div>
        <div class="panel-body">
          ${p.description ? `<p style="margin-bottom:8px">${escapeHtml(p.description)}</p>` : ''}
          <p class="muted" style="margin-bottom:12px">Lulus bila skor ${g.passingScore ?? 80}% atau lebih${lim ? ` dalam ${lim} menit` : ''}. Salah pilih tindakan −${g.wrongPenalty ?? 0}%, langkah tidak berurutan −${g.sequencePenalty ?? 0}%${lim ? `, waktu habis −${g.timePenalty ?? 0}%` : ''}.</p>
          <div id="psHorizons" class="ps-horizons">${used.map((id) => {
            const scn = sceneOfId(id);
            return `<div class="ps-hz-block" data-hz="${escapeHtml(id)}">${multi ? `<p class="small muted">${escapeHtml(scn ? `${scn.scene_id} · ${scn.title}` : 'Scene tidak ditemukan')}</p>` : ''}<div data-horizon></div></div>`;
          }).join('')}</div>
          <div class="steps-head"><span>Langkah</span><span class="num">Yaw</span><span class="num">Peserta pertama salah di sini</span></div>
          <ol class="steps" id="psSteps">${p.steps.map((st, i) => { const n = fails[i]; const scn = sceneOfId(stepSceneId(st)); return `<li><span>${multi && scn ? `<span class="plate">${escapeHtml(scn.scene_id)}</span> ` : ''}${escapeHtml(st.instructions || st.title || '')}${st.required === false ? ' <span class="pill">opsional</span>' : ''}</span><span class="num muted">${Math.round(Number(st.hotspot?.yaw || 0))}°</span>
            <span class="bar-cell">${n ? `<span class="num${n === top ? '' : ' muted'}">${n} dari ${versionRuns.length}</span>` : '<span class="dash">0</span>'}<span class="track" aria-hidden="true"><i style="width:${versionRuns.length ? n / versionRuns.length * 100 : 0}%;${n === top && n ? 'background:var(--chart-1)' : ''}"></i></span></span></li>`; }).join('')}</ol>
        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>Run terakhir</h2><span class="muted">${rs.length} run, ${rs.filter((r) => r.passed).length} lulus</span>
          ${admin && evalUsers.length ? `<span class="right"><label class="sr" for="psEvalUser">Peserta</label><select class="select sm" id="psEvalUser"><option value="">Semua pengguna</option>${evalUsers.map((u) => `<option value="${escapeHtml(u)}" ${u === evalUser ? 'selected' : ''}>${escapeHtml(u)}</option>`).join('')}</select></span>` : ''}</div>
        <div class="panel-body">${rs.length ? `<table class="data" id="psRuns"><thead><tr><th>Peserta</th><th class="num">Waktu</th><th class="num">Durasi</th><th class="num">Skor</th><th>Langkah pertama salah</th><th>Hasil</th><th></th></tr></thead><tbody>
          ${rs.map((r) => { const steps = r.scenarioSnapshot?.steps || p.steps; const f = psFirstProblem(r.stepResults, steps); const stale = r.scenarioSnapshot?.version && p.version && r.scenarioSnapshot.version !== p.version; return `<tr><td>${escapeHtml(r.username)}</td><td class="num nowrap">${escapeHtml(localDT(r.startTime))}</td><td class="num nowrap">${r.endTime ? dur(r.startTime, r.endTime) : '-'}</td><td class="num">${r.score}%</td>
            <td>${f === -1 ? '<span class="dash">-</span>' : `${f + 1}. <span class="muted">${escapeHtml(steps[f]?.instructions || '')}</span>`}</td>
            <td>${r.passed ? '<span class="pill pos">Lulus</span>' : `<span class="pill neg">${r.timedOut ? 'Waktu habis' : 'Belum lulus'}</span>`}${stale ? ' <span class="pill">versi lama</span>' : ''}</td>
            <td class="row-acts"><button type="button" class="btn sm text" data-run-pdf="${escapeHtml(r.id)}" aria-label="Unduh PDF hasil run ${escapeHtml(r.username)}" title="Unduh PDF hasil run">PDF</button>${admin ? `<button type="button" class="btn sm text danger" data-del-run="${escapeHtml(r.id)}" data-requires="admin">Hapus</button>` : ''}</td></tr>`; }).join('')}
        </tbody></table>` : '<p class="muted">Belum ada run. Mulai simulasi untuk mencatat hasil pertama.</p>'}</div>
      </section>
    </div>`;
  }

  function wire(sheet, scenarios, runs, scenes) {
    sheet.querySelectorAll('#psTable tr[data-sel]').forEach((tr) => {
      const go = () => { sel = tr.dataset.sel; AtlasShell.refresh(); };
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    const newDraft = () => { draft = { id: '', title: '', description: '', sceneId: scenes[0] ? String(scenes[0].id) : '', grading: { passingScore: 80, wrongPenalty: 5, sequencePenalty: 20, timePenalty: 20 }, timing: { limitMinutes: 5 }, enrolledIds: [], enrollmentScope: 'all', steps: [] }; AtlasShell.refresh(); };
    ['#psNew', '#psFirst'].forEach((id) => { const b = sheet.querySelector(id); if (b) b.addEventListener('click', newDraft); });
    const p = scenarios.find((x) => x.id === sel);
    const edit = sheet.querySelector('#psEdit');
    if (edit) edit.addEventListener('click', () => { draft = structuredClone({ ...p, sceneId: p.steps[0]?.sceneId || (scenes[0] ? String(scenes[0].id) : ''), enrolledIds: (p.enrolledIds || []).map(Number) }); AtlasShell.refresh(); });
    const del = sheet.querySelector('#psDelete');
    if (del) del.addEventListener('click', async () => {
      const ok = await atlasConfirm({ title: 'Hapus skenario?', message: `"${p.title}" dihapus. Hasil run yang sudah tercatat tetap ada.`, confirmText: 'Hapus skenario', danger: true });
      if (!ok) return;
      const r = await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'delete_scenario', id: p.id } });
      if (atlasToast.respond(r)) { sel = null; AtlasShell.dataChanged(); AtlasShell.refresh(); }
    });
    sheet.querySelectorAll('[data-del-run]').forEach((b) => b.addEventListener('click', async () => {
      const ok = await atlasConfirm({ title: 'Hapus hasil simulasi?', message: 'Hasil run ini dihapus dari evaluasi.', confirmText: 'Hapus hasil', danger: true });
      if (!ok) return;
      const r = await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'delete_run', id: b.dataset.delRun } });
      if (atlasToast.respond(r)) AtlasShell.refresh();
    }));
    const start = sheet.querySelector('#psStart');
    if (start) start.addEventListener('click', () => AtlasProcedureRun.start(p));
    const qi = sheet.querySelector('#psQ');
    if (qi) qi.addEventListener('input', async () => { psq = qi.value; await AtlasShell.refresh(); const n = document.getElementById('psQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
    const eu = sheet.querySelector('#psEvalUser');
    if (eu) eu.addEventListener('change', () => { evalUser = eu.value; AtlasShell.refresh(); });
    sheet.querySelectorAll('[data-run-pdf]').forEach((b) => b.addEventListener('click', () => runPdf(p, runs.find((r) => r.id === b.dataset.runPdf))));
  }

  // PDF hasil satu run (setara _psDownloadRunPdf aplikasi): teks A4 dengan ringkasan dan status tiap langkah.
  async function runPdf(p, r) {
    if (!p || !r) return;
    try {
      await atlasEnsureLib('pdf');
    } catch (e) {
      atlasToast.show('error', 'PDF gagal dibuat. Coba lagi.');
      return;
    }
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    let y = 18;
    const line = (text, size = 10, bold = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size);
      doc.splitTextToSize(String(text), 180).forEach((l) => { if (y > 282) { doc.addPage(); y = 18; } doc.text(l, 15, y); y += size * 0.5; });
    };
    const snap = r.scenarioSnapshot, steps = snap?.steps || p.steps;
    line('Hasil simulasi prosedur', 14, true); y += 2;
    line(snap?.title || p.title, 12, true); y += 1;
    line(`Peserta: ${r.username}`);
    line(`Mulai: ${localDT(r.startTime)}`);
    line(`Selesai: ${r.endTime ? localDT(r.endTime) : '-'}`);
    line(`Skor: ${r.score}%`);
    line(`Hasil: ${r.passed ? 'Lulus' : 'Tidak lulus'}`);
    line(`Waktu habis: ${r.timedOut ? 'ya' : 'tidak'}`);
    if (snap?.version && p.version && snap.version !== p.version) line('Catatan: hasil ini memakai definisi skenario versi lama.');
    y += 3; line('Langkah', 12, true); y += 1;
    steps.forEach((st, i) => {
      const x = (r.stepResults || [])[i] || {};
      line(`${i + 1}. ${st.instructions || st.title || ''}`, 10, true);
      line(`Status: ${x.completed ? 'Selesai' : 'Belum selesai'}  |  Salah pilih: ${x.wrongAttempts || 0}  |  Urutan: ${x.completed ? (x.inOrder === false ? 'tidak berurutan' : 'berurutan') : '-'}`);
      y += 1;
    });
    const d = new Date(r.startTime), pad = (n) => String(n).padStart(2, '0');
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    atlasDownload(`Hasil_${p.id}_${String(r.username).replace(/[^A-Za-z0-9._-]/g, '_')}_${date}.pdf`, doc.output('blob'), 'application/pdf');
    atlasToast.success('PDF hasil simulasi berhasil diunduh.');
  }

  // ---------- editor ----------
  function renderEditor(sheet, scenes, users) {
    const d = draft;
    sheet.innerHTML = `<div class="view" style="max-width:1100px">
      <form id="psForm" novalidate>
        <div class="title-row"><div><div class="crumb"><span>Prosedur</span><span>/</span><span>${d.id ? 'Ubah' : 'Baru'}</span></div><h1>${d.id ? `Ubah ${escapeHtml(d.title)}` : 'Skenario baru'}</h1>
          <p class="sub">Setiap langkah punya instruksi, pilihan tindakan (satu yang benar), scene, dan titik di panorama yang diklik peserta.</p></div></div>
        <div class="form-grid">
          <div class="field full"><label for="ps-title">Judul skenario</label><input class="input" id="ps-title" value="${escapeHtml(d.title)}" autocomplete="off"></div>
          <div class="field full"><label for="ps-desc">Deskripsi</label><textarea class="input" id="ps-desc" rows="2">${escapeHtml(d.description || '')}</textarea></div>
          <div class="field"><label for="ps-limit">Batas waktu (menit)</label><input class="input" id="ps-limit" inputmode="numeric" value="${escapeHtml(d.timing?.limitMinutes ?? '')}" placeholder="Tanpa batas" aria-describedby="ps-limit-h"><span class="hint" id="ps-limit-h">Kosongkan bila tanpa batas waktu.</span></div>
          <div class="field"><label for="ps-check">Peringatan checkpoint (menit)</label><input class="input" id="ps-check" inputmode="numeric" value="${escapeHtml(d.timing?.checkpointMinutes ?? '')}" placeholder="Tanpa checkpoint" aria-describedby="ps-check-h"><span class="hint" id="ps-check-h">Peserta diberi peringatan sisa waktu pada menit ini. Harus lebih kecil dari batas waktu.</span></div>
          <div class="field"><label for="ps-pass">Nilai lulus (%)</label><input class="input" id="ps-pass" inputmode="numeric" value="${escapeHtml(d.grading?.passingScore ?? 80)}"></div>
          <div class="field"><label for="ps-wrong">Potongan salah pilih (%)</label><input class="input" id="ps-wrong" inputmode="numeric" value="${escapeHtml(d.grading?.wrongPenalty ?? 5)}"></div>
          <div class="field"><label for="ps-seq">Potongan tidak berurutan (%)</label><input class="input" id="ps-seq" inputmode="numeric" value="${escapeHtml(d.grading?.sequencePenalty ?? 20)}"></div>
          <div class="field"><label for="ps-time">Potongan waktu habis (%)</label><input class="input" id="ps-time" inputmode="numeric" value="${escapeHtml(d.grading?.timePenalty ?? 20)}"></div>
        </div>
        ${users.length ? `<fieldset class="rp-checks ps-enroll" id="ps-enroll" aria-describedby="ps-enroll-h"><legend class="label">Pengguna terdaftar</legend><span class="hint" id="ps-enroll-h">Kosongkan agar semua pengguna bisa menjalankan skenario ini.${d.enrollmentNeedsReview ? ` Daftar lama memakai username sehingga tidak lagi berlaku; tentukan ulang peserta di sini.` : ''}</span>
          ${users.map((u) => `<label class="check"><input type="checkbox" value="${escapeHtml(u.id)}" ${(d.enrolledIds || []).includes(Number(u.id)) ? 'checked' : ''}> ${escapeHtml(u.username)}</label>`).join('')}</fieldset>` : ''}
        <h2 class="section-title" style="margin-top:28px">Langkah</h2>
        <p class="hint" style="margin:-6px 0 12px">Setiap langkah boleh berada di scene berbeda. Langkah baru langsung ditambahkan di bawah tanpa memuat ulang halaman.</p>
        <div id="psStepsEd">${d.steps.map((st, i) => stepHtml(st, i, d.steps.length, scenes)).join('') || '<p class="muted">Belum ada langkah.</p>'}</div>
        <button type="button" class="btn" id="psAddStep" style="margin-top:12px">${atlasIcon('plus', 14)}Tambah langkah</button>
        <span class="err" id="psForm-err" role="alert" hidden></span>
        <div class="form-foot"><span class="grow"></span><button type="button" class="btn" id="psCancel">Batal</button><button type="submit" class="btn primary">Simpan skenario</button></div>
      </form></div>`;
    wireEditor(sheet, scenes);
  }
  function stepHtml(st, i, n, scenes) {
    const name = `ps-correct-${i}`;
    const curScene = String(st.sceneId ?? draft.sceneId ?? scenes[0]?.id ?? '');
    const sceneOpts = scenes.map((s) => `<option value="${escapeHtml(s.id)}" ${String(s.id) === curScene ? 'selected' : ''}>${escapeHtml(s.scene_id)}  ${escapeHtml(s.title)}</option>`).join('');
    return `<fieldset class="step-ed" data-step="${i}"><legend>Langkah ${i + 1}</legend>
      <div class="field"><label for="ps-title-${i}">Judul langkah</label><input class="input" id="ps-title-${i}" data-f="title" value="${escapeHtml(st.title || '')}" placeholder="Langkah ${i + 1}" autocomplete="off"></div>
      <div class="field"><label for="ps-ins-${i}">Instruksi</label><textarea class="input" id="ps-ins-${i}" rows="2" data-f="instructions">${escapeHtml(st.instructions || '')}</textarea></div>
      <div class="form-grid">
        <div class="field"><label for="ps-scene-${i}">Scene titik langkah</label><select class="input" id="ps-scene-${i}" data-f="scene">${sceneOpts}</select></div>
        <div class="field"><label for="ps-exec-${i}">Urutan</label><select class="input" id="ps-exec-${i}" data-f="execution"><option value="sequential" ${st.execution !== 'parallel' ? 'selected' : ''}>Harus berurutan</option><option value="parallel" ${st.execution === 'parallel' ? 'selected' : ''}>Boleh kapan saja</option></select></div>
      </div>
      <div class="step-row">
        <label class="check"><input type="checkbox" data-f="required" ${st.required !== false ? 'checked' : ''}> Wajib</label>
        <span class="step-pos small muted" data-pos>${st.hotspot ? `Pitch ${Math.round(st.hotspot.pitch)}°, yaw ${Math.round(st.hotspot.yaw)}°` : 'Belum ditaruh di panorama'}</span>
        <button type="button" class="btn sm" data-place>${st.hotspot ? 'Pindahkan di panorama' : 'Tempatkan di panorama'}</button>
      </div>
      <div class="form-grid"><div class="field"><label for="ps-wait-${i}">Jeda setelah langkah (detik)</label><input class="input" id="ps-wait-${i}" data-f="waitDelay" inputmode="numeric" value="${escapeHtml(st.waitDelay ?? '')}" placeholder="Tanpa jeda"></div>
        <div class="field"><label for="ps-waitmsg-${i}">Pesan selama jeda</label><input class="input" id="ps-waitmsg-${i}" data-f="waitMessage" value="${escapeHtml(st.waitMessage || '')}" placeholder="mis. Tunggu tekanan stabil"></div></div>
      <div class="tasks-ed"><span class="label">Pilihan tindakan (tandai yang benar)</span>
        ${(st.tasks || []).map((t, j) => `<div class="task-ed" data-task="${j}"><input type="radio" name="${name}" data-f="correct" aria-label="Tindakan ${j + 1} benar" ${t.correct ? 'checked' : ''}>
          <label class="sr" for="ps-t-${i}-${j}">Tindakan ${j + 1}</label><input class="input sm" id="ps-t-${i}-${j}" data-f="label" value="${escapeHtml(t.label || '')}" placeholder="Tindakan ${j + 1}">
          <label class="sr" for="ps-fb-${i}-${j}">Umpan balik ${j + 1}</label><input class="input sm" id="ps-fb-${i}-${j}" data-f="feedback" value="${escapeHtml(t.feedback || '')}" placeholder="Umpan balik bila dipilih (opsional)">
          <button type="button" class="btn sm text" data-rm-task="${j}" aria-label="Hapus tindakan ${j + 1}" ${(st.tasks || []).length <= 2 ? 'disabled' : ''}>${atlasIcon('tutup', 12)}</button></div>`).join('')}
        <button type="button" class="btn sm text" data-add-task>${atlasIcon('plus', 12)}Tambah tindakan</button></div>
      <div class="step-acts"><button type="button" class="btn sm text" data-up ${i === 0 ? 'disabled' : ''}>Naik</button><button type="button" class="btn sm text" data-down ${i === n - 1 ? 'disabled' : ''}>Turun</button><button type="button" class="btn sm text danger" data-rm-step>Hapus langkah</button></div>
    </fieldset>`;
  }
  // Membaca isi formulir ke draft supaya aksi struktural (tambah, hapus, pindah) tidak menghapus ketikan.
  function sync(sheet) {
    const f = (id) => sheet.querySelector(id).value;
    draft.title = f('#ps-title'); draft.description = f('#ps-desc');
    const num = (v, def) => (String(v).trim() === '' ? def : Number(v));
    draft.timing = { limitMinutes: String(f('#ps-limit')).trim() === '' ? null : Number(f('#ps-limit')), checkpointMinutes: String(f('#ps-check')).trim() === '' ? null : Number(f('#ps-check')) };
    const en = sheet.querySelector('#ps-enroll');
    if (en) draft.enrolledIds = [...en.querySelectorAll('input:checked')].map((i) => Number(i.value));
    draft.grading = { passingScore: num(f('#ps-pass'), 80), wrongPenalty: num(f('#ps-wrong'), 0), sequencePenalty: num(f('#ps-seq'), 0), timePenalty: num(f('#ps-time'), 0) };
    sheet.querySelectorAll('#psStepsEd [data-step]').forEach((el) => {
      const st = draft.steps[Number(el.dataset.step)];
      st.instructions = el.querySelector('[data-f="instructions"]').value;
      st.title = el.querySelector('[data-f="title"]').value.trim();
      st.sceneId = el.querySelector('[data-f="scene"]').value;
      const w = el.querySelector('[data-f="waitDelay"]').value.trim();
      st.waitDelay = w === '' ? null : Number(w);
      st.waitMessage = el.querySelector('[data-f="waitMessage"]').value.trim() || null;
      st.required = el.querySelector('[data-f="required"]').checked;
      st.execution = el.querySelector('[data-f="execution"]').value;
      el.querySelectorAll('[data-task]').forEach((tEl) => {
        const t = st.tasks[Number(tEl.dataset.task)];
        t.label = tEl.querySelector('[data-f="label"]').value; t.feedback = tEl.querySelector('[data-f="feedback"]').value; t.correct = tEl.querySelector('[data-f="correct"]').checked;
      });
    });
  }
  // Menggambar ulang hanya daftar langkah; aksi struktural tidak memuat ulang halaman dan tidak melompat ke atas.
  function renderSteps(sheet, scenes, focus) {
    const box = sheet.querySelector('#psStepsEd');
    if (!box || !draft) return;
    const top = sheet.scrollTop;
    box.innerHTML = draft.steps.map((st, i) => stepHtml(st, i, draft.steps.length, scenes)).join('') || '<p class="muted">Belum ada langkah.</p>';
    wireSteps(sheet, scenes);
    sheet.scrollTop = top;
    if (!focus || !draft.steps.length) return;
    const el = box.querySelector(`[data-step="${focus.index}"]`);
    if (!el) return;
    const target = focus.field === 'task' ? el.querySelector(`[data-task="${focus.task}"] [data-f="label"]`)
      : focus.field === 'addTask' ? el.querySelector('[data-add-task]') : el.querySelector('[data-f="title"]');
    if (target) target.focus({ preventScroll: true });
    (target || el).scrollIntoView({ block: 'nearest' });
  }
  function wireSteps(sheet, scenes) {
    sheet.querySelectorAll('#psStepsEd [data-step]').forEach((el) => {
      const i = Number(el.dataset.step), st = () => draft.steps[i];
      // Mengganti scene membuat titik panorama lama tidak berlaku lagi.
      el.querySelector('[data-f="scene"]').addEventListener('change', () => {
        sync(sheet);
        st().hotspot = null;
        const pos = el.querySelector('[data-pos]');
        if (pos) pos.textContent = 'Belum ditaruh di panorama';
        const place = el.querySelector('[data-place]');
        if (place) place.textContent = 'Tempatkan di panorama';
      });
      el.querySelector('[data-add-task]').addEventListener('click', () => {
        sync(sheet); st().tasks.push({ id: psId(), label: '', correct: false, feedback: '' });
        renderSteps(sheet, scenes, { index: i, field: 'task', task: st().tasks.length - 1 });
      });
      el.querySelectorAll('[data-rm-task]').forEach((b) => b.addEventListener('click', () => {
        sync(sheet); const tasks = st().tasks; tasks.splice(Number(b.dataset.rmTask), 1); if (!tasks.some((t) => t.correct) && tasks[0]) tasks[0].correct = true;
        renderSteps(sheet, scenes, { index: i, field: 'addTask' });
      }));
      el.querySelector('[data-rm-step]').addEventListener('click', () => {
        sync(sheet); draft.steps.splice(i, 1);
        renderSteps(sheet, scenes, draft.steps.length ? { index: Math.min(i, draft.steps.length - 1) } : null);
      });
      el.querySelector('[data-up]').addEventListener('click', () => { sync(sheet); const s = draft.steps; [s[i - 1], s[i]] = [s[i], s[i - 1]]; renderSteps(sheet, scenes, { index: i - 1 }); });
      el.querySelector('[data-down]').addEventListener('click', () => { sync(sheet); const s = draft.steps; [s[i + 1], s[i]] = [s[i], s[i + 1]]; renderSteps(sheet, scenes, { index: i + 1 }); });
      el.querySelector('[data-place]').addEventListener('click', async () => {
        sync(sheet);
        const target = st();
        const pos = await AtlasViewerEdit.requestPick(Number(target.sceneId || draft.sceneId), `titik langkah ${i + 1}`, 'prosedur');
        if (pos && draft && draft.steps[i]) {
          const step = draft.steps[i];
          // Titik bisa dipilih di scene lain bila scene tujuan belum punya foto; langkah mengikuti scene titik itu.
          const picked = pos.sceneId != null ? String(pos.sceneId) : String(step.sceneId || '');
          const moved = picked && picked !== String(step.sceneId || '');
          if (picked) step.sceneId = picked;
          step.hotspot = { pitch: Math.round(pos.pitch * 100) / 100, yaw: Math.round(pos.yaw * 100) / 100 };
          if (moved) {
            const scn = scenes.find((s) => String(s.id) === picked);
            if (scn) atlasToast.info(`Titik langkah ${i + 1} disimpan di scene ${scn.scene_id}, sesuai panorama tempat titik dipilih.`);
          }
        }
        if (AtlasShell.current() === 'prosedur') renderSteps(sheet, scenes, { index: i });
      });
    });
  }
  function wireEditor(sheet, scenes) {
    const err = sheet.querySelector('#psForm-err');
    const again = () => AtlasShell.refresh();
    sheet.querySelector('#psAddStep').addEventListener('click', () => {
      sync(sheet);
      const prev = draft.steps[draft.steps.length - 1];
      draft.steps.push({ id: psId(), title: '', instructions: '', sceneId: prev?.sceneId || draft.sceneId || (scenes[0] ? String(scenes[0].id) : ''), waitDelay: null, waitMessage: null, required: true, execution: 'sequential', hotspot: null, tasks: [{ id: psId(), label: '', correct: true, feedback: '' }, { id: psId(), label: '', correct: false, feedback: '' }] });
      renderSteps(sheet, scenes, { index: draft.steps.length - 1 });
    });
    sheet.querySelector('#psCancel').addEventListener('click', () => { draft = null; again(); });
    wireSteps(sheet, scenes);
    sheet.querySelector('#psForm').addEventListener('submit', async (e) => {
      e.preventDefault(); sync(sheet); err.hidden = true;
      const fail = (m) => { err.textContent = m; err.hidden = false; };
      if (!draft.title.trim()) return fail('Judul skenario wajib diisi.');
      const lim = draft.timing.limitMinutes, cp = draft.timing.checkpointMinutes;
      if (cp !== null && (!Number.isFinite(cp) || cp <= 0 || !lim || cp >= lim)) return fail('Checkpoint harus lebih kecil dari batas waktu.');
      if (!draft.steps.length) return fail('Tambahkan paling sedikit satu langkah.');
      for (const [i, st] of draft.steps.entries()) {
        if (!st.instructions.trim()) return fail(`Langkah ${i + 1}: instruksi wajib diisi.`);
        if (st.tasks.filter((t) => t.label.trim()).length < 2) return fail(`Langkah ${i + 1}: isi paling sedikit dua pilihan tindakan.`);
        if (st.tasks.filter((t) => t.correct).length !== 1) return fail(`Langkah ${i + 1}: tandai tepat satu tindakan yang benar.`);
        if (!st.hotspot) return fail(`Langkah ${i + 1}: tempatkan titiknya di panorama.`);
        if (st.waitDelay !== null && (!Number.isInteger(st.waitDelay) || st.waitDelay < 0 || st.waitDelay > 600)) return fail(`Langkah ${i + 1}: jeda harus 0 sampai 600 detik.`);
      }
      const enrolledIds = draft.enrolledIds || [];
      const scope = enrolledIds.length ? 'selected' : 'all';
      let confirmEnrollmentAll = false;
      if (scope === 'all' && draft.enrollmentScope !== 'all') {
        const ok = await atlasConfirm({ title: 'Buka untuk semua pengguna?', message: 'Skenario ini akan bisa dijalankan oleh semua pengguna terdaftar, bukan hanya peserta pilihan.', confirmText: 'Buka untuk semua' });
        if (!ok) return;
        confirmEnrollmentAll = true;
      }
      const scenario = {
        id: draft.id || psId(), title: draft.title.trim(), description: draft.description, grading: draft.grading,
        timing: draft.timing.limitMinutes ? { limitMinutes: draft.timing.limitMinutes, ...(draft.timing.checkpointMinutes ? { checkpointMinutes: draft.timing.checkpointMinutes } : {}) } : null,
        enrolledIds, enrollmentScope: scope, confirmEnrollmentAll,
        steps: draft.steps.map((st, i) => ({ ...st, title: st.title || `Langkah ${i + 1}`, order: i + 1, sceneId: String(st.sceneId || draft.sceneId), tasks: st.tasks.filter((t) => t.label.trim()), waitDelay: st.waitDelay || null, waitMessage: st.waitMessage || null })),
      };
      const r = await atlasApi('proceduresController.php', { method: 'POST', json: { action: 'save_scenario', scenario } });
      if (!atlasToast.respond(r)) return fail(r.message);
      sel = scenario.id; draft = null;
      AtlasShell.dataChanged(); again();
    });
  }

  AtlasShell.register('prosedur', { render, unmount() { if (location.hash !== '#prosedur' && location.hash !== '#viewer') { psq = ''; evalUser = ''; } } });
})();
