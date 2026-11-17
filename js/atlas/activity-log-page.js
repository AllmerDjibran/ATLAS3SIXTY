// ==========================================
// LOG AKTIVITAS (khusus admin): jejak audit masuk, perubahan data, dan
// pengaturan. Halaman ini hanya membaca; server tidak menyediakan aksi hapus.
// ==========================================
(() => {
  const CATEGORIES = [
    ['', 'Semua kategori'],
    ['auth', 'Masuk & sesi'],
    ['account', 'Akun pengguna'],
    ['scene', 'Scene'],
    ['link', 'Tautan scene'],
    ['tag', 'Tag peralatan'],
    ['observation', 'Temuan'],
    ['report', 'Laporan'],
    ['procedure', 'Prosedur'],
    ['settings', 'Pengaturan'],
  ];
  const SEVERITIES = [
    ['', 'Semua tingkat'],
    ['info', 'Informasi'],
    ['warning', 'Peringatan'],
    ['critical', 'Kritis'],
  ];
  const ACTION_LABEL = {
    'login.success': 'Masuk berhasil',
    'login.fail': 'Percobaan masuk gagal',
    'login.blocked': 'Masuk diblokir sementara',
    'logout': 'Keluar dari aplikasi',
    'session.force_end': 'Sesi diakhiri',
    'user.register': 'Pendaftaran akun',
    'account.add': 'Akun ditambahkan',
    'account.update': 'Akun diperbarui',
    'account.password_reset': 'Kata sandi direset',
    'account.delete': 'Akun dihapus',
    'scene.create': 'Scene ditambahkan',
    'scene.update': 'Scene diperbarui',
    'scene.delete': 'Scene dihapus',
    'link.create': 'Tautan ditambahkan',
    'link.update': 'Tautan diperbarui',
    'link.bulk_update': 'Tautan diperbarui massal',
    'link.delete': 'Tautan dihapus',
    'tag.create': 'Tag ditambahkan',
    'tag.update': 'Tag diperbarui',
    'tag.bulk_update': 'Tag diperbarui massal',
    'tag.delete': 'Tag dihapus',
    'observation.create': 'Temuan ditambahkan',
    'observation.update': 'Temuan diperbarui',
    'observation.status': 'Status temuan diubah',
    'observation.bulk_update': 'Temuan diperbarui massal',
    'observation.delete': 'Temuan dihapus',
    'report.create': 'Data laporan ditambahkan',
    'report.update': 'Data laporan diperbarui',
    'report.delete': 'Data laporan dihapus',
    'report.email': 'Email laporan dikirim',
    'report.email_failed': 'Email laporan gagal',
    'report.doc_upload': 'Dokumen diunggah',
    'report.doc_delete': 'Dokumen dihapus',
    'report.doc_download': 'Dokumen diunduh',
    'report.pdf_prepare': 'PDF laporan disiapkan',
    'report.share_download': 'PDF laporan diunduh lewat email',
    'report.save': 'Laporan disimpan',
    'report.print': 'Laporan dicetak',
    'procedure.scenario_create': 'Skenario ditambahkan',
    'procedure.scenario_update': 'Skenario diperbarui',
    'procedure.run_start': 'Simulasi dimulai',
    'procedure.run_complete': 'Simulasi selesai',
    'procedure.delete_scenario': 'Skenario dihapus',
    'procedure.delete_run': 'Hasil simulasi dihapus',
    'settings.pi': 'Pengaturan PI diperbarui',
    'settings.email': 'Pengaturan email diperbarui',
  };
  const ROLE = { admin: 'Admin', contributor: 'Kontributor', visitor: 'Pengunjung' };
  const PAGE_SIZE = 25;
  const st = { q: '', category: '', severity: '', from: '', to: '', page: 1, res: null, open: null };
  const esc = escapeHtml;
  let timer = null;

  const sevLabel = (s) => ({ info: 'Informasi', warning: 'Peringatan', critical: 'Kritis' }[s] || s);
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
      const error = new Error(atlasErrText(res, 'Data log tidak bisa dimuat. Coba lagi.'));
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
      <div class="filter">${atlasIcon('cari')}<label class="sr" for="logQ">Cari log</label><input id="logQ" placeholder="Cari ringkasan, pengguna, atau tindakan" value="${esc(st.q)}" autocomplete="off"></div>
      <label class="sr" for="logCat">Kategori</label>
      <select class="select" id="logCat">${CATEGORIES.map(([v, l]) => `<option value="${v}" ${v === st.category ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="sr" for="logSev">Tingkat</label>
      <select class="select" id="logSev">${SEVERITIES.map(([v, l]) => `<option value="${v}" ${v === st.severity ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="log-date"><span>Dari</span><input class="input" type="date" id="logFrom" value="${esc(st.from)}"></label>
      <label class="log-date"><span>Sampai</span><input class="input" type="date" id="logTo" value="${esc(st.to)}"></label>
      <button type="button" class="btn" id="logReset">Atur ulang</button>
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
      return `<div class="log-results page-table is-empty"><div class="empty"><span class="grow">Tidak ada aktivitas yang cocok dengan filter ini.</span></div></div>`;
    }

    const body = rows.map((r) => {
      const isOpen = st.open === r.id;
      const who = r.username
        ? `<span class="who">${atlasAvatarHtml(r.username)}${esc(r.username)}</span>${r.role ? `<span class="line2">${esc(ROLE[r.role] || r.role)}</span>` : ''}`
        : `<span class="muted">Tanpa akun</span>`;
      const target = r.entity || r.entity_id
        ? `${r.entity ? esc(r.entity) : ''}${r.entity_id ? `<span class="line2 mono">${esc(r.entity_id)}</span>` : ''}`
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
        <td class="row-acts"><button type="button" class="btn sm text" data-log-detail="${r.id}" aria-expanded="${isOpen ? 'true' : 'false'}">${isOpen ? 'Tutup' : 'Detail'}</button></td>
      </tr>${isOpen ? `<tr class="log-detail"><td colspan="7">
        <div class="log-detail-body">
          <p class="small"><b>Tindakan:</b> <span class="mono">${esc(r.action)}</span> · <b>Waktu (UTC):</b> <span class="mono">${esc(r.created_at)}</span>${r.user_id ? ` · <b>ID pengguna:</b> ${r.user_id}` : ''}</p>
          <p class="small"><b>Perangkat:</b> ${esc(r.user_agent || '-')}</p>
          ${detail ? `<pre>${esc(detail)}</pre>` : '<p class="small muted">Tidak ada rincian tambahan.</p>'}
        </div></td></tr>` : ''}`;
    }).join('');

    return `<div class="log-results page-table">
      <table class="data log-table">
        <thead><tr><th>Waktu</th><th>Pengguna</th><th>Kategori</th><th>Aktivitas</th><th>Sasaran</th><th>IP</th><th></th></tr></thead>
        <tbody>${body}</tbody>
      </table>
      ${pages > 1 || total > PAGE_SIZE ? `<div class="pager"><span class="muted num">${total} catatan · halaman ${page} dari ${pages}</span>
        <button type="button" class="btn sm" id="logPrev" ${page === 1 ? 'disabled' : ''}>Sebelumnya</button>
        <button type="button" class="btn sm" id="logNext" ${page === pages ? 'disabled' : ''}>Berikutnya</button></div>` : ''}
    </div>`;
  }

  function subText() {
    const s = (st.res && st.res.stats) || {};
    return `${Number(s.last24h) || 0} aktivitas dalam 24 jam terakhir, ${Number(s.alerts24h) || 0} perlu perhatian. Total ${Number(s.total) || 0} catatan tersimpan.`;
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
          <div><h1>Log aktivitas</h1><p class="sub">${esc(subText())}</p></div>
          <div class="actions"><a class="btn" id="logCsv" href="activityLogController.php?${query({ csv: true })}">Ekspor CSV</a></div>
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
