// ==========================================
// RINGKASAN (setara partials/dashboardPage.php + dashboard.js aplikasi): semua kartu dashboard asli dalam gaya
// baru, digabung dengan antrean "Perlu ditindak" (keputusan pemilik 2026-11-07). Angka dari dashboardController.php.
// Berkas ini juga menangani pencarian global di bar atas (Ctrl K).
// ==========================================
(() => {
  const plate = (t) => `<span class="plate">${escapeHtml(t)}</span>`;

  // Warna grafik hanya dari token; nama status dan peran ditampilkan dengan label Indonesia.
  const STATUS_COLOR = { Open: 'var(--negative)', 'In Progress': 'var(--chart-1)', Closed: 'var(--positive)' };
  const ROLE_COLOR = { Admin: 'var(--chart-mark)', Kontributor: 'var(--chart-1)', Pengunjung: 'var(--muted)', Menunggu: 'var(--negative)' };
  const ROLE_LABEL = { Admin: 'Admin', Kontributor: 'Kontributor', Pengunjung: 'Pengunjung', Menunggu: 'Menunggu' };
  const PASS_COLOR = { Lulus: 'var(--positive)', 'Tidak lulus': 'var(--negative)' };

  async function render(sheet) {
    const admin = AtlasShell.isAdmin();
    const [db, ob] = await Promise.all([atlasApi('dashboardController.php'), atlasApi('observationController.php')]);
    if (db.status !== 'success') {
      sheet.innerHTML = `<div class="view"><div class="title-row"><div><h1>Ringkasan</h1></div></div><div class="error-box" role="alert"><span class="grow">Gagal memuat ringkasan: ${escapeHtml(db.message || 'galat tidak dikenal')}.</span><button type="button" class="btn sm" id="dashReload">Coba lagi</button></div></div>`;
      sheet.querySelector('#dashReload').addEventListener('click', () => AtlasShell.refresh());
      return;
    }
    const st = db.stats, k = st.kpis;
    const obs = atlasRequire(ob);
    const open = obs.filter((o) => o.status !== 'Closed');
    const overdue = open.filter((o) => { const d = atlasFmt.relativeDue(o.due_date); return d && d.overdue; });
    const sentence = overdue.length
      ? `<strong>${overdue.length} temuan lewat tenggat:</strong> ${overdue.slice(0, 2).map((o) => `${escapeHtml(o.title)} (${-atlasFmt.relativeDue(o.due_date).days} hari)`).join(' dan ')}${overdue.length > 2 ? ` dan ${overdue.length - 2} lainnya` : ''}.`
      : 'Tidak ada temuan yang lewat tenggat.';
    const queueRow = (o) => {
      const d = atlasFmt.relativeDue(o.due_date);
      return `<div class="queue-row">
        <span>${plate(o.scene_code)}</span>
        <span class="what"><a class="qlink" href="#viewer" data-obs="${o.id}" data-scene="${o.scene_id}">${escapeHtml(o.title)}</a><span>${escapeHtml(ATLAS_OBS_TYPE_LABEL[o.type] || o.type)}${o.pic ? ' · ' + escapeHtml(o.pic) : ''}</span></span>
        <span class="status ${atlasStatusClass(o.status)}">${escapeHtml(atlasStatusLabel[o.status])}</span>
        <span class="due">${d ? `<span class="${d.overdue ? 'neg' : ''}">${escapeHtml(d.text)}</span><span>${escapeHtml(atlasFmt.dateShort(o.due_date))}</span>` : '<span class="dash">Tanpa tenggat</span>'}</span>
      </div>`;
    };

    // Kartu KPI: urutan dan isi sama dengan dashRenderKpis aplikasi.
    const hasRuns = (k.simRuns || 0) > 0;
    const failed = hasRuns ? k.simRuns - (k.passedRuns || 0) : 0;
    const kpi = (icon, accent, label, value, sub, cls = '') => `<div class="kpi" style="--kpi-accent:${accent}"><div class="kpi-head"><span class="l">${label}</span><span class="kpi-ico">${atlasIcon(icon, 15)}</span></div><div class="v num ${cls}">${value}</div><div class="s">${sub}</div></div>`;
    const dash = '<span class="dash">-</span>';
    const kpis = [
      kpi('scene', 'var(--dash-scene)', 'Scene panorama', k.scenes, `${k.scenesWithGps} punya GPS · ${k.areas} area`),
      kpi('tags', 'var(--dash-tag)', 'Tag peralatan', k.tags, `di ${k.tagScenes} scene`),
      kpi('observations', 'var(--dash-obs)', 'Temuan', k.observations, `${k.openObs} terbuka, ${k.overdueObs} lewat tenggat`),
      kpi('users', 'var(--dash-users)', 'Pengguna aktif', k.activeUsers ?? dash, `aktif dalam ${k.idleMinutes} menit terakhir`),
      kpi('reports', 'var(--dash-docs)', 'Dokumen tersimpan', k.savedDocuments ?? dash, 'di pustaka Laporan'),
      kpi('flask', 'var(--dash-scenario)', 'Skenario', k.scenarios, `${k.simRuns || 0} run`),
      kpi('gauge', 'var(--dash-score)', 'Rata-rata skor simulasi', hasRuns ? `${k.avgSimScore}%` : dash, hasRuns ? `${k.passedRuns || 0} lulus · ${failed} tidak lulus` : 'Belum ada run', hasRuns ? (k.avgSimScore >= 80 ? 'pos' : 'neg') : ''),
      kpi('clipboard', 'var(--dash-report)', 'Item laporan', k.rpTemplates + (k.rpSnippets || 0), `${k.rpTemplates} template · ${k.rpSnippets || 0} bagian`),
    ].join('');

    const passRate = hasRuns ? Math.round((k.passedRuns || 0) / k.simRuns * 100) : 0;
    const fig = (v, l) => `<div class="fig"><div class="v num">${v}</div><div class="l">${l}</div></div>`;
    const pendingCount = admin ? k.pendingUsers || 0 : 0;
    const activity = st.activity.length
      ? `<ul class="activity" id="activity">${st.activity.map((a) => `<li><span class="act-dot k-${escapeHtml(a.kind)}" aria-hidden="true"></span><span class="t">${escapeHtml(a.text)}</span><time class="muted num">${escapeHtml(atlasFmt.dateTime(atlasUtcLocal(a.time)))}</time></li>`).join('')}</ul>`
      : '<p class="muted chart-empty">Belum ada aktivitas.</p>';
    const section = (id, title, body, span, extra = '') => `<section class="panel ${span}" aria-labelledby="${id}"><div class="panel-head"><h2 id="${id}">${title}</h2>${extra}</div><div class="panel-body">${body}</div></section>`;

    sheet.innerHTML = `<div class="view dashboard-view">
      <div class="title-row">
        <div><h1>Ringkasan</h1><p class="sub">${sentence}</p></div>
        <div class="actions"><span class="fresh">Diperbarui ${escapeHtml(atlasFmt.time(atlasUtcLocal(db.generatedAt)))}</span>
          <button type="button" class="btn text" id="dashReload">${atlasIcon('refresh')}Muat ulang</button>
          ${AtlasShell.canWrite() ? '<button type="button" class="btn primary" id="recordObs" data-requires="write">Catat temuan</button>' : ''}</div>
      </div>
      <div class="kpi-row" id="kpiRow">${kpis}</div>
      <div class="grid-12">
        ${section('h-queue', 'Perlu ditindak', open.length ? open.slice(0, 6).map(queueRow).join('') : '<div class="empty"><span class="grow">Tidak ada temuan yang perlu ditindak. Temuan baru dicatat dari Viewer.</span><a class="btn sm" href="#viewer">Buka Viewer</a></div>', 'span-8',
          `<span class="muted">${open.length} belum selesai, urut tenggat</span><span class="right"><a class="link" href="#temuan">Lihat semua temuan</a></span>`).replace('<div class="panel-body">', '<div class="panel-body" id="queue">')}
        ${section('h-status', 'Temuan per status', atlasRing(st.obsByStatus, STATUS_COLOR, { label: 'Temuan per status', names: atlasStatusLabel }), 'span-4')}
        ${section('h-tags', 'Tag per scene (8 teratas)', atlasBars(st.tagsPerScene), admin ? 'span-8' : 'span-12')}
        ${admin ? section('h-users', 'Pengguna per peran', atlasRing(st.usersByRole, ROLE_COLOR, { label: 'Pengguna per peran', names: ROLE_LABEL })
          + (pendingCount ? `<p class="pending-line" id="pendingNotice">${pendingCount} akun menunggu persetujuan. <a class="link" href="#pengguna">Tinjau</a></p>` : ''), 'span-4') : ''}
        ${section('h-simperf', 'Performa simulasi', `<div class="strip-figs">${fig(k.scenarios, 'Skenario')}${fig(k.simRuns || 0, 'Total run')}${fig(hasRuns ? `${k.avgSimScore}%` : '-', 'Rata-rata skor')}${fig(hasRuns ? `${passRate}%` : '-', 'Tingkat lulus')}</div>
          ${hasRuns ? `<div class="sim-split"><div><h3 class="section-title">Run per skenario</h3>${atlasBars(st.simRunsPerScenario)}</div>
            <div>${atlasRing([{ name: 'Lulus', value: k.passedRuns || 0 }, { name: 'Tidak lulus', value: failed }], PASS_COLOR, { label: 'Hasil run' })}</div></div>` : '<p class="muted chart-empty">Belum ada run simulasi.</p>'}`, 'span-8 stretch',
          '<span class="right"><a class="link" href="#prosedur">Buka Prosedur</a></span>')}
        ${section('h-docs', 'Dokumen tersimpan', `<div class="strip-figs">${fig(k.savedDocuments || 0, 'Berkas')}${fig(st.savedDocsFolders.length, 'Folder')}</div>
          ${st.savedDocsFolders.length ? `<h3 class="section-title">Per folder</h3>${atlasBars(st.savedDocsFolders)}` : '<p class="muted chart-empty">Belum ada dokumen tersimpan.</p>'}`, 'span-4 stretch',
          '<span class="right"><a class="link" href="#laporan">Buka Laporan</a></span>')}
        ${section('h-activity', 'Aktivitas terbaru', activity, 'span-12')}
      </div>
    </div>`;
    sheet.querySelector('#dashReload').addEventListener('click', async () => { await AtlasShell.refresh(); atlasToast.info('Ringkasan diperbarui.'); });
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
    else { atlasToast.info(`Tidak ada tag, scene, atau temuan yang cocok dengan "${raw}".`); return; }
    if (input) input.value = '';
    if (location.hash === '#viewer') AtlasShell.refresh(); else location.hash = '#viewer';
  });
})();
