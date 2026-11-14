// ==========================================
// LAPORAN (setara modul Reports aplikasi, reporting.js). Satu sumber isi dokumen (atlasBuildReportBody,
// padanan rpReportDocBody) dipakai pratinjau, cetak, PDF, dan badan email. Isi memakai inline style supaya
// tampil sama di iframe pratinjau, PDF vektor, dan klien email.
// Cakupan grup membatasi baris data ke scene di grup itu (lihat ledger Task 14).
// ==========================================
const ATLAS_RP_WIDGET_LABEL = { obs_stats: 'Statistik temuan', obs_list: 'Daftar temuan', tag_summary: 'Ringkasan tag', text_note: 'Catatan' };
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
  const MUTED = '#5d5f60';
  const LINE = '#d9dbde';
  const th = `text-align:left;font-weight:600;color:#3f4245;background:#eef1f4;padding:6px 8px;border:1px solid ${LINE};font-size:12px`;
  const td = `padding:6px 8px;border:1px solid ${LINE};vertical-align:top;font-size:12px`;
  const zebra = (i) => (i % 2 ? ';background:#fafbfc' : '');
  const tpl = data.templates.find((t) => t.id === templateId) || null;
  const { grp, inScope, scenes } = atlasReportScope(data, groupId);
  const obs = data.observations.filter((o) => inScope(o.scene_id));
  const status = (s) => (window.atlasStatusLabel || {})[s] || s;
  const overdue = (o) => o.status !== 'Closed' && !!atlasFmt.relativeDue(o.due_date)?.overdue;
  const TONE = { Open: ['#1a5276', '#e9f1f7'], 'In Progress': ['#b07800', '#fbf0dc'], Closed: ['#1e7b4f', '#e4f3ec'] };
  const badge = (s) => { const [c, bg] = TONE[s] || [MUTED, '#f2f3f4']; return `<span style="display:inline-block;padding:2px 9px;border-radius:10px;background:${bg};color:${c};font-size:11px;line-height:16px;font-weight:600;white-space:nowrap">${esc(status(s))}</span>`; };
  const table = (cols, rows) => `<table style="width:100%;border-collapse:collapse;table-layout:fixed;margin:2px 0 0"><colgroup>${cols.map((c) => `<col style="width:${c.w || (100 / cols.length).toFixed(2) + '%'}">`).join('')}</colgroup><thead><tr>${cols.map((c) => `<th style="${th}${c.num ? ';text-align:right' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  const empty = (t) => `<p style="color:${MUTED};margin:0">${esc(t)}</p>`;

  function widget(snip) {
    switch (snip.widgetType) {
      case 'obs_stats': {
        const rows = obs.filter((o) => !snip.filterScene || String(o.scene_id) === String(snip.filterScene));
        const figs = [[rows.length, 'total', '#52606b', '#eef1f4'], [rows.filter((o) => o.status === 'Open').length, 'terbuka', '#1a5276', '#e9f1f7'], [rows.filter((o) => o.status === 'In Progress').length, 'dikerjakan', '#b07800', '#fbf0dc'], [rows.filter((o) => o.status === 'Closed').length, 'selesai', '#1e7b4f', '#e4f3ec'], [rows.filter(overdue).length, 'lewat tenggat', '#b83a3a', '#fbe9e9']];
        const fig = ([n, label, color, tint], i) => {
          const pad = i === 0 ? '0 4px 0 0' : i === figs.length - 1 ? '0 0 0 4px' : '0 4px';
          return `<td style="width:20%;vertical-align:top;padding:${pad}"><div style="background:${tint};border-top:4px solid ${color};padding:12px 12px"><div style="font-size:26px;line-height:30px;font-weight:600;color:${color}">${n}</div><div style="font-size:12px;line-height:16px;color:#3f4245;margin-top:4px">${esc(label)}</div></div></td>`;
        };
        return '<table style="width:100%;border-collapse:collapse"><tbody><tr>' + figs.map(fig).join('') + '</tr></tbody></table>';
      }
      case 'obs_list': {
        const rows = obs.filter((o) => (!snip.filterScene || String(o.scene_id) === String(snip.filterScene)) && (!snip.filterStatus || o.status === snip.filterStatus) && (!snip.filterType || o.type === snip.filterType))
          .sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')));
        if (!rows.length) return empty('Tidak ada temuan yang cocok di cakupan ini.');
        return table([{ label: 'Scene', w: '17%' }, { label: 'Temuan', w: '26%' }, { label: 'Jenis', w: '15%' }, { label: 'Status', w: '14%' }, { label: 'Tenggat', w: '15%' }, { label: 'PIC', w: '13%' }], rows.map((o, i) => {
          const due = atlasFmt.relativeDue(o.due_date), cell = td + zebra(i);
          return `<tr><td style="${cell};white-space:nowrap">${esc(o.scene_code || '')}</td><td style="${cell}">${esc(o.title)}</td><td style="${cell}">${esc(ATLAS_OBS_TYPE_LABEL[o.type] || o.type || '-')}</td>
            <td style="${cell}">${badge(o.status)}</td><td style="${cell};white-space:nowrap">${o.due_date ? esc(atlasFmt.date(o.due_date)) + (overdue(o) ? `<br><span style="color:#b83a3a">${esc(due.text)}</span>` : '') : '-'}</td><td style="${cell}">${esc(o.pic || '-')}</td></tr>`;
        })) + `<p style="color:${MUTED};margin:8px 0 0">${rows.length} temuan</p>`;
      }
      case 'tag_summary': {
        const rows = scenes.filter((s) => !snip.filterScene || String(s.id) === String(snip.filterScene));
        if (!rows.length) return empty('Tidak ada scene di cakupan ini.');
        return table([{ label: 'Scene', w: '17%' }, { label: 'Judul', w: '41%' }, { label: 'Tag', w: '20%', num: true }, { label: 'Temuan belum selesai', w: '22%', num: true }], rows.map((s, i) => {
          const cell = td + zebra(i);
          return `<tr><td style="${cell};white-space:nowrap">${esc(s.scene_id)}</td><td style="${cell}">${esc(s.title || '-')}</td><td style="${cell};text-align:right">${data.tags.filter((t) => String(t.scene_id) === String(s.id)).length}</td>
            <td style="${cell};text-align:right">${obs.filter((o) => String(o.scene_id) === String(s.id) && o.status !== 'Closed').length}</td></tr>`;
        }));
      }
      case 'text_note':
        return `<p style="margin:0">${esc(snip.textBody || '').replace(/\n/g, '<br>')}</p>`;
      default:
        return empty('Jenis bagian tidak dikenal.');
    }
  }

  const snips = tpl ? atlasReportOrderSnippets((tpl.snippetIds || []).map((id) => data.snippets.find((s) => s.id === id)).filter(Boolean)) : [];
  const head = `<h1 style="font-size:20px;line-height:26px;font-weight:600;margin:0">${esc(title)}</h1>
    <p style="color:${MUTED};margin:4px 0 0">Cakupan: ${esc(grp ? grp.name : 'Semua scene')} (${scenes.length} scene) · Dibuat oleh ${esc(by)} · ${esc(atlasFmt.dateTime(now))}</p>
    ${tpl && tpl.description ? `<p style="margin:10px 0 0">${esc(tpl.description)}</p>` : ''}`;
  const parts = snips.length
    ? snips.map((s) => `<section style="page-break-inside:avoid"><h2 style="font-size:16px;line-height:22px;font-weight:600;margin:24px 0 8px">${esc(s.title)}</h2>${widget(s)}</section>`).join('')
    : `<p style="color:${MUTED};margin:24px 0 0">Template ini belum punya bagian.</p>`;
  return `<div style="font-family:'IBM Plex Sans',Arial,sans-serif;color:#131416;font-size:13px;line-height:19px">${head}${parts}</div>`;
}

// Dokumen lengkap untuk iframe pratinjau dan dialog cetak.
function atlasBuildReportHtml(data, opts) {
  const font = (f) => new URL('assets/fonts/' + f, location.href).href;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${escapeHtml(opts.title)}</title><style>
    @font-face{font-family:"IBM Plex Sans";src:url("${font('IBMPlexSans-var.woff2')}") format("woff2");font-weight:400 600}
    @page{size:A4;margin:0}
    html,body{margin:0;background:#fff}
    .doc{width:794px;margin:0 auto;font-family:'IBM Plex Sans',Arial,sans-serif;color:#131416;font-size:12px;line-height:17px}
    .doc > div:not(.report-page){width:666px;margin:0 auto}
    .report-page{position:relative;width:794px;height:1122.94px;box-sizing:border-box;padding:68px 64px 50px;break-after:page}
    .report-page:last-child{break-after:auto}
    .report-content{display:flow-root}
    .report-head{position:absolute;left:64px;right:64px;top:25px;height:26px;border-bottom:1px solid #d9dbde;display:flex;gap:20px;justify-content:space-between;font-size:11px}
    .report-head strong{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .report-head span{white-space:nowrap}
    .report-foot{position:absolute;left:64px;right:64px;bottom:25px;text-align:center;font-size:10px;color:#5d5f60}
    table{table-layout:fixed;overflow-wrap:anywhere}
    @media print{.doc{zoom:1!important}}
  </style></head><body><div class="doc">${atlasBuildReportBody(data, opts)}</div></body></html>`;
}

// Badan email: isi dokumen yang sama dengan bingkai pengirim di atas dan catatan lampiran.
function atlasBuildReportEmail(data, opts, pdfName, shareUrl) {
  const attachNote = pdfName
    ? `<div style="padding:10px 20px;background:#f6f7f8;font-size:12px;color:#131416">PDF laporan terlampir: ${escapeHtml(pdfName)}${shareUrl ? `<br><a href="${escapeHtml(shareUrl)}" style="color:#0b5cad">Unduh PDF laporan</a> · tautan berlaku 30 hari` : ''}</div>`
    : '';
  return `<div style="background:#f2f3f4;padding:16px;font-family:'IBM Plex Sans',Arial,sans-serif">
    <div style="max-width:760px;margin:0 auto;background:#fff;border:1px solid #e3e5e7;border-radius:6px;overflow:hidden">
      <div style="padding:12px 20px;border-bottom:1px solid #e3e5e7;font-size:12px;color:#5d5f60">ATLAS 3SIXTY · Laporan</div>
      ${attachNote}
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

function atlasPaginateReport(doc, opts) {
  const root = doc.querySelector('.doc'), source = root.firstElementChild;
  const blocks = [...source.children].flatMap((el) => el.tagName === 'SECTION' ? [...el.children] : [el]);
  const pages = [];
  let content;
  const newPage = () => {
    const page = doc.createElement('div');
    page.className = 'report-page';
    page.innerHTML = `<header class="report-head"><strong>${escapeHtml(opts.title)}</strong><span>ATLAS 3SIXTY</span></header><div class="report-content"></div><footer class="report-foot"></footer>`;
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
    if (overflow()) throw new Error('Satu baris atau bagian laporan terlalu panjang untuk satu halaman A4. Ringkas isinya sebelum mencetak.');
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
  pages.forEach((page, i) => { page.querySelector('.report-foot').textContent = `Halaman ${i + 1} dari ${pages.length} · Dibuat ${atlasFmt.dateTime(opts.now)}`; });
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
        if (!res.ok) throw new Error('Font PDF ' + file + ' tidak dapat dimuat.');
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

async function atlasReportPdf(data, opts) {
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
    const pages = atlasPaginateReport(frame.contentDocument, opts);
    const pdf = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const family = (await atlasRpPdfFonts(pdf)) ? ATLAS_RP_PDF_FAMILY : 'helvetica';
    pages.forEach((page, i) => {
      if (i) pdf.addPage();
      const origin = page.getBoundingClientRect();
      atlasRpPdfBoxes(pdf, page, origin, ATLAS_RP_MM_PER_PX);
      atlasRpPdfText(pdf, page, origin, ATLAS_RP_MM_PER_PX, family);
    });
    return { blob: pdf.output('blob'), ...atlasReportFileNames(data, opts) };
  } finally {
    frame.remove();
  }
}

Object.assign(window, { atlasBuildReportBody, atlasBuildReportHtml, atlasBuildReportEmail, atlasReportPdf, atlasReportFileNames });

(() => {
  const API = 'reportController.php';
  const st = { tab: 'susun', tpl: null, grp: null, title: null, to: null, attach: true, edit: null, out: null };
  let data = null, previewTimer = 0;
  const esc = escapeHtml;
  const LOG_LABEL = { email: 'Dikirim', email_failed: 'Gagal dikirim', save: 'Disimpan', print: 'Dicetak atau diunduh' };
  const splitEmails = (s) => String(s || '').split(/[,;\n]/).map((e) => e.trim()).filter(Boolean);
  const post = (json) => atlasApi(API, { method: 'POST', json });

  async function load() {
    const get = (what) => atlasApi(`${API}?what=${what}`);
    const [tp, sn, gr, dc, lg, ob, sc, tg] = await Promise.all([get('templates'), get('snippets'), get('groups'), get('docs'), get('log'),
      atlasApi('observationController.php'), atlasApi('getScenes.php'), atlasApi('tagController.php?all=1')]);
    const ok = atlasRequire;
    return { templates: ok(tp), snippets: ok(sn), groups: ok(gr), docs: ok(dc), log: ok(lg), observations: ok(ob), scenes: ok(sc).slice().sort((a, b) => a.id - b.id), tags: ok(tg) };
  }

  const sceneCount = (g) => (atlasReportAllScenes(g) ? 'semua scene' : `${(g.sceneIds || []).length} scene terpilih`);
  const tplOf = () => data.templates.find((t) => t.id === st.tpl) || null;
  const grpOf = () => data.groups.find((g) => g.id === st.grp) || null;
  const defaultTitle = () => { const t = tplOf(); return t ? `${t.name} ${atlasFmt.date(atlasLocalIso(AtlasClock.now()))}` : 'Laporan'; };
  const titleNow = () => (st.title ?? defaultTitle()).trim() || defaultTitle();
  const toNow = () => st.to ?? (grpOf()?.emails || []).join(', ');
  const opts = () => ({ templateId: st.tpl, groupId: st.grp, title: titleNow(), by: AtlasSession.current()?.username || '-', now: atlasLocalIso(AtlasClock.now()) });

  async function render(sheet) {
    const loaded = await load();
    if (!sheet.isConnected) return;
    data = loaded;
    const write = AtlasShell.canWrite(), admin = AtlasShell.isAdmin();
    if (!data.templates.some((t) => t.id === st.tpl)) { st.tpl = data.templates[0]?.id ?? null; st.title = null; }
    if (st.grp !== '' && !data.groups.some((g) => g.id === st.grp)) { st.grp = data.groups[0]?.id ?? ''; st.to = null; }
    if (!admin && st.tab === 'kelola') { st.tab = 'susun'; st.edit = null; }
    const lastMail = data.log.find((l) => l.action === 'email');
    const sub = lastMail
      ? `Laporan terakhir dikirim ${esc(atlasFmt.dateTime(atlasLocalIso(lastMail.timestamp)))} ${admin && lastMail.recipients ? `ke ${esc(lastMail.recipients)}` : `oleh ${esc(lastMail.user)}`}.`
      : 'Belum ada laporan yang dikirim.';
    const tabs = [['susun', 'Susun laporan', null]];
    if (admin) tabs.push(['kelola', 'Kelola', null]);
    tabs.push(['pustaka', 'Pustaka dokumen', data.docs.length], ['riwayat', 'Riwayat', data.log.length]);
    sheet.innerHTML = `<div class="view">
      <section class="page-head rp-head"><div class="title-row"><div><h1>Laporan</h1><p class="sub">${sub}</p></div></div></section>
      <div class="tabs" role="tablist">${tabs.map(([id, l, n]) => `<button type="button" role="tab" data-rtab="${id}" aria-selected="${st.tab === id}">${l}${n != null ? `<span class="n">${n}</span>` : ''}</button>`).join('')}</div>
      <div id="rpBody">${st.tab === 'susun' ? composeHtml(write, admin) : st.tab === 'kelola' ? kelolaHtml() : st.tab === 'pustaka' ? docsHtml(write, admin) : logHtml(admin)}</div>
    </div>`;
    sheet.querySelectorAll('[data-rtab]').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.rtab; st.edit = null; AtlasShell.refresh(); }));
    sheet.querySelectorAll('[data-rtab-go]').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.rtabGo; st.edit = null; AtlasShell.refresh(); }));
    if (st.tab === 'susun') wireCompose(sheet, write);
    else if (st.tab === 'kelola') wireEditors(sheet);
    else if (st.tab === 'pustaka') wireDocs(sheet);
    else wireLog(sheet);
  }

  // ---------- Susun laporan ----------
  function composeHtml(write, admin) {
    const tpl = tplOf();
    const snips = tpl ? atlasReportOrderSnippets((tpl.snippetIds || []).map((id) => data.snippets.find((s) => s.id === id)).filter(Boolean)) : [];
    const left = `
      <div class="rp-sec-head"><h2 class="section-title">Template</h2>${admin ? `<button type="button" class="btn sm text" data-rtab-go="kelola">Kelola</button>` : ''}</div>
      ${data.templates.length ? `<div class="tpl-list" id="rpTplList">${data.templates.map((t) => `<button type="button" data-tpl="${esc(t.id)}" aria-pressed="${t.id === st.tpl}">${esc(t.name)}<span>${(t.snippetIds || []).length} bagian</span></button>`).join('')}</div>`
        : `<p class="muted small">Belum ada template.</p>`}
      ${tpl ? `<h2 class="section-title rp-gap">Isi template</h2>
        ${snips.length ? `<ol class="rp-parts">${snips.map((s) => `<li>${esc(s.title)}<span class="small muted">${esc(ATLAS_RP_WIDGET_LABEL[s.widgetType] || s.widgetType)}</span></li>`).join('')}</ol>` : '<p class="muted small">Template ini belum punya bagian.</p>'}` : ''}`;
    const grpOptions = data.groups.length
      ? data.groups.map((g) => `<option value="${esc(g.id)}" ${g.id === st.grp ? 'selected' : ''}>${esc(g.name)} (${sceneCount(g)})</option>`).join('')
      : '<option value="">Semua scene</option>';
    return `<div class="report-layout">
      <div class="rp-left">${left}</div>
      <div class="paper-wrap">${tpl ? '<iframe id="rpPreview" class="rp-frame" title="Pratinjau laporan" scrolling="no" sandbox="allow-same-origin allow-modals"></iframe>' : `<div class="empty"><span class="grow">Belum ada template laporan.${admin ? ' Buat template untuk mulai menyusun laporan.' : ''}</span></div>`}</div>
      <div class="rp-side">
        <h2 class="section-title">Kirim dan simpan</h2>
        <div class="field"><label for="rpTitle">Judul dokumen</label><input class="input" id="rpTitle" value="${esc(titleNow())}"></div>
        <div class="field"><div class="rp-sec-head"><label for="rpGroup">Grup cakupan</label>${admin ? `<button type="button" class="btn sm text" data-rtab-go="kelola">Kelola</button>` : ''}</div><select class="input" id="rpGroup">${grpOptions}</select></div>
        ${write ? `<div class="field"><label for="rpTo">Penerima</label><textarea class="input" id="rpTo" rows="3">${esc(toNow())}</textarea><span class="hint">Pisahkan alamat dengan koma.</span><span class="err" id="rpToErr" role="alert" hidden></span></div>
          <label class="switch-row"><span class="toggle"><input type="checkbox" id="rpAttach" ${st.attach ? 'checked' : ''}><span></span></span><span class="t"><b>Lampirkan PDF</b><p class="small">PDF laporan ikut terlampir dan tersimpan di Pustaka dokumen.</p></span></label>
          <button type="button" class="btn primary block" id="rpSend" ${tpl ? '' : 'disabled'}>Kirim email</button>` : ''}
        <div class="rp-btns">${admin ? `<button type="button" class="btn" id="rpSave" ${tpl ? '' : 'disabled'}>Simpan ke pustaka</button>` : ''}<button type="button" class="btn" id="rpPdf" ${tpl ? '' : 'disabled'}>Unduh PDF</button><button type="button" class="btn" id="rpPrint" ${tpl ? '' : 'disabled'}>Cetak</button></div>
        <p class="small muted" id="rpStatus" role="status" aria-live="polite"></p>
      </div>
    </div>`;
  }

  // Tinggi iframe mengikuti isi dokumen (juga setelah font selesai dimuat), supaya pratinjau tidak bergulir sendiri.
  // Zoom dihitung ulang saat lebar iframe berubah (mis. scrollbar halaman utama muncul), agar tepi kiri-kanan tetap sama.
  let previewObserver = null, previewFrameObserver = null, previewResolve = null, previewVersion = 0;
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
  function showPreview() {
    clearTimeout(previewTimer);
    previewResolve?.(false);
    previewObserver?.disconnect();
    previewFrameObserver?.disconnect();
    const version = ++previewVersion, frame = document.getElementById('rpPreview'), o = opts();
    if (!frame) return Promise.resolve(false);
    frame.dataset.ready = '0';
    return new Promise((resolve) => {
      previewResolve = resolve;
      frame.onload = async () => {
        const doc = frame.contentDocument;
        await doc.fonts.ready;
        if (version !== previewVersion || !frame.isConnected) { resolve(false); return; }
        try {
          atlasPaginateReport(doc, o);
          if (fitFrame(frame, 480)) frame.dataset.ready = '1';
          resolve(frame.dataset.ready === '1');
        } catch (error) {
          doc.querySelector('.doc').textContent = error.message;
          atlasToast.error(error.message);
          resolve(false);
        }
      };
      frame.srcdoc = atlasBuildReportHtml(data, o);
    });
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

  function wireCompose(sheet, write) {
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
      const o = opts(), reportData = data;
      let attachment = null, pdfName = '', shareUrl = '';
      try {
        if (st.attach) {
          setBusy(sheet, 'Membuat PDF...');
          const pdf = await atlasReportPdf(reportData, o);
          setBusy(sheet, 'Menyiapkan lampiran PDF...');
          const up = await atlasApi(API, { method: 'POST', form: { action: 'save_report_pdf', folder: pdf.folder, display_name: pdf.filename }, files: { file: pdfFile(pdf) } });
          if (up.status !== 'success') { atlasToast.respond(up); return; }
          attachment = { name: up.data.name, folder: up.data.folder, display_name: up.data.display_name };
          pdfName = up.data.display_name;
          shareUrl = up.data.download_url || '';
        }
        setBusy(sheet, 'Mengirim email...');
        const r = await post({ action: 'send_email', to, subject: o.title, html: atlasBuildReportEmail(reportData, o, pdfName, shareUrl), attachment });
        if (atlasToast.respond(r) && sheet.isConnected) AtlasShell.refresh();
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

    sheet.querySelector('#rpPrint')?.addEventListener('click', async () => {
      setBusy(sheet, 'Menyiapkan cetak...');
      try {
        if (!(await showPreview()) || !sheet.isConnected) return;
        const frame = sheet.querySelector('#rpPreview');
        frame.contentWindow.focus();
        frame.contentWindow.print();
        await logAction('print', '');
      } finally { setBusy(sheet, ''); }
    });
  }

  // ---------- Kelola pustaka laporan (admin) ----------
  function rowHtml(title, meta, editAttr, delAttr, id) {
    return `<li><span class="rp-row-main"><span>${title}</span><span class="small muted">${meta}</span></span>
      <span class="rp-acts"><button type="button" class="btn sm text" ${editAttr}="${esc(id)}">Ubah</button><button type="button" class="btn sm text danger" ${delAttr}="${esc(id)}">Hapus</button></span></li>`;
  }

  function searchHtml(id, label, placeholder) {
    return `<div class="filter">${atlasIcon('cari')}<label class="sr" for="${id}">${label}</label><input id="${id}" placeholder="${placeholder}" autocomplete="off"></div>`;
  }

  function tplListHtml() {
    return `${data.templates.length
      ? `${searchHtml('rpTplQ', 'Cari template laporan', 'Cari template')}
        <ul class="rp-rows rp-scroll" id="rpTplRows">${data.templates.map((t) => rowHtml(esc(t.name), `${(t.snippetIds || []).length} bagian`, 'data-tpl-edit', 'data-tpl-del', t.id)).join('')}</ul>
        <p class="muted small" id="rpTplNores" hidden>Tidak ada template yang cocok.</p>`
      : '<p class="muted small">Belum ada template.</p>'}
      <button type="button" class="btn sm" id="rpTplNew">Template baru</button>`;
  }

  function snipListHtml() {
    return `${data.snippets.length
      ? `${searchHtml('rpSnipQ', 'Cari bagian laporan', 'Cari bagian')}
        <ul class="rp-rows rp-scroll" id="rpSnipRows">${data.snippets.map((sn) => rowHtml(esc(sn.title), `${esc(ATLAS_RP_WIDGET_LABEL[sn.widgetType] || sn.widgetType)} · dipakai ${data.templates.filter((t) => (t.snippetIds || []).includes(sn.id)).length} template`, 'data-snip-edit', 'data-snip-del', sn.id)).join('')}</ul>
        <p class="muted small" id="rpSnipNores" hidden>Tidak ada bagian yang cocok.</p>`
      : '<p class="muted small">Belum ada bagian laporan.</p>'}
      <button type="button" class="btn sm" id="rpSnipNew">Bagian baru</button>`;
  }

  function grpListHtml() {
    return `${data.groups.length
      ? `${searchHtml('rpGrpQ', 'Cari grup cakupan', 'Cari grup')}
        <ul class="rp-rows rp-scroll" id="rpGrpRows">${data.groups.map((g) => rowHtml(esc(g.name), `${sceneCount(g)} · ${(g.emails || []).length} penerima`, 'data-grp-edit', 'data-grp-del', g.id)).join('')}</ul>
        <p class="muted small" id="rpGrpNores" hidden>Tidak ada grup yang cocok.</p>`
      : '<p class="muted small">Belum ada grup cakupan.</p>'}
      <button type="button" class="btn sm" id="rpGrpNew">Grup baru</button>`;
  }

  function wireSearch(sheet, qSel, rowsSel, noresSel) {
    const q = sheet.querySelector(qSel), nores = sheet.querySelector(noresSel);
    if (!q || !nores) return;
    const rows = [...sheet.querySelectorAll(`${rowsSel} > li`)];
    q.addEventListener('input', () => {
      const needle = q.value.trim().toLowerCase();
      let shown = 0;
      rows.forEach((li) => {
        const ok = !needle || (li.querySelector('.rp-row-main')?.textContent || '').toLowerCase().includes(needle);
        li.hidden = !ok;
        if (ok) shown++;
      });
      nores.hidden = shown > 0 || !needle;
    });
  }

  function kelolaHtml() {
    const editing = (kind) => st.edit?.kind === kind;
    const card = (title, body) => `<section class="rp-card"><h2 class="section-title">${title}</h2>${body}</section>`;
    return `<div class="rp-kelola">
      ${card(editing('tpl') ? (st.edit.item ? 'Ubah template' : 'Template baru') : 'Template laporan', editing('tpl') ? tplFormHtml() : tplListHtml())}
      ${card(editing('snip') ? (st.edit.item ? 'Ubah bagian' : 'Bagian baru') : 'Bagian laporan', editing('snip') ? snipFormHtml() : snipListHtml())}
      ${card(editing('grp') ? (st.edit.item ? 'Ubah grup' : 'Grup baru') : 'Grup cakupan', editing('grp') ? grpFormHtml() : grpListHtml())}
    </div>`;
  }

  // ---------- Template dan grup (admin) ----------
  function tplFormHtml() {
    const t = st.edit.item;
    const ordered = [...(t?.snippetIds || []).map((id) => data.snippets.find((s) => s.id === id)).filter(Boolean),
      ...data.snippets.filter((s) => !(t?.snippetIds || []).includes(s.id))];
    return `<form id="tplForm" class="rp-form" novalidate>
      <div class="field"><label for="tf-name">Nama template</label><input class="input" id="tf-name" value="${esc(t?.name || '')}"><span class="err" id="tfErr" role="alert" hidden></span></div>
      <div class="field"><label for="tf-desc">Keterangan</label><input class="input" id="tf-desc" value="${esc(t?.description || '')}"><span class="hint">Tampil di bawah judul laporan.</span></div>
      <fieldset class="rp-checks"><legend class="label">Bagian laporan</legend>
        ${ordered.map((s) => `<label class="check"><input type="checkbox" name="snip" id="tf-s-${esc(s.id)}" value="${esc(s.id)}" ${(t?.snippetIds || []).includes(s.id) ? 'checked' : ''}><span>${esc(s.title)}<span class="small muted">${esc(ATLAS_RP_WIDGET_LABEL[s.widgetType] || s.widgetType)}</span></span></label>`).join('')}
      </fieldset>
      <div class="sel-actions"><button type="submit" class="btn primary sm">Simpan template</button><button type="button" class="btn sm" id="tfCancel">Batal</button></div>
    </form>`;
  }

  function grpFormHtml() {
    const g = st.edit.item;
    const missing = (g?.sceneIds || []).filter((id) => !data.scenes.some((s) => String(s.id) === String(id)));
    return `<form id="grpForm" class="rp-form" novalidate>
      <div class="field"><label for="gf-name">Nama grup</label><input class="input" id="gf-name" value="${esc(g?.name || '')}"></div>
      <label class="check"><input type="checkbox" id="gf-all" ${g && atlasReportAllScenes(g) ? 'checked' : ''}><span>Semua scene, termasuk scene yang ditambahkan nanti</span></label>
      <fieldset class="rp-checks" id="gf-scenes" aria-describedby="gf-scene-h"><legend class="label">Scene dalam grup</legend><span class="hint" id="gf-scene-h">Pilih minimal satu scene untuk membatasi cakupan.</span>
        ${data.scenes.map((s) => `<label class="check"><input type="checkbox" name="scene" id="gf-s-${s.id}" value="${s.id}" ${(g?.sceneIds || []).map(String).includes(String(s.id)) ? 'checked' : ''}><span><span class="plate">${esc(s.scene_id)}</span> ${esc(s.title || '')}</span></label>`).join('')}
        ${missing.map((id) => `<label class="check"><input type="checkbox" name="scene" value="${esc(id)}" checked><span>Scene ${esc(id)} (sudah dihapus)</span></label>`).join('')}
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
      <div class="field"><label for="sn-title">Judul bagian</label><input class="input" id="sn-title" value="${esc(sn?.title || '')}" autocomplete="off"><span class="err" id="snErr" role="alert" hidden></span></div>
      <div class="field"><label for="sn-type">Jenis</label><select class="input" id="sn-type">${Object.entries(ATLAS_RP_WIDGET_LABEL).map(([v, l]) => opt(v, type, l)).join('')}</select></div>
      <div class="field" data-for="obs_stats obs_list tag_summary"><label for="sn-scene">Scene</label><select class="input" id="sn-scene">${opt('', sn?.filterScene, 'Semua scene')}${data.scenes.map((x) => opt(x.id, sn?.filterScene, `${x.scene_id} ${x.title || ''}`)).join('')}</select></div>
      <div class="field" data-for="obs_list"><label for="sn-status">Status temuan</label><select class="input" id="sn-status">${opt('', sn?.filterStatus, 'Semua status')}${['Open', 'In Progress', 'Closed'].map((v) => opt(v, sn?.filterStatus, (window.atlasStatusLabel || {})[v] || v)).join('')}</select></div>
      <div class="field" data-for="obs_list"><label for="sn-typefilter">Jenis temuan</label><select class="input" id="sn-typefilter">${opt('', sn?.filterType, 'Semua jenis')}${Object.entries(ATLAS_OBS_TYPE_LABEL).map(([v, l]) => opt(v, sn?.filterType, l)).join('')}</select></div>
      <div class="field" data-for="text_note"><label for="sn-text">Isi catatan</label><textarea class="input" id="sn-text" rows="4">${esc(sn?.textBody || '')}</textarea></div>
      <div class="sel-actions"><button type="submit" class="btn primary sm">Simpan bagian</button><button type="button" class="btn sm" id="snCancel">Batal</button></div>
    </form>`;
  }

  async function saveEditor(form, action, payload, saved, confirmAll = false) {
    if (!form.isConnected || form.dataset.saving === '1') return;
    const edit = st.edit, buttons = [...form.querySelectorAll('button')];
    form.dataset.saving = '1';
    buttons.forEach((b) => { b.disabled = true; });
    try {
      if (confirmAll && !(await atlasConfirm({ title: 'Cakup semua scene?', message: 'Laporan grup ini akan mencakup semua scene saat ini dan yang ditambahkan nanti.', confirmText: 'Semua scene' }))) return;
      if (!form.isConnected || st.edit !== edit) return;
      const response = await post({ action, payload });
      if (form.isConnected && st.edit === edit && atlasToast.respond(response)) {
        st.edit = null;
        saved();
        AtlasShell.refresh();
      }
    } finally {
      form.dataset.saving = '0';
      buttons.forEach((b) => { b.disabled = false; });
    }
  }

  function wireEditors(sheet) {
    const open = (kind, item) => {
      st.edit = { kind, item: item || null, id: item?.id || kind + '_' + Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16)).join('') };
      AtlasShell.refresh();
    };
    sheet.querySelector('#rpTplNew')?.addEventListener('click', () => open('tpl'));
    sheet.querySelector('#rpGrpNew')?.addEventListener('click', () => open('grp'));
    sheet.querySelector('#rpSnipNew')?.addEventListener('click', () => open('snip'));
    wireSearch(sheet, '#rpTplQ', '#rpTplRows', '#rpTplNores');
    wireSearch(sheet, '#rpSnipQ', '#rpSnipRows', '#rpSnipNores');
    wireSearch(sheet, '#rpGrpQ', '#rpGrpRows', '#rpGrpNores');
    sheet.querySelectorAll('[data-tpl-edit]').forEach((b) => b.addEventListener('click', () => open('tpl', data.templates.find((x) => x.id === b.dataset.tplEdit))));
    sheet.querySelectorAll('[data-snip-edit]').forEach((b) => b.addEventListener('click', () => open('snip', data.snippets.find((x) => x.id === b.dataset.snipEdit))));
    sheet.querySelectorAll('[data-snip-del]').forEach((b) => b.addEventListener('click', async () => {
      const sn = data.snippets.find((x) => x.id === b.dataset.snipDel);
      const users = data.templates.filter((t) => (t.snippetIds || []).includes(sn.id));
      const msg = users.length ? `Bagian "${sn.title}" dihapus. Bagian ini dipakai ${users.length} template dan akan dikeluarkan dari template tersebut.` : `Bagian "${sn.title}" dihapus.`;
      if (!(await atlasConfirm({ title: 'Hapus bagian?', message: msg, confirmText: 'Hapus bagian', danger: true }))) return;
      if (atlasToast.respond(await post({ action: 'delete_snippet', payload: { id: sn.id } }))) AtlasShell.refresh();
    }));
    sheet.querySelectorAll('[data-grp-edit]').forEach((b) => b.addEventListener('click', () => open('grp', data.groups.find((g) => g.id === b.dataset.grpEdit))));

    sheet.querySelectorAll('[data-tpl-del]').forEach((b) => b.addEventListener('click', async () => {
      const t = data.templates.find((x) => x.id === b.dataset.tplDel);
      if (!(await atlasConfirm({ title: 'Hapus template?', message: `Template "${t.name}" dihapus. Dokumen yang sudah tersimpan di pustaka tidak ikut terhapus.`, confirmText: 'Hapus template', danger: true }))) return;
      if (atlasToast.respond(await post({ action: 'delete_template', payload: { id: t.id } }))) { if (st.tpl === t.id) { st.tpl = null; st.title = null; } AtlasShell.refresh(); }
    }));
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
        const payload = { id: st.edit.id, name: name.value.trim(), description: tf.querySelector('#tf-desc').value.trim(), color: old?.color || '#131416',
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
      sf.querySelector('#snCancel').addEventListener('click', () => { st.edit = null; AtlasShell.refresh(); });
      sf.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!title.value.trim()) { err.textContent = 'Judul bagian wajib diisi.'; err.hidden = false; title.focus(); return; }
        const old = st.edit.item;
        if (old && !atlasIsDirty(sf, base)) { atlasToast.info('Tidak ada perubahan untuk disimpan'); return; }
        const v = (id) => sf.querySelector(id).value, w = type.value;
        const payload = { id: st.edit.id, title: title.value.trim(), widgetType: w,
          filterScene: w === 'text_note' ? '' : v('#sn-scene'), filterStatus: w === 'obs_list' ? v('#sn-status') : '', filterType: w === 'obs_list' ? v('#sn-typefilter') : '',
          textBody: w === 'text_note' ? v('#sn-text').trim() : '', color: old?.color || '#131416' };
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
        if (!name.value.trim()) return 'Nama grup wajib diisi.';
        if (!all.checked && !gf.querySelector('input[name="scene"]:checked')) return 'Pilih minimal satu scene atau nyatakan semua scene.';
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
        const confirmAll = all.checked && (!old || !atlasReportAllScenes(old));
        const payload = { id: st.edit.id, name: name.value.trim(), description: old?.description || '', color: old?.color || '#131416',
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
        <div class="upload-copy"><b>Unggah dokumen</b><p class="small muted">PDF, CSV, XLSX, TXT, atau DOCX, maksimal 20 MB. Tarik berkas ke kotak ini atau pilih berkas.</p></div>
        <div class="upload-actions">
          <div class="field"><label for="docFolder">Folder</label><input class="input" id="docFolder" list="docFolders" placeholder="Tanpa folder" value="${esc(st.docFolder || '')}" autocomplete="off"><datalist id="docFolders">${folders.map((f) => `<option value="${esc(f)}"></option>`).join('')}</datalist></div>
          <label class="btn sm primary" for="docFile">Pilih berkas</label><input type="file" id="docFile" class="sr" multiple accept=".pdf,.csv,.xlsx,.txt,.docx">
        </div>
      </div>` : '';
    const search = data.docs.length ? `<div class="toolbar"><div class="filter">${atlasIcon('cari')}<label class="sr" for="docQ">Cari dokumen</label><input id="docQ" placeholder="Cari nama atau folder" autocomplete="off"></div></div>` : '';
    return upload + `<section class="page-table rp-docs">${search}${docsTable(write, admin)}</section>`;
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

  // ---------- Riwayat ----------
  const RP_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  function logHtml(admin) {
    if (!data.log.length) return '<div class="empty"><span class="grow">Belum ada laporan yang dikirim, disimpan, atau dicetak.</span></div>';
    const rows = data.log.map((l) => {
      const iso = atlasLocalIso(l.timestamp);
      return { ts: new Date(iso.replace(' ', 'T')).getTime() || 0, d: iso.slice(8, 10), mo: iso.slice(5, 7), y: iso.slice(0, 4), l };
    }).sort((a, b) => b.ts - a.ts);
    const years = [...new Set(rows.map((r) => r.y))].filter(Boolean).sort().reverse();
    const opt = (v, label) => `<option value="${v}">${label}</option>`;
    const days = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
    return `<section class="page-table rp-log">
      <div class="toolbar log-filters">
        <div class="filter">${atlasIcon('cari')}<label class="sr" for="logQ">Cari riwayat</label><input id="logQ" placeholder="Cari laporan, berkas, atau pengguna" autocomplete="off"></div>
        <label class="sr" for="logDay">Tanggal</label><select class="select" id="logDay">${opt('', 'Semua tanggal')}${days.map((d) => opt(d, String(Number(d)))).join('')}</select>
        <label class="sr" for="logMonth">Bulan</label><select class="select" id="logMonth">${opt('', 'Semua bulan')}${RP_BULAN.map((m, i) => opt(String(i + 1).padStart(2, '0'), m)).join('')}</select>
        <label class="sr" for="logYear">Tahun</label><select class="select" id="logYear">${opt('', 'Semua tahun')}${years.map((y) => opt(y, y)).join('')}</select>
        <span class="grow"></span>
        <label class="sr" for="logSort">Urutan waktu</label><select class="select" id="logSort"><option value="desc">Terbaru dulu</option><option value="asc">Terlama dulu</option></select>
        <span class="count" id="logCount">${rows.length} riwayat</span>
      </div>
      <table class="data rp-wide" id="logTable"><thead><tr><th>Aksi</th><th>Laporan</th>${admin ? '<th>Tujuan</th>' : ''}<th>Berkas</th><th>Oleh</th><th class="num">Waktu</th></tr></thead><tbody id="logBody">
        ${rows.map(({ ts, d, mo, y, l }) => `<tr data-ts="${ts}" data-d="${d}" data-mo="${mo}" data-y="${y}"><td>${esc(LOG_LABEL[l.action] || l.action)}</td><td>${esc(l.report_title)}</td>${admin ? `<td class="muted">${esc(l.recipients || '-')}</td>` : ''}<td class="muted">${esc(l.file_name || '-')}</td><td>${esc(l.user)}</td><td class="num">${esc(atlasFmt.dateTime(atlasLocalIso(l.timestamp)))}</td></tr>`).join('')}
      </tbody></table>
      <p class="empty" id="logEmpty" hidden>Tidak ada riwayat yang cocok.</p>
    </section>`;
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
      count.textContent = shown === rows.length ? `${rows.length} riwayat` : `${shown} dari ${rows.length} riwayat`;
    };
    q.addEventListener('input', apply);
    [day, month, year, sort].forEach((el) => el.addEventListener('change', apply));
    apply();
  }

  // refresh() juga memanggil unmount; formulir template/grup hanya ditutup saat pengguna pindah layar.
  AtlasShell.register('laporan', { render, unmount() { clearTimeout(previewTimer); previewVersion++; previewResolve?.(false); previewResolve = null; if (location.hash !== '#laporan') st.docFolder = ''; if (previewObserver) previewObserver.disconnect(); if (location.hash !== '#laporan') st.edit = null; } });
})();
