// ==========================================
// TAG PERALATAN (setara Tag Editor di Data Manager aplikasi): daftar semua tag, filter area, sel yang bisa
// diubah dengan staging (tanda kuning) lalu "Simpan semua" lewat bulk_update, unggah datasheet, unduh CSV.
// ==========================================
(() => {
  let area = '', sceneFilter = '', q = '';
  let edits = {};                      // { tagId: { kolom: nilai } } perubahan yang belum disimpan
  let piCache = {}, piCfg = null, piError = '';
  let allTags = [];
  let piTimer = 0, piToken = 0;
  let qTimer = null;

  const count = () => Object.values(edits).reduce((a, e) => a + Object.keys(e).length, 0);

  async function render(sheet) {
    stopPiRefresh();
    const [tg, sc, cfg] = await Promise.all([
      atlasApi('tagController.php?all=1'),
      atlasApi('getScenes.php'),
      atlasApi('piController.php?action=settings'),
    ]);
    if (!sheet.isConnected) return;
    const tags = atlasRequire(tg), scenes = atlasRequire(sc);
    allTags = tags;
    piCfg = cfg && cfg.status === 'success' ? cfg.data : null;
    piCache = {};
    piError = '';
    const piTags = tags.filter((t) => t.pi_tag).map((t) => t.pi_tag);
    // Server membatasi 100 tag per batch; pecah agar daftar tag besar tetap terbaca.
    for (let i = 0; i < piTags.length; i += 100) {
      const pr = await atlasApi('piController.php?action=batch', { method: 'POST', json: { paths: piTags.slice(i, i + 100) } });
      if (!sheet.isConnected) return;
      if (pr.status === 'success') pr.data.forEach((d) => { piCache[d.piTag] = d; });
      else { piError = atlasErrText(pr, 'Nilai PI tidak bisa dimuat.'); break; }
    }
    paint(sheet, tags, scenes, piError);
    startPiRefresh(sheet);
  }

  function stopPiRefresh() { piToken++; clearTimeout(piTimer); piTimer = 0; }

  // Perbarui hanya sel nilai PI agar suntingan yang belum disimpan dan fokus
  // pencarian tidak terganggu; konfigurasi ikut dibaca ulang tiap siklus.
  async function startPiRefresh(sheet) {
    const token = piToken;
    const loop = async () => {
      piTimer = 0;
      const tags = allTags.filter((t) => t.pi_tag);
      if (!sheet.isConnected || !tags.length) return;
      const cfg = await atlasApi('piController.php?action=settings');
      if (token !== piToken || !sheet.isConnected) return;
      if (cfg && cfg.status === 'success') piCfg = cfg.data;
      const paths = tags.map((t) => t.pi_tag);
      const fresh = {};
      let error = '';
      for (let i = 0; i < paths.length; i += 100) {
        const pr = await atlasApi('piController.php?action=batch', { method: 'POST', json: { paths: paths.slice(i, i + 100) } });
        if (token !== piToken || !sheet.isConnected) return;
        if (pr.status === 'success') pr.data.forEach((d) => { fresh[d.piTag] = d; });
        else { error = atlasErrText(pr, 'Nilai PI tidak bisa dimuat.'); break; }
      }
      if (Object.keys(fresh).length) Object.assign(piCache, fresh);
      piError = error;
      tags.forEach((t) => {
        const cell = sheet.querySelector(`[data-pi="${t.id}"]`);
        if (cell) cell.innerHTML = fmtPi(t);
      });
      const box = sheet.querySelector('#tagPiError');
      if (piError) {
        if (box) box.textContent = piError;
        else {
          const res = sheet.querySelector('#tagResults');
          if (res) {
            const el = document.createElement('div');
            el.className = 'error-box';
            el.id = 'tagPiError';
            el.setAttribute('role', 'alert');
            el.textContent = piError;
            res.parentNode.insertBefore(el, res);
          }
        }
      } else if (box) box.remove();
      if (token !== piToken || !sheet.isConnected) return;
      piTimer = setTimeout(loop, Math.max(5, Number(piCfg && piCfg.pollInterval) || 60) * 1000);
    };
    piTimer = setTimeout(loop, Math.max(5, Number(piCfg && piCfg.pollInterval) || 60) * 1000);
  }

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

  function fmtPi(t) {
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
  }

  function paint(sheet, tags, scenes, piError, partial = false) {
    if (!sheet.isConnected) return;
    const areaOf = (t) => (scenes.find((s) => s.id === t.scene_id) || {}).area || 'Tanpa area';
    const areas = [...new Set(scenes.map((s) => s.area || 'Tanpa area'))];
    if (sceneFilter) {
      const picked = scenes.find((s) => String(s.id) === sceneFilter);
      if (!picked || (area && (picked.area || 'Tanpa area') !== area)) sceneFilter = '';
    }
    const sceneOptions = scenes.filter((s) => !area || (s.area || 'Tanpa area') === area);
    let rows = tags.filter((t) => (!area || areaOf(t) === area) && (!sceneFilter || String(t.scene_id) === sceneFilter)
      && (!q || [t.label, t.description, t.equipment_id, t.manufacturer, t.model, t.spec, t.location, t.pi_tag, t.pi_var_name].some((v) => String(v || '').toLowerCase().includes(q.toLowerCase()))));
    const noDs = tags.filter((t) => !t.datasheet_url).length;
    const val = (t, k) => (edits[t.id] && k in edits[t.id] ? edits[t.id][k] : t[k] || '');
    const chg = (t, k) => (edits[t.id] && k in edits[t.id] ? ' changed' : '');
    const dsName = (p) => (String(p).startsWith('idb:') ? 'Datasheet (diunggah)' : String(p).split('/').pop());
    const target = partial ? document.createElement('div') : sheet;
    target.innerHTML = `<div class="view page-view">
      <section class="page-head">
        <div class="title-row">
          <div><h1>Tag peralatan</h1><p class="sub">${tags.length} tag di ${new Set(tags.map((t) => t.scene_id)).size} scene.${noDs ? ` <strong>${noDs} tag belum punya datasheet.</strong>` : ''} Nilai live dibaca dari PI Historian.</p></div>
          <div class="actions"><button type="button" class="btn" id="tagCsv" ${tags.length ? '' : 'disabled'}>${atlasIcon('unduh')}Unduh CSV</button><button type="button" class="btn primary" id="tagNew" data-requires="write">Tambah tag</button></div>
        </div>
        <div class="toolbar">
          <div class="filter">${atlasIcon('cari')}<label class="sr" for="tagQ">Cari tag</label><input id="tagQ" placeholder="Cari tag, keterangan, pabrikan, lokasi" value="${escapeHtml(q)}" autocomplete="off"></div>
          <label class="sr" for="tagArea">Area</label>
          <select class="select" id="tagArea"><option value="">Semua area</option>${areas.map((a) => `<option ${area === a ? 'selected' : ''}>${escapeHtml(a)}</option>`).join('')}</select>
          <label class="sr" for="tagScene">Scene</label>
          <select class="select" id="tagScene"><option value="">Semua scene</option>${sceneOptions.map((s) => `<option value="${s.id}" ${String(s.id) === sceneFilter ? 'selected' : ''}>${escapeHtml(s.scene_id)} ${escapeHtml(s.title || '')}</option>`).join('')}</select>
          <span class="grow"></span><span class="count">${rows.length} dari ${tags.length} tag</span>
        </div>
      </section>
      ${piError ? `<div class="error-box" id="tagPiError" role="alert">${escapeHtml(piError)}</div>` : ''}
      <div id="tagResults">${rows.length ? `<section class="page-table"><table class="data" id="tagTable">
        <thead><tr><th style="width:110px">Tag</th><th>Keterangan</th><th style="width:90px">Scene</th><th>Pabrikan dan model</th><th>Titik PI</th><th class="num" style="width:130px">Nilai terakhir</th><th style="width:170px">Datasheet</th></tr></thead>
        <tbody>${rows.map((t) => `<tr>
          <td><button type="button" class="tag-more-btn" data-more="${t.id}" aria-expanded="false" aria-controls="more-${t.id}" title="Tampilkan semua data ${escapeHtml(t.label)}" aria-label="Tampilkan semua data ${escapeHtml(t.label)}">${atlasIcon('chevron-right', 14)}</button><a class="plate plate-link" href="#viewer" data-open-tag="${t.id}" data-scene="${t.scene_id}" title="Buka di Viewer">${escapeHtml(t.label)}</a></td>
          <td><label class="sr" for="d-${t.id}">Keterangan ${escapeHtml(t.label)}</label><input class="cell-edit${chg(t, 'description')}" id="d-${t.id}" data-edit="${t.id}" data-k="description" value="${escapeHtml(val(t, 'description'))}" data-requires="write"></td>
          <td><span class="id">${escapeHtml(t.scene_code)}</span></td>
          <td><label class="sr" for="mf-${t.id}">Pabrikan ${escapeHtml(t.label)}</label><input class="cell-edit${chg(t, 'manufacturer')}" id="mf-${t.id}" data-edit="${t.id}" data-k="manufacturer" value="${escapeHtml(val(t, 'manufacturer'))}" placeholder="Pabrikan" data-requires="write">
            <label class="sr" for="md-${t.id}">Model ${escapeHtml(t.label)}</label><input class="cell-edit sub${chg(t, 'model')}" id="md-${t.id}" data-edit="${t.id}" data-k="model" value="${escapeHtml(val(t, 'model'))}" placeholder="Model" data-requires="write"></td>
          <td class="pi-cell">${t.pi_tag ? `<span class="id" title="${escapeHtml(t.pi_tag)}">${escapeHtml(t.pi_tag)}</span>` : '<span class="dash">Tidak terhubung</span>'}</td>
          <td class="num" data-pi="${t.id}">${t.pi_tag ? fmtPi(t) : '<span class="dash">-</span>'}</td>
          <td class="ds-cell">${t.datasheet_url ? `<a class="link" data-ds="${t.id}" data-file="${escapeHtml(t.datasheet_url)}" target="_blank" rel="noopener">${escapeHtml(dsName(t.datasheet_url))}</a>` : ''}
            <label class="btn sm ds-up" for="ds-${t.id}" data-requires="write">${t.datasheet_url ? 'Ganti' : 'Unggah'}</label><input type="file" class="sr" id="ds-${t.id}" data-ds-up="${t.id}" accept="application/pdf,.pdf" aria-label="Unggah datasheet ${escapeHtml(t.label)}"></td>
        </tr>
        <tr class="tag-more" id="more-${t.id}" hidden><td colspan="7">
          <div class="tag-more-grid">
            <div class="field"><label for="ml-${t.id}">Nomor tag</label><input class="input sm${chg(t, 'label')}" id="ml-${t.id}" data-edit="${t.id}" data-k="label" value="${escapeHtml(val(t, 'label'))}" maxlength="200" autocomplete="off" data-requires="write"></div>
            <div class="field"><label for="mi-${t.id}">Ikon</label><select class="input sm${chg(t, 'icon')}" id="mi-${t.id}" data-edit="${t.id}" data-k="icon" data-requires="write">${AtlasEntityForms.TAG_ICONS.map((i) => `<option value="${i}" ${(val(t, 'icon') || ATLAS_TAG_ICON_DEFAULT) === i ? 'selected' : ''}>${i}</option>`).join('')}</select></div>
            <div class="field"><label for="me-${t.id}">Equipment ID</label><input class="input sm${chg(t, 'equipment_id')}" id="me-${t.id}" data-edit="${t.id}" data-k="equipment_id" value="${escapeHtml(val(t, 'equipment_id'))}" data-requires="write"></div>
            <div class="field"><label for="mt-${t.id}">Tanggal pasang</label><input class="input sm${chg(t, 'install_date')}" type="date" id="mt-${t.id}" data-edit="${t.id}" data-k="install_date" value="${escapeHtml(val(t, 'install_date'))}" data-requires="write"></div>
            <div class="field"><label for="ms-${t.id}">Spesifikasi</label><input class="input sm${chg(t, 'spec')}" id="ms-${t.id}" data-edit="${t.id}" data-k="spec" value="${escapeHtml(val(t, 'spec'))}" data-requires="write"></div>
            <div class="field"><label for="mlc-${t.id}">Lokasi</label><input class="input sm${chg(t, 'location')}" id="mlc-${t.id}" data-edit="${t.id}" data-k="location" value="${escapeHtml(val(t, 'location'))}" data-requires="write"></div>
            <div class="field"><label for="mp-${t.id}">Titik PI</label><input class="input sm mono${chg(t, 'pi_tag')}" id="mp-${t.id}" data-edit="${t.id}" data-k="pi_tag" value="${escapeHtml(val(t, 'pi_tag'))}" placeholder="mis. CDU.PI1011.PV" data-requires="write"></div>
            <div class="field"><label for="mu-${t.id}">Satuan PI</label><input class="input sm${chg(t, 'pi_unit')}" id="mu-${t.id}" data-edit="${t.id}" data-k="pi_unit" value="${escapeHtml(val(t, 'pi_unit'))}" data-requires="write"></div>
            <div class="field"><label for="mv-${t.id}">Nama variabel PI</label><input class="input sm mono${chg(t, 'pi_var_name')}" id="mv-${t.id}" data-edit="${t.id}" data-k="pi_var_name" value="${escapeHtml(val(t, 'pi_var_name'))}" data-requires="write"></div>
            <div class="field"><label for="mb-${t.id}">Batas expired PI (menit)</label><input class="input sm${chg(t, 'pi_stale_minutes')}" id="mb-${t.id}" data-edit="${t.id}" data-k="pi_stale_minutes" value="${escapeHtml(val(t, 'pi_stale_minutes'))}" inputmode="numeric" min="1" max="10080" placeholder="Batas bawaan" aria-describedby="mbh-${t.id}" data-requires="write"><span class="hint" id="mbh-${t.id}">Kosongkan untuk batas bawaan Pengaturan.</span></div>
            <div class="field"><label for="mk-${t.id}">Tautan</label><input class="input sm${chg(t, 'link')}" id="mk-${t.id}" data-edit="${t.id}" data-k="link" value="${escapeHtml(val(t, 'link'))}" inputmode="url" placeholder="https://..." data-requires="write"></div>
          </div>
        </td></tr>`).join('')}</tbody></table></section>`
      : `<div class="empty"><span class="grow">${q || area || sceneFilter ? `Tidak ada tag yang cocok${q ? ` dengan "${escapeHtml(q)}"` : ''}.` : 'Belum ada tag. Tag ditaruh langsung di panorama dari Viewer.'}</span>${q || area || sceneFilter ? '<button type="button" class="btn sm" id="tagClear">Hapus filter</button>' : ''}</div>`}
      </div><div class="stagebar" id="stageBar" ${count() ? '' : 'hidden'}>
        <span class="dot" aria-hidden="true"></span><span><strong id="stageCount">${count()} perubahan belum disimpan</strong> <span class="muted">Sel yang berubah ditandai kuning.</span></span>
        <span class="stage-acts"><button type="button" class="btn" id="stageDiscard">Buang perubahan</button><button type="button" class="btn primary" id="stageSave" data-requires="write">Simpan semua</button></span>
      </div>
    </div>`;
    if (partial) {
      sheet.querySelector('#tagResults').replaceWith(target.querySelector('#tagResults'));
      sheet.querySelector('.toolbar .count').textContent = `${rows.length} dari ${tags.length} tag`;
      // Pilihan scene mengikuti area yang dipilih.
      sheet.querySelector('#tagScene').innerHTML = target.querySelector('#tagScene').innerHTML;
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
    sheet.querySelectorAll('[data-edit]').forEach((inp) => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
      const t = tags.find((x) => x.id === Number(inp.dataset.edit)), k = inp.dataset.k;
      edits[t.id] = edits[t.id] || {};
      if (String(inp.value) === String(t[k] ?? '')) delete edits[t.id][k]; else edits[t.id][k] = inp.value;
      if (!Object.keys(edits[t.id]).length) delete edits[t.id];
      inp.classList.toggle('changed', !!(edits[t.id] && k in edits[t.id]));
      updateStage(sheet);
    }));
    sheet.querySelectorAll('[data-more]').forEach((b) => b.addEventListener('click', () => {
      const row = sheet.querySelector('#more-' + b.dataset.more);
      if (!row) return;
      row.hidden = !row.hidden;
      b.setAttribute('aria-expanded', String(!row.hidden));
      b.innerHTML = atlasIcon(row.hidden ? 'chevron-right' : 'chevron-down', 14);
    }));
    const qi = sheet.querySelector('#tagQ');
    qi.oninput = () => {
      q = qi.value;
      // Tabel bisa berisi ratusan tag; tunda redraw sampai ketukan berhenti.
      clearTimeout(qTimer);
      qTimer = setTimeout(redraw, 200);
    };
    sheet.querySelector('#tagArea').onchange = (e) => { area = e.target.value; redraw(); };
    sheet.querySelector('#tagScene').onchange = (e) => { sceneFilter = e.target.value; redraw(); };
    const clear = sheet.querySelector('#tagClear'); if (clear) clear.onclick = () => { q = ''; area = ''; sceneFilter = ''; qi.value = ''; sheet.querySelector('#tagArea').value = ''; sheet.querySelector('#tagScene').value = ''; redraw(); };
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
        { key: 'icon', label: 'Ikon' }, { key: 'link', label: 'Tautan' }, { key: 'pi_var_name', label: 'Variabel PI' }, { key: 'pi_stale_minutes', label: 'Batas expired PI (menit)' },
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

  AtlasShell.register('tag', {
    render,
    unmount() { stopPiRefresh(); clearTimeout(qTimer); piCache = {}; piCfg = null; piError = ''; allTags = []; },
  });
})();
