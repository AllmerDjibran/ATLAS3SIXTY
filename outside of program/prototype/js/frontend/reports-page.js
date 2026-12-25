// ==========================================
// LAPORAN (setara modul Reports aplikasi, reporting.js). Satu sumber isi dokumen (atlasBuildReportBody,
// padanan rpReportDocBody) dipakai pratinjau, cetak, PDF, dan badan email. Isi memakai inline style supaya
// tampil sama di iframe pratinjau, di html2canvas, dan di klien email.
// Cakupan grup membatasi baris data ke scene di grup itu (lihat ledger Task 14).
// ==========================================
const ATLAS_RP_WIDGET_LABEL = { obs_stats: 'Statistik temuan', obs_list: 'Daftar temuan', tag_summary: 'Ringkasan tag', text_note: 'Catatan' };
const ATLAS_RP_EMAIL_RE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

function atlasReportScope(data, groupId) {
  const grp = data.groups.find((g) => g.id === groupId) || null;
  // Grup tanpa scene terpilih = semua scene, termasuk scene yang ditambahkan sesudah grup dibuat.
  const ids = grp && (grp.sceneIds || []).length ? new Set(grp.sceneIds.map(String)) : null;
  const inScope = (sceneId) => !ids || ids.has(String(sceneId));
  return { grp, inScope, scenes: data.scenes.filter((s) => inScope(s.id)) };
}

// data = {templates, snippets, groups, scenes, tags, observations}; opts = {templateId, groupId, title, by, now}
function atlasBuildReportBody(data, { templateId, groupId, title, by, now }) {
  const esc = escapeHtml;
  const MUTED = '#5d5f60';
  const th = `text-align:left;font-weight:400;color:${MUTED};padding:4px 8px 4px 0;border-bottom:1px solid #d9dbde;font-size:11px`;
  const td = 'padding:5px 8px 5px 0;border-bottom:1px solid #eceef0;vertical-align:top;font-size:11px';
  const tpl = data.templates.find((t) => t.id === templateId) || null;
  const { grp, inScope, scenes } = atlasReportScope(data, groupId);
  const obs = data.observations.filter((o) => inScope(o.scene_id));
  const status = (s) => (window.atlasStatusLabel || {})[s] || s;
  const overdue = (o) => o.status !== 'Closed' && !!atlasFmt.relativeDue(o.due_date)?.overdue;
  const table = (cols, rows) => `<table style="width:100%;border-collapse:collapse"><thead><tr>${cols.map((c) => `<th style="${th}${c.num ? ';text-align:right' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  const empty = (t) => `<p style="color:${MUTED};margin:0">${esc(t)}</p>`;

  function widget(snip) {
    switch (snip.widgetType) {
      case 'obs_stats': {
        const rows = obs.filter((o) => !snip.filterScene || String(o.scene_id) === String(snip.filterScene));
        const fig = (n, label) => `<div style="display:inline-block;vertical-align:top;margin:0 28px 0 0"><div style="font-size:18px;line-height:22px">${n}</div><div style="color:${MUTED}">${esc(label)}</div></div>`;
        return fig(rows.length, 'total') + fig(rows.filter((o) => o.status === 'Open').length, 'terbuka') + fig(rows.filter((o) => o.status === 'In Progress').length, 'dikerjakan')
          + fig(rows.filter((o) => o.status === 'Closed').length, 'selesai') + fig(rows.filter(overdue).length, 'lewat tenggat');
      }
      case 'obs_list': {
        const rows = obs.filter((o) => (!snip.filterScene || String(o.scene_id) === String(snip.filterScene)) && (!snip.filterStatus || o.status === snip.filterStatus) && (!snip.filterType || o.type === snip.filterType))
          .sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')));
        if (!rows.length) return empty('Tidak ada temuan yang cocok di cakupan ini.');
        return table([{ label: 'Scene' }, { label: 'Temuan' }, { label: 'Jenis' }, { label: 'Status' }, { label: 'Tenggat' }, { label: 'PIC' }], rows.map((o) => {
          const due = atlasFmt.relativeDue(o.due_date);
          return `<tr><td style="${td};white-space:nowrap">${esc(o.scene_code || '')}</td><td style="${td}">${esc(o.title)}</td><td style="${td}">${esc(ATLAS_OBS_TYPE_LABEL[o.type] || o.type || '-')}</td>
            <td style="${td}">${esc(status(o.status))}</td><td style="${td};white-space:nowrap">${o.due_date ? esc(atlasFmt.date(o.due_date)) + (overdue(o) ? `<br><span style="color:#b3261e">${esc(due.text)}</span>` : '') : '-'}</td><td style="${td}">${esc(o.pic || '-')}</td></tr>`;
        })) + `<p style="color:${MUTED};margin:4px 0 0">${rows.length} temuan</p>`;
      }
      case 'tag_summary': {
        const rows = scenes.filter((s) => !snip.filterScene || String(s.id) === String(snip.filterScene));
        if (!rows.length) return empty('Tidak ada scene di cakupan ini.');
        return table([{ label: 'Scene' }, { label: 'Judul' }, { label: 'Tag', num: true }, { label: 'Temuan belum selesai', num: true }], rows.map((s) =>
          `<tr><td style="${td};white-space:nowrap">${esc(s.scene_id)}</td><td style="${td}">${esc(s.title || '-')}</td><td style="${td};text-align:right">${data.tags.filter((t) => String(t.scene_id) === String(s.id)).length}</td>
            <td style="${td};text-align:right">${obs.filter((o) => String(o.scene_id) === String(s.id) && o.status !== 'Closed').length}</td></tr>`));
      }
      case 'text_note':
        return `<p style="margin:0">${esc(snip.textBody || '').replace(/\n/g, '<br>')}</p>`;
      default:
        return empty('Jenis bagian tidak dikenal.');
    }
  }

  const snips = tpl ? (tpl.snippetIds || []).map((id) => data.snippets.find((s) => s.id === id)).filter(Boolean) : [];
  const head = `<h1 style="font-size:16px;line-height:22px;font-weight:600;margin:0">${esc(title)}</h1>
    <p style="color:${MUTED};margin:2px 0 0">Cakupan: ${esc(grp ? grp.name : 'Semua scene')} (${scenes.length} scene) · Dibuat oleh ${esc(by)} · ${esc(atlasFmt.dateTime(now))}</p>
    ${tpl && tpl.description ? `<p style="margin:8px 0 0">${esc(tpl.description)}</p>` : ''}`;
  const parts = snips.length
    ? snips.map((s) => `<section style="page-break-inside:avoid"><h2 style="font-size:13px;line-height:18px;font-weight:600;margin:20px 0 6px">${esc(s.title)}</h2>${widget(s)}</section>`).join('')
    : `<p style="color:${MUTED};margin:20px 0 0">Template ini belum punya bagian.</p>`;
  return `<div style="font-family:'IBM Plex Sans',Arial,sans-serif;color:#131416;font-size:12px;line-height:17px">${head}${parts}</div>`;
}

// Dokumen lengkap untuk iframe pratinjau dan dialog cetak.
function atlasBuildReportHtml(data, opts) {
  const font = (f) => new URL('assets/fonts/' + f, location.href).href;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${escapeHtml(opts.title)}</title><style>
    @font-face{font-family:"IBM Plex Sans";src:url("${font('IBMPlexSans-var.woff2')}") format("woff2");font-weight:400 600}
    @page{size:A4;margin:16mm 14mm}
    html,body{margin:0;background:#fff}
    .doc{max-width:718px;margin:0 auto;padding:32px 36px}
    @media print{.doc{padding:0;max-width:none}}
  </style></head><body><div class="doc">${atlasBuildReportBody(data, opts)}</div></body></html>`;
}

// Badan email: isi dokumen yang sama dengan bingkai pengirim di atas dan catatan lampiran.
function atlasBuildReportEmail(data, opts, pdfName) {
  return `<div style="background:#f2f3f4;padding:16px;font-family:'IBM Plex Sans',Arial,sans-serif">
    <div style="max-width:760px;margin:0 auto;background:#fff;border:1px solid #e3e5e7;border-radius:6px;overflow:hidden">
      <div style="padding:12px 20px;border-bottom:1px solid #e3e5e7;font-size:12px;color:#5d5f60">ATLAS 3SIXTY · Laporan</div>
      ${pdfName ? `<div style="padding:10px 20px;background:#f6f7f8;font-size:12px;color:#131416">PDF laporan terlampir: ${escapeHtml(pdfName)}</div>` : ''}
      <div style="padding:20px">${atlasBuildReportBody(data, opts)}</div>
    </div></div>`;
}

// Nama berkas dan folder pustaka, port rpReportFileNames.
function atlasReportFileNames(data, opts) {
  const n = AtlasClock.now();
  const date = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  const grp = data.groups.find((g) => g.id === opts.groupId);
  const tpl = data.templates.find((t) => t.id === opts.templateId);
  const safeGrp = grp ? grp.name.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 20) + '_' : '';
  const safeTtl = String(opts.title).replace(/[^a-zA-Z0-9]/g, '_').slice(0, 40);
  const folder = String((tpl && tpl.name) || opts.title).replace(/[^a-zA-Z0-9 -]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return { filename: safeGrp + safeTtl + '_' + date + '.pdf', folder };
}

// PDF A4 dari isi dokumen: html2canvas lebar 718px (190 mm), jsPDF margin 10 mm, dipotong per halaman,
// kepala dan kaki halaman digambar vektor seperti rpRenderReportPDF.
async function atlasReportPdf(data, opts) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;left:-10000px;top:0;width:718px;box-sizing:border-box;background:#fff;padding:8px 0 16px';
  wrap.innerHTML = atlasBuildReportBody(data, opts);
  document.body.appendChild(wrap);
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const canvas = await html2canvas(wrap, { scale: 1.5, backgroundColor: '#ffffff', logging: false });
    const pdf = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
    const MX = 10, TOP = 18, FOOT = H - 8, CONTENT_H = FOOT - TOP - 5, pageW = W - MX * 2;
    const scale = canvas.width / pageW, totalH = canvas.height / scale;
    for (let y = 0; y < totalH; y += CONTENT_H) {
      if (y > 0) pdf.addPage();
      const srcY = y * scale, srcH = Math.min(CONTENT_H * scale, canvas.height - srcY);
      const slice = document.createElement('canvas');
      slice.width = canvas.width; slice.height = Math.ceil(srcH);
      slice.getContext('2d').drawImage(canvas, 0, srcY, canvas.width, srcH, 0, 0, canvas.width, srcH);
      pdf.addImage(slice.toDataURL('image/jpeg', 0.9), 'JPEG', MX, TOP, pageW, srcH / scale);
    }
    const pages = pdf.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      pdf.setPage(p);
      pdf.setTextColor(19, 20, 22); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10);
      pdf.text(String(opts.title).slice(0, 90), MX, 11);
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(93, 95, 96);
      pdf.text('ATLAS 3SIXTY', W - MX, 11, { align: 'right' });
      pdf.setDrawColor(217, 219, 222); pdf.line(MX, 13.5, W - MX, 13.5);
      pdf.text(`Halaman ${p} dari ${pages}  ·  Dibuat ${atlasFmt.dateTime(opts.now)}`, W / 2, FOOT, { align: 'center' });
    }
    return { blob: pdf.output('blob'), ...atlasReportFileNames(data, opts) };
  } finally {
    wrap.remove();
  }
}

Object.assign(window, { atlasBuildReportBody, atlasBuildReportHtml, atlasBuildReportEmail, atlasReportPdf, atlasReportFileNames });

(() => {
  const API = 'reportController.php';
  const st = { tab: 'susun', tpl: null, grp: null, title: null, to: null, attach: true, edit: null, out: null };
  let data = null, previewTimer = 0;
  const esc = escapeHtml;
  const LOG_LABEL = { email: 'Dikirim', save: 'Disimpan', print: 'Dicetak atau diunduh' };
  const splitEmails = (s) => String(s || '').split(/[,;\n]/).map((e) => e.trim()).filter(Boolean);
  const post = (json) => atlasApi(API, { method: 'POST', json });

  async function load() {
    const write = AtlasShell.canWrite();
    const get = (what) => atlasApi(`${API}?what=${what}`);
    const [tp, sn, gr, dc, lg, ob, sc, tg, ox] = await Promise.all([get('templates'), get('snippets'), get('groups'), get('docs'), get('log'),
      atlasApi('observationController.php'), atlasApi('getScenes.php'), atlasApi('tagController.php?all=1'), write ? get('outbox') : Promise.resolve(null)]);
    const ok = (r) => (r && r.status === 'success' ? r.data : []);
    return { templates: ok(tp), snippets: ok(sn), groups: ok(gr), docs: ok(dc), log: ok(lg), observations: ok(ob), scenes: ok(sc).slice().sort((a, b) => a.id - b.id), tags: ok(tg), outbox: ok(ox) };
  }

  const sceneCount = (g) => ((g.sceneIds || []).length ? `${g.sceneIds.length} scene` : 'semua scene');
  const tplOf = () => data.templates.find((t) => t.id === st.tpl) || null;
  const grpOf = () => data.groups.find((g) => g.id === st.grp) || null;
  const defaultTitle = () => { const t = tplOf(); return t ? `${t.name} ${atlasFmt.date(atlasLocalIso(AtlasClock.now()))}` : 'Laporan'; };
  const titleNow = () => (st.title ?? defaultTitle()).trim() || defaultTitle();
  const toNow = () => st.to ?? (grpOf()?.emails || []).join(', ');
  const opts = () => ({ templateId: st.tpl, groupId: st.grp, title: titleNow(), by: AtlasSession.current()?.username || '-', now: atlasLocalIso(AtlasClock.now()) });

  async function render(sheet) {
    data = await load();
    const write = AtlasShell.canWrite(), admin = AtlasShell.isAdmin();
    if (!data.templates.some((t) => t.id === st.tpl)) { st.tpl = data.templates[0]?.id ?? null; st.title = null; }
    if (st.grp !== '' && !data.groups.some((g) => g.id === st.grp)) { st.grp = data.groups[0]?.id ?? ''; st.to = null; }
    if (!write && (st.tab === 'kotak')) st.tab = 'susun';
    const lastMail = data.log.find((l) => l.action === 'email');
    const sub = lastMail
      ? `Laporan terakhir dikirim ${esc(atlasFmt.dateTime(atlasLocalIso(lastMail.timestamp)))} ${admin && lastMail.recipients ? `ke ${esc(lastMail.recipients)}` : `oleh ${esc(lastMail.user)}`}.`
      : 'Belum ada laporan yang dikirim.';
    const tabs = [['susun', 'Susun laporan', null], ['pustaka', 'Pustaka dokumen', data.docs.length], ...(write ? [['kotak', 'Kotak keluar (simulasi)', data.outbox.length]] : []), ['riwayat', 'Riwayat', data.log.length]];
    sheet.innerHTML = `<div class="view">
      <div class="title-row"><div><h1>Laporan</h1><p class="sub">${sub}</p></div></div>
      <div class="tabs" role="tablist">${tabs.map(([id, l, n]) => `<button type="button" role="tab" data-rtab="${id}" aria-selected="${st.tab === id}">${l}${n != null ? `<span class="n">${n}</span>` : ''}</button>`).join('')}</div>
      <div id="rpBody">${st.tab === 'susun' ? composeHtml(write, admin) : st.tab === 'pustaka' ? docsHtml(write, admin) : st.tab === 'kotak' ? outboxHtml() : logHtml(admin)}</div>
    </div>`;
    sheet.querySelectorAll('[data-rtab]').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.rtab; st.edit = null; AtlasShell.refresh(); }));
    sheet.querySelectorAll('[data-rtab-go]').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.rtabGo; AtlasShell.refresh(); }));
    if (st.tab === 'susun') wireCompose(sheet, write, admin);
    else if (st.tab === 'pustaka') wireDocs(sheet);
    else if (st.tab === 'kotak') wireOutbox(sheet);
  }

  // ---------- Susun laporan ----------
  function composeHtml(write, admin) {
    const tpl = tplOf();
    const snips = tpl ? (tpl.snippetIds || []).map((id) => data.snippets.find((s) => s.id === id)).filter(Boolean) : [];
    let left;
    if (st.edit && st.edit.kind === 'tpl') left = tplFormHtml();
    else if (st.edit && st.edit.kind === 'grp') left = grpFormHtml();
    else if (st.edit && st.edit.kind === 'snip') left = snipFormHtml();
    else left = `
      <h2 class="section-title">Template</h2>
      ${data.templates.length ? `<div class="tpl-list" id="rpTplList">${data.templates.map((t) => `<button type="button" data-tpl="${esc(t.id)}" aria-pressed="${t.id === st.tpl}">${esc(t.name)}<span>${(t.snippetIds || []).length} bagian</span></button>`).join('')}</div>`
        : `<p class="muted small" id="rpTplList">Belum ada template.</p>`}
      ${admin ? `<div class="rp-acts">${tpl ? '<button type="button" class="btn sm text" id="rpTplEdit">Ubah template</button><button type="button" class="btn sm text danger" id="rpTplDelete">Hapus</button>' : ''}</div><button type="button" class="btn sm" id="rpTplNew">Template baru</button>` : ''}
      <h2 class="section-title rp-gap">Bagian di template ini</h2>
      ${snips.length ? `<ol class="rp-parts">${snips.map((s) => `<li>${esc(s.title)}<span class="small muted">${esc(ATLAS_RP_WIDGET_LABEL[s.widgetType] || s.widgetType)}</span></li>`).join('')}</ol>` : '<p class="muted small">Belum ada bagian.</p>'}
      ${admin ? `<h2 class="section-title rp-gap">Bagian laporan</h2>
        <ul class="rp-groups" id="rpSnipList">${data.snippets.map((sn) => `<li><span>${esc(sn.title)}</span><span class="small muted">${esc(ATLAS_RP_WIDGET_LABEL[sn.widgetType] || sn.widgetType)} · dipakai ${data.templates.filter((t) => (t.snippetIds || []).includes(sn.id)).length} template</span>
          <span class="rp-acts"><button type="button" class="btn sm text" data-snip-edit="${esc(sn.id)}">Ubah</button><button type="button" class="btn sm text danger" data-snip-del="${esc(sn.id)}">Hapus</button></span></li>`).join('')}</ul>
        <button type="button" class="btn sm" id="rpSnipNew">Bagian baru</button>` : ''}
      ${admin ? `<h2 class="section-title rp-gap">Grup cakupan</h2>
        <ul class="rp-groups" id="rpGrpList">${data.groups.map((g) => `<li><span>${esc(g.name)}</span><span class="small muted">${sceneCount(g)} · ${(g.emails || []).length} penerima</span>
          <span class="rp-acts"><button type="button" class="btn sm text" data-grp-edit="${esc(g.id)}">Ubah</button><button type="button" class="btn sm text danger" data-grp-del="${esc(g.id)}">Hapus</button></span></li>`).join('')}</ul>
        <button type="button" class="btn sm" id="rpGrpNew">Grup baru</button>` : ''}`;
    const grpOptions = data.groups.length
      ? data.groups.map((g) => `<option value="${esc(g.id)}" ${g.id === st.grp ? 'selected' : ''}>${esc(g.name)} (${sceneCount(g)})</option>`).join('')
      : '<option value="">Semua scene</option>';
    return `<div class="report-layout">
      <div class="rp-left">${left}</div>
      <div class="paper-wrap">${tpl ? '<iframe id="rpPreview" class="rp-frame" title="Pratinjau laporan" sandbox="allow-same-origin allow-modals"></iframe>' : `<div class="empty"><span class="grow">Belum ada template laporan.${admin ? ' Buat template untuk mulai menyusun laporan.' : ''}</span></div>`}</div>
      <div class="rp-side">
        <h2 class="section-title">Kirim dan simpan</h2>
        <div class="field"><label for="rpTitle">Judul dokumen</label><input class="input" id="rpTitle" value="${esc(titleNow())}"></div>
        <div class="field"><label for="rpGroup">Cakupan scene</label><select class="input" id="rpGroup">${grpOptions}</select></div>
        ${write ? `<div class="field"><label for="rpTo">Penerima</label><textarea class="input" id="rpTo" rows="3">${esc(toNow())}</textarea><span class="hint">Pisahkan alamat dengan koma.</span><span class="err" id="rpToErr" role="alert" hidden></span></div>
          <label class="switch-row"><span class="toggle"><input type="checkbox" id="rpAttach" ${st.attach ? 'checked' : ''}><span></span></span><span class="t"><b>Lampirkan PDF</b><p class="small">PDF laporan ikut terlampir dan tersimpan di Pustaka dokumen.</p></span></label>
          <button type="button" class="btn primary block" id="rpSend" ${tpl ? '' : 'disabled'}>Kirim email</button>` : ''}
        <div class="rp-btns">${admin ? `<button type="button" class="btn" id="rpSave" ${tpl ? '' : 'disabled'}>Simpan ke pustaka</button>` : ''}<button type="button" class="btn" id="rpPdf" ${tpl ? '' : 'disabled'}>Unduh PDF</button><button type="button" class="btn" id="rpPrint" ${tpl ? '' : 'disabled'}>Cetak</button></div>
        <p class="small muted" id="rpStatus" role="status" aria-live="polite"></p>
        ${write ? '<p class="small muted">Prototipe tidak mengirim email sungguhan. Salinannya masuk ke tab Kotak keluar (simulasi) dan Riwayat.</p>' : ''}
      </div>
    </div>`;
  }

  // Tinggi iframe mengikuti isi dokumen (juga setelah font selesai dimuat), supaya pratinjau tidak bergulir sendiri.
  let previewObserver = null;
  function fitFrame(frame, min) {
    const doc = frame.contentDocument, box = doc && doc.querySelector('.doc, body > div');
    if (!box) return false;
    const fit = () => { frame.style.height = Math.max(min, Math.ceil(doc.documentElement.getBoundingClientRect().height) + 2) + 'px'; };
    fit();
    if (previewObserver) previewObserver.disconnect();
    previewObserver = new ResizeObserver(fit);
    previewObserver.observe(box);
    return true;
  }
  function showPreview() {
    const frame = document.getElementById('rpPreview');
    if (!frame) return;
    frame.dataset.ready = '0';
    frame.onload = () => { if (fitFrame(frame, 480)) frame.dataset.ready = '1'; };
    frame.srcdoc = atlasBuildReportHtml(data, opts());
  }

  function setBusy(sheet, text) {
    sheet.querySelectorAll('#rpSend, #rpSave, #rpPdf, #rpPrint').forEach((b) => { b.disabled = !!text; });
    const s = sheet.querySelector('#rpStatus'); if (s) s.textContent = text || '';
  }

  const logAction = (action, fileName, recipients = []) => (AtlasShell.canWrite() ? post({ action: 'log', entry: { action, reportTitle: titleNow(), recipients, fileName } }) : null);
  const pdfFile = (pdf) => new File([pdf.blob], pdf.filename, { type: 'application/pdf' });

  // Mengembalikan pesan error untuk daftar alamat, atau '' bila valid.
  function recipientError(list) {
    if (!list.length) return 'Isi minimal satu alamat email penerima.';
    const bad = list.filter((e) => !ATLAS_RP_EMAIL_RE.test(e));
    return bad.length ? 'Alamat tidak valid: ' + bad.join(', ') : '';
  }

  function wireCompose(sheet, write, admin) {
    showPreview();
    sheet.querySelectorAll('[data-tpl]').forEach((b) => b.addEventListener('click', () => { st.tpl = b.dataset.tpl; st.title = null; AtlasShell.refresh(); }));
    sheet.querySelector('#rpTitle').addEventListener('input', (e) => { st.title = e.target.value; clearTimeout(previewTimer); previewTimer = setTimeout(showPreview, 300); });
    sheet.querySelector('#rpGroup').addEventListener('change', (e) => {
      st.grp = e.target.value; st.to = null;
      const to = sheet.querySelector('#rpTo'); if (to) { to.value = toNow(); sheet.querySelector('#rpToErr').hidden = true; }
      showPreview();
    });
    const toEl = sheet.querySelector('#rpTo'), toErr = sheet.querySelector('#rpToErr');
    if (toEl) {
      toEl.addEventListener('input', () => { st.to = toEl.value; if (!toErr.hidden && !recipientError(splitEmails(toEl.value))) toErr.hidden = true; });
      toEl.addEventListener('blur', () => { const m = recipientError(splitEmails(toEl.value)); if (m && toEl.value.trim()) { toErr.textContent = m; toErr.hidden = false; } });
      sheet.querySelector('#rpAttach').addEventListener('change', (e) => { st.attach = e.target.checked; });
    }

    sheet.querySelector('#rpSend')?.addEventListener('click', async () => {
      const to = splitEmails(toEl.value), msg = recipientError(to);
      if (msg) { toErr.textContent = msg; toErr.hidden = false; toEl.focus(); return; }
      toErr.hidden = true;
      const o = opts();
      let attachment = null, pdfName = '';
      try {
        if (st.attach) {
          setBusy(sheet, 'Membuat PDF...');
          const pdf = await atlasReportPdf(data, o);
          setBusy(sheet, 'Menyiapkan lampiran PDF...');
          const up = await atlasApi(API, { method: 'POST', form: { action: 'save_report_pdf', folder: pdf.folder, display_name: pdf.filename }, files: { file: pdfFile(pdf) } });
          if (up.status !== 'success') { atlasToast.respond(up); return; }
          attachment = { name: up.data.name, folder: up.data.folder, display_name: up.data.display_name };
          pdfName = up.data.display_name;
        }
        setBusy(sheet, 'Mengirim email...');
        const r = await post({ action: 'send_email', to, subject: o.title, html: atlasBuildReportEmail(data, o, pdfName), attachment });
        if (atlasToast.respond(r)) AtlasShell.refresh();
      } catch (e) {
        console.error(e); atlasToast.error('PDF gagal dibuat. Coba lagi.');
      } finally { setBusy(sheet, ''); }
    });

    sheet.querySelector('#rpSave')?.addEventListener('click', async () => {
      try {
        setBusy(sheet, 'Membuat PDF...');
        const pdf = await atlasReportPdf(data, opts());
        setBusy(sheet, 'Menyimpan ke pustaka...');
        const r = await atlasApi(API, { method: 'POST', form: { action: 'upload_doc', folder: pdf.folder }, files: { file: pdfFile(pdf) } });
        if (atlasToast.respond(r)) { await logAction('save', pdf.filename); AtlasShell.refresh(); }
      } catch (e) {
        console.error(e); atlasToast.error('PDF gagal dibuat. Coba lagi.');
      } finally { setBusy(sheet, ''); }
    });

    sheet.querySelector('#rpPdf')?.addEventListener('click', async () => {
      try {
        setBusy(sheet, 'Membuat PDF...');
        const pdf = await atlasReportPdf(data, opts());
        atlasDownload(pdf.filename, pdf.blob);
        atlasToast.success('PDF laporan berhasil diunduh.');
        await logAction('print', pdf.filename);
      } catch (e) {
        console.error(e); atlasToast.error('PDF gagal dibuat. Coba lagi.');
      } finally { setBusy(sheet, ''); }
    });

    sheet.querySelector('#rpPrint')?.addEventListener('click', () => {
      const frame = sheet.querySelector('#rpPreview');
      if (!frame || frame.dataset.ready !== '1') { atlasToast.warning('Pratinjau masih dimuat. Coba lagi sebentar.'); return; }
      frame.contentWindow.focus();
      frame.contentWindow.print();
      logAction('print', '');
    });

    if (admin) wireEditors(sheet);
  }

  // ---------- Template dan grup (admin) ----------
  function tplFormHtml() {
    const t = st.edit.item;
    return `<form id="tplForm" class="rp-form" novalidate>
      <h2 class="section-title">${t ? 'Ubah template' : 'Template baru'}</h2>
      <div class="field"><label for="tf-name">Nama template</label><input class="input" id="tf-name" value="${esc(t?.name || '')}"><span class="err" id="tfErr" role="alert" hidden></span></div>
      <div class="field"><label for="tf-desc">Keterangan</label><input class="input" id="tf-desc" value="${esc(t?.description || '')}"><span class="hint">Tampil di bawah judul laporan.</span></div>
      <fieldset class="rp-checks"><legend class="label">Bagian laporan</legend>
        ${data.snippets.map((s) => `<label class="check"><input type="checkbox" name="snip" id="tf-s-${esc(s.id)}" value="${esc(s.id)}" ${(t?.snippetIds || []).includes(s.id) ? 'checked' : ''}><span>${esc(s.title)}<span class="small muted">${esc(ATLAS_RP_WIDGET_LABEL[s.widgetType] || s.widgetType)}</span></span></label>`).join('')}
      </fieldset>
      <div class="sel-actions"><button type="submit" class="btn primary sm">Simpan template</button><button type="button" class="btn sm" id="tfCancel">Batal</button></div>
    </form>`;
  }

  function grpFormHtml() {
    const g = st.edit.item;
    return `<form id="grpForm" class="rp-form" novalidate>
      <h2 class="section-title">${g ? 'Ubah grup' : 'Grup baru'}</h2>
      <div class="field"><label for="gf-name">Nama grup</label><input class="input" id="gf-name" value="${esc(g?.name || '')}"></div>
      <fieldset class="rp-checks" aria-describedby="gf-scene-h"><legend class="label">Scene dalam grup</legend><span class="hint" id="gf-scene-h">Kosongkan untuk semua scene, termasuk scene yang ditambahkan nanti.</span>
        ${data.scenes.map((s) => `<label class="check"><input type="checkbox" name="scene" id="gf-s-${s.id}" value="${s.id}" ${(g?.sceneIds || []).map(String).includes(String(s.id)) ? 'checked' : ''}><span><span class="plate">${esc(s.scene_id)}</span> ${esc(s.title || '')}</span></label>`).join('')}
      </fieldset>
      <div class="field"><label for="gf-emails">Penerima tetap</label><textarea class="input" id="gf-emails" rows="3">${esc((g?.emails || []).join(', '))}</textarea><span class="hint">Mengisi kolom Penerima saat grup ini dipilih.</span></div>
      <span class="err" id="gfErr" role="alert" hidden></span>
      <div class="sel-actions"><button type="submit" class="btn primary sm">Simpan grup</button><button type="button" class="btn sm" id="gfCancel">Batal</button></div>
    </form>`;
  }

  function snipFormHtml() {
    const sn = st.edit.item, type = sn?.widgetType || 'obs_stats';
    const opt = (v, cur, label) => `<option value="${esc(v)}" ${String(v) === String(cur ?? '') ? 'selected' : ''}>${esc(label)}</option>`;
    return `<form id="snipForm" class="rp-form" novalidate>
      <h2 class="section-title">${sn ? 'Ubah bagian' : 'Bagian baru'}</h2>
      <div class="field"><label for="sn-title">Judul bagian</label><input class="input" id="sn-title" value="${esc(sn?.title || '')}" autocomplete="off"><span class="err" id="snErr" role="alert" hidden></span></div>
      <div class="field"><label for="sn-type">Jenis</label><select class="input" id="sn-type">${Object.entries(ATLAS_RP_WIDGET_LABEL).map(([v, l]) => opt(v, type, l)).join('')}</select></div>
      <div class="field" data-for="obs_stats obs_list tag_summary"><label for="sn-scene">Scene</label><select class="input" id="sn-scene">${opt('', sn?.filterScene, 'Semua scene')}${data.scenes.map((x) => opt(x.id, sn?.filterScene, `${x.scene_id} ${x.title || ''}`)).join('')}</select></div>
      <div class="field" data-for="obs_list"><label for="sn-status">Status temuan</label><select class="input" id="sn-status">${opt('', sn?.filterStatus, 'Semua status')}${['Open', 'In Progress', 'Closed'].map((v) => opt(v, sn?.filterStatus, (window.atlasStatusLabel || {})[v] || v)).join('')}</select></div>
      <div class="field" data-for="obs_list"><label for="sn-typefilter">Jenis temuan</label><select class="input" id="sn-typefilter">${opt('', sn?.filterType, 'Semua jenis')}${Object.entries(ATLAS_OBS_TYPE_LABEL).map(([v, l]) => opt(v, sn?.filterType, l)).join('')}</select></div>
      <div class="field" data-for="text_note"><label for="sn-text">Isi catatan</label><textarea class="input" id="sn-text" rows="4">${esc(sn?.textBody || '')}</textarea></div>
      <div class="sel-actions"><button type="submit" class="btn primary sm">Simpan bagian</button><button type="button" class="btn sm" id="snCancel">Batal</button></div>
    </form>`;
  }

  function wireEditors(sheet) {
    const open = (kind, item) => { st.edit = { kind, item: item || null }; AtlasShell.refresh(); };
    sheet.querySelector('#rpTplNew')?.addEventListener('click', () => open('tpl'));
    sheet.querySelector('#rpTplEdit')?.addEventListener('click', () => open('tpl', tplOf()));
    sheet.querySelector('#rpGrpNew')?.addEventListener('click', () => open('grp'));
    sheet.querySelector('#rpSnipNew')?.addEventListener('click', () => open('snip'));
    sheet.querySelectorAll('[data-snip-edit]').forEach((b) => b.addEventListener('click', () => open('snip', data.snippets.find((x) => x.id === b.dataset.snipEdit))));
    sheet.querySelectorAll('[data-snip-del]').forEach((b) => b.addEventListener('click', async () => {
      const sn = data.snippets.find((x) => x.id === b.dataset.snipDel);
      const users = data.templates.filter((t) => (t.snippetIds || []).includes(sn.id));
      const msg = users.length ? `Bagian "${sn.title}" dihapus. Bagian ini dipakai ${users.length} template dan akan dikeluarkan dari template tersebut.` : `Bagian "${sn.title}" dihapus.`;
      if (!(await atlasConfirm({ title: 'Hapus bagian?', message: msg, confirmText: 'Hapus bagian', danger: true }))) return;
      for (const t of users) {
        const r = await post({ action: 'upsert_template', payload: { ...t, snippetIds: t.snippetIds.filter((id) => id !== sn.id) } });
        if (r.status !== 'success') { atlasToast.respond(r); return; }
      }
      if (atlasToast.respond(await post({ action: 'delete_snippet', payload: { id: sn.id } }))) AtlasShell.refresh();
    }));
    sheet.querySelectorAll('[data-grp-edit]').forEach((b) => b.addEventListener('click', () => open('grp', data.groups.find((g) => g.id === b.dataset.grpEdit))));

    sheet.querySelector('#rpTplDelete')?.addEventListener('click', async () => {
      const t = tplOf();
      if (!(await atlasConfirm({ title: 'Hapus template?', message: `Template "${t.name}" dihapus. Dokumen yang sudah tersimpan di pustaka tidak ikut terhapus.`, confirmText: 'Hapus template', danger: true }))) return;
      if (atlasToast.respond(await post({ action: 'delete_template', payload: { id: t.id } }))) { st.tpl = null; AtlasShell.refresh(); }
    });
    sheet.querySelectorAll('[data-grp-del]').forEach((b) => b.addEventListener('click', async () => {
      const g = data.groups.find((x) => x.id === b.dataset.grpDel);
      if (!(await atlasConfirm({ title: 'Hapus grup?', message: `Grup "${g.name}" dihapus. Scene di dalamnya tidak ikut terhapus.`, confirmText: 'Hapus grup', danger: true }))) return;
      if (atlasToast.respond(await post({ action: 'delete_group', payload: { id: g.id } }))) { if (st.grp === g.id) { st.grp = null; st.to = null; } AtlasShell.refresh(); }
    }));

    const tf = sheet.querySelector('#tplForm');
    if (tf) {
      const base = atlasSnapshot(tf), err = tf.querySelector('#tfErr'), name = tf.querySelector('#tf-name');
      name.focus();
      name.addEventListener('input', () => { if (name.value.trim()) err.hidden = true; });
      tf.querySelector('#tfCancel').addEventListener('click', () => { st.edit = null; AtlasShell.refresh(); });
      tf.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!name.value.trim()) { err.textContent = 'Nama template wajib diisi.'; err.hidden = false; name.focus(); return; }
        const old = st.edit.item;
        if (old && !atlasIsDirty(tf, base)) { atlasToast.info('Tidak ada perubahan untuk disimpan'); return; }
        const payload = { id: old?.id || 'tpl_' + AtlasClock.now().getTime(), name: name.value.trim(), description: tf.querySelector('#tf-desc').value.trim(), color: old?.color || '#131416',
          snippetIds: [...tf.querySelectorAll('input[name="snip"]:checked')].map((i) => i.value) };
        if (atlasToast.respond(await post({ action: 'upsert_template', payload }))) { st.edit = null; st.tpl = payload.id; st.title = null; AtlasShell.refresh(); }
      });
    }

    const sf = sheet.querySelector('#snipForm');
    if (sf) {
      const base = atlasSnapshot(sf), err = sf.querySelector('#snErr'), title = sf.querySelector('#sn-title'), type = sf.querySelector('#sn-type');
      // Field filter hanya untuk jenis yang memakainya (rpSnipStatusField, rpSnipTypeFilterField, rpSnipTextField aplikasi).
      const toggle = () => sf.querySelectorAll('[data-for]').forEach((f) => { f.hidden = !f.dataset.for.split(' ').includes(type.value); });
      toggle();
      type.addEventListener('change', toggle);
      title.focus();
      title.addEventListener('input', () => { if (title.value.trim()) err.hidden = true; });
      sf.querySelector('#snCancel').addEventListener('click', () => { st.edit = null; AtlasShell.refresh(); });
      sf.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!title.value.trim()) { err.textContent = 'Judul bagian wajib diisi.'; err.hidden = false; title.focus(); return; }
        const old = st.edit.item;
        if (old && !atlasIsDirty(sf, base)) { atlasToast.info('Tidak ada perubahan untuk disimpan'); return; }
        const v = (id) => sf.querySelector(id).value, w = type.value;
        const payload = { id: old?.id || 'snip_' + AtlasClock.now().getTime(), title: title.value.trim(), widgetType: w,
          filterScene: w === 'text_note' ? '' : v('#sn-scene'), filterStatus: w === 'obs_list' ? v('#sn-status') : '', filterType: w === 'obs_list' ? v('#sn-typefilter') : '',
          textBody: w === 'text_note' ? v('#sn-text').trim() : '', color: old?.color || '#131416' };
        if (atlasToast.respond(await post({ action: 'upsert_snippet', payload }))) { st.edit = null; AtlasShell.refresh(); }
      });
    }

    const gf = sheet.querySelector('#grpForm');
    if (gf) {
      const base = atlasSnapshot(gf), err = gf.querySelector('#gfErr'), name = gf.querySelector('#gf-name');
      name.focus();
      const problem = () => {
        if (!name.value.trim()) return 'Nama grup wajib diisi.';
        const bad = splitEmails(gf.querySelector('#gf-emails').value).filter((x) => !ATLAS_RP_EMAIL_RE.test(x));
        return bad.length ? 'Alamat tidak valid: ' + bad.join(', ') : '';
      };
      gf.addEventListener('input', () => { if (!err.hidden && !problem()) err.hidden = true; });
      gf.querySelector('#gfCancel').addEventListener('click', () => { st.edit = null; AtlasShell.refresh(); });
      gf.addEventListener('submit', async (e) => {
        e.preventDefault();
        const m = problem();
        if (m) { err.textContent = m; err.hidden = false; return; }
        const old = st.edit.item;
        if (old && !atlasIsDirty(gf, base)) { atlasToast.info('Tidak ada perubahan untuk disimpan'); return; }
        const payload = { id: old?.id || 'grp_' + AtlasClock.now().getTime(), name: name.value.trim(), description: old?.description || '', color: old?.color || '#131416',
          sceneIds: [...gf.querySelectorAll('input[name="scene"]:checked')].map((i) => i.value), emails: splitEmails(gf.querySelector('#gf-emails').value) };
        if (atlasToast.respond(await post({ action: 'upsert_group', payload }))) { st.edit = null; st.grp = payload.id; st.to = null; AtlasShell.refresh(); }
      });
    }
  }

  // ---------- Pustaka dokumen ----------
  function docsHtml(write, admin) {
    const folders = [...new Set(data.docs.map((d) => d.folder).filter(Boolean))].sort();
    const upload = admin ? `<div class="doc-upload" id="docDrop">
        <div class="grow"><b>Unggah dokumen</b><p class="small muted">PDF, CSV, XLSX, TXT, atau DOCX, maksimal 20 MB. Tarik berkas ke kotak ini atau pilih berkas.</p></div>
        <div class="field"><label for="docFolder">Folder</label><input class="input" id="docFolder" list="docFolders" placeholder="Tanpa folder" value="${esc(st.docFolder || '')}" autocomplete="off"><datalist id="docFolders">${folders.map((f) => `<option value="${esc(f)}"></option>`).join('')}</datalist></div>
        <label class="btn sm primary" for="docFile">Pilih berkas</label><input type="file" id="docFile" class="sr" multiple accept=".pdf,.csv,.xlsx,.txt,.docx">
      </div>` : '';
    const search = data.docs.length ? `<div class="toolbar"><div class="filter">${atlasIcon('cari')}<label class="sr" for="docQ">Cari dokumen</label><input id="docQ" placeholder="Cari nama atau folder" autocomplete="off"></div></div>` : '';
    return upload + search + docsTable(write, admin);
  }
  function docsTable(write, admin) {
    if (!data.docs.length) {
      return `<div class="empty" id="docEmpty"><span class="grow">Belum ada dokumen di pustaka. ${admin ? 'Simpan laporan dari tab Susun laporan' : 'Dokumen muncul di sini setelah admin menyimpan laporan'}${write ? ', atau lampirkan PDF saat mengirim email' : ''}.</span>
        ${admin ? '<button type="button" class="btn sm" data-rtab-go="susun">Susun laporan</button>' : ''}</div>`;
    }
    return `<table class="data rp-wide" id="docTable"><thead><tr><th>Dokumen</th><th>Folder</th><th>Disimpan oleh</th><th class="num">Tanggal</th><th class="num">Ukuran</th><th></th></tr></thead><tbody>
      ${data.docs.map((d, i) => `<tr><td>${esc(d.display_name || d.name)}</td><td class="muted">${esc(d.folder || '-')}</td><td>${esc(d.created_by || '-')}</td>
        <td class="num">${esc(atlasFmt.dateTime(atlasLocalIso(d.mtime * 1000)))}</td><td class="num">${esc(atlasFmt.number(d.size / 1024))} <span class="muted">KB</span></td>
        <td class="row-acts"><a class="btn sm text" data-doc-dl="${i}" data-file="${esc(d.path)}" download="${esc(d.display_name || d.name)}">Unduh</a>${admin ? `<button type="button" class="btn sm text danger" data-doc-del="${i}">Hapus</button>` : ''}</td></tr>`).join('')}
    </tbody></table>`;
  }

  function wireDocs(sheet) {
    sheet.querySelectorAll('[data-doc-dl]').forEach(async (a) => { const u = await atlasFileUrl(a.dataset.file); if (u) a.href = u; });
    const q = sheet.querySelector('#docQ');
    if (q) q.addEventListener('input', () => {
      const needle = q.value.trim().toLowerCase();
      sheet.querySelectorAll('#docTable tbody tr').forEach((tr) => { tr.hidden = !!needle && !tr.textContent.toLowerCase().includes(needle); });
    });
    const drop = sheet.querySelector('#docDrop');
    if (drop) {
      const folderEl = sheet.querySelector('#docFolder');
      folderEl.addEventListener('input', () => { st.docFolder = folderEl.value; });
      // Satu berkas per permintaan upload_doc, seperti rpUploadDocs aplikasi; pesan server ditampilkan per berkas.
      const upload = async (files) => {
        let ok = 0;
        for (const file of files) {
          const r = await atlasApi(API, { method: 'POST', form: { action: 'upload_doc', folder: folderEl.value.trim() }, files: { file } });
          if (atlasToast.respond(r)) ok++;
        }
        if (ok) AtlasShell.refresh();
      };
      sheet.querySelector('#docFile').addEventListener('change', (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) upload(files); });
      drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const files = [...(e.dataTransfer?.files || [])]; if (files.length) upload(files); });
    }
    sheet.querySelectorAll('[data-doc-del]').forEach((b) => b.addEventListener('click', async () => {
      const d = data.docs[Number(b.dataset.docDel)];
      if (!(await atlasConfirm({ title: 'Hapus dokumen?', message: `"${d.display_name || d.name}" dihapus dari pustaka. Email yang sudah terkirim tidak berubah.`, confirmText: 'Hapus dokumen', danger: true }))) return;
      if (atlasToast.respond(await post({ action: 'delete_doc', name: d.name, folder: d.folder }))) AtlasShell.refresh();
    }));
  }

  // ---------- Kotak keluar (simulasi) ----------
  function outboxHtml() {
    if (!data.outbox.length) return '<div class="empty" id="outEmpty"><span class="grow">Belum ada email. Email yang dikirim dari tab Susun laporan muncul di sini.</span><button type="button" class="btn sm" data-rtab-go="susun">Susun laporan</button></div>';
    if (!data.outbox.some((o) => o.id === st.out)) st.out = data.outbox[0].id;
    const m = data.outbox.find((o) => o.id === st.out);
    const toLabel = (to) => (to.length > 1 ? `${to[0]} +${to.length - 1}` : to[0] || '-');
    return `<div class="split rp-out">
      <table class="data" id="outTable"><thead><tr><th>Subjek</th><th>Penerima</th><th>Oleh</th><th class="num">Waktu</th></tr></thead><tbody>
        ${data.outbox.map((o) => `<tr class="row-link" tabindex="0" data-out="${o.id}" aria-selected="${o.id === st.out}"><td>${esc(o.subject)}${o.attachment ? '<span class="line2">PDF terlampir</span>' : ''}</td><td>${esc(toLabel(o.to))}</td><td>${esc(o.user)}</td><td class="num">${esc(atlasFmt.dateTime(atlasLocalIso(o.timestamp)))}</td></tr>`).join('')}
      </tbody></table>
      <article class="detail" id="outDetail" aria-labelledby="h-out">
        <div class="head"><div class="sel-kind"><span class="pill">Simulasi</span></div><h2 id="h-out">${esc(m.subject)}</h2>
          <dl class="kv"><dt>Kepada</dt><dd>${m.to.map(esc).join(', ')}</dd><dt>Dikirim oleh</dt><dd>${esc(m.user)}</dd><dt>Waktu</dt><dd class="num">${esc(atlasFmt.dateTime(atlasLocalIso(m.timestamp)))}</dd>
            <dt>Lampiran</dt><dd>${m.attachment ? `<a class="link" id="outAttach" data-file="${esc(m.attachment.path)}" download="${esc(m.attachment.display_name)}">${esc(m.attachment.display_name)}</a> <span class="muted">${esc(atlasFmt.number((m.attachment.size || 0) / 1024))} KB</span>` : '<span class="muted">Tidak ada</span>'}</dd></dl>
        </div>
        <div class="body"><iframe id="outBody" class="rp-mail" title="Isi email" sandbox="allow-same-origin"></iframe>
          <p class="small muted">Email ini tidak benar-benar dikirim. Prototipe menyimpan salinannya di sini.</p></div>
      </article>
    </div>`;
  }

  function wireOutbox(sheet) {
    const m = data.outbox.find((o) => o.id === st.out);
    if (!m) return;
    sheet.querySelectorAll('tr[data-out]').forEach((tr) => {
      const go = () => { st.out = Number(tr.dataset.out); AtlasShell.refresh(); };
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    const a = sheet.querySelector('#outAttach');
    if (a) atlasFileUrl(a.dataset.file).then((u) => { if (u) a.href = u; });
    const frame = sheet.querySelector('#outBody');
    frame.onload = () => fitFrame(frame, 240);
    frame.srcdoc = `<!doctype html><html lang="id"><head><meta charset="utf-8"></head><body style="margin:0">${m.html}</body></html>`;
  }

  // ---------- Riwayat ----------
  function logHtml(admin) {
    if (!data.log.length) return '<div class="empty"><span class="grow">Belum ada laporan yang dikirim, disimpan, atau dicetak.</span></div>';
    return `<table class="data rp-wide" id="logTable"><thead><tr><th>Aksi</th><th>Laporan</th>${admin ? '<th>Tujuan</th>' : ''}<th>Berkas</th><th>Oleh</th><th class="num">Waktu</th></tr></thead><tbody>
      ${data.log.map((l) => `<tr><td>${esc(LOG_LABEL[l.action] || l.action)}</td><td>${esc(l.report_title)}</td>${admin ? `<td class="muted">${esc(l.recipients || '-')}</td>` : ''}<td class="muted">${esc(l.file_name || '-')}</td><td>${esc(l.user)}</td><td class="num">${esc(atlasFmt.dateTime(atlasLocalIso(l.timestamp)))}</td></tr>`).join('')}
    </tbody></table>`;
  }

  // refresh() juga memanggil unmount; formulir template/grup hanya ditutup saat pengguna pindah layar.
  AtlasShell.register('laporan', { render, unmount() { clearTimeout(previewTimer); if (location.hash !== '#laporan') st.docFolder = ''; if (previewObserver) previewObserver.disconnect(); if (location.hash !== '#laporan') st.edit = null; } });
})();
