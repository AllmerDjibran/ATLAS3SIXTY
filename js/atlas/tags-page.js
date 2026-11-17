// ==========================================
// TAG PERALATAN (setara Tag Editor di Data Manager aplikasi): daftar semua tag, filter area, sel yang bisa
// diubah dengan staging (tanda kuning) lalu "Simpan semua" lewat bulk_update, unggah datasheet, unduh CSV.
// ==========================================
(() => {
  let area = '', q = '';
  let edits = {};                      // { tagId: { kolom: nilai } } perubahan yang belum disimpan
  const EDITABLE = ['description', 'manufacturer', 'model'];
  let piCache = {}, piCfg = null;
  let qTimer = null;

  const count = () => Object.values(edits).reduce((a, e) => a + Object.keys(e).length, 0);

  async function render(sheet) {
    const [tg, sc, cfg] = await Promise.all([
      atlasApi('tagController.php?all=1'),
      atlasApi('getScenes.php'),
      atlasApi('piController.php?action=settings'),
    ]);
    if (!sheet.isConnected) return;
    const tags = atlasRequire(tg), scenes = atlasRequire(sc);
    piCfg = cfg && cfg.status === 'success' ? cfg.data : null;
    piCache = {};
    const piTags = tags.filter((t) => t.pi_tag).map((t) => t.pi_tag);
    let piError = '';
    // Server membatasi 100 tag per batch; pecah agar daftar tag besar tetap terbaca.
    for (let i = 0; i < piTags.length; i += 100) {
      const pr = await atlasApi('piController.php?action=batch', { method: 'POST', json: { paths: piTags.slice(i, i + 100) } });
      if (!sheet.isConnected) return;
      if (pr.status === 'success') pr.data.forEach((d) => { piCache[d.piTag] = d; });
      else { piError = atlasErrText(pr, 'Nilai PI tidak bisa dimuat.'); break; }
    }
    paint(sheet, tags, scenes, piError);
  }

  function paint(sheet, tags, scenes, piError, partial = false) {
    if (!sheet.isConnected) return;
    const areaOf = (t) => (scenes.find((s) => s.id === t.scene_id) || {}).area || 'Tanpa area';
    const areas = [...new Set(scenes.map((s) => s.area || 'Tanpa area'))];
    let rows = tags.filter((t) => (!area || areaOf(t) === area) && (!q || [t.label, t.description, t.manufacturer, t.model].some((v) => String(v || '').toLowerCase().includes(q.toLowerCase()))));
    const noDs = tags.filter((t) => !t.datasheet_url).length;
    const val = (t, k) => (edits[t.id] && k in edits[t.id] ? edits[t.id][k] : t[k] || '');
    const chg = (t, k) => (edits[t.id] && k in edits[t.id] ? ' changed' : '');
    const piStaleMinutes = (t) => {
      const own = parseInt(t && t.pi_stale_minutes, 10);
      if (Number.isFinite(own) && own >= 1 && own <= 10080) return own;
      const d = parseInt(piCfg && piCfg.staleMinutes, 10);
      return Number.isFinite(d) && d > 0 ? d : 5;
    };
    const piIsStale = (c, t) => !!(c && c.timestamp && c.status !== 'Not Configured' && !c.error && c.status !== 'Error'
      && AtlasClock.now().getTime() - Date.parse(c.timestamp) > piStaleMinutes(t) * 60000);
    const piAgo = (ts) => {
      const diff = AtlasClock.now().getTime() - Date.parse(ts);
      if (!(diff >= 0)) return 'baru saja';
      if (diff < 60000) return `${Math.floor(diff / 1000)} detik lalu`;
      if (diff < 3600000) return `${Math.floor(diff / 60000)} menit lalu`;
      if (diff < 86400000) return `${Math.floor(diff / 3600000)} jam lalu`;
      return `${Math.floor(diff / 86400000)} hari lalu`;
    };
    const fmtPi = (t) => {
      const d = piCache[t.pi_tag];
      if (!d) return '<span class="dash">-</span>';
      if (d.status === 'Not Configured') return '<span class="muted small">PI belum diatur</span>';
      if (d.error || d.status === 'Error') return `<span class="neg">${escapeHtml(atlasItemErr(d, 'Galat PI'))}</span>`;
      if (d.value === null || d.value === undefined) return '<span class="dash">-</span>';
      const dec = String(d.value).includes('.') ? String(d.value).split('.')[1].length : 0;
      const stale = piIsStale(d, t);
      const text = d.value && typeof d.value === 'object' && d.value.Name ? String(d.value.Name) : atlasFmt.number(d.value, dec);
      const when = d.timestamp ? `${stale ? 'Tidak update sejak' : 'Diperbarui'} ${piAgo(d.timestamp)}` : '';
      return `<span class="${stale ? 'neg' : ''}">${escapeHtml(text)} <span class="muted">${escapeHtml(t.pi_unit || d.uom || '')}</span></span>${when ? `<span class="line2">${escapeHtml(when)}</span>` : ''}`;
    };
    const dsName = (p) => (String(p).startsWith('idb:') ? 'Datasheet (diunggah)' : String(p).split('/').pop());
    const target = partial ? document.createElement('div') : sheet;
    target.innerHTML = `<div class="view page-view">
      <section class="page-head">
        <div class="title-row">
          <div><h1>Tag peralatan</h1><p class="sub">${tags.length} tag di ${new Set(tags.map((t) => t.scene_id)).size} scene.${noDs ? ` <strong>${noDs} tag belum punya datasheet.</strong>` : ''} Nilai live dibaca dari PI Historian.</p></div>
          <div class="actions"><button type="button" class="btn" id="tagCsv" ${tags.length ? '' : 'disabled'}>${atlasIcon('unduh')}Unduh CSV</button><button type="button" class="btn primary" id="tagNew" data-requires="write">Tambah tag</button></div>
        </div>
        <div class="toolbar">
          <div class="filter">${atlasIcon('cari')}<label class="sr" for="tagQ">Cari tag</label><input id="tagQ" placeholder="Cari tag, keterangan, pabrikan" value="${escapeHtml(q)}" autocomplete="off"></div>
          <label class="sr" for="tagArea">Area</label>
          <select class="select" id="tagArea"><option value="">Semua area</option>${areas.map((a) => `<option ${area === a ? 'selected' : ''}>${escapeHtml(a)}</option>`).join('')}</select>
          <span class="grow"></span><span class="count">${rows.length} dari ${tags.length} tag</span>
        </div>
      </section>
      ${piError ? `<div class="error-box" role="alert">${escapeHtml(piError)}</div>` : ''}
      <div id="tagResults">${rows.length ? `<section class="page-table"><table class="data" id="tagTable">
        <thead><tr><th style="width:110px">Tag</th><th>Keterangan</th><th style="width:90px">Scene</th><th>Pabrikan dan model</th><th>Titik PI</th><th class="num" style="width:130px">Nilai terakhir</th><th style="width:170px">Datasheet</th></tr></thead>
        <tbody>${rows.map((t) => `<tr>
          <td><a class="plate plate-link" href="#viewer" data-open-tag="${t.id}" data-scene="${t.scene_id}" title="Buka di Viewer">${escapeHtml(t.label)}</a></td>
          <td><label class="sr" for="d-${t.id}">Keterangan ${escapeHtml(t.label)}</label><input class="cell-edit${chg(t, 'description')}" id="d-${t.id}" data-edit="${t.id}" data-k="description" value="${escapeHtml(val(t, 'description'))}" data-requires="write"></td>
          <td><span class="id">${escapeHtml(t.scene_code)}</span></td>
          <td><label class="sr" for="mf-${t.id}">Pabrikan ${escapeHtml(t.label)}</label><input class="cell-edit${chg(t, 'manufacturer')}" id="mf-${t.id}" data-edit="${t.id}" data-k="manufacturer" value="${escapeHtml(val(t, 'manufacturer'))}" data-requires="write">
            <label class="sr" for="md-${t.id}">Model ${escapeHtml(t.label)}</label><input class="cell-edit sub${chg(t, 'model')}" id="md-${t.id}" data-edit="${t.id}" data-k="model" value="${escapeHtml(val(t, 'model'))}" data-requires="write"></td>
          <td class="pi-cell">${t.pi_tag ? `<span class="id" title="${escapeHtml(t.pi_tag)}">${escapeHtml(t.pi_tag)}</span>` : '<span class="dash">Tidak terhubung</span>'}</td>
          <td class="num">${t.pi_tag ? fmtPi(t) : '<span class="dash">-</span>'}</td>
          <td class="ds-cell">${t.datasheet_url ? `<a class="link" data-ds="${t.id}" data-file="${escapeHtml(t.datasheet_url)}" target="_blank" rel="noopener">${escapeHtml(dsName(t.datasheet_url))}</a>` : ''}
            <label class="btn sm ds-up" for="ds-${t.id}" data-requires="write">${t.datasheet_url ? 'Ganti' : 'Unggah'}</label><input type="file" class="sr" id="ds-${t.id}" data-ds-up="${t.id}" accept="application/pdf,.pdf" aria-label="Unggah datasheet ${escapeHtml(t.label)}"></td>
        </tr>`).join('')}</tbody></table></section>`
      : `<div class="empty"><span class="grow">${q || area ? `Tidak ada tag yang cocok${q ? ` dengan "${escapeHtml(q)}"` : ''}.` : 'Belum ada tag. Tag ditaruh langsung di panorama dari Viewer.'}</span>${q || area ? '<button type="button" class="btn sm" id="tagClear">Hapus filter</button>' : ''}</div>`}
      </div><div class="stagebar" id="stageBar" ${count() ? '' : 'hidden'}>
        <span class="dot" aria-hidden="true"></span><span><strong id="stageCount">${count()} perubahan belum disimpan</strong> <span class="muted">Sel yang berubah ditandai kuning.</span></span>
        <span class="stage-acts"><button type="button" class="btn" id="stageDiscard">Buang perubahan</button><button type="button" class="btn primary" id="stageSave" data-requires="write">Simpan semua</button></span>
      </div>
    </div>`;
    if (partial) {
      sheet.querySelector('#tagResults').replaceWith(target.querySelector('#tagResults'));
      sheet.querySelector('.toolbar .count').textContent = `${rows.length} dari ${tags.length} tag`;
    }
    wire(sheet, tags, () => paint(sheet, tags, scenes, piError, true));
  }

  function updateStage(sheet) {
    const bar = sheet.querySelector('#stageBar');
    bar.hidden = !count();
    sheet.querySelector('#stageCount').textContent = `${count()} perubahan belum disimpan`;
  }

  function wire(sheet, tags, redraw) {
    sheet.querySelectorAll('[data-file]').forEach(async (a) => { const u = await atlasFileUrl(a.dataset.file); if (u) a.href = u; });
    sheet.querySelectorAll('[data-open-tag]').forEach((a) => a.addEventListener('click', () => AtlasViewer.queue({ sceneId: Number(a.dataset.scene), select: { kind: 'tag', id: Number(a.dataset.openTag) } })));
    sheet.querySelectorAll('[data-edit]').forEach((inp) => inp.addEventListener('input', () => {
      const t = tags.find((x) => x.id === Number(inp.dataset.edit)), k = inp.dataset.k;
      edits[t.id] = edits[t.id] || {};
      if (inp.value === (t[k] || '')) delete edits[t.id][k]; else edits[t.id][k] = inp.value;
      if (!Object.keys(edits[t.id]).length) delete edits[t.id];
      inp.classList.toggle('changed', !!(edits[t.id] && k in edits[t.id]));
      updateStage(sheet);
    }));
    const qi = sheet.querySelector('#tagQ');
    qi.oninput = () => {
      q = qi.value;
      // Tabel bisa berisi ratusan tag; tunda redraw sampai ketukan berhenti.
      clearTimeout(qTimer);
      qTimer = setTimeout(redraw, 200);
    };
    sheet.querySelector('#tagArea').onchange = (e) => { area = e.target.value; redraw(); };
    const clear = sheet.querySelector('#tagClear'); if (clear) clear.onclick = () => { q = ''; area = ''; qi.value = ''; sheet.querySelector('#tagArea').value = ''; redraw(); };
    sheet.querySelector('#stageDiscard').onclick = () => { edits = {}; redraw(); updateStage(sheet); atlasToast.info('Perubahan dibuang.'); };
    sheet.querySelector('#stageSave').onclick = async () => {
      const updates = Object.entries(edits).map(([id, e]) => ({ id: Number(id), ...e }));
      const r = await atlasApi('tagController.php', { method: 'POST', json: { action: 'bulk_update', updates } });
      if (!atlasToast.respond(r)) return;
      // Pesan menghitung sel yang berubah, sama dengan aplikasi ("(N baris)").
      edits = {};
      await AtlasShell.dataChanged();
      AtlasShell.refresh();
    };
    sheet.querySelector('#tagNew').onclick = () => { AtlasViewer.queue({ mode: 'tag' }); location.hash = '#viewer'; };
    sheet.querySelector('#tagCsv').onclick = () => {
      const cols = [
        { key: 'label', label: 'Tag' }, { key: 'description', label: 'Keterangan' }, { key: 'scene_code', label: 'Scene' }, { key: 'equipment_id', label: 'Equipment ID' },
        { key: 'manufacturer', label: 'Pabrikan' }, { key: 'model', label: 'Model' }, { key: 'spec', label: 'Spesifikasi' }, { key: 'location', label: 'Lokasi' },
        { key: 'install_date', label: 'Tanggal pasang' }, { key: 'pi_tag', label: 'Titik PI' }, { key: 'pi_unit', label: 'Satuan PI' },
        { key: 'icon', label: 'Ikon' }, { key: 'link', label: 'Tautan' }, { key: 'pi_var_name', label: 'Variabel PI' }, { key: 'pi_stale_minutes', label: 'Batas basi PI (menit)' },
        { label: 'Datasheet', value: (t) => (t.datasheet_url ? (String(t.datasheet_url).startsWith('idb:') ? 'diunggah' : t.datasheet_url) : '') },
      ];
      atlasDownload('tag-peralatan.csv', atlasCsv(tags, cols));
      atlasToast.success(`Tag peralatan berhasil diunduh (${tags.length} baris).`);
    };
    sheet.querySelectorAll('[data-ds-up]').forEach((inp) => inp.addEventListener('change', async () => {
      const file = inp.files[0]; if (!file) return;
      const t = tags.find((x) => x.id === Number(inp.dataset.dsUp));
      const up = await atlasApi('tagController.php', { method: 'POST', form: { action: 'upload_datasheet' }, files: { datasheet: file } });
      if (!atlasToast.respond(up)) { inp.value = ''; return; }
      const r = await atlasApi('tagController.php', { method: 'POST', json: { action: 'bulk_update', updates: [{ id: t.id, datasheet_url: up.path }] } });
      if (r.status !== 'success') { atlasToast.respond(r); return; }
      if (t.datasheet_url && String(t.datasheet_url).startsWith('idb:')) await AtlasStore.deleteBlob(t.datasheet_url);
      await AtlasShell.dataChanged();
      AtlasShell.refresh();
    }));
  }

  AtlasShell.register('tag', { render });
})();
