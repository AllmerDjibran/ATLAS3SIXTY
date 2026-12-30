// ==========================================
// LAPORAN (setara modul Reports aplikasi, reporting.js). Satu sumber isi dokumen (atlasBuildReportBody,
// padanan rpReportDocBody) dipakai pratinjau, cetak, PDF, dan badan email. Isi memakai inline style supaya
// tampil sama di iframe pratinjau, PDF vektor, dan klien email.
// Cakupan grup membatasi baris data ke scene di grup itu (lihat ledger Task 14).
// ==========================================

const ATLAS_RP_WIDGET_LABEL = { obs_stats: 'Observation statistics', obs_list: 'Observation list', tag_summary: 'Tag summary', text_note: 'Note' };
const ATLAS_RP_EMAIL_RE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

function atlasReportAllScenes(group) {
  return group.scope === 'all' || (group.scope == null && !(group.sceneIds || []).length);
}

function atlasReportScope(data, groupId) {
  const grp = data.groups.find((g) => g.id === groupId) || null;
  const ids = grp && !atlasReportAllScenes(grp) ? new Set((grp.sceneIds || []).map(String)) : null;
  const inScope = (sceneId) => !ids || ids.has(String(sceneId));
  return { grp, inScope, scenes: data.scenes.filter((s) => inScope(s.id)) };
}

// Statistik temuan selalu tampil di atas daftar temuan, apa pun urutan bagian di template.
function atlasReportOrderSnippets(snips) {
  const list = snips.findIndex((s) => s.widgetType === 'obs_list');
  if (list < 0) return snips;
  const after = snips.slice(list);
  const stats = after.filter((s) => s.widgetType === 'obs_stats');
  if (!stats.length) return snips;
  return [...snips.slice(0, list), ...stats, ...after.filter((s) => s.widgetType !== 'obs_stats')];
}

// data = {templates, snippets, groups, scenes, tags, observations}; opts = {templateId, groupId, title, by, now}
function atlasBuildReportBody(data, { templateId, groupId, title, by, now }) {
  const esc = escapeHtml;
  const MUTED = ATLAS_RP_INK.meta;
  const LINE = ATLAS_RP_INK.line;
  const th = `text-align:left;font-weight:600;color:${ATLAS_RP_INK.text};background:${ATLAS_RP_INK.head};padding:6px 8px;border:1px solid ${LINE};font-size:12px`;
  const td = `padding:6px 8px;border:1px solid ${LINE};vertical-align:top;font-size:12px`;
  const zebra = (i) => (i % 2 ? ';background:' + ATLAS_RP_INK.zebra : '');
  const tpl = data.templates.find((t) => t.id === templateId) || null;
  const { grp, inScope, scenes } = atlasReportScope(data, groupId);
  const obs = data.observations.filter((o) => inScope(o.scene_id));
  const status = (s) => (window.atlasStatusLabel || {})[s] || s;
  const overdue = (o) => o.status !== 'Closed' && !!atlasFmt.relativeDue(o.due_date)?.overdue;
  const TONE = { Open: [ATLAS_RP_INK.brand, ATLAS_RP_INK.brandBg], 'In Progress': [ATLAS_RP_INK.amber, ATLAS_RP_INK.amberBg], Closed: [ATLAS_RP_INK.ok, ATLAS_RP_INK.okBg] };
  const badge = (s) => { const [c, bg] = TONE[s] || [MUTED, ATLAS_RP_INK.head]; return `<span style="display:inline-block;padding:2px 9px;border-radius:10px;background:${bg};color:${c};font-size:11px;line-height:16px;font-weight:600;white-space:nowrap">${esc(status(s))}</span>`; };
  const table = (cols, rows) => `<table style="width:100%;border-collapse:collapse;table-layout:fixed;margin:2px 0 0"><colgroup>${cols.map((c) => `<col style="width:${c.w || (100 / cols.length).toFixed(2) + '%'}">`).join('')}</colgroup><thead><tr>${cols.map((c) => `<th style="${th}${c.num ? ';text-align:right' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  const empty = (t) => `<p style="color:${MUTED};margin:0">${esc(t)}</p>`;

  function widget(snip) {
    switch (snip.widgetType) {
      case 'obs_stats': {
        const rows = obs.filter((o) => !snip.filterScene || String(o.scene_id) === String(snip.filterScene));
        const figs = [[rows.length, 'total', ATLAS_RP_INK.meta, ATLAS_RP_INK.head], [rows.filter((o) => o.status === 'Open').length, 'open', ATLAS_RP_INK.brand, ATLAS_RP_INK.brandBg], [rows.filter((o) => o.status === 'In Progress').length, 'in progress', ATLAS_RP_INK.amber, ATLAS_RP_INK.amberBg], [rows.filter((o) => o.status === 'Closed').length, 'closed', ATLAS_RP_INK.ok, ATLAS_RP_INK.okBg], [rows.filter(overdue).length, 'overdue', ATLAS_RP_INK.bad, ATLAS_RP_INK.badBg]];
        const fig = ([n, label, color, tint], i) => {
          const pad = i === 0 ? '0 4px 0 0' : i === figs.length - 1 ? '0 0 0 4px' : '0 4px';
          return `<td style="width:20%;vertical-align:top;padding:${pad}"><div style="background:${tint};border-top:4px solid ${color};padding:12px 12px"><div style="font-size:26px;line-height:30px;font-weight:600;color:${color}">${n}</div><div style="font-size:12px;line-height:16px;color:${ATLAS_RP_INK.text};margin-top:4px">${esc(label)}</div></div></td>`;
        };
        return '<table style="width:100%;border-collapse:collapse"><tbody><tr>' + figs.map(fig).join('') + '</tr></tbody></table>';
      }
      case 'obs_list': {
        const rows = obs.filter((o) => (!snip.filterScene || String(o.scene_id) === String(snip.filterScene)) && (!snip.filterStatus || o.status === snip.filterStatus) && (!snip.filterType || o.type === snip.filterType))
          .sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')));
        if (!rows.length) return empty('No matching observations in this scope.');
        return table([{ label: 'Scene', w: '17%' }, { label: 'Observation', w: '26%' }, { label: 'Type', w: '15%' }, { label: 'Status', w: '14%' }, { label: 'Due', w: '15%' }, { label: 'PIC', w: '13%' }], rows.map((o, i) => {
          const due = atlasFmt.relativeDue(o.due_date), cell = td + zebra(i);
          return `<tr><td style="${cell};white-space:nowrap">${esc(o.scene_code || '')}</td><td style="${cell}">${esc(o.title)}</td><td style="${cell}">${esc(ATLAS_OBS_TYPE_LABEL[o.type] || o.type || '-')}</td>
            <td style="${cell}">${badge(o.status)}</td><td style="${cell};white-space:nowrap">${o.due_date ? esc(atlasFmt.date(o.due_date)) + (overdue(o) ? `<br><span style="color:${ATLAS_RP_INK.bad};white-space:normal">${esc(due.text)}</span>` : '') : '-'}</td><td style="${cell}">${esc(o.pic || '-')}</td></tr>`;
        })) + `<p style="color:${MUTED};margin:8px 0 0">${atlasPlural(rows.length, 'observation', 'observations')}</p>`;
      }
      case 'tag_summary': {
        const rows = scenes.filter((s) => !snip.filterScene || String(s.id) === String(snip.filterScene));
        if (!rows.length) return empty('No scenes in this scope.');
        return table([{ label: 'Scene', w: '17%' }, { label: 'Title', w: '41%' }, { label: 'Tags', w: '20%', num: true }, { label: 'Open observations', w: '22%', num: true }], rows.map((s, i) => {
          const cell = td + zebra(i);
          return `<tr><td style="${cell};white-space:nowrap">${esc(s.scene_id)}</td><td style="${cell}">${esc(s.title || '-')}</td><td style="${cell};text-align:right">${data.tags.filter((t) => String(t.scene_id) === String(s.id)).length}</td>
            <td style="${cell};text-align:right">${obs.filter((o) => String(o.scene_id) === String(s.id) && o.status !== 'Closed').length}</td></tr>`;
        }));
      }
      case 'text_note':
        return `<p style="margin:0">${esc(snip.textBody || '').replace(/\n/g, '<br>')}</p>`;
      default:
        return empty('Unknown section type.');
    }
  }

  const snips = tpl ? atlasReportOrderSnippets((tpl.snippetIds || []).map((id) => data.snippets.find((s) => s.id === id)).filter(Boolean)) : [];
  const head = `<h1 style="font-size:20px;line-height:26px;font-weight:600;margin:0">${esc(title)}</h1>
    <p style="color:${MUTED};margin:4px 0 0">Scope: ${esc(grp ? grp.name : 'All scenes')} (${atlasPlural(scenes.length, 'scene', 'scenes')}). Created by ${esc(by)} on ${esc(atlasFmt.dateTime(now))}.</p>
    ${tpl && tpl.description ? `<p style="margin:10px 0 0">${esc(tpl.description)}</p>` : ''}`;
  const parts = snips.length
    ? snips.map((s) => `<section style="page-break-inside:avoid"><h2 style="font-size:16px;line-height:22px;font-weight:600;margin:24px 0 8px">${esc(s.title)}</h2>${widget(s)}</section>`).join('')
    : `<p style="color:${MUTED};margin:24px 0 0">This template has no sections yet.</p>`;
  return `<div style="font-family:'IBM Plex Sans',Arial,sans-serif;color:${ATLAS_RP_INK.text};font-size:13px;line-height:19px">${head}${parts}</div>`;
}

// Dokumen lengkap untuk iframe pratinjau dan dialog cetak.
function atlasBuildReportHtml(data, opts) {
  const font = (f) => new URL('assets/fonts/' + f, location.href).href;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(opts.title)}</title><style>
    @font-face{font-family:"IBM Plex Sans";src:url("${font('IBMPlexSans-var.woff2')}") format("woff2");font-weight:400 600}
    @page{size:A4;margin:0}
    html,body{margin:0;background:${ATLAS_RP_INK.sheet}}
    .doc{width:794px;margin:0 auto;font-family:'IBM Plex Sans',Arial,sans-serif;color:${ATLAS_RP_INK.text};font-size:12px;line-height:17px}
    .doc > div:not(.report-page){width:666px;margin:0 auto}
    .report-page{position:relative;width:794px;height:1122.94px;box-sizing:border-box;padding:68px 64px 50px;break-after:page}
    .report-page:last-child{break-after:auto}
    .report-content{display:flow-root}
    .report-head{position:absolute;left:64px;right:64px;top:25px;height:26px;border-bottom:1px solid ${ATLAS_RP_INK.line};display:flex;gap:20px;justify-content:space-between;font-size:11px}
    .report-head strong{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .report-head span{white-space:nowrap}
    .report-foot{position:absolute;left:64px;right:64px;bottom:25px;text-align:center;font-size:10px;color:${ATLAS_RP_INK.meta}}
    table{table-layout:fixed;overflow-wrap:anywhere}
    @media print{.doc{zoom:1!important}}
  </style></head><body><div class="doc">${atlasBuildReportBody(data, opts)}</div></body></html>`;
}

// Badan email: isi dokumen yang sama dengan bingkai pengirim di atas dan catatan lampiran.
// pageNote (mis. "Page 2 of 5 attached"): hanya sebagian halaman dikirim, jadi isinya ada di PDF, bukan di badan email.
function atlasBuildReportEmail(data, opts, pdfName, shareUrl, pageNote = '') {
  const attachNote = pdfName
    ? `<div style="padding:10px 20px;background:${ATLAS_RP_INK.zebra};font-size:12px;color:${ATLAS_RP_INK.text}">Report PDF attached: ${escapeHtml(pdfName)}${shareUrl ? `<br><a href="${escapeHtml(shareUrl)}" style="color:${ATLAS_RP_INK.brand}">Download report PDF</a>, valid for 30 days` : ''}</div>`
    : '';
  return `<div style="background:${ATLAS_RP_INK.head};padding:16px;font-family:'IBM Plex Sans',Arial,sans-serif">
    <div style="max-width:760px;margin:0 auto;background:${ATLAS_RP_INK.sheet};border:1px solid ${ATLAS_RP_INK.line};border-radius:6px;overflow:hidden">
      <div style="padding:12px 20px;border-bottom:1px solid ${ATLAS_RP_INK.line};font-size:12px;color:${ATLAS_RP_INK.meta}">Atlas 3Sixty Report</div>
      ${attachNote}
      <div style="padding:20px">${pageNote ? `<p style="margin:0;font-size:14px;color:${ATLAS_RP_INK.text}">${escapeHtml(pageNote)}</p>` : atlasBuildReportBody(data, opts)}</div>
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

function atlasPaginateReport(doc, opts) {
  const root = doc.querySelector('.doc'), source = root.firstElementChild;
  const blocks = [...source.children].flatMap((el) => el.tagName === 'SECTION' ? [...el.children] : [el]);
  const pages = [];
  let content;
  const newPage = () => {
    const page = doc.createElement('div');
    page.className = 'report-page';
    page.innerHTML = `<header class="report-head"><strong>${escapeHtml(opts.title)}</strong><span>Atlas 3Sixty</span></header><div class="report-content"></div><footer class="report-foot"></footer>`;
    root.appendChild(page);
    pages.push(page);
    content = page.querySelector('.report-content');
  };
  const overflow = () => content.getBoundingClientRect().height > 1004;
  const nextPage = () => {
    const heading = content.lastElementChild?.tagName === 'H2' ? content.lastElementChild : null;
    heading?.remove();
    newPage();
    if (heading) content.appendChild(heading);
  };
  const requireFit = () => {
    if (overflow()) throw new Error('A row or section of the report is too long for one A4 page. Shorten it before printing.');
  };
  newPage();
  for (const block of blocks) {
    if (block.tagName === 'TABLE' && block.tHead) {
      const rows = [...block.tBodies[0].rows];
      const widths = [...block.tHead.rows[0].cells].map((cell) => cell.getBoundingClientRect().width);
      const makeTable = () => {
        const table = block.cloneNode(false), cols = doc.createElement('colgroup');
        widths.forEach((width) => { const col = doc.createElement('col'); col.style.width = width + 'px'; cols.appendChild(col); });
        table.append(cols, block.tHead.cloneNode(true), doc.createElement('tbody'));
        content.appendChild(table);
        return table;
      };
      let table = makeTable();
      for (const original of rows) {
        const row = original.cloneNode(true);
        table.tBodies[0].appendChild(row);
        if (overflow()) {
          row.remove();
          if (!table.tBodies[0].rows.length) table.remove();
          nextPage();
          table = makeTable();
          table.tBodies[0].appendChild(row);
          requireFit();
        }
      }
    } else {
      const copy = block.cloneNode(true);
      content.appendChild(copy);
      if (overflow()) {
        copy.remove();
        nextPage();
        content.appendChild(copy);
        requireFit();
      }
    }
  }
  source.remove();
  pages.forEach((page, i) => { page.querySelector('.report-foot').textContent = `Page ${i + 1} of ${pages.length}, created ${atlasFmt.dateTime(opts.now)}`; });
  return pages;
}

// PDF laporan berisi teks asli (bisa dipilih dan dicari), bukan tangkapan layar. Setiap halaman A4
// yang sudah dipaginasi digambar ulang sebagai kotak warna, garis, dan teks vektor pada posisi yang sama.
const ATLAS_RP_PDF_FONTS = [['IBMPlexSans-400.ttf', 'normal'], ['IBMPlexSans-600.ttf', 'bold']];
const ATLAS_RP_PDF_FAMILY = 'PlexSans';
const ATLAS_RP_MM_PER_PX = 210 / 794;
let atlasRpPdfFontBytes = null;

function atlasRpPdfBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

// Font IBM Plex Sans diambil sekali, lalu didaftarkan ke setiap dokumen jsPDF yang dibuat.
async function atlasRpPdfFonts(pdf) {
  try {
    if (!atlasRpPdfFontBytes) {
      atlasRpPdfFontBytes = Promise.all(ATLAS_RP_PDF_FONTS.map(([file]) => fetch(new URL('assets/fonts/' + file, location.href)).then((res) => {
        if (!res.ok) throw new Error('PDF font ' + file + ' could not be loaded.');
        return res.arrayBuffer();
      })));
    }
    const data = await atlasRpPdfFontBytes;
    ATLAS_RP_PDF_FONTS.forEach(([file, style], i) => { pdf.addFileToVFS(file, atlasRpPdfBase64(data[i])); pdf.addFont(file, ATLAS_RP_PDF_FAMILY, style); });
    return true;
  } catch (error) {
    console.error(error);
    atlasRpPdfFontBytes = null;
    return false;
  }
}

function atlasRpPdfColor(pdf, css, setter) {
  const match = /^rgba?\(([^)]+)\)$/.exec(String(css || ''));
  if (!match) return false;
  const parts = match[1].split(',').map((v) => parseFloat(v));
  if (parts.length > 3 && !(parts[3] > 0)) return false;
  pdf[setter](parts[0], parts[1], parts[2]);
  return true;
}

function atlasRpPdfBoxes(pdf, root, origin, k) {
  const visit = (el) => {
    if (el.nodeType !== 1) return;
    if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'COLGROUP' || el.tagName === 'COL') return;
    const cs = el.ownerDocument.defaultView.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const x = (rect.left - origin.left) * k, y = (rect.top - origin.top) * k, w = rect.width * k, h = rect.height * k;
      if (atlasRpPdfColor(pdf, cs.backgroundColor, 'setFillColor')) {
        const radius = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, Math.min(rect.width, rect.height) / 2) * k;
        if (radius > 0) pdf.roundedRect(x, y, w, h, radius, radius, 'F');
        else pdf.rect(x, y, w, h, 'F');
      }
      const edge = (style, width, color, draw) => {
        const thick = parseFloat(width) || 0;
        if (!thick || style === 'none' || style === 'hidden' || !atlasRpPdfColor(pdf, color, 'setFillColor')) return;
        draw(Math.max(thick * k, 0.12));
      };
      edge(cs.borderTopStyle, cs.borderTopWidth, cs.borderTopColor, (t) => pdf.rect(x, y, w, t, 'F'));
      edge(cs.borderBottomStyle, cs.borderBottomWidth, cs.borderBottomColor, (t) => pdf.rect(x, y + h - t, w, t, 'F'));
      edge(cs.borderLeftStyle, cs.borderLeftWidth, cs.borderLeftColor, (t) => pdf.rect(x, y, t, h, 'F'));
      edge(cs.borderRightStyle, cs.borderRightWidth, cs.borderRightColor, (t) => pdf.rect(x + w - t, y, t, h, 'F'));
    }
    for (const child of el.children) visit(child);
  };
  visit(root);
}

function atlasRpPdfTrim(pdf, text, maxWidth) {
  if (pdf.getTextWidth(text) <= maxWidth) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pdf.getTextWidth(text.slice(0, mid) + '…') <= maxWidth) lo = mid; else hi = mid - 1;
  }
  return text.slice(0, lo) + '…';
}

// Potong satu simpul teks menjadi baris-baris sesuai kotak baris peramban. Cara ini memakai hasil
// pembungkusan peramban apa adanya, sehingga batas baris PDF sama persis dengan pratinjau.
function atlasRpPdfNodeLines(doc, node) {
  const text = node.nodeValue, range = doc.createRange(), lines = [];
  let current = null;
  for (let i = 0; i < text.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rect = range.getClientRects()[0];
    if (!rect || (!rect.width && !rect.height)) {
      if (current) current.text += text[i];
      continue;
    }
    if (!current || Math.abs(rect.top - current.top) > 2) {
      current = { text: text[i], left: rect.left, top: rect.top, height: rect.height };
      lines.push(current);
    } else {
      current.text += text[i];
    }
  }
  return lines;
}

// Setiap baris digambar pada kotak barisnya sendiri; teks yang dipotong elipsis di pratinjau juga
// dipotong di PDF.
function atlasRpPdfText(pdf, root, origin, k, family) {
  const doc = root.ownerDocument, view = doc.defaultView;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    if (!node.nodeValue || !node.nodeValue.trim()) continue;
    const cs = view.getComputedStyle(node.parentElement);
    if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
    const size = parseFloat(cs.fontSize) * 0.75;
    if (!(size > 0)) continue;
    const range = doc.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) continue;
    pdf.setFont(family, parseInt(cs.fontWeight, 10) >= 600 ? 'bold' : 'normal');
    pdf.setFontSize(size);
    atlasRpPdfColor(pdf, cs.color, 'setTextColor');
    const lines = rects.length === 1
      ? [{ text: node.nodeValue.replace(/\s+/g, ' ').trim(), left: rects[0].left, top: rects[0].top, height: rects[0].height }]
      : atlasRpPdfNodeLines(doc, node);
    // Hanya teks yang benar-benar terpotong di peramban yang diberi elipsis di PDF; lebar huruf
    // jsPDF sedikit berbeda sehingga teks yang pas tidak boleh ikut dipotong.
    const holder = node.parentElement;
    const clipped = cs.textOverflow === 'ellipsis' && cs.overflow !== 'visible' && holder.scrollWidth > holder.clientWidth + 1;
    lines.forEach((line) => {
      let text = line.text.trim();
      if (!text) return;
      if (clipped) text = atlasRpPdfTrim(pdf, text, holder.clientWidth * k);
      pdf.text(text, (line.left - origin.left) * k, (line.top - origin.top + line.height / 2) * k, { baseline: 'middle' });
    });
  }
}

// pageText: isian Pages ("2-3, 5"); kosong = semua halaman. Galat isian dilempar sebagai Error berpesan.
async function atlasReportPdf(data, opts, pageText = '') {
  await atlasEnsureLib('pdf');
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0';
  frame.setAttribute('sandbox', 'allow-same-origin');
  try {
    await new Promise((resolve) => {
      frame.onload = resolve;
      frame.srcdoc = atlasBuildReportHtml(data, opts);
      document.body.appendChild(frame);
    });
    await frame.contentDocument.fonts.ready;
    const all = atlasPaginateReport(frame.contentDocument, opts);
    const pick = atlasParsePages(pageText, all.length);
    if (pick.error) throw new Error(pick.error);
    const pages = pick.pages || all.map((_, i) => i + 1);
    const pdf = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const family = (await atlasRpPdfFonts(pdf)) ? ATLAS_RP_PDF_FAMILY : 'helvetica';
    pages.forEach((n, i) => {
      const page = all[n - 1];
      if (i) pdf.addPage();
      const origin = page.getBoundingClientRect();
      atlasRpPdfBoxes(pdf, page, origin, ATLAS_RP_MM_PER_PX);
      atlasRpPdfText(pdf, page, origin, ATLAS_RP_MM_PER_PX, family);
    });
    const names = atlasReportFileNames(data, opts);
    if (pick.pages) names.filename = names.filename.replace(/\.pdf$/, `_p${atlasPageRanges(pick.pages).replace(/, /g, '_')}.pdf`);
    return { blob: pdf.output('blob'), ...names, pages, total: all.length };
  } finally {
    frame.remove();
  }
}

Object.assign(window, { atlasBuildReportBody, atlasBuildReportHtml, atlasBuildReportEmail, atlasReportPdf, atlasReportFileNames });

(() => {
  const API = 'reportController.php';
  const st = { tab: 'susun', tpl: null, grp: null, title: null, to: null, attach: true, pages: '', edit: null, out: null };
  let data = null, previewTimer = 0, page = null;
  const current = (p) => page === p && p?.sheet.isConnected;
  const viewCurrent = (p, version) => current(p) && p.view === version;
  const reportError = (error) => atlasToast.error(error.message || 'The report could not be updated. (Code E-006)');
  const listKinds = { templates: 'tpl', snippets: 'snip', groups: 'grp' };
  const listNames = { tpl: 'templates', snip: 'snippets', grp: 'groups' };

  // Simpan filter/posisi hanya untuk panel yang dilepas; kontrol panel lain tidak disentuh.
  function remember(root) {
    const controls = [...root.querySelectorAll('#rpTplQ, #rpSnipQ, #rpGrpQ, #docQ, #logQ, #logDay, #logMonth, #logYear, #logSort')];
    return { values: controls.map((el) => [el.id, el.value]), scroll: [...root.querySelectorAll('[id]')].map((el) => [el.id, el.scrollTop, el.scrollLeft]) };
  }
  function restore(root, state) {
    if (!state) return;
    state.values.forEach(([id, value]) => {
      const el = root.querySelector('#' + id);
      if (el) { el.value = value; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input')); }
    });
    state.scroll.forEach(([id, top, left]) => { const el = root.querySelector('#' + id); if (el) { el.scrollTop = top; el.scrollLeft = left; } });
  }

  // Muat daftar terkait bersama; kegagalan tidak menghapus cache/isi yang masih valid.
  async function reloadLists(p, names) {
    if (!current(p)) return false;
    const tickets = names.map((name) => p.requests[name] = (p.requests[name] || 0) + 1);
    try {
      const results = await Promise.all(names.map(async (name) => atlasRequire(await atlasApi(`${API}?what=${name}`))));
      if (!current(p)) return false;
      const latest = names.filter((name, i) => p.requests[name] === tickets[i]);
      if (!latest.length) return false;
      data = { ...data, ...Object.fromEntries(names.flatMap((name, i) => latest.includes(name) ? [[name, results[i]]] : [])) };
      reconcileOptions();
      patchAffected(p, latest);
      return true;
    } catch (error) {
      if (current(p) && names.every((name, i) => p.requests[name] === tickets[i])) reportError(error);
      return false;
    }
  }

  function reconcileOptions() {
    if (!data.templates.some((t) => t.id === st.tpl)) { st.tpl = data.templates[0]?.id ?? null; st.title = null; }
    if (st.grp !== '' && !data.groups.some((g) => g.id === st.grp)) { st.grp = data.groups[0]?.id ?? ''; st.to = null; }
  }
  const esc = escapeHtml;
  const LOG_LABEL = { email: 'Sent', email_failed: 'Failed to send', save: 'Saved', print: 'Printed or downloaded' };
  const splitEmails = (s) => String(s || '').split(/[,;\n]/).map((e) => e.trim()).filter(Boolean);
  const post = (json) => atlasApi(API, { method: 'POST', json });

  async function load() {
    const get = (what) => atlasApi(`${API}?what=${what}`);
    const [tp, sn, gr, dc, lg, ob, sc, tg] = await Promise.all([get('templates'), get('snippets'), get('groups'), get('docs'), get('log'),
      atlasApi('observationController.php'), atlasApi('getScenes.php'), atlasApi('tagController.php?all=1')]);
    const ok = atlasRequire;
    return { templates: ok(tp), snippets: ok(sn), groups: ok(gr), docs: ok(dc), log: ok(lg), observations: ok(ob), scenes: ok(sc).slice().sort((a, b) => a.id - b.id), tags: ok(tg) };
  }

  const sceneCount = (g) => (atlasReportAllScenes(g) ? 'all scenes' : `${atlasPlural((g.sceneIds || []).length, 'selected scene', 'selected scenes')}`);
  const tplOf = () => data.templates.find((t) => t.id === st.tpl) || null;
  const grpOf = () => data.groups.find((g) => g.id === st.grp) || null;
  const defaultTitle = () => { const t = tplOf(); return t ? `${t.name} ${atlasFmt.date(atlasLocalIso(AtlasClock.now()))}` : 'Report'; };
  const titleNow = () => (st.title ?? defaultTitle()).trim() || defaultTitle();
  const toNow = () => st.to ?? (grpOf()?.emails || []).join(', ');
  const opts = () => ({ templateId: st.tpl, groupId: st.grp, title: titleNow(), by: AtlasSession.current()?.username || '-', now: atlasLocalIso(AtlasClock.now()) });

  function subtitle(admin) {
    const lastMail = data.log.find((l) => l.action === 'email');
    return lastMail
      ? `Last report sent ${esc(atlasFmt.dateTime(atlasLocalIso(lastMail.timestamp)))} ${admin && lastMail.recipients ? `to ${esc(lastMail.recipients)}` : `by ${esc(lastMail.user)}`}.`
      : 'No reports sent yet.';
  }

  async function render(sheet) {
    const p = page = { sheet, view: 0, requests: {}, ui: {}, editorList: null, busy: false };
    const loaded = await load();
    if (!current(p)) return;
    data = loaded;
    const admin = AtlasShell.isAdmin();
    reconcileOptions();
    if (!admin && st.tab === 'kelola') { st.tab = 'susun'; st.edit = null; }
    const sub = p.subtitle = subtitle(admin);
    const tabs = [['susun', 'Compose report', null]];
    if (admin) tabs.push(['kelola', 'Templates and groups', null]);
    tabs.push(['pustaka', 'Document library', data.docs.length], ['riwayat', 'History', data.log.length]);
    sheet.innerHTML = `<div class="view">
      <section class="page-head rp-head"><div class="title-row"><div><h1>Reports</h1><p class="sub">${sub}</p></div></div></section>
      <div class="tabs" role="tablist">${tabs.map(([id, l, n]) => `<button type="button" role="tab" data-rtab="${id}" aria-selected="${st.tab === id}">${l}${n != null ? `<span class="n">${n}</span>` : ''}</button>`).join('')}</div>
      <div id="rpBody"></div>
    </div>`;
    // Tombol pratinjau ukuran penuh bisa digambar ulang (patchAffected), jadi lewat delegasi.
    sheet.addEventListener('click', (e) => { if (e.target.closest('#rpPreviewFull') && current(p)) openFullPreview(e.target.closest('#rpPreviewFull')); });
    sheet.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rtab], [data-rtab-go]');
      if (!b || !current(p)) return;
      const tab = b.dataset.rtab || b.dataset.rtabGo;
      if (tab === st.tab || (tab === 'kelola' && !AtlasShell.isAdmin())) return;
      const body = sheet.querySelector('#rpBody');
      if (st.edit) closeEditor(p);
      p.ui[st.tab] = remember(body);
      st.tab = tab;
      renderBody(p);
    });
    renderBody(p);
  }

  function updateCounts(p) {
    p.sheet.querySelectorAll('[data-rtab]').forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.rtab === st.tab));
      const count = b.querySelector('.n');
      if (count) count.textContent = b.dataset.rtab === 'pustaka' ? data.docs.length : data.log.length;
    });
    const sub = subtitle(AtlasShell.isAdmin());
    if (p.subtitle !== sub) { p.sheet.querySelector('.rp-head .sub').innerHTML = sub; p.subtitle = sub; }
  }

  function renderBody(p) {
    if (!current(p)) return;
    cleanupPreview();
    p.view++;
    const sheet = p.sheet, body = sheet.querySelector('#rpBody');
    const write = AtlasShell.canWrite(), admin = AtlasShell.isAdmin();
    body.innerHTML = st.tab === 'susun' ? composeHtml(write, admin) : st.tab === 'kelola' ? kelolaHtml() : st.tab === 'pustaka' ? docsHtml(write, admin) : logHtml(admin);
    updateCounts(p);
    if (st.tab === 'susun') { wireCompose(sheet, write); setBusy(sheet, p.busy ? 'Report is being processed…' : ''); }
    else if (st.tab === 'kelola') wireEditors(body);
    else if (st.tab === 'pustaka') wireDocs(body);
    else wireLog(body);
    restore(body, p.ui[st.tab]);
  }

  function patchAffected(p, names) {
    updateCounts(p);
    if (st.tab === 'kelola') {
      const kinds = new Set(names.map((name) => listKinds[name]).filter(Boolean));
      if (names.includes('templates')) kinds.add('snip'); // jumlah pemakaian bagian
      kinds.forEach((kind) => { if (st.edit?.kind !== kind) patchEditorList(p, kind); });
      if (st.edit?.kind === 'tpl' && names.includes('snippets')) {
        const choices = p.sheet.querySelector('#tplForm fieldset');
        choices.querySelectorAll('[name="snip"]').forEach((input) => {
          const sn = data.snippets.find((s) => s.id === input.value);
          if (!sn) input.closest('label').remove();
          else input.nextElementSibling.innerHTML = `${esc(sn.title)}<span class="small muted">${esc(ATLAS_RP_WIDGET_LABEL[sn.widgetType] || sn.widgetType)}</span>`;
        });
        const present = new Set([...choices.querySelectorAll('[name="snip"]')].map((input) => input.value));
        data.snippets.filter((sn) => !present.has(sn.id)).forEach((sn) => choices.insertAdjacentHTML('beforeend', `<label class="check"><input type="checkbox" name="snip" id="tf-s-${esc(sn.id)}" value="${esc(sn.id)}"><span>${esc(sn.title)}<span class="small muted">${esc(ATLAS_RP_WIDGET_LABEL[sn.widgetType] || sn.widgetType)}</span></span></label>`));
      }
    } else if (st.tab === 'pustaka' && names.includes('docs')) patchDocs(p);
    else if (st.tab === 'riwayat' && names.includes('log')) patchLog(p);
    else if (st.tab === 'susun' && names.some((name) => listKinds[name])) {
      // A mutation started on another tab may finish after returning to compose.
      const body = p.sheet.querySelector('#rpBody'), fresh = document.createElement('div');
      fresh.innerHTML = composeHtml(AtlasShell.canWrite(), AtlasShell.isAdmin());
      if (names.includes('templates')) {
        body.querySelector('.rp-left').replaceChildren(...fresh.querySelector('.rp-left').childNodes);
        wireTemplateSelection(p.sheet);
      }
      if (names.includes('groups')) {
        const select = body.querySelector('#rpGroup');
        select.innerHTML = fresh.querySelector('#rpGroup').innerHTML;
        select.value = st.grp;
        const to = body.querySelector('#rpTo'); if (to) to.value = toNow();
      }
      if (!!body.querySelector('#rpPreview') !== !!tplOf()) {
        cleanupPreview();
        body.querySelector('.paper-wrap').replaceChildren(...fresh.querySelector('.paper-wrap').childNodes);
      }
      updateTemplate(p.sheet);
      setBusy(p.sheet, p.busy ? 'Report is being processed…' : '');
    }
  }

  // ---------- Susun laporan ----------
  function partsHtml() {
    const snips = atlasReportOrderSnippets((tplOf()?.snippetIds || []).map((id) => data.snippets.find((s) => s.id === id)).filter(Boolean));
    return snips.length ? `<ol class="rp-parts" id="rpParts">${snips.map((s) => `<li>${esc(s.title)}<span class="small muted">${esc(ATLAS_RP_WIDGET_LABEL[s.widgetType] || s.widgetType)}</span></li>`).join('')}</ol>` : '<p class="muted small" id="rpParts">This template has no sections yet.</p>';
  }
  function updateTemplate(sheet) {
    sheet.querySelectorAll('[data-tpl]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tpl === st.tpl)));
    const parts = sheet.querySelector('#rpParts');
    if (parts) parts.outerHTML = partsHtml();
    const title = sheet.querySelector('#rpTitle');
    if (title.value !== titleNow()) title.value = titleNow();
    const pages = sheet.querySelector('#rpPages');
    if (pages && pages.value !== st.pages) { pages.value = st.pages; sheet.querySelector('#rpPagesErr').hidden = true; syncPages(sheet); }
    showPreview();
  }
  function wireTemplateSelection(sheet) {
    sheet.querySelectorAll('[data-tpl]').forEach((b) => { b.onclick = () => {
      if (st.tpl === b.dataset.tpl) return;
      // Nomor halaman milik template lama tidak berlaku untuk template lain.
      st.tpl = b.dataset.tpl; st.title = null; st.pages = '';
      updateTemplate(sheet);
    }; });
  }
  function composeHtml(write, admin) {
    const tpl = tplOf();
    const left = `
      <div class="rp-sec-head"><h2 class="section-title">Template <span class="req" aria-hidden="true">*</span></h2>${admin ? `<button type="button" class="btn sm text" data-rtab-go="kelola">Edit templates</button>` : ''}</div>
      ${data.templates.length ? `<div class="tpl-list" id="rpTplList">${data.templates.map((t) => `<button type="button" data-tpl="${esc(t.id)}" aria-pressed="${t.id === st.tpl}">${esc(t.name)}<span>${atlasPlural((t.snippetIds || []).length, 'section', 'sections')}</span></button>`).join('')}</div>`
        : `<p class="muted small">No templates yet.</p>`}
      ${tpl ? `<h2 class="plain-title rp-gap">Template contents</h2>
        ${partsHtml()}` : ''}`;
    const grpOptions = data.groups.length
      ? data.groups.map((g) => `<option value="${esc(g.id)}" ${g.id === st.grp ? 'selected' : ''}>${esc(g.name)} (${sceneCount(g)})</option>`).join('')
      : '<option value="">All scenes</option>';
    return `<div class="report-layout">
      <div class="rp-left">${left}</div>
      <div class="paper-wrap">${tpl ? `<div class="rp-paper-head"><button type="button" class="btn sm text" id="rpPreviewFull">${atlasIcon('expand', 14)}Preview full size</button></div><iframe id="rpPreview" class="rp-frame" title="Report preview" scrolling="no" sandbox="allow-same-origin allow-modals"></iframe>` : `<div class="empty"><span class="grow">No report templates yet.${admin ? ' Create a template to start composing reports.' : ''}</span></div>`}</div>
      <div class="rp-side">
        <h2 class="section-title">Send and save</h2>
        <div class="field"><label for="rpTitle">Document title</label><input class="input" id="rpTitle" value="${esc(titleNow())}"></div>
        <div class="field"><div class="rp-plain-head"><label for="rpGroup">Scope group</label>${admin ? `<button type="button" class="btn sm text" data-rtab-go="kelola">Edit groups</button>` : ''}</div><select class="input" id="rpGroup">${grpOptions}</select></div>
        ${write ? `<div class="field"><label for="rpTo">Recipients <span class="req" aria-hidden="true">*</span></label><textarea class="input" id="rpTo" rows="3" aria-required="true">${esc(toNow())}</textarea><span class="hint">Separate addresses with commas.</span><span class="err" id="rpToErr" role="alert" hidden></span></div>` : ''}
        <div class="field"><label for="rpPages">Pages</label><input class="input" id="rpPages" value="${esc(st.pages)}" placeholder="All pages" autocomplete="off" aria-describedby="rpPagesHint"><span class="hint" id="rpPagesHint">${pagesHint()}</span><span class="err" id="rpPagesErr" role="alert" hidden></span></div>
        ${write ? `<label class="switch-row"><span class="toggle"><input type="checkbox" id="rpAttach" ${st.attach ? 'checked' : ''}><span></span></span><span class="t"><b>Attach PDF</b><p class="small" id="rpAttachNote">The report PDF is attached and saved to the Document library.</p></span></label>
          <button type="button" class="btn primary block" id="rpSend" ${tpl ? '' : 'disabled'}>Send email</button>` : ''}
        <div class="rp-btns">${admin ? `<button type="button" class="btn" id="rpSave" ${tpl ? '' : 'disabled'}>Save to library</button>` : ''}<button type="button" class="btn" id="rpPdf" ${tpl ? '' : 'disabled'}>Download PDF</button><button type="button" class="btn" id="rpPrint" ${tpl ? '' : 'disabled'}>Print</button></div>
        <p class="small muted" id="rpStatus" role="status" aria-live="polite"></p>
      </div>
    </div>`;
  }

  // Tinggi iframe mengikuti isi dokumen (juga setelah font selesai dimuat), supaya pratinjau tidak bergulir sendiri.
  // Zoom dihitung ulang saat lebar iframe berubah (mis. scrollbar halaman utama muncul), agar tepi kiri-kanan tetap sama.
  let previewObserver = null, previewFrameObserver = null, previewResolve = null, previewVersion = 0, previewFrame = null;
  function cleanupPreview() {
    clearTimeout(previewTimer);
    previewVersion++;
    previewResolve?.(false);
    previewResolve = null;
    previewObserver?.disconnect();
    previewFrameObserver?.disconnect();
    previewObserver = previewFrameObserver = null;
    if (previewFrame) previewFrame.onload = null;
    previewFrame = null;
  }
  function fitFrame(frame, min) {
    const doc = frame.contentDocument, box = doc && doc.querySelector('.doc, body > div');
    if (!box) return false;
    const fit = () => {
      // Pratinjau selalu mengisi lebar panel, juga saat zoom browser bukan 100%, supaya
      // proporsi margin file sama dengan hasil cetak.
      const zoom = frame.clientWidth / 794;
      box.style.zoom = zoom > 0 ? zoom : 1;
      const h = Math.max(min, Math.ceil(box.getBoundingClientRect().height) + 4) + 'px';
      if (frame.style.height !== h) frame.style.height = h;
    };
    fit();
    previewObserver?.disconnect();
    previewFrameObserver?.disconnect();
    previewObserver = new ResizeObserver(fit);
    previewObserver.observe(box);
    previewFrameObserver = new ResizeObserver(fit);
    previewFrameObserver.observe(frame);
    return true;
  }
  // Pilihan halaman diperiksa terhadap jumlah halaman pratinjau terakhir (0 = belum ada pratinjau).
  let previewPages = 0;
  const pagesHint = () => `Leave empty for all pages${previewPages ? ` (${previewPages} in this report)` : ''}, or enter pages like 1-2, 4.`;
  const pickPages = (text) => (previewPages ? atlasParsePages(text, previewPages) : { pages: null });
  // Bila hanya sebagian halaman dikirim, isinya hanya ada di PDF: Attach PDF dipaksa aktif.
  function syncPages(sheet) {
    const hint = sheet.querySelector('#rpPagesHint'); if (hint) hint.textContent = pagesHint();
    const attach = sheet.querySelector('#rpAttach');
    if (!attach) return;
    const subset = !!pickPages(st.pages).pages;
    attach.disabled = subset;
    attach.checked = subset || st.attach;
    sheet.querySelector('#rpAttachNote').textContent = subset ? 'A PDF is always attached when you choose pages.' : 'The report PDF is attached and saved to the Document library.';
  }
  // Galat isian Pages ditampilkan di field dan aksinya dibatalkan.
  function pagesOk(sheet) {
    const el = sheet.querySelector('#rpPages'), err = sheet.querySelector('#rpPagesErr');
    const r = pickPages(el.value);
    if (r.error) { err.textContent = r.error; err.hidden = false; el.focus(); return false; }
    err.hidden = true;
    return true;
  }
  function showPreview() {
    cleanupPreview();
    const p = page, version = previewVersion, frame = p?.sheet.querySelector('#rpPreview'), o = opts();
    if (!current(p) || st.tab !== 'susun' || !frame) return Promise.resolve(false);
    previewFrame = frame;
    frame.dataset.ready = '0';
    return new Promise((resolve) => {
      previewResolve = resolve;
      frame.onload = async () => {
        const doc = frame.contentDocument;
        try {
          await doc.fonts.ready;
          if (version !== previewVersion || !current(p) || !frame.isConnected || doc !== frame.contentDocument) { resolve(false); return; }
          previewPages = atlasPaginateReport(doc, o).length;
          syncPages(p.sheet);
          if (fitFrame(frame, 480)) frame.dataset.ready = '1';
          resolve(frame.dataset.ready === '1');
        } catch (error) {
          if (version === previewVersion && current(p) && frame.isConnected) {
            const msg = error.atlasCode ? error.message : `${error.message || 'The report could not be composed.'} (Code E-006)`;
            const box = doc?.querySelector('.doc'); if (box) box.textContent = msg;
            atlasToast.error(msg);
          }
          resolve(false);
        } finally {
          if (version === previewVersion) { previewResolve = null; frame.onload = null; }
        }
      };
      frame.srcdoc = atlasBuildReportHtml(data, o);
    });
  }

  // Pratinjau ukuran penuh (CA-15): dokumen yang sama dengan pratinjau kecil, tetapi zoom 1 di dialog lebar.
  // Dokumen digambar ulang dari data saat ini; dialog ditutup lewat Close, Esc, atau klik latar.
  let fullPreview = null;
  function closeFullPreview() {
    if (!fullPreview) return;
    const { wrap, opener } = fullPreview;
    fullPreview = null;
    wrap.remove();
    if (opener && document.contains(opener)) opener.focus();
  }
  function openFullPreview(opener) {
    if (!tplOf()) return;
    closeFullPreview();
    const o = opts();
    const wrap = document.createElement('div');
    wrap.className = 'atlas-dialog-backdrop rp-full-backdrop';
    wrap.innerHTML = `<div class="atlas-dialog rp-full-dialog" id="rpFullPreview" role="dialog" aria-modal="true" aria-labelledby="rpFullTitle">
      <div class="rp-full-head"><h2 id="rpFullTitle">${esc(o.title)}</h2><button type="button" class="btn" data-full-close>Close</button></div>
      <iframe class="rp-full-frame" id="rpFullFrame" title="Report preview, full size" sandbox="allow-same-origin allow-modals"></iframe>
    </div>`;
    document.body.appendChild(wrap);   // di luar #appSheet supaya latar menutup seluruh aplikasi
    const state = fullPreview = { wrap, opener };
    const frame = wrap.querySelector('iframe');
    frame.onload = async () => {
      const doc = frame.contentDocument;
      try {
        await doc.fonts.ready;
        if (fullPreview !== state || doc !== frame.contentDocument) return;
        atlasPaginateReport(doc, o);
        frame.dataset.ready = '1';
      } catch (error) {
        if (fullPreview !== state) return;
        const box = doc?.querySelector('.doc');
        if (box) box.textContent = error.atlasCode ? error.message : `${error.message || 'The report could not be composed.'} (Code E-006)`;
      }
    };
    frame.srcdoc = atlasBuildReportHtml(data, o);
    wrap.querySelector('[data-full-close]').addEventListener('click', closeFullPreview);
    wrap.addEventListener('click', (ev) => { if (ev.target === wrap) closeFullPreview(); });
    wrap.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); closeFullPreview(); return; }
      if (ev.key !== 'Tab') return;
      // Fokus berputar di antara tombol Close dan bingkai dokumen (bingkai bisa digulir dengan papan ketik).
      const f = [wrap.querySelector('[data-full-close]'), frame], i = f.indexOf(document.activeElement);
      if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); } else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
    });
    wrap.querySelector('[data-full-close]').focus();
  }

  function setBusy(sheet, text) {
    if (!sheet.isConnected) return;
    sheet.querySelectorAll('#rpSend, #rpSave, #rpPdf, #rpPrint').forEach((b) => { b.disabled = !!text || !tplOf(); });
    const s = sheet.querySelector('#rpStatus'); if (s) s.textContent = text || '';
  }

  const logAction = (action, fileName, reportTitle) => (AtlasShell.canWrite() ? post({ action: 'log', entry: { action, reportTitle, recipients: [], fileName } }) : null);
  async function composeAction(p, work) {
    if (!current(p) || p.busy || !tplOf()) return;
    p.busy = true;
    const version = p.view, changed = new Set();
    const live = () => viewCurrent(p, version);
    const status = (text) => { if (live()) setBusy(p.sheet, text); };
    try { await work({ live, status, changed }); }
    catch (error) { if (live()) reportError(error); }
    finally {
      if (changed.size) await reloadLists(p, [...changed]);
      p.busy = false;
      if (current(p)) setBusy(p.sheet, '');
    }
  }
  const pdfFile = (pdf) => new File([pdf.blob], pdf.filename, { type: 'application/pdf' });
  // Catatan email untuk PDF sebagian: "Page 2 of 5 attached" / "Pages 2–3, 5 of 5 attached".
  const pageNoteOf = (pdf) => (pdf.pages.length === 1 ? `Page ${pdf.pages[0]} of ${pdf.total} attached` : `Pages ${atlasPageRanges(pdf.pages).replace(/-/g, '–')} of ${pdf.total} attached`);

  // Mengembalikan pesan error untuk daftar alamat, atau '' bila valid.
  function recipientError(list) {
    if (!list.length) return 'Enter at least one recipient email address.';
    const bad = list.filter((e) => !ATLAS_RP_EMAIL_RE.test(e));
    return bad.length ? 'Invalid address: ' + bad.join(', ') : '';
  }

  function wireCompose(sheet, write) {
    const p = page;
    showPreview();
    wireTemplateSelection(sheet);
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
    const pagesEl = sheet.querySelector('#rpPages');
    pagesEl.addEventListener('input', () => {
      st.pages = pagesEl.value;
      if (!pickPages(st.pages).error) sheet.querySelector('#rpPagesErr').hidden = true;
      syncPages(sheet);
    });
    syncPages(sheet);

    sheet.querySelector('#rpSend')?.addEventListener('click', () => {
      if (!write) return;
      const to = splitEmails(toEl.value), msg = recipientError(to);
      if (msg) { toErr.textContent = msg; toErr.hidden = false; toEl.focus(); return; }
      toErr.hidden = true;
      if (!pagesOk(sheet)) return;
      // Sebagian halaman: isinya hanya di PDF, jadi PDF selalu dilampirkan (juga bila pratinjau belum siap).
      // Setelah pratinjau siap, hanya sebagian halaman yang memaksa lampiran; sebelum itu isian apa pun selain kosong/"all".
      const subset = previewPages ? !!pickPages(st.pages).pages : !/^\s*(all)?\s*$/i.test(st.pages);
      const o = opts(), reportData = data, pageText = st.pages, attach = st.attach || subset;
      return composeAction(p, async ({ live, status, changed }) => {
        let attachment = null, pdfName = '', shareUrl = '', pageNote = '';
        if (attach) {
          status('Creating PDF…');
          const pdf = await atlasReportPdf(reportData, o, pageText);
          if (pdf.pages.length < pdf.total) pageNote = pageNoteOf(pdf);
          if (!live()) return;
          status('Preparing PDF attachment…');
          const up = await atlasApi(API, { method: 'POST', form: { action: 'save_report_pdf', folder: pdf.folder, display_name: pdf.filename }, files: { file: pdfFile(pdf) } });
          if (up.status !== 'success') { if (live()) atlasToast.respond(up); return; }
          changed.add('docs');
          attachment = { name: up.data.name, folder: up.data.folder, display_name: up.data.display_name };
          pdfName = up.data.display_name;
          shareUrl = up.data.download_url || '';
        }
        if (!live()) return;
        status('Sending email…');
        const r = await post({ action: 'send_email', to, subject: o.title, html: atlasBuildReportEmail(reportData, o, pdfName, shareUrl, pageNote), attachment });
        if (live()) {
          if (r && r.status === 'success') atlasToast.success('Report sent');
          else atlasToast.error('The report could not be sent. ' + atlasErrText(r, 'The email was not sent.'));
        }
        // Server mencatat email berhasil maupun gagal; jangan menulis log email kedua.
        changed.add('docs'); changed.add('log');
      });
    });

    sheet.querySelector('#rpSave')?.addEventListener('click', () => {
      if (!pagesOk(sheet)) return;
      const o = opts(), reportData = data, pageText = st.pages;
      return composeAction(p, async ({ live, status, changed }) => {
        status('Creating PDF…');
        const pdf = await atlasReportPdf(reportData, o, pageText);
        if (!live()) return;
        status('Saving to library…');
        const r = await atlasApi(API, { method: 'POST', form: { action: 'upload_doc', folder: pdf.folder }, files: { file: pdfFile(pdf) } });
        if (live()) atlasToast.respond(r);
        if (r.status === 'success') {
          changed.add('docs'); changed.add('log');
          const logged = await logAction('save', pdf.filename, o.title);
          if (live() && logged) atlasRequire(logged);
        }
      });
    });

    sheet.querySelector('#rpPdf')?.addEventListener('click', () => {
      if (!pagesOk(sheet)) return;
      const o = opts(), reportData = data, pageText = st.pages;
      return composeAction(p, async ({ live, status, changed }) => {
        status('Creating PDF…');
        const pdf = await atlasReportPdf(reportData, o, pageText);
        if (!live()) return;
        atlasDownload(pdf.filename, pdf.blob);
        atlasToast.success('Report PDF downloaded successfully.');
        if (write) { changed.add('log'); atlasRequire(await logAction('print', pdf.filename, o.title)); }
      });
    });

    sheet.querySelector('#rpPrint')?.addEventListener('click', () => {
      if (!pagesOk(sheet)) return;
      const o = opts(), pageText = st.pages;
      return composeAction(p, async ({ live, status, changed }) => {
        status('Preparing to print…');
        if (!(await showPreview()) || !live()) return;
        const frame = sheet.querySelector('#rpPreview');
        const all = [...frame.contentDocument.querySelectorAll('.report-page')];
        const pick = atlasParsePages(pageText, all.length);
        if (pick.error) throw new Error(pick.error);
        if (pick.pages) {
          // Halaman lain disembunyikan selama dialog cetak; halaman terakhir yang tampil tidak memaksa halaman kosong.
          all.forEach((el, i) => { el.hidden = !pick.pages.includes(i + 1); });
          const last = all[pick.pages[pick.pages.length - 1] - 1];
          last.style.breakAfter = 'auto';
          // print() tidak selalu menunggu dialog ditutup, jadi halaman dikembalikan saat afterprint.
          frame.contentWindow.addEventListener('afterprint', () => { all.forEach((el) => { el.hidden = false; }); last.style.breakAfter = ''; }, { once: true });
        }
        frame.contentWindow.focus();
        frame.contentWindow.print();
        if (write) { changed.add('log'); atlasRequire(await logAction('print', '', o.title)); }
      });
    });
  }

  // ---------- Kelola pustaka laporan (admin) ----------
  function rowHtml(title, meta, editAttr, delAttr, id) {
    return `<li><span class="rp-row-main"><span>${title}</span><span class="small muted">${meta}</span></span>
      <span class="rp-acts"><button type="button" class="btn sm text" ${editAttr}="${esc(id)}">Edit</button><button type="button" class="btn sm text danger" ${delAttr}="${esc(id)}">Delete</button></span></li>`;
  }

  function searchHtml(id, label, placeholder) {
    return `<div class="filter">${atlasIcon('cari')}<label class="sr" for="${id}">${label}</label><input id="${id}" placeholder="${placeholder}" autocomplete="off"></div>`;
  }

  function tplListHtml() {
    return `${data.templates.length
      ? `${searchHtml('rpTplQ', 'Search report templates', 'Search templates')}
        <ul class="rp-rows rp-scroll" id="rpTplRows">${data.templates.map((t) => rowHtml(esc(t.name), atlasPlural((t.snippetIds || []).length, 'section', 'sections'), 'data-tpl-edit', 'data-tpl-del', t.id)).join('')}</ul>
        <p class="muted small" id="rpTplNores" hidden>No matching templates.</p>`
      : '<p class="muted small">No templates yet.</p>'}
      <button type="button" class="btn sm" id="rpTplNew">New template</button>`;
  }

  function snipListHtml() {
    return `${data.snippets.length
      ? `${searchHtml('rpSnipQ', 'Search report sections', 'Search sections')}
        <ul class="rp-rows rp-scroll" id="rpSnipRows">${data.snippets.map((sn) => rowHtml(esc(sn.title), `${esc(ATLAS_RP_WIDGET_LABEL[sn.widgetType] || sn.widgetType)}, used in ${atlasPlural(data.templates.filter((t) => (t.snippetIds || []).includes(sn.id)).length, 'template', 'templates')}`, 'data-snip-edit', 'data-snip-del', sn.id)).join('')}</ul>
        <p class="muted small" id="rpSnipNores" hidden>No matching sections.</p>`
      : '<p class="muted small">No report sections yet.</p>'}
      <button type="button" class="btn sm" id="rpSnipNew">New section</button>`;
  }

  function grpListHtml() {
    return `${data.groups.length
      ? `${searchHtml('rpGrpQ', 'Search scope groups', 'Search groups')}
        <ul class="rp-rows rp-scroll" id="rpGrpRows">${data.groups.map((g) => rowHtml(esc(g.name), `${sceneCount(g)} for ${atlasPlural((g.emails || []).length, 'recipient', 'recipients')}`, 'data-grp-edit', 'data-grp-del', g.id)).join('')}</ul>
        <p class="muted small" id="rpGrpNores" hidden>No matching groups.</p>`
      : '<p class="muted small">No scope groups yet.</p>'}
      <button type="button" class="btn sm" id="rpGrpNew">New group</button>`;
  }

  function wireSearch(sheet, qSel, rowsSel, noresSel) {
    const q = sheet.querySelector(qSel), nores = sheet.querySelector(noresSel);
    if (!q || !nores) return;
    q.oninput = () => {
      const needle = q.value.trim().toLowerCase();
      let shown = 0;
      sheet.querySelectorAll(`${rowsSel} > li`).forEach((li) => {
        const ok = !needle || (li.querySelector('.rp-row-main')?.textContent || '').toLowerCase().includes(needle);
        li.hidden = !ok;
        if (ok) shown++;
      });
      nores.hidden = shown > 0 || !needle;
    };
    q.oninput();
  }

  function cardHtml(kind) {
    const editing = st.edit?.kind === kind;
    const [label, plural, form, list] = {
      tpl: ['template', 'Report templates', tplFormHtml, tplListHtml],
      snip: ['section', 'Report sections', snipFormHtml, snipListHtml],
      grp: ['group', 'Scope groups', grpFormHtml, grpListHtml],
    }[kind];
    const title = editing ? (st.edit.item ? 'Edit ' + label : 'New ' + label) : plural;
    return `<h2 class="section-title">${title}</h2>${editing ? form() : list()}`;
  }
  function kelolaHtml() {
    return `<div class="rp-kelola">${['tpl', 'snip', 'grp'].map((kind) => `<section class="rp-card" data-rp-card="${kind}">${cardHtml(kind)}</section>`).join('')}</div>`;
  }
  function patchEditorList(p, kind) {
    const card = p.sheet.querySelector(`[data-rp-card="${kind}"]`);
    if (!card || st.edit?.kind === kind) return;
    const oldRows = card.querySelector('.rp-rows'), fresh = document.createElement('div');
    fresh.innerHTML = cardHtml(kind);
    const rows = fresh.querySelector('.rp-rows');
    if (oldRows) {
      const top = oldRows.scrollTop;
      oldRows.replaceChildren(...(rows ? [...rows.childNodes] : []));
      wireEditors(card);
      oldRows.scrollTop = top;
    } else {
      card.replaceChildren(...fresh.childNodes);
      wireEditors(card);
    }
  }
  function closeEditor(p) {
    if (!st.edit) return;
    const kind = st.edit.kind, cached = p.editorList;
    st.edit = null; p.editorList = null;
    const card = p.sheet.querySelector(`[data-rp-card="${kind}"]`);
    if (!card) return;
    const restoreFocus = card.contains(document.activeElement);
    if (cached?.kind === kind) {
      card.replaceChildren(cached.nodes);
      if (cached.list !== data[listNames[kind]] || (kind === 'snip' && cached.templates !== data.templates)) patchEditorList(p, kind);
      restore(card, cached.ui);
      if (restoreFocus && cached.focus?.isConnected) cached.focus.focus({ preventScroll: true });
    } else {
      card.innerHTML = cardHtml(kind);
      wireEditors(card);
    }
  }
  function openEditor(p, kind, item) {
    if (!current(p) || !AtlasShell.isAdmin()) return;
    closeEditor(p);
    const card = p.sheet.querySelector(`[data-rp-card="${kind}"]`), nodes = document.createDocumentFragment();
    p.editorList = { kind, nodes, list: data[listNames[kind]], templates: data.templates, ui: remember(card), focus: document.activeElement };
    nodes.append(...card.childNodes);
    st.edit = { kind, item: item || null, id: item?.id || kind + '_' + Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16)).join('') };
    card.innerHTML = cardHtml(kind);
    wireEditors(card);
  }

  async function deleteItem(p, button, confirmation, payload, names) {
    if (!current(p) || button.disabled || !AtlasShell.isAdmin()) return;
    const version = p.view;
    button.disabled = true;
    try {
      if (!(await atlasConfirm(confirmation)) || !viewCurrent(p, version) || !button.isConnected) return;
      const response = await post(payload);
      if (viewCurrent(p, version)) atlasToast.respond(response);
      if (response.status === 'success') await reloadLists(p, names);
    } catch (error) { if (viewCurrent(p, version)) reportError(error); }
    finally { button.disabled = false; }
  }

  // ---------- Template dan grup (admin) ----------
  function tplFormHtml() {
    const t = st.edit.item;
    const ordered = [...(t?.snippetIds || []).map((id) => data.snippets.find((s) => s.id === id)).filter(Boolean),
      ...data.snippets.filter((s) => !(t?.snippetIds || []).includes(s.id))];
    return `<form id="tplForm" class="rp-form" novalidate>
      <div class="field"><label for="tf-name">Template name <span class="req" aria-hidden="true">*</span></label><input class="input" id="tf-name" value="${esc(t?.name || '')}" aria-required="true"><span class="err" id="tfErr" role="alert" hidden></span></div>
      <div class="field"><label for="tf-desc">Description</label><input class="input" id="tf-desc" value="${esc(t?.description || '')}"><span class="hint">Shown below the report title.</span></div>
      <fieldset class="rp-checks"><legend class="label">Report sections</legend>
        ${ordered.map((s) => `<label class="check"><input type="checkbox" name="snip" id="tf-s-${esc(s.id)}" value="${esc(s.id)}" ${(t?.snippetIds || []).includes(s.id) ? 'checked' : ''}><span>${esc(s.title)}<span class="small muted">${esc(ATLAS_RP_WIDGET_LABEL[s.widgetType] || s.widgetType)}</span></span></label>`).join('')}
      </fieldset>
      <div class="sel-actions"><button type="submit" class="btn primary sm">Save template</button><button type="button" class="btn sm" id="tfCancel">Cancel</button></div>
    </form>`;
  }

  function grpFormHtml() {
    const g = st.edit.item;
    const missing = (g?.sceneIds || []).filter((id) => !data.scenes.some((s) => String(s.id) === String(id)));
    return `<form id="grpForm" class="rp-form" novalidate>
      <div class="field"><label for="gf-name">Group name <span class="req" aria-hidden="true">*</span></label><input class="input" id="gf-name" value="${esc(g?.name || '')}" aria-required="true"></div>
      <label class="check"><input type="checkbox" id="gf-all" ${g && atlasReportAllScenes(g) ? 'checked' : ''}><span>All scenes, including scenes added later</span></label>
      <fieldset class="rp-checks" id="gf-scenes" aria-describedby="gf-scene-h"><legend class="label">Scenes in the group</legend><span class="hint" id="gf-scene-h">Choose at least one scene to limit the scope.</span>
        ${data.scenes.map((s) => `<label class="check"><input type="checkbox" name="scene" id="gf-s-${s.id}" value="${s.id}" ${(g?.sceneIds || []).map(String).includes(String(s.id)) ? 'checked' : ''}><span><span class="plate">${esc(s.scene_id)}</span> ${esc(s.title || '')}</span></label>`).join('')}
        ${missing.map((id) => `<label class="check"><input type="checkbox" name="scene" value="${esc(id)}" checked><span>Scene ${esc(id)} (deleted)</span></label>`).join('')}
      </fieldset>
      <div class="field"><label for="gf-emails">Default recipients</label><textarea class="input" id="gf-emails" rows="3">${esc((g?.emails || []).join(', '))}</textarea><span class="hint">Fills the Recipients field when this group is selected.</span></div>
      <span class="err" id="gfErr" role="alert" hidden></span>
      <div class="sel-actions"><button type="submit" class="btn primary sm">Save group</button><button type="button" class="btn sm" id="gfCancel">Cancel</button></div>
    </form>`;
  }

  function snipFormHtml() {
    const sn = st.edit.item, type = sn?.widgetType || 'obs_stats';
    const opt = (v, cur, label) => `<option value="${esc(v)}" ${String(v) === String(cur ?? '') ? 'selected' : ''}>${esc(label)}</option>`;
    return `<form id="snipForm" class="rp-form" novalidate>
      <div class="field"><label for="sn-title">Section title <span class="req" aria-hidden="true">*</span></label><input class="input" id="sn-title" value="${esc(sn?.title || '')}" autocomplete="off" aria-required="true"><span class="err" id="snErr" role="alert" hidden></span></div>
      <div class="field"><label for="sn-type">Type</label><select class="input" id="sn-type">${Object.entries(ATLAS_RP_WIDGET_LABEL).map(([v, l]) => opt(v, type, l)).join('')}</select></div>
      <div class="field" data-for="obs_stats obs_list tag_summary"><label for="sn-scene">Scene</label><select class="input" id="sn-scene">${opt('', sn?.filterScene, 'All scenes')}${data.scenes.map((x) => opt(x.id, sn?.filterScene, `${x.scene_id} ${x.title || ''}`)).join('')}</select></div>
      <div class="field" data-for="obs_list"><label for="sn-status">Observation status</label><select class="input" id="sn-status">${opt('', sn?.filterStatus, 'All statuses')}${['Open', 'In Progress', 'Closed'].map((v) => opt(v, sn?.filterStatus, (window.atlasStatusLabel || {})[v] || v)).join('')}</select></div>
      <div class="field" data-for="obs_list"><label for="sn-typefilter">Observation type</label><select class="input" id="sn-typefilter">${opt('', sn?.filterType, 'All types')}${Object.entries(ATLAS_OBS_TYPE_LABEL).map(([v, l]) => opt(v, sn?.filterType, l)).join('')}</select></div>
      <div class="field" data-for="text_note"><label for="sn-text">Note text</label><textarea class="input" id="sn-text" rows="4">${esc(sn?.textBody || '')}</textarea></div>
      <div class="sel-actions"><button type="submit" class="btn primary sm">Save section</button><button type="button" class="btn sm" id="snCancel">Cancel</button></div>
    </form>`;
  }

  async function saveEditor(form, action, payload, saved, confirmAll = false) {
    if (!form.isConnected || form.dataset.saving === '1') return;
    const p = page, edit = st.edit, buttons = [...form.querySelectorAll('button')];
    form.dataset.saving = '1';
    buttons.forEach((b) => { b.disabled = true; });
    try {
      if (confirmAll && !(await atlasConfirm({ title: 'Cover all scenes?', message: 'Reports for this group will cover all current scenes and any added later.', confirmText: 'All scenes' }))) return;
      if (!form.isConnected || st.edit !== edit) return;
      const response = await post({ action, payload });
      if (current(p) && form.isConnected && st.edit === edit) atlasToast.respond(response);
      if (response.status === 'success' && await reloadLists(p, [listNames[edit.kind]])) {
        if (current(p) && form.isConnected && st.edit === edit) { saved(); closeEditor(p); }
      }
    } catch (error) {
      if (current(p) && form.isConnected && st.edit === edit) reportError(error);
    } finally {
      form.dataset.saving = '0';
      buttons.forEach((b) => { b.disabled = false; });
    }
  }

  function wireEditors(sheet) {
    const p = page, open = (kind, item) => openEditor(p, kind, item);
    const click = (selector, handler) => sheet.querySelectorAll(selector).forEach((b) => { b.onclick = () => handler(b); });
    click('#rpTplNew', () => open('tpl'));
    click('#rpGrpNew', () => open('grp'));
    click('#rpSnipNew', () => open('snip'));
    wireSearch(sheet, '#rpTplQ', '#rpTplRows', '#rpTplNores');
    wireSearch(sheet, '#rpSnipQ', '#rpSnipRows', '#rpSnipNores');
    wireSearch(sheet, '#rpGrpQ', '#rpGrpRows', '#rpGrpNores');
    click('[data-tpl-edit]', (b) => open('tpl', data.templates.find((x) => x.id === b.dataset.tplEdit)));
    click('[data-snip-edit]', (b) => open('snip', data.snippets.find((x) => x.id === b.dataset.snipEdit)));
    click('[data-grp-edit]', (b) => open('grp', data.groups.find((g) => g.id === b.dataset.grpEdit)));
    click('[data-snip-del]', (b) => {
      const sn = data.snippets.find((x) => x.id === b.dataset.snipDel);
      const users = data.templates.filter((t) => (t.snippetIds || []).includes(sn.id));
      const msg = users.length ? `Section "${sn.title}" will be deleted. It is used in ${atlasPlural(users.length, 'template', 'templates')} and will be removed from them.` : `Section "${sn.title}" will be deleted.`;
      return deleteItem(p, b, { title: 'Delete section?', message: msg, confirmText: 'Delete section', danger: true }, { action: 'delete_snippet', payload: { id: sn.id } }, ['snippets', 'templates']);
    });
    click('[data-tpl-del]', (b) => {
      const t = data.templates.find((x) => x.id === b.dataset.tplDel);
      return deleteItem(p, b, { title: 'Delete template?', message: `Template "${t.name}" will be deleted. Documents already saved in the library are kept.`, confirmText: 'Delete template', danger: true }, { action: 'delete_template', payload: { id: t.id } }, ['templates']);
    });
    click('[data-grp-del]', (b) => {
      const g = data.groups.find((x) => x.id === b.dataset.grpDel);
      return deleteItem(p, b, { title: 'Delete group?', message: `Group "${g.name}" will be deleted. Its scenes are kept.`, confirmText: 'Delete group', danger: true }, { action: 'delete_group', payload: { id: g.id } }, ['groups']);
    });

    const tf = sheet.querySelector('#tplForm');
    if (tf) {
      const base = atlasSnapshot(tf), err = tf.querySelector('#tfErr'), name = tf.querySelector('#tf-name');
      name.focus();
      name.addEventListener('input', () => { if (name.value.trim()) err.hidden = true; });
      tf.querySelector('#tfCancel').addEventListener('click', () => closeEditor(p));
      tf.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!name.value.trim()) { err.textContent = 'Template name is required.'; err.hidden = false; name.focus(); return; }
        const old = st.edit.item;
        if (old && !atlasIsDirty(tf, base)) { atlasToast.info('No changes to save'); return; }
        const payload = { id: st.edit.id, name: name.value.trim(), description: tf.querySelector('#tf-desc').value.trim(), color: old?.color || ATLAS_RP_INK.text,
          snippetIds: [...tf.querySelectorAll('input[name="snip"]:checked')].map((i) => i.value) };
        await saveEditor(tf, 'upsert_template', payload, () => { st.tpl = payload.id; st.title = null; });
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
      sf.querySelector('#snCancel').addEventListener('click', () => closeEditor(p));
      sf.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!title.value.trim()) { err.textContent = 'Section title is required.'; err.hidden = false; title.focus(); return; }
        const old = st.edit.item;
        if (old && !atlasIsDirty(sf, base)) { atlasToast.info('No changes to save'); return; }
        const v = (id) => sf.querySelector(id).value, w = type.value;
        const payload = { id: st.edit.id, title: title.value.trim(), widgetType: w,
          filterScene: w === 'text_note' ? '' : v('#sn-scene'), filterStatus: w === 'obs_list' ? v('#sn-status') : '', filterType: w === 'obs_list' ? v('#sn-typefilter') : '',
          textBody: w === 'text_note' ? v('#sn-text').trim() : '', color: old?.color || ATLAS_RP_INK.text };
        await saveEditor(sf, 'upsert_snippet', payload, () => {});
      });
    }

    const gf = sheet.querySelector('#grpForm');
    if (gf) {
      const base = atlasSnapshot(gf), err = gf.querySelector('#gfErr'), name = gf.querySelector('#gf-name'), all = gf.querySelector('#gf-all');
      const scopeChanged = () => { gf.querySelector('#gf-scenes').disabled = all.checked; };
      all.addEventListener('change', scopeChanged);
      scopeChanged();
      name.focus();
      const problem = () => {
        if (!name.value.trim()) return 'Group name is required.';
        if (!all.checked && !gf.querySelector('input[name="scene"]:checked')) return 'Choose at least one scene or select all scenes.';
        const bad = splitEmails(gf.querySelector('#gf-emails').value).filter((x) => !ATLAS_RP_EMAIL_RE.test(x));
        return bad.length ? 'Invalid address: ' + bad.join(', ') : '';
      };
      gf.addEventListener('input', () => { if (!err.hidden && !problem()) err.hidden = true; });
      gf.querySelector('#gfCancel').addEventListener('click', () => closeEditor(p));
      gf.addEventListener('submit', async (e) => {
        e.preventDefault();
        const m = problem();
        if (m) { err.textContent = m; err.hidden = false; return; }
        const old = st.edit.item;
        if (old && !atlasIsDirty(gf, base)) { atlasToast.info('No changes to save'); return; }
        const confirmAll = all.checked && (!old || !atlasReportAllScenes(old));
        const payload = { id: st.edit.id, name: name.value.trim(), description: old?.description || '', color: old?.color || ATLAS_RP_INK.text,
          scope: all.checked ? 'all' : 'selected', confirmScopeAll: confirmAll,
          sceneIds: all.checked ? [] : [...gf.querySelectorAll('input[name="scene"]:checked')].map((i) => i.value), emails: splitEmails(gf.querySelector('#gf-emails').value) };
        await saveEditor(gf, 'upsert_group', payload, () => { st.grp = payload.id; st.to = null; }, confirmAll);
      });
    }
  }

  // ---------- Pustaka dokumen ----------
  function docsHtml(write, admin) {
    const folders = [...new Set(data.docs.map((d) => d.folder).filter(Boolean))].sort();
    const upload = admin ? `<div class="doc-upload" id="docDrop">
        <div class="upload-copy"><b>Upload documents</b><p class="small muted">PDF, CSV, XLSX, TXT, or DOCX, up to 20 MB. Drag files into this box or upload them.</p></div>
        <div class="upload-actions">
          <div class="field"><label for="docFolder">Folder</label><input class="input" id="docFolder" list="docFolders" placeholder="No folder" value="${esc(st.docFolder || '')}" autocomplete="off"><datalist id="docFolders">${folders.map((f) => `<option value="${esc(f)}"></option>`).join('')}</datalist></div>
          <label class="btn primary doc-upload-btn" for="docFile">${atlasIcon('upload')}Upload files</label><input type="file" id="docFile" class="sr" multiple accept=".pdf,.csv,.xlsx,.txt,.docx">
        </div>
      </div>` : '';
    const search = data.docs.length ? `<div class="toolbar"><div class="filter">${atlasIcon('cari')}<label class="sr" for="docQ">Search documents</label><input id="docQ" placeholder="Search name or folder" autocomplete="off"></div></div>` : '';
    return upload + `<section class="page-table rp-docs">${search}${docsTable(write, admin)}</section>`;
  }
  function docsTable(write, admin) {
    if (!data.docs.length) {
      return `<div class="empty" id="docEmpty"><span class="grow">No documents in the library yet. ${admin ? 'Save a report from the Compose report tab' : 'Documents appear here after an admin saves a report'}${write ? ', or attach a PDF when sending an email' : ''}.</span>
        ${admin ? '<button type="button" class="btn sm" data-rtab-go="susun">Compose report</button>' : ''}</div>`;
    }
    return `<table class="data rp-wide" id="docTable"><thead><tr><th>Document</th><th>Folder</th><th>Saved by</th><th class="num">Date</th><th class="num">Size</th><th></th></tr></thead><tbody>
      ${data.docs.map((d, i) => `<tr><td>${esc(d.display_name || d.name)}</td><td class="muted">${esc(d.folder || '-')}</td><td>${esc(d.created_by || '-')}</td>
        <td class="num">${esc(atlasFmt.dateTime(atlasLocalIso(d.mtime * 1000)))}</td><td class="num">${esc(atlasFmt.number(d.size / 1024))} <span class="muted">KB</span></td>
        <td class="row-acts"><a class="btn sm text" data-doc-dl="${i}" data-file="${esc(d.path)}" download="${esc(d.display_name || d.name)}">Download</a>${admin ? `<button type="button" class="btn sm text danger" data-doc-del="${i}">Delete</button>` : ''}</td></tr>`).join('')}
    </tbody></table>`;
  }

  function patchDocs(p) {
    const fresh = document.createElement('div'), section = p.sheet.querySelector('.rp-docs');
    fresh.innerHTML = docsHtml(AtlasShell.canWrite(), AtlasShell.isAdmin());
    const next = fresh.querySelector('.rp-docs'), table = section.querySelector('#docTable');
    const nextTable = next.querySelector('#docTable');
    if (table && nextTable) table.tBodies[0].replaceChildren(...nextTable.tBodies[0].childNodes);
    else {
      // Pertahankan pencarian juga setelah dokumen terakhir dihapus.
      const toolbar = section.querySelector('.toolbar');
      section.replaceChildren(...next.childNodes);
      if (toolbar) { section.querySelector('.toolbar')?.remove(); section.prepend(toolbar); }
    }
    const folders = p.sheet.querySelector('#docFolders');
    if (folders) folders.replaceChildren(...fresh.querySelector('#docFolders').childNodes);
    wireDocs(p.sheet.querySelector('#rpBody'));
  }
  function wireDocs(sheet) {
    const p = page, version = p.view;
    sheet.querySelectorAll('[data-doc-dl]').forEach(async (a) => {
      if (a.getAttribute('href')) return;
      try {
        const u = await atlasFileUrl(a.dataset.file);
        if (u && viewCurrent(p, version) && a.isConnected) a.href = u;
      } catch (error) { if (viewCurrent(p, version) && a.isConnected) reportError(error); }
    });
    const q = sheet.querySelector('#docQ');
    if (q) {
      q.oninput = () => {
        const needle = q.value.trim().toLowerCase();
        sheet.querySelectorAll('#docTable tbody tr').forEach((tr) => { tr.hidden = !!needle && !tr.textContent.toLowerCase().includes(needle); });
      };
      q.oninput();
    }
    const drop = sheet.querySelector('#docDrop');
    if (drop && !drop.dataset.wired) {
      drop.dataset.wired = '1';
      const folderEl = sheet.querySelector('#docFolder');
      folderEl.addEventListener('input', () => { st.docFolder = folderEl.value; });
      // Satu berkas per permintaan, lalu muat ulang hanya daftar dokumen.
      const upload = async (files) => {
        if (drop.dataset.uploading === '1') return;
        drop.dataset.uploading = '1';
        const folder = folderEl.value.trim();
        let ok = 0;
        try {
          for (const file of files) {
            if (!viewCurrent(p, version)) break;
            const r = await atlasApi(API, { method: 'POST', form: { action: 'upload_doc', folder }, files: { file } });
            if (viewCurrent(p, version)) atlasToast.respond(r);
            if (r.status === 'success') ok++;
          }
        } catch (error) { if (viewCurrent(p, version)) reportError(error); }
        finally {
          if (ok) await reloadLists(p, ['docs']);
          drop.dataset.uploading = '0';
        }
      };
      sheet.querySelector('#docFile').addEventListener('change', (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) upload(files); });
      drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const files = [...(e.dataTransfer?.files || [])]; if (files.length) upload(files); });
    }
    sheet.querySelectorAll('[data-doc-del]').forEach((b) => { b.onclick = () => {
      const d = data.docs[Number(b.dataset.docDel)];
      return deleteItem(p, b, { title: 'Delete document?', message: `"${d.display_name || d.name}" will be deleted from the library. Emails already sent are not affected.`, confirmText: 'Delete document', danger: true }, { action: 'delete_doc', name: d.name, folder: d.folder }, ['docs']);
    }; });
  }

  // ---------- Riwayat ----------
  const RP_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function logHtml(admin) {
    if (!data.log.length) return '<div class="empty"><span class="grow">No reports have been sent, saved, or printed yet.</span></div>';
    const rows = data.log.map((l) => {
      const iso = atlasLocalIso(l.timestamp);
      return { ts: new Date(iso.replace(' ', 'T')).getTime() || 0, d: iso.slice(8, 10), mo: iso.slice(5, 7), y: iso.slice(0, 4), l };
    }).sort((a, b) => b.ts - a.ts);
    const years = [...new Set(rows.map((r) => r.y))].filter(Boolean).sort().reverse();
    const opt = (v, label) => `<option value="${v}">${label}</option>`;
    const days = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
    return `<section class="page-table rp-log">
      <div class="toolbar log-filters">
        <div class="filter">${atlasIcon('cari')}<label class="sr" for="logQ">Search history</label><input id="logQ" placeholder="Search report, file, or user" autocomplete="off"></div>
        <label class="sr" for="logDay">Day</label><select class="select" id="logDay">${opt('', 'All days')}${days.map((d) => opt(d, String(Number(d)))).join('')}</select>
        <label class="sr" for="logMonth">Month</label><select class="select" id="logMonth">${opt('', 'All months')}${RP_MONTHS.map((m, i) => opt(String(i + 1).padStart(2, '0'), m)).join('')}</select>
        <label class="sr" for="logYear">Year</label><select class="select" id="logYear">${opt('', 'All years')}${years.map((y) => opt(y, y)).join('')}</select>
        <span class="grow"></span>
        <label class="sr" for="logSort">Time order</label><select class="select" id="logSort"><option value="desc">Newest first</option><option value="asc">Oldest first</option></select>
        <span class="count" id="logCount">${atlasPlural(rows.length, 'entry', 'entries')}</span>
      </div>
      <table class="data rp-wide" id="logTable"><thead><tr><th>Action</th><th>Report</th>${admin ? '<th>Recipients</th>' : ''}<th>File</th><th>By</th><th class="num">Time</th></tr></thead><tbody id="logBody">
        ${rows.map(({ ts, d, mo, y, l }) => `<tr data-ts="${ts}" data-d="${d}" data-mo="${mo}" data-y="${y}"><td>${esc(LOG_LABEL[l.action] || l.action)}</td><td>${esc(l.report_title)}</td>${admin ? `<td class="muted">${esc(l.recipients || '-')}</td>` : ''}<td class="muted">${esc(l.file_name || '-')}</td><td>${esc(l.user)}</td><td class="num">${esc(atlasFmt.dateTime(atlasLocalIso(l.timestamp)))}</td></tr>`).join('')}
      </tbody></table>
      <p class="empty" id="logEmpty" hidden>No matching history.</p>
    </section>`;
  }

  function patchLog(p) {
    const body = p.sheet.querySelector('#rpBody'), oldRows = body.querySelector('#logBody');
    const fresh = document.createElement('div');
    fresh.innerHTML = logHtml(AtlasShell.isAdmin());
    if (oldRows) {
      oldRows.replaceChildren(...(fresh.querySelector('#logBody')?.childNodes || []));
      const year = body.querySelector('#logYear'), value = year.value;
      const nextYear = fresh.querySelector('#logYear');
      if (nextYear) { year.replaceChildren(...nextYear.childNodes); year.value = value; }
    } else body.replaceChildren(...fresh.childNodes);
    wireLog(body);
  }

  function wireLog(sheet) {
    const body = sheet.querySelector('#logBody');
    if (!body) return;
    const q = sheet.querySelector('#logQ'), day = sheet.querySelector('#logDay'), month = sheet.querySelector('#logMonth'),
      year = sheet.querySelector('#logYear'), sort = sheet.querySelector('#logSort');
    const empty = sheet.querySelector('#logEmpty'), count = sheet.querySelector('#logCount');
    const rows = [...body.rows];
    const apply = () => {
      const needle = q.value.trim().toLowerCase(), asc = sort.value === 'asc';
      [...rows].sort((a, b) => (asc ? 1 : -1) * (Number(a.dataset.ts) - Number(b.dataset.ts))).forEach((r) => body.appendChild(r));
      let shown = 0;
      rows.forEach((r) => {
        const ok = (!needle || r.textContent.toLowerCase().includes(needle))
          && (!day.value || r.dataset.d === day.value)
          && (!month.value || r.dataset.mo === month.value)
          && (!year.value || r.dataset.y === year.value);
        r.hidden = !ok;
        if (ok) shown++;
      });
      empty.hidden = shown > 0;
      count.textContent = shown === rows.length ? atlasPlural(rows.length, 'entry', 'entries') : `${shown} of ${atlasPlural(rows.length, 'entry', 'entries')}`;
    };
    q.oninput = apply;
    [day, month, year, sort].forEach((el) => { el.onchange = apply; });
    apply();
  }

  AtlasShell.register('laporan', { render, unmount() {
    cleanupPreview();
    closeFullPreview();
    page = null;
    data = null;
    if (location.hash !== '#laporan') { st.docFolder = ''; st.edit = null; }
  } });
})();
