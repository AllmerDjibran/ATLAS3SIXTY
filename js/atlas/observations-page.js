// ==========================================
// TEMUAN (setara partials/observationsPage.php + observation-management.js aplikasi): daftar dengan tab
// status, pencarian, detail (lampiran, riwayat), ubah status, ubah lewat Viewer, hapus, unduh CSV.
// ==========================================
const AtlasObservations = (() => {
  let tab = 'aktif', sel = null, q = '';
  // Filter seperti Data Manager aplikasi (dmAreaFilter, dmSceneFilter, dmTypeFilter), digabung dengan tab status.
  let fArea = '', fScene = '', fType = '';
  const filtered = () => !!(q || fArea || fScene || fType);
  const api = {
    // Dipanggil layar lain (Viewer, pencarian) untuk membuka satu temuan.
    focus(id) { tab = 'semua'; sel = Number(id); q = ''; fArea = ''; fScene = ''; fType = ''; },
  };

  function tabsOf(obs) {
    const overdue = (o) => o.status !== 'Closed' && (atlasFmt.relativeDue(o.due_date) || {}).overdue;
    return [
      ['aktif', 'Not closed', obs.filter((o) => o.status !== 'Closed')],
      ['lewat', 'Overdue', obs.filter(overdue)],
      ['selesai', 'Closed', obs.filter((o) => o.status === 'Closed')],
      ['semua', 'All', obs],
    ];
  }

  async function render(sheet) {
    const [r, sc] = await Promise.all([atlasApi('observationController.php'), atlasApi('getScenes.php')]);
    if (!sheet.isConnected) return;
    await paint(sheet, atlasRequire(r), atlasRequire(sc).slice().sort((a, b) => a.id - b.id));
  }

  let qTimer = null;

  async function paint(sheet, obs, scenes, partial = false) {
    if (!sheet.isConnected) return;
    const areaOf = (id) => (scenes.find((s) => s.id === id) || {}).area || '';
    const areas = [...new Set(scenes.map((s) => s.area).filter(Boolean))];
    if (fScene && fArea && areaOf(Number(fScene)) !== fArea) fScene = '';
    const match = (o) => (!fArea || areaOf(o.scene_id) === fArea) && (!fScene || String(o.scene_id) === fScene) && (!fType || o.type === fType)
      && (!q || [o.title, o.observation_id, o.scene_code, o.pic, o.description].some((v) => String(v || '').toLowerCase().includes(q.toLowerCase())));
    const tabs = tabsOf(obs.filter(match));   // angka tab mengikuti filter
    const rows = tabs.find((t) => t[0] === tab)[2];
    if (!rows.some((o) => o.id === sel)) sel = rows[0] ? rows[0].id : null;
    const o = obs.find((x) => x.id === sel);
    const overdueCount = tabs[1][2].length;
    const write = AtlasShell.canWrite();
    const target = partial ? document.createElement('div') : sheet;
    target.innerHTML = `<div class="view page-view">
      <section class="page-head obs-head">
        <div class="title-row">
          <div><h1>Observations</h1><p class="sub">${obs.length ? `${tabs[0][2].length} not closed${overdueCount ? `, ${overdueCount} of them overdue` : ''}.` : 'No observations recorded yet.'}</p></div>
          <div class="actions"><button type="button" class="btn" id="obsCsv" ${obs.length ? '' : 'disabled'}>${atlasIcon('unduh')}Download CSV</button>${write ? '<button type="button" class="btn primary" id="obsNew" data-requires="write">Record observation</button>' : ''}</div>
        </div>
        ${obs.length ? `<div class="tabs" role="tablist">${tabs.map(([id, l, list]) => `<button type="button" role="tab" aria-selected="${tab === id}" data-tab="${id}">${l}<span class="n">${list.length}</span></button>`).join('')}</div>
        <div class="toolbar obs-filters">
          <div class="filter">${atlasIcon('cari')}<label class="sr" for="obsQ">Search observations</label><input id="obsQ" placeholder="Search title, ID, scene, or PIC" value="${escapeHtml(q)}" autocomplete="off"></div>
          <label class="sr" for="obsArea">Area</label><select class="select sm" id="obsArea"><option value="">All areas</option>${areas.map((a) => `<option value="${escapeHtml(a)}" ${a === fArea ? 'selected' : ''}>${escapeHtml(a)}</option>`).join('')}</select>
          <label class="sr" for="obsScene">Scene</label><select class="select sm" id="obsScene"><option value="">All scenes</option>${scenes.filter((s) => !fArea || s.area === fArea).map((s) => `<option value="${s.id}" ${String(s.id) === fScene ? 'selected' : ''}>${escapeHtml(s.scene_id)} ${escapeHtml(s.title || '')}</option>`).join('')}</select>
          <label class="sr" for="obsType">Type</label><select class="select sm" id="obsType" data-icon-tone="obs"><option value="">All types</option>${Object.entries(ATLAS_OBS_TYPE_LABEL).map(([v, l]) => `<option value="${v}" data-icon="${ATLAS_OBS_TYPE_ICON[v]}" ${v === fType ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <span class="grow"></span><span class="count">${atlasPlural(rows.length, 'observation', 'observations')}</span></div>` : ''}
      </section>
      ${obs.length ? `<div class="split pane-split">
        <section class="obs-list">
          ${rows.length ? `<section class="page-table"><table class="data" id="obsTable"><thead><tr><th>Observation</th><th>Scene</th><th>Status</th><th class="num">Due</th></tr></thead><tbody>
            ${rows.map((x) => { const d = atlasFmt.relativeDue(x.due_date); return `<tr class="row-link" tabindex="0" data-sel="${x.id}" aria-current="${x.id === sel}">
              <td><span class="cell-truncate">${escapeHtml(x.title)}</span><span class="line2">${atlasObsTypeHtml(x.type)}${x.pic ? '<span class="meta-part">' + escapeHtml(x.pic) + '</span>' : ''}</span></td>
              <td><span class="plate">${escapeHtml(x.scene_code)}</span></td>
              <td><span class="status ${atlasStatusClass(x.status)}">${escapeHtml(atlasStatusLabel[x.status])}</span></td>
              <td class="num">${x.status === 'Closed' ? `Closed ${escapeHtml(atlasFmt.dateShort(atlasUtcLocal(x.status_changed_at)))}` : d ? `<span class="${d.overdue ? 'neg' : ''}">${escapeHtml(d.text)}</span><span class="line2">${escapeHtml(atlasFmt.dateShort(x.due_date))}</span>` : '<span class="dash">No due date</span>'}</td></tr>`; }).join('')}
          </tbody></table></section>` : `<div class="empty" id="obsEmpty"><span class="grow">${q && !fArea && !fScene && !fType ? `No observations match "${escapeHtml(q)}".` : filtered() ? 'No observations match these filters.' : 'No observations in this tab.'}</span>${filtered() ? '<button type="button" class="btn sm" id="obsClear">Clear filters</button>' : ''}</div>`}
        </section>
        <div id="obsDetailWrap">${o ? '<article class="detail" id="obsDetail" aria-labelledby="h-det"></article>' : ''}</div>
      </div>` : `<div class="empty"><span class="grow">No observations yet. Observations are recorded directly on the panorama from the Viewer.</span>${write ? '<a class="btn sm primary" href="#viewer" id="obsFirst" data-requires="write">Record the first observation</a>' : ''}</div>`}
    </div>`;
    if (partial) {
      for (const selector of ['.obs-list', '#obsDetailWrap', '.tabs']) {
        sheet.querySelector(selector).replaceWith(target.querySelector(selector));
      }
      sheet.querySelector('.title-row .sub').innerHTML = target.querySelector('.title-row .sub').innerHTML;
      sheet.querySelector('.toolbar .count').textContent = atlasPlural(rows.length, 'observation', 'observations');
      sheet.querySelector('#obsScene').innerHTML = target.querySelector('#obsScene').innerHTML;
    }
    wire(sheet, obs, rows, () => paint(sheet, obs, scenes, true));
    if (o) await detail(sheet.querySelector('#obsDetail'), o);
  }

  // Lampiran: daftar sudah membawa jalur media, jadi bagian ini bisa digambar sebelum
  // detail diambil; riwayat status baru tersedia setelah fetch.
  const mediaOf = (list) => (Array.isArray(list) ? list : [])
    .map((m) => (typeof m === 'string' ? m : m && m.path)).filter(Boolean);
  const mediaHtml = (media) => `<details class="disclose" data-det="media"${media.length ? ' open' : ''}><summary><h3 class="section-title">Attachments <span class="count num">${media.length}</span></h3></summary>${media.length ? `<div class="media-row">${media.map((p, i) => `<button type="button" class="media-thumb" data-lightbox="${i}" aria-label="Open attachment ${i + 1}">${ATLAS_IS_VIDEO(p) ? 'Video' : `<img data-media="${escapeHtml(p)}" alt="">`}</button>`).join('')}</div>` : '<p class="muted small">No photos or videos yet.</p>'}</details>`;
  // history null = masih dimuat: satu baris tunggu setinggi satu entri riwayat
  // (setiap temuan punya minimal satu entri), supaya kartu tidak melompat.
  const historyHtml = (history) => `<details class="disclose" data-det="history" open${history ? '' : ' aria-busy="true"'}><summary><h3 class="section-title">Status history${history ? ` <span class="count num">${history.length}</span>` : ''}</h3></summary><ol class="timeline">${history
    ? history.map((x) => `<li><time>${escapeHtml(atlasFmt.dateTime(atlasUtcLocal(x.changed_at)))}</time><span class="tl-main"><span class="status ${atlasStatusClass(x.status)}">${escapeHtml(atlasStatusLabel[x.status])}</span><span class="muted tl-by">by ${escapeHtml(x.changed_by || '-')}</span></span></li>`).join('')
    : '<li class="tl-wait"><span class="tl-main muted">Loading status history…</span></li>'}</ol></details>`;

  function wireMedia(el, media) {
    el.querySelectorAll('[data-media]').forEach(async (m) => { m.src = await atlasFileUrl(m.dataset.media); });
    el.querySelectorAll('[data-lightbox]').forEach((b) => b.addEventListener('click', () => atlasLightbox.open(media, Number(b.dataset.lightbox))));
  }

  // Kartu digambar langsung dari objek daftar (AU-02: tinggi kartu tidak melompat
  // setelah fetch), lalu riwayat dan lampiran terbaru diisi setelah detail diambil.
  async function detail(el, o) {
    let media = mediaOf(o.media);
    const d = atlasFmt.relativeDue(o.due_date);
    const write = AtlasShell.canWrite();
    // Kartu entri Furrow: kepala tinta (status, ID, judul), lalu sel berlabel,
    // lalu tindakan; lampiran dan riwayat di balik pengungkap supaya kartu
    // muat di layar tanpa gulir sendiri.
    el.innerHTML = `<div class="head">
        <div class="sel-kind"><span class="status ${atlasStatusClass(o.status)}">${escapeHtml(atlasStatusLabel[o.status])}</span><code class="id">${escapeHtml(o.observation_id)}</code></div>
        <h2 id="h-det">${escapeHtml(o.title)}</h2>
      </div>
      <div class="body">
        <dl class="kv cells">
          <div class="cell wide"><dt>Scene</dt><dd class="with-btn"><span><span class="plate">${escapeHtml(o.scene_code)}</span> ${escapeHtml(o.scene_title)}</span><a class="btn sm" href="#viewer" id="detViewer">${atlasIcon('viewer', 14)}View in Viewer</a></dd></div>
          <div class="cell"><dt>Type</dt><dd>${atlasObsTypeHtml(o.type, 14)}</dd></div>
          <div class="cell"><dt>PIC</dt><dd>${escapeHtml(o.pic || '-')}</dd></div>
          <div class="cell"><dt>Due</dt><dd class="num">${o.due_date ? escapeHtml(atlasFmt.date(o.due_date)) + (o.status !== 'Closed' && d ? ` <span class="meta-part ${d.overdue ? 'neg' : ''}">${escapeHtml(d.text)}</span>` : '') : '<span class="dash">No due date</span>'}</dd></div>
          <div class="cell"><dt>Found</dt><dd>${o.found_at ? escapeHtml(atlasFmt.dateTime(atlasUtcLocal(o.found_at))) : '<span class="dash">-</span>'}</dd></div>
          <div class="cell"><dt>Recorded</dt><dd>${o.created_by ? `${escapeHtml(o.created_by)}, ` : ''}${escapeHtml(atlasFmt.dateTime(atlasUtcLocal(o.created_at)))}</dd></div>
        </dl>
        ${o.description ? `<p class="det-desc">${escapeHtml(o.description)}</p>` : ''}
        ${write ? `<div class="det-actions">
          <label class="sr" for="detStatus">Change status</label><select class="select" id="detStatus" data-requires="write">${['Open', 'In Progress', 'Closed'].map((x) => `<option value="${x}" ${o.status === x ? 'selected' : ''}>${atlasStatusLabel[x]}</option>`).join('')}</select>
          <button type="button" class="btn primary" id="detSaveStatus" data-requires="write">Save status</button>
          <button type="button" class="btn" id="detEdit" data-requires="write">Edit</button>
          <button type="button" class="btn text danger" id="detDelete" data-requires="write">Delete</button>
        </div>` : ''}
        <div class="det-more">${mediaHtml(media)}${historyHtml(null)}</div>
      </div>`;
    wireMedia(el, media);
    wireDetail(el, o, write);
    await detailMore(el, o, media);
  }

  async function detailMore(el, o, media) {
    const more = el.querySelector('.det-more');
    const h = await atlasApi(`observationController.php?id=${o.id}`);
    if (!el.isConnected || !more.isConnected) return;
    if (h.status !== 'success') {
      more.innerHTML = `<div class="error-box" role="alert"><span class="grow">${escapeHtml(atlasErrText(h, 'Observation details could not be loaded.'))}</span><button class="btn sm" type="button" data-retry>Try again</button></div>`;
      more.querySelector('[data-retry]').onclick = () => {
        more.innerHTML = mediaHtml(media) + historyHtml(null);
        wireMedia(more, media);
        detailMore(el, o, media);
      };
      return;
    }
    const fresh = mediaOf(h.data && h.data.media);
    // Lampiran hanya digambar ulang bila berbeda dari daftar (gambar tidak dimuat dua kali).
    if (fresh.join('\u001f') !== media.join('\u001f')) {
      more.querySelector('[data-det="media"]').outerHTML = mediaHtml(fresh);
      wireMedia(more, fresh);
    }
    more.querySelector('[data-det="history"]').outerHTML = historyHtml(h.history.slice().reverse());
  }

  function wireDetail(el, o, write) {
    el.querySelector('#detViewer').addEventListener('click', () => AtlasViewer.queue({ sceneId: o.scene_id, select: { kind: 'obs', id: o.id } }));
    if (!write) return;
    el.querySelector('#detSaveStatus').addEventListener('click', async () => {
      const v = el.querySelector('#detStatus').value;
      if (v === o.status) { atlasToast.info('No changes to save'); return; }
      const r = await atlasApi('observationController.php', { method: 'POST', form: { action: 'set_status', id: String(o.id), status: v } });
      // Temuan yang berpindah status tetap terpilih: pindah ke tab Semua supaya tidak hilang dari daftar.
      if (!atlasToast.respond(r)) return;
      sel = o.id; tab = 'semua';
      await AtlasShell.dataChanged();
      await AtlasShell.refresh();
      // Halaman digambar ulang; fokus kembali ke tombolnya selama pengguna belum pindah ke tempat lain.
      if (sel === o.id && document.activeElement === document.body) document.getElementById('detSaveStatus')?.focus();
    });
    el.querySelector('#detEdit').addEventListener('click', () => { AtlasViewer.queue({ sceneId: o.scene_id, select: { kind: 'obs', id: o.id }, edit: true }); location.hash = '#viewer'; });
    el.querySelector('#detDelete').addEventListener('click', async () => {
      const ok = await atlasConfirm({ title: 'Delete observation?', message: `${o.observation_id} "${o.title}" will be deleted along with its attachments and status history.`, confirmText: 'Delete observation', danger: true });
      if (!ok) return;
      const r = await atlasApi('observationController.php', { method: 'POST', form: { action: 'delete', id: String(o.id) } });
      if (atlasToast.respond(r)) { sel = null; await AtlasShell.dataChanged(); AtlasShell.refresh(); }
    });
  }

  function wire(sheet, obs, rows, redraw) {
    sheet.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; redraw(); }));
    sheet.querySelectorAll('tr[data-sel]').forEach((tr) => {
      const go = () => { sel = Number(tr.dataset.sel); redraw(); };
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    const qi = sheet.querySelector('#obsQ');
    if (qi) qi.oninput = () => {
      q = qi.value;
      // Daftar bisa berisi ratusan baris; jangan menggambar ulang tiap ketukan.
      clearTimeout(qTimer);
      qTimer = setTimeout(redraw, 200);
    };
    const clear = sheet.querySelector('#obsClear');
    if (clear) clear.onclick = () => {
      q = ''; fArea = ''; fScene = ''; fType = '';
      for (const id of ['#obsQ', '#obsArea', '#obsScene', '#obsType']) sheet.querySelector(id).value = '';
      redraw();
    };
    const onSel = (id, set) => { const el = sheet.querySelector(id); if (el) el.onchange = () => { set(el.value); redraw(); }; };
    onSel('#obsArea', (v) => { fArea = v; });
    onSel('#obsScene', (v) => { fScene = v; });
    onSel('#obsType', (v) => { fType = v; });
    const nw = sheet.querySelector('#obsNew');
    if (nw) nw.onclick = () => { AtlasViewer.queue({ mode: 'obs' }); location.hash = '#viewer'; };
    const first = sheet.querySelector('#obsFirst');
    if (first) first.onclick = () => AtlasViewer.queue({ mode: 'obs' });
    const csv = sheet.querySelector('#obsCsv');
    if (csv) csv.onclick = () => {
      const cols = [
        { key: 'observation_id', label: 'Observation ID' }, { key: 'scene_code', label: 'Scene' }, { key: 'title', label: 'Title' },
        { label: 'Type', value: (x) => ATLAS_OBS_TYPE_LABEL[x.type] || x.type }, { label: 'Status', value: (x) => atlasStatusLabel[x.status] },
        { key: 'pic', label: 'PIC' }, { key: 'due_date', label: 'Due date' }, { key: 'description', label: 'Description' },
        // Waktu disimpan dalam UTC; CSV memakai jam lokal yang sama dengan tampilan.
        { label: 'Found at', value: (x) => atlasUtcLocal(x.found_at) }, { key: 'created_by', label: 'Recorded by' }, { label: 'Recorded at', value: (x) => atlasUtcLocal(x.created_at) }, { key: 'media_count', label: 'Attachments' },
      ];
      const d = AtlasClock.now();
      // Yang diunduh adalah baris yang sedang tampil (tab dan filter).
      atlasDownload(`observations-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.csv`, atlasCsv(rows, cols));
      atlasToast.success(`Observations downloaded successfully (${atlasPlural(rows.length, 'row', 'rows')}).`);
    };
  }

  AtlasShell.register('temuan', { render });
  return api;
})();
window.AtlasObservations = AtlasObservations;
