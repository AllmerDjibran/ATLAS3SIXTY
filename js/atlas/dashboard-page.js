// ==========================================
// RINGKASAN (setara partials/dashboardPage.php + dashboard.js aplikasi): semua kartu dashboard asli dalam gaya
// baru, digabung dengan antrean "Perlu ditindak" (keputusan pemilik 2026-11-07). Angka dari dashboardController.php.
// Berkas ini juga menangani pencarian global di bar atas (Ctrl K).
// ==========================================
(() => {
  const plate = (t) => `<span class="plate">${escapeHtml(t)}</span>`;

  // Warna grafik hanya dari token; nama status dan peran ditampilkan dengan label Indonesia.
  const STATUS_COLOR = { Open: 'var(--status-open)', 'In Progress': 'var(--amber)', Closed: 'var(--positive)' };
  const ROLE_COLOR = { Admin: 'var(--chart-mark)', Contributor: 'var(--chart-1)', Visitor: 'var(--muted)', Pending: 'var(--negative)' };
  const ROLE_LABEL = { Admin: 'Admin', Contributor: 'Contributor', Visitor: 'Visitor', Pending: 'Pending' };
  const PASS_COLOR = { Passed: 'var(--positive)', 'Not passed': 'var(--negative)' };

  async function render(sheet) {
    const admin = AtlasShell.isAdmin();
    const [db, ob] = await Promise.all([atlasApi('dashboardController.php'), atlasApi('observationController.php')]);
    if (db.status !== 'success') {
      sheet.innerHTML = `<div class="view"><div class="title-row"><div><h1>Dashboard</h1></div></div><div class="error-box" role="alert"><span class="grow">Could not load the dashboard: ${escapeHtml(atlasErrText(db, 'unknown error'))}.</span><button type="button" class="btn sm" id="dashReload">Try again</button></div></div>`;
      sheet.querySelector('#dashReload').addEventListener('click', () => AtlasShell.refresh());
      return;
    }
    const st = db.stats, k = st.kpis;
    const obs = atlasRequire(ob);
    const open = obs.filter((o) => o.status !== 'Closed');
    const overdue = open.filter((o) => { const d = atlasFmt.relativeDue(o.due_date); return d && d.overdue; });
    const sentence = overdue.length
      ? `<strong>${atlasPlural(overdue.length, 'observation', 'observations')} overdue:</strong> ${overdue.slice(0, 2).map((o) => `${escapeHtml(o.title)} (${atlasPlural(-atlasFmt.relativeDue(o.due_date).days, 'day', 'days')})`).join(' and ')}${overdue.length > 2 ? ` and ${overdue.length - 2} more` : ''}.`
      : 'No overdue observations.';
    const queueRow = (o) => {
      const d = atlasFmt.relativeDue(o.due_date);
      return `<div class="queue-row">
        <span>${plate(o.scene_code)}</span>
        <span class="what"><a class="qlink" href="#viewer" data-obs="${o.id}" data-scene="${o.scene_id}">${escapeHtml(o.title)}</a><span>${atlasObsTypeHtml(o.type)}${o.pic ? '<span class="meta-part">' + escapeHtml(o.pic) + '</span>' : ''}</span></span>
        <span class="status ${atlasStatusClass(o.status)}">${escapeHtml(atlasStatusLabel[o.status])}</span>
        <span class="due">${d ? `<span class="${d.overdue ? 'neg' : ''}">${escapeHtml(d.text)}</span><span>${escapeHtml(atlasFmt.dateShort(o.due_date))}</span>` : '<span class="dash">No due date</span>'}</span>
      </div>`;
    };

    // Kartu KPI: urutan dan isi sama dengan dashRenderKpis aplikasi.
    const hasRuns = (k.simRuns || 0) > 0;
    const failed = hasRuns ? k.simRuns - (k.passedRuns || 0) : 0;
    const kpi = (icon, accent, label, value, sub, cls = '') => `<div class="kpi" style="--kpi-accent:${accent}"><div class="kpi-head"><span class="l">${label}</span><span class="kpi-ico">${atlasIcon(icon, 15)}</span></div><div class="v num ${cls}">${value}</div><div class="s">${sub}</div></div>`;
    const dash = '<span class="dash">-</span>';
    const kpis = [
      kpi('scene', 'var(--dash-scene)', 'Panorama scenes', k.scenes, `${k.scenesWithGps} with GPS in ${atlasPlural(k.areas, 'area', 'areas')}`),
      kpi('tags', 'var(--dash-tag)', 'Equipment tags', k.tags, `in ${atlasPlural(k.tagScenes, 'scene', 'scenes')}`),
      kpi('observations', 'var(--dash-obs)', 'Observations', k.observations, `${k.openObs} open, ${k.overdueObs} overdue`),
      kpi('users', 'var(--dash-users)', 'Active users', k.activeUsers ?? dash, `active in the last ${atlasPlural(k.idleMinutes, 'minute', 'minutes')}`),
      kpi('reports', 'var(--dash-docs)', 'Saved documents', k.savedDocuments ?? dash, 'in the Reports library'),
      kpi('flask', 'var(--dash-scenario)', 'Scenarios', k.scenarios, atlasPlural(k.simRuns || 0, 'run', 'runs')),
      kpi('gauge', 'var(--dash-score)', 'Average simulation score', hasRuns ? `${k.avgSimScore}%` : dash, hasRuns ? `${k.passedRuns || 0} of ${(k.passedRuns || 0) + failed} runs passed` : 'No runs yet', hasRuns ? (k.avgSimScore >= 80 ? 'pos' : 'neg') : ''),
      kpi('clipboard', 'var(--dash-report)', 'Report items', k.rpTemplates + (k.rpSnippets || 0), `${atlasPlural(k.rpTemplates, 'template', 'templates')} and ${atlasPlural(k.rpSnippets || 0, 'section', 'sections')}`),
    ].join('');

    const passRate = hasRuns ? Math.round((k.passedRuns || 0) / k.simRuns * 100) : 0;
    const fig = (v, l) => `<div class="fig"><div class="v num">${v}</div><div class="l">${l}</div></div>`;
    const pendingCount = admin ? k.pendingUsers || 0 : 0;
    const activity = st.activity.length
      ? `<ul class="activity" id="activity">${st.activity.map((a) => `<li><span class="act-dot k-${escapeHtml(a.kind)}" aria-hidden="true"></span><span class="t">${escapeHtml(a.text)}</span><time class="muted num">${escapeHtml(atlasFmt.dateTime(atlasUtcLocal(a.time)))}</time></li>`).join('')}</ul>`
      : '<p class="muted chart-empty">No activity yet.</p>';
    const section = (id, title, body, span, extra = '') => `<section class="panel ${span}" aria-labelledby="${id}"><div class="panel-head bar-head"><h2 id="${id}">${title}</h2>${extra}</div><div class="panel-body">${body}</div></section>`;

    sheet.innerHTML = `<div class="view dashboard-view">
      <div class="title-row">
        <div><h1>Dashboard</h1><p class="sub">${sentence}</p></div>
        <div class="actions"><span class="fresh">Updated ${escapeHtml(atlasFmt.time(atlasUtcLocal(db.generatedAt)))}</span>
          <button type="button" class="btn text" id="dashReload">${atlasIcon('refresh')}Reload</button>
          ${AtlasShell.canWrite() ? '<button type="button" class="btn primary" id="recordObs" data-requires="write">Record observation</button>' : ''}</div>
      </div>
      <div class="kpi-row" id="kpiRow">${kpis}</div>
      <div class="grid-12">
        ${section('h-queue', 'Needs action', open.length ? open.slice(0, 6).map(queueRow).join('') : '<div class="empty"><span class="grow">No observations need action. New observations are recorded from the Viewer.</span><a class="btn sm" href="#viewer">Open Viewer</a></div>', 'span-8',
          `<span class="muted">${open.length} not closed, by due date</span><span class="right"><a class="link" href="#temuan">See all observations</a></span>`).replace('<div class="panel-body">', '<div class="panel-body" id="queue">')}
        ${section('h-status', 'Observations by status', atlasRing(st.obsByStatus, STATUS_COLOR, { label: 'Observations by status', names: atlasStatusLabel }), 'span-4')}
        ${section('h-tags', 'Tags per scene (top 8)', atlasBars(st.tagsPerScene), admin ? 'span-8' : 'span-12')}
        ${admin ? section('h-users', 'Users by role', atlasRing(st.usersByRole, ROLE_COLOR, { label: 'Users by role', names: ROLE_LABEL })
          + (pendingCount ? `<p class="pending-line" id="pendingNotice">${atlasPlural(pendingCount, 'account', 'accounts')} pending approval. <a class="link" href="#pengguna">Review</a></p>` : ''), 'span-4') : ''}
        ${section('h-simperf', 'Simulation performance', `<div class="strip-figs">${fig(k.scenarios, 'Scenarios')}${fig(k.simRuns || 0, 'Total runs')}${fig(hasRuns ? `${k.avgSimScore}%` : '-', 'Average score')}${fig(hasRuns ? `${passRate}%` : '-', 'Pass rate')}</div>
          ${hasRuns ? `<div class="sim-split"><div><h3 class="section-title">Runs per scenario</h3>${atlasBars(st.simRunsPerScenario)}</div>
            <div>${atlasRing([{ name: 'Passed', value: k.passedRuns || 0 }, { name: 'Not passed', value: failed }], PASS_COLOR, { label: 'Run results' })}</div></div>` : '<p class="muted chart-empty">No simulation runs yet.</p>'}`, 'span-8 stretch',
          '<span class="right"><a class="link" href="#prosedur">Open Procedures</a></span>')}
        ${section('h-docs', 'Saved documents', `<div class="strip-figs">${fig(k.savedDocuments || 0, 'Files')}${fig(st.savedDocsFolders.length, 'Folder')}</div>
          ${st.savedDocsFolders.length ? `<h3 class="section-title">By folder</h3>${atlasBars(st.savedDocsFolders)}` : '<p class="muted chart-empty">No saved documents yet.</p>'}`, 'span-4 stretch',
          '<span class="right"><a class="link" href="#laporan">Open Reports</a></span>')}
        ${section('h-activity', 'Recent activity', activity, 'span-12')}
      </div>
    </div>`;
    sheet.querySelector('#dashReload').addEventListener('click', async () => { await AtlasShell.refresh(); atlasToast.info('Dashboard updated.'); });
    const rec = sheet.querySelector('#recordObs');
    if (rec) rec.addEventListener('click', () => { AtlasViewer.queue({ mode: 'obs' }); location.hash = '#viewer'; });
    sheet.querySelectorAll('a.qlink').forEach((a) => a.addEventListener('click', () => {
      AtlasViewer.queue({ sceneId: Number(a.dataset.scene), select: a.dataset.obs ? { kind: 'obs', id: Number(a.dataset.obs) } : undefined });
    }));
  }
  AtlasShell.register('ringkasan', { render });

  // ---------- pencarian global ----------
  let searchToken = 0;
  AtlasShell.on('search', async (raw) => {
    const token = ++searchToken;
    const q = String(raw || '').trim().toLowerCase();
    if (!q) return;
    const [tg, sc, ob] = await Promise.all([atlasApi('tagController.php?all=1'), atlasApi('getScenes.php'), atlasApi('observationController.php')]);
    if (token !== searchToken) return;
    const failed = [tg, sc, ob].find((r) => r.status !== 'success');
    if (failed) { atlasToast.respond(failed); return; }
    const tags = tg.data, scenes = sc.data, obs = ob.data;
    const has = (v) => String(v || '').toLowerCase().includes(q);
    const tag = tags.find((t) => String(t.label).toLowerCase() === q) || null;
    const scene = !tag && (scenes.find((s) => String(s.scene_id).toLowerCase() === q) || null);
    const ob1 = !tag && !scene && (obs.find((o) => String(o.observation_id).toLowerCase() === q) || null);
    const t2 = !tag && !scene && !ob1 && (tags.find((t) => has(t.label) || has(t.description)) || null);
    const s2 = !tag && !scene && !ob1 && !t2 && (scenes.find((s) => has(s.scene_id) || has(s.title)) || null);
    const o2 = !tag && !scene && !ob1 && !t2 && !s2 && (obs.find((o) => has(o.observation_id) || has(o.title)) || null);
    const t = tag || t2, s = scene || s2, o = ob1 || o2;
    const input = document.getElementById('shellSearchInput');
    if (t) { AtlasViewer.queue({ sceneId: t.scene_id, select: { kind: 'tag', id: t.id } }); }
    else if (s) { AtlasViewer.queue({ sceneId: s.id }); }
    else if (o) { if (window.AtlasObservations) AtlasObservations.focus(o.id); AtlasShell.go('temuan'); if (input) input.value = ''; return; }
    else { atlasToast.info(`No tags, scenes, or observations match "${raw}".`); return; }
    if (input) input.value = '';
    if (location.hash === '#viewer') AtlasShell.refresh(); else location.hash = '#viewer';
  });
})();
