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

  let insightTab = 'tags';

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
    // Dua judul pertama: "A and B" bila tepat dua, "A, B and N more" bila lebih.
    const overdueNames = overdue.slice(0, 2).map((o) => `${escapeHtml(o.title)} (${atlasPlural(-atlasFmt.relativeDue(o.due_date).days, 'day', 'days')})`);
    const sentence = overdue.length
      ? `${atlasPlural(overdue.length, 'observation', 'observations')} overdue: ${overdue.length > 2 ? `${overdueNames.join(', ')} and ${overdue.length - 2} more` : overdueNames.join(' and ')}.`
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
    // Empat kartu angka, masing-masing tautan ke halamannya. Tiap kartu memuat angka,
    // satu meter rasio dari data nyata, dan satu kalimat konteks, jadi kartu terisi
    // dan bisa ditindaklanjuti (bukan angka telanjang di ruang kosong).
    const dash = '<span class="dash">-</span>';
    const pct = (n, d) => (d > 0 ? Math.max(0, Math.min(100, Math.round(n / d * 100))) : 0);
    const meter = (n, d, label) => `<span class="meter" role="img" aria-label="${escapeHtml(label)}"><i style="width:${pct(n, d)}%"></i></span>`;
    const card = (href, label, value, meterHtml, sub) => {
      const inner = `<span class="l">${label}</span><span class="v num">${value}</span>${meterHtml}<span class="s">${sub}</span>`;
      return href ? `<a class="kpi" href="${href}">${inner}</a>` : `<div class="kpi">${inner}</div>`;
    };
    const notClosed = open.length;
    const kpis = [
      card('#temuan', 'Observations', k.observations, meter(notClosed, k.observations, `${notClosed} of ${k.observations} not closed`),
        `${notClosed} not closed${k.overdueObs ? `, <span class="neg">${k.overdueObs} overdue</span>` : ''}`),
      // Scenes dan Equipment tags tertutup untuk pengunjung, jadi kartunya bukan tautan.
      card(AtlasShell.canWrite() ? '#scene' : '', 'Panorama scenes', k.scenes, meter(k.scenesWithGps, k.scenes, `${k.scenesWithGps} of ${k.scenes} with GPS`),
        `${k.scenesWithGps} of ${k.scenes} with GPS, ${atlasPlural(k.areas, 'area', 'areas')}`),
      card(AtlasShell.canWrite() ? '#tag' : '', 'Equipment tags', k.tags, meter(k.tagScenes, k.scenes, `Tags in ${k.tagScenes} of ${k.scenes} scenes`),
        `in ${k.tagScenes} of ${atlasPlural(k.scenes, 'scene', 'scenes')}`),
      // Active users = akun disetujui yang aktif dalam idleMinutes terakhir; penyebutnya hanya akun disetujui
      // (sama dengan "Approved accounts" di Users), bukan akun pending atau ditolak.
      card(admin ? '#pengguna' : '', 'Active users', k.activeUsers ?? dash,
        admin && k.users ? meter(k.activeUsers || 0, k.users, `${k.activeUsers || 0} of ${atlasPlural(k.users, 'approved account', 'approved accounts')} active`) : '',
        admin && k.users ? `of ${atlasPlural(k.users, 'approved account', 'approved accounts')}, last ${atlasPlural(k.idleMinutes, 'minute', 'minutes')}` : `active in the last ${atlasPlural(k.idleMinutes, 'minute', 'minutes')}`),
    ].join('');

    const passRate = hasRuns ? Math.round((k.passedRuns || 0) / k.simRuns * 100) : 0;
    const fig = (v, l) => `<div class="fig"><div class="v num">${v}</div><div class="l">${l}</div></div>`;
    const pendingCount = admin ? k.pendingUsers || 0 : 0;
    const activity = st.activity.length
      ? `<ul class="activity" id="activity">${st.activity.map((a) => `<li data-kind="${escapeHtml(a.kind)}"><span class="t">${escapeHtml(a.text)}</span><time class="muted num">${escapeHtml(atlasFmt.dateTime(atlasUtcLocal(a.time)))}</time></li>`).join('')}</ul>`
      : '<p class="muted chart-empty">No activity yet.</p>';
    const section = (id, title, body, span, extra = '') => `<section class="panel ${span}" aria-labelledby="${id}"><div class="panel-head bar-head"><h2 id="${id}">${title}</h2>${extra}</div><div class="panel-body">${body}</div></section>`;

    // Satu halaman, satu gulir: angka pabrik, lalu antrean "Needs action" beserta
    // statusnya, lalu SATU panel bertab untuk rincian lain (dulu enam panel bertumpuk).
    const insights = [
      ['tags', 'Tags per scene', atlasBars(st.tagsPerScene)],
      ...(admin ? [['users', 'Users by role', atlasRing(st.usersByRole, ROLE_COLOR, { label: 'Users by role', names: ROLE_LABEL })]] : []),
      ['sim', 'Simulation', `<div class="strip-figs">${fig(k.scenarios, 'Scenarios')}${fig(k.simRuns || 0, 'Total runs')}${fig(hasRuns ? `${k.avgSimScore}%` : '-', 'Average score')}${fig(hasRuns ? `${passRate}%` : '-', 'Pass rate')}</div>
          ${hasRuns ? `<div class="sim-split"><div><h3 class="section-title">Runs per scenario</h3>${atlasBars(st.simRunsPerScenario)}</div>
            <div>${atlasRing([{ name: 'Passed', value: k.passedRuns || 0 }, { name: 'Not passed', value: failed }], PASS_COLOR, { label: 'Run results' })}</div></div>` : '<p class="muted chart-empty">No simulation runs yet.</p>'}
          <p class="tab-more"><a class="link" href="#prosedur">Open Procedures</a></p>`],
      ['docs', 'Saved documents', `<div class="strip-figs">${fig(k.savedDocuments || 0, 'Files')}${fig(st.savedDocsFolders.length, 'Folder')}</div>
          ${st.savedDocsFolders.length ? `<h3 class="section-title">By folder</h3>${atlasBars(st.savedDocsFolders)}` : '<p class="muted chart-empty">No saved documents yet.</p>'}
          <p class="tab-more"><a class="link" href="#laporan">Open Reports</a></p>`],
      ['activity', 'Recent activity', activity],
    ];
    if (!insights.some(([id]) => id === insightTab)) insightTab = insights[0][0];
    sheet.innerHTML = `<div class="view dashboard-view">
      <div class="title-row">
        <div><h1>Dashboard</h1><p class="sub">${sentence}</p></div>
        <div class="actions"><span class="fresh">Updated ${escapeHtml(atlasFmt.time(atlasUtcLocal(db.generatedAt)))}</span>
          <button type="button" class="btn text" id="dashReload">${atlasIcon('refresh')}Reload</button>
          ${AtlasShell.canWrite() ? '<button type="button" class="btn primary" id="recordObs" data-requires="write">Record observation</button>' : ''}</div>
      </div>
      <div class="kpi-row figures" id="kpiRow" aria-label="Plant figures">${kpis}</div>
      ${pendingCount ? `<p class="pending-line" id="pendingNotice">${atlasPlural(pendingCount, 'account', 'accounts')} pending approval. <a class="link" href="#pengguna">Review</a></p>` : ''}
      <div class="dash-work">
        ${section('h-queue', 'Needs action', open.length ? open.slice(0, 6).map(queueRow).join('') : '<div class="empty"><span class="grow">No observations need action. New observations are recorded from the Viewer.</span><a class="btn sm" href="#viewer">Open Viewer</a></div>', 'dash-queue',
          `<span class="muted">${open.length} not closed, by due date</span><span class="right"><a class="link" href="#temuan">See all observations</a></span>`).replace('<div class="panel-body">', '<div class="panel-body" id="queue">')}
        ${section('h-status', 'Observations by status', atlasRing(st.obsByStatus, STATUS_COLOR, { label: 'Observations by status', names: atlasStatusLabel }), 'dash-status')}
      </div>
      <section class="panel dash-insights" aria-label="More figures">
        <div class="tabs" role="tablist">${insights.map(([id, l]) => `<button type="button" role="tab" id="dt-${id}" aria-controls="dp-${id}" aria-selected="${insightTab === id}" data-itab="${id}">${l}</button>`).join('')}</div>
        ${insights.map(([id, , body]) => `<div class="panel-body" role="tabpanel" id="dp-${id}" aria-labelledby="dt-${id}"${insightTab === id ? '' : ' hidden'}>${body}</div>`).join('')}
      </section>
    </div>`;
    sheet.querySelectorAll('[data-itab]').forEach((b) => b.addEventListener('click', () => {
      insightTab = b.dataset.itab;
      sheet.querySelectorAll('[data-itab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      sheet.querySelectorAll('.dash-insights [role="tabpanel"]').forEach((pnl) => { pnl.hidden = pnl.id !== `dp-${insightTab}`; });
    }));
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
