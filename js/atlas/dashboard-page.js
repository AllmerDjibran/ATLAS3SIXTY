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
  // Seperti mesin pencari: saat mengetik, daftar hasil (tag, scene, temuan) muncul
  // di bawah kotak cari. Panah atas/bawah memilih hasil, Enter membuka hasil itu,
  // Esc menutup daftar. Data diambil sekali lalu dipakai ulang sampai data berubah.
  const SEARCH_TTL = 15000;
  const SEARCH_MAX_PER_GROUP = 20;
  let searchData = null;
  let searchFetchedAt = 0;
  let searchQuery = '';
  let searchRows = [];
  let searchActive = -1;
  let searchTimer = 0;
  let searchToken = 0;
  let searchWired = false;

  const searchEls = () => ({
    form: document.getElementById('shellSearch'),
    input: document.getElementById('shellSearchInput'),
  });

  function searchLoad() {
    if (searchData && Date.now() - searchFetchedAt < SEARCH_TTL) return Promise.resolve(searchData);
    return Promise.all([
      atlasApi('tagController.php?all=1'),
      atlasApi('getScenes.php'),
      atlasApi('observationController.php'),
    ]).then(([tg, sc, ob]) => {
      const failed = [tg, sc, ob].find((x) => x.status !== 'success');
      if (failed) throw failed;
      searchData = {
        tags: Array.isArray(tg.data) ? tg.data : [],
        scenes: Array.isArray(sc.data) ? sc.data : [],
        obs: Array.isArray(ob.data) ? ob.data : [],
      };
      searchFetchedAt = Date.now();
      return searchData;
    });
  }

  // 0 = sama persis, 1 = diawali kata kunci, 2 = memuat kata kunci, -1 = tidak cocok.
  function searchRank(primary, fields, q) {
    const p = String(primary || '').toLowerCase();
    if (p === q) return 0;
    if (p.startsWith(q)) return 1;
    return fields.some((v) => String(v || '').toLowerCase().includes(q)) ? 2 : -1;
  }

  function searchCompute(data, raw) {
    const q = raw.trim().toLowerCase();
    const sceneById = new Map(data.scenes.map((s) => [s.id, s]));
    const tags = [];
    const scenes = [];
    const obs = [];
    data.tags.forEach((t) => {
      const s = sceneById.get(t.scene_id) || {};
      const sceneText = [s.scene_id, s.title].filter(Boolean).join(' ');
      const rank = searchRank(t.label, [t.equipment_id, t.description, t.manufacturer, t.model, t.location, t.pi_tag, t.pi_var_name, sceneText], q);
      if (rank < 0) return;
      tags.push({
        rank, kind: 'tag', id: t.id, sceneId: t.scene_id, icon: 'tags',
        title: t.label || '-', label: String(t.label || ''),
        sub: [t.description, sceneText].filter(Boolean).join(' · '),
      });
    });
    data.scenes.forEach((s) => {
      const rank = searchRank(s.scene_id, [s.title, s.area], q);
      if (rank < 0) return;
      scenes.push({
        rank, kind: 'scene', id: s.id, sceneId: s.id, icon: 'scene',
        title: s.title ? `${s.scene_id || s.id} — ${s.title}` : String(s.scene_id || s.id),
        label: String(s.scene_id || ''),
        sub: s.area || '',
      });
    });
    data.obs.forEach((o) => {
      const rank = searchRank(o.observation_id, [o.title, o.scene_code, o.pic, o.description, o.type, o.status], q);
      if (rank < 0) return;
      obs.push({
        rank, kind: 'obs', id: o.id, sceneId: o.scene_id, icon: 'observations',
        title: o.title || String(o.observation_id || ''),
        label: String(o.observation_id || ''),
        sub: [o.observation_id, o.scene_code, o.status, o.pic].filter(Boolean).join(' · '),
      });
    });
    const byRank = (a, b) => a.rank - b.rank || a.label.localeCompare(b.label);
    return [
      ['Tags', tags.sort(byRank)],
      ['Scenes', scenes.sort(byRank)],
      ['Observations', obs.sort(byRank)],
    ];
  }

  function searchMark(value, q) {
    const text = String(value ?? '');
    const at = q ? text.toLowerCase().indexOf(q) : -1;
    if (at < 0) return escapeHtml(text);
    return `${escapeHtml(text.slice(0, at))}<mark>${escapeHtml(text.slice(at, at + q.length))}</mark>${escapeHtml(text.slice(at + q.length))}`;
  }

  function searchPanel() {
    const { form } = searchEls();
    if (!form) return null;
    let panel = form.querySelector('#shellSearchResults');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'shellSearchResults';
      panel.className = 'search-results';
      panel.setAttribute('role', 'listbox');
      panel.setAttribute('aria-label', 'Search results');
      panel.hidden = true;
      form.appendChild(panel);
    }
    return panel;
  }

  function searchPaint(q, groups) {
    const panel = searchPanel();
    if (!panel) return;
    searchRows = [];
    let html = '';
    let total = 0;
    groups.forEach(([title, list]) => {
      if (!list.length) return;
      total += list.length;
      html += `<div class="grp" role="presentation">${escapeHtml(title)} (${list.length})</div>`;
      list.slice(0, SEARCH_MAX_PER_GROUP).forEach((row) => {
        const i = searchRows.length;
        searchRows.push(row);
        html += `<button type="button" class="search-result" role="option" aria-selected="false" data-idx="${i}">`
          + `<span class="search-result-icon">${atlasIcon(row.icon, 15)}</span>`
          + `<span class="search-result-body"><span class="search-result-label">${searchMark(row.title, q)}</span>`
          + `${row.sub ? `<span class="search-result-sub">${searchMark(row.sub, q)}</span>` : ''}</span></button>`;
      });
    });
    if (!total) html = `<div class="search-empty">No tags, scenes, or observations match "${escapeHtml(q)}".</div>`;
    else if (total > searchRows.length) html += `<div class="search-empty">Showing ${searchRows.length} of ${total} results. Type more to narrow the list.</div>`;
    panel.innerHTML = html;
    panel.hidden = false;
    searchActive = -1;
    const { input } = searchEls();
    if (input) input.setAttribute('aria-expanded', 'true');
  }

  function searchSetActive(delta) {
    const panel = searchPanel();
    if (!panel || panel.hidden || !searchRows.length) return false;
    const n = searchRows.length;
    searchActive = searchActive < 0 ? (delta > 0 ? 0 : n - 1) : (searchActive + delta + n) % n;
    panel.querySelectorAll('.search-result').forEach((btn, i) => {
      const on = i === searchActive;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
      if (on) btn.scrollIntoView({ block: 'nearest' });
    });
    return true;
  }

  function searchHide() {
    const { input } = searchEls();
    const panel = input ? searchPanel() : null;
    if (panel) panel.hidden = true;
    if (input) input.setAttribute('aria-expanded', 'false');
    searchQuery = '';
    searchRows = [];
    searchActive = -1;
  }

  function searchOpen(row) {
    const { input } = searchEls();
    if (input) input.value = '';
    searchHide();
    if (!row) return;
    if (row.kind === 'obs') {
      if (window.AtlasObservations) AtlasObservations.focus(row.id);
      AtlasShell.go('temuan');
      return;
    }
    if (row.kind === 'tag') AtlasViewer.queue({ sceneId: Number(row.sceneId), select: { kind: 'tag', id: Number(row.id) } });
    else AtlasViewer.queue({ sceneId: Number(row.sceneId) });
    if (location.hash === '#viewer') AtlasShell.refresh();
    else location.hash = '#viewer';
  }

  async function searchRun(raw, openFirst = false) {
    clearTimeout(searchTimer);
    searchTimer = 0;
    const q = String(raw || '').trim();
    if (!q) { searchHide(); return; }
    const token = ++searchToken;
    let data;
    try {
      data = await searchLoad();
    } catch (failed) {
      if (token !== searchToken) return;
      if (openFirst) { atlasToast.respond(failed); return; }
      const panel = searchPanel();
      if (!panel) return;
      panel.innerHTML = `<div class="search-empty" role="alert">${escapeHtml(atlasErrText(failed, 'Search is not available. Try again.'))}</div>`;
      panel.hidden = false;
      searchRows = [];
      searchQuery = q;
      return;
    }
    if (token !== searchToken) return;
    const { input } = searchEls();
    if (!input || input.value.trim() !== q) return;
    searchQuery = q;
    searchPaint(q, searchCompute(data, q));
    if (openFirst && searchRows.length) searchOpen(searchRows[0]);
  }

  function wireGlobalSearch() {
    if (searchWired) return;
    const { form, input } = searchEls();
    if (!form || !input) return;
    searchWired = true;
    const panel = searchPanel();
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', 'shellSearchResults');

    input.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = 0;
      const value = input.value.trim();
      if (!value) { searchToken++; searchHide(); return; }
      searchTimer = setTimeout(() => {
        searchTimer = 0;
        searchRun(input.value.trim());
      }, 180);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (searchSetActive(event.key === 'ArrowDown' ? 1 : -1)) event.preventDefault();
      } else if (event.key === 'Escape' && panel && !panel.hidden) {
        event.preventDefault();
        searchHide();
      }
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const raw = input.value.trim();
      if (!raw) { searchHide(); return; }
      if (panel && !panel.hidden && searchQuery === raw && searchRows.length) {
        searchOpen(searchRows[searchActive >= 0 ? searchActive : 0]);
        return;
      }
      searchRun(raw, true);
    });
    panel.addEventListener('click', (event) => {
      const btn = event.target.closest && event.target.closest('[data-idx]');
      if (btn) searchOpen(searchRows[Number(btn.dataset.idx)]);
    });
    document.addEventListener('click', (event) => {
      if (!panel.hidden && !form.contains(event.target)) searchHide();
    });
    document.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        input.focus();
        input.select();
      }
    });
  }

  // Data berubah (tambah/ubah/hapus): buang salinan hasil cari agar pencarian berikutnya segar.
  AtlasShell.on('data-changed', () => { searchData = null; searchFetchedAt = 0; });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireGlobalSearch);
  else wireGlobalSearch();
})();
