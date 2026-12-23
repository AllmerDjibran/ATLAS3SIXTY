// ==========================================
// LOG AKTIVITAS (khusus admin): jejak audit masuk, perubahan data, dan
// pengaturan. Halaman ini hanya membaca; server tidak menyediakan aksi hapus.
// ==========================================
(() => {
  const CATEGORIES = [
    ['', 'All categories'],
    ['auth', 'Sign-in & sessions'],
    ['account', 'User accounts'],
    ['scene', 'Scenes'],
    ['link', 'Scene links'],
    ['tag', 'Equipment tags'],
    ['observation', 'Observations'],
    ['report', 'Reports'],
    ['procedure', 'Procedures'],
    ['settings', 'Settings'],
  ];
  const SEVERITIES = [
    ['', 'All levels'],
    ['info', 'Information'],
    ['warning', 'Warning'],
    ['critical', 'Critical'],
  ];
  const ACTION_LABEL = {
    'login.success': 'Signed in',
    'login.fail': 'Failed sign-in attempt',
    'login.blocked': 'Sign-in temporarily blocked',
    'logout': 'Signed out',
    'session.force_end': 'Session ended',
    'user.register': 'Account registration',
    'account.add': 'Account added',
    'account.update': 'Account updated',
    'account.password_reset': 'Password reset',
    'account.delete': 'Account deleted',
    'scene.create': 'Scene added',
    'scene.update': 'Scene updated',
    'scene.delete': 'Scene deleted',
    'link.create': 'Link added',
    'link.update': 'Link updated',
    'link.bulk_update': 'Links bulk updated',
    'link.delete': 'Link deleted',
    'tag.create': 'Tag added',
    'tag.update': 'Tag updated',
    'tag.bulk_update': 'Tags bulk updated',
    'tag.delete': 'Tag deleted',
    'observation.create': 'Observation added',
    'observation.update': 'Observation updated',
    'observation.status': 'Observation status changed',
    'observation.bulk_update': 'Observations bulk updated',
    'observation.delete': 'Observation deleted',
    'report.create': 'Report data added',
    'report.update': 'Report data updated',
    'report.delete': 'Report data deleted',
    'report.email': 'Report email sent',
    'report.email_failed': 'Report email failed',
    'report.doc_upload': 'Document uploaded',
    'report.doc_delete': 'Document deleted',
    'report.doc_download': 'Document downloaded',
    'report.pdf_prepare': 'Report PDF prepared',
    'report.share_download': 'Report PDF downloaded via email',
    'report.save': 'Report saved',
    'report.print': 'Report printed',
    'procedure.scenario_create': 'Scenario added',
    'procedure.scenario_update': 'Scenario updated',
    'procedure.run_start': 'Simulation started',
    'procedure.run_complete': 'Simulation finished',
    'procedure.delete_scenario': 'Scenario deleted',
    'procedure.delete_run': 'Simulation result deleted',
    'settings.pi': 'PI settings updated',
    'settings.email': 'Email settings updated',
  };
  const ROLE = { admin: 'Admin', contributor: 'Contributor', visitor: 'Visitor' };
  // Nilai entity di database tetap kunci lama (bahasa Indonesia); yang tampil labelnya.
  const ENTITY_LABEL = { akun: 'Account', laporan: 'Report', pengaturan: 'Settings', prosedur: 'Procedure', scene: 'Scene', tag: 'Tag', tautan: 'Scene link', temuan: 'Observation' };
  const PAGE_SIZE = 25;
  const st = { q: '', category: '', severity: '', from: '', to: '', page: 1, res: null, open: null };
  const esc = escapeHtml;
  let timer = null;

  const sevLabel = (s) => ({ info: 'Information', warning: 'Warning', critical: 'Critical' }[s] || s);
  const sevPill = (s) => `<span class="pill${s === 'warning' ? ' neg' : s === 'critical' ? ' crit' : ''}">${esc(sevLabel(s))}</span>`;

  function query(extra = {}) {
    const p = new URLSearchParams();
    if (st.q.trim()) p.set('q', st.q.trim());
    if (st.category) p.set('category', st.category);
    if (st.severity) p.set('severity', st.severity);
    if (st.from) p.set('from', st.from);
    if (st.to) p.set('to', st.to);
    if (extra.page) p.set('page', String(extra.page));
    if (extra.csv) p.set('format', 'csv');
    else p.set('per_page', String(PAGE_SIZE));
    return p.toString();
  }

  async function load(page) {
    const res = await atlasApi('activityLogController.php?' + query({ page }));
    if (!res || res.status !== 'success') {
      const error = new Error(atlasErrText(res, 'Log data could not be loaded. Try again.'));
      error.atlasCode = res?.code || '';
      throw error;
    }
    return {
      data: Array.isArray(res.data) ? res.data : [],
      total: Number(res.total) || 0,
      page: Number(res.page) || 1,
      pages: Math.max(1, Number(res.pages) || 1),
      stats: res.stats || {},
    };
  }

  async function render(sheet) {
    st.res = await load(st.page);
    paint(sheet);
  }

  async function refresh(sheet) {
    try {
      st.res = await load(st.page);
      paint(sheet, true);
    } catch (e) {
      atlasToast.error(atlasErrText(e));
    }
  }

  function toolbar() {
    return `<div class="toolbar">
      <div class="filter">${atlasIcon('cari')}<label class="sr" for="logQ">Search log</label><input id="logQ" placeholder="Search summary, user, or action" value="${esc(st.q)}" autocomplete="off"></div>
      <label class="sr" for="logCat">Category</label>
      <select class="select" id="logCat">${CATEGORIES.map(([v, l]) => `<option value="${v}" ${v === st.category ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="sr" for="logSev">Level</label>
      <select class="select" id="logSev">${SEVERITIES.map(([v, l]) => `<option value="${v}" ${v === st.severity ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="log-date"><span>From</span><input class="input" type="date" id="logFrom" value="${esc(st.from)}"></label>
      <label class="log-date"><span>To</span><input class="input" type="date" id="logTo" value="${esc(st.to)}"></label>
      <button type="button" class="btn" id="logReset">Reset</button>
    </div>`;
  }

  function results() {
    const res = st.res || {};
    const rows = res.data || [];
    const stats = res.stats || {};
    const total = Number(res.total) || 0;
    const pages = Math.max(1, Number(res.pages) || 1);
    const page = Math.max(1, Number(res.page) || 1);

    if (!rows.length) {
      return `<div class="log-results page-table is-empty"><div class="empty"><span class="grow">No activity matches these filters.</span></div></div>`;
    }

    const body = rows.map((r) => {
      const isOpen = st.open === r.id;
      const who = r.username
        ? `<span class="who">${atlasAvatarHtml(r.username)}${esc(r.username)}</span>${r.role ? `<span class="line2">${esc(ROLE[r.role] || r.role)}</span>` : ''}`
        : `<span class="muted">No account</span>`;
      const target = r.entity || r.entity_id
        ? `${r.entity ? esc(ENTITY_LABEL[r.entity] || r.entity) : ''}${r.entity_id ? `<span class="line2 mono">${esc(r.entity_id)}</span>` : ''}`
        : '<span class="muted">-</span>';
      const when = r.created_at ? esc(atlasFmt.dateTime(atlasUtcLocal(r.created_at))) : '';
      let detail = String(r.detail || '');
      try { if (detail) detail = JSON.stringify(JSON.parse(detail), null, 2); } catch (e) { /* tampilkan apa adanya */ }
      return `<tr class="log-row${isOpen ? ' open' : ''}">
        <td class="log-when">${when}</td>
        <td>${who}</td>
        <td>${esc(r.category_label || r.category)} ${sevPill(r.severity)}</td>
        <td><span class="log-summary">${esc(r.summary)}</span><span class="log-action">${esc(ACTION_LABEL[r.action] || r.action)}</span></td>
        <td>${target}</td>
        <td class="mono small">${esc(r.ip || '-')}</td>
        <td class="row-acts"><button type="button" class="btn sm text" data-log-detail="${r.id}" aria-expanded="${isOpen ? 'true' : 'false'}">${isOpen ? 'Close' : 'Details'}</button></td>
      </tr>${isOpen ? `<tr class="log-detail"><td colspan="7">
        <div class="log-detail-body">
          <p class="small"><b>Action:</b> <span class="mono">${esc(r.action)}</span> <span class="meta-part"><b>Time (UTC):</b> <span class="mono">${esc(r.created_at)}</span></span>${r.user_id ? ` <span class="meta-part"><b>User ID:</b> ${r.user_id}</span>` : ''}</p>
          <p class="small"><b>Device:</b> ${esc(r.user_agent || '-')} <span class="meta-part"><b>IP:</b> <span class="mono">${esc(r.ip || '-')}</span></span></p>
          ${detail ? `<pre>${esc(detail)}</pre>` : '<p class="small muted">No additional details.</p>'}
        </div></td></tr>` : ''}`;
    }).join('');

    return `<div class="log-results page-table">
      <table class="data log-table">
        <thead><tr><th>Time</th><th>User</th><th>Category</th><th>Activity</th><th>Target</th><th>IP</th><th></th></tr></thead>
        <tbody>${body}</tbody>
      </table>
      ${pages > 1 || total > PAGE_SIZE ? `<div class="pager"><span class="muted num">${atlasPlural(total, 'entry', 'entries')}, page ${page} of ${pages}</span>
        <button type="button" class="btn sm" id="logPrev" ${page === 1 ? 'disabled' : ''}>Previous</button>
        <button type="button" class="btn sm" id="logNext" ${page === pages ? 'disabled' : ''}>Next</button></div>` : ''}
    </div>`;
  }

  function subText() {
    const s = (st.res && st.res.stats) || {};
    return `${atlasPlural(Number(s.last24h) || 0, 'activity', 'activities')} in the last 24 hours, ${Number(s.alerts24h) || 0} need attention. ${atlasPlural(Number(s.total) || 0, 'entry', 'entries')} stored in total.`;
  }

  function bindResults(sheet) {
    sheet.querySelector('#logPrev')?.addEventListener('click', () => { st.page--; refresh(sheet); });
    sheet.querySelector('#logNext')?.addEventListener('click', () => { st.page++; refresh(sheet); });
  }

  function paint(sheet, partial = false) {
    if (partial) {
      const tmp = document.createElement('div');
      tmp.innerHTML = results();
      sheet.querySelector('.log-results')?.replaceWith(tmp.querySelector('.log-results'));
      const sub = sheet.querySelector('.title-row .sub');
      if (sub) sub.textContent = subText();
      const csv = sheet.querySelector('#logCsv');
      if (csv) csv.href = 'activityLogController.php?' + query({ csv: true });
      bindResults(sheet);
      return;
    }

    sheet.innerHTML = `<div class="view page-view log-view">
      <section class="page-head">
        <div class="title-row">
          <div><h1>Activity log</h1><p class="sub">${esc(subText())}</p></div>
          <div class="actions"><a class="btn" id="logCsv" href="activityLogController.php?${query({ csv: true })}">Export CSV</a></div>
        </div>
        ${toolbar()}
      </section>
      ${results()}
    </div>`;

    const q = sheet.querySelector('#logQ');
    q.addEventListener('input', () => {
      st.q = q.value;
      st.page = 1;
      clearTimeout(timer);
      timer = setTimeout(() => refresh(sheet), 250);
    });
    sheet.querySelector('#logCat').addEventListener('change', (e) => { st.category = e.target.value; st.page = 1; refresh(sheet); });
    sheet.querySelector('#logSev').addEventListener('change', (e) => { st.severity = e.target.value; st.page = 1; refresh(sheet); });
    sheet.querySelector('#logFrom').addEventListener('change', (e) => { st.from = e.target.value; st.page = 1; refresh(sheet); });
    sheet.querySelector('#logTo').addEventListener('change', (e) => { st.to = e.target.value; st.page = 1; refresh(sheet); });
    sheet.querySelector('#logReset').addEventListener('click', () => {
      st.q = ''; st.category = ''; st.severity = ''; st.from = ''; st.to = ''; st.page = 1; st.open = null;
      sheet.querySelector('#logQ').value = '';
      sheet.querySelector('#logCat').value = '';
      sheet.querySelector('#logSev').value = '';
      sheet.querySelector('#logFrom').value = '';
      sheet.querySelector('#logTo').value = '';
      refresh(sheet);
    });

    sheet.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-log-detail]');
      if (!btn) return;
      const id = Number(btn.dataset.logDetail);
      st.open = st.open === id ? null : id;
      const card = sheet.querySelector('.log-results');
      const keepTop = card ? card.scrollTop : 0;
      const tmp = document.createElement('div');
      tmp.innerHTML = results();
      const next = tmp.querySelector('.log-results');
      if (next && card) {
        card.replaceWith(next);
        next.scrollTop = keepTop;
      }
      bindResults(sheet);
    });
    bindResults(sheet);
  }

  AtlasShell.register('log', {
    render,
    unmount() {
      if (location.hash === '#log') return;
      clearTimeout(timer);
      st.q = ''; st.category = ''; st.severity = ''; st.from = ''; st.to = ''; st.page = 1; st.res = null; st.open = null;
    },
  });
})();
