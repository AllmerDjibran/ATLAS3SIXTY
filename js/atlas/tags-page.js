// ==========================================
// TAG PERALATAN (setara Tag Editor di Data Manager aplikasi): daftar semua tag, filter area, sel yang bisa
// diubah dengan staging (tanda kuning) lalu "Simpan semua" lewat bulk_update, unggah datasheet, unduh CSV.
// Data nyata ratusan tag dan ratusan scene, jadi:
// - tabel dibangun sekali per kunjungan; cari, filter, dan Discard hanya memasang/melepas baris yang sudah
//   ada (urutan tetap urutan server) atau mengembalikan sel yang berubah, bukan mem-parse ulang halaman;
// - isi baris detail (chevron) baru dibangun saat baris itu pertama kali dibuka;
// - event baris memakai delegasi pada lembar kerja, bukan listener per sel;
// - daftar panjang: baris pertama langsung tampil, sisanya dipasang satu potongan per frame (saat buka dan
//   saat filter dilepas);
// - siklus PI hanya menulis sel yang isinya berubah.
// ==========================================
(() => {
  let area = '', sceneFilter = '', q = '';
  let edits = {};                      // { tagId: { kolom: nilai } } perubahan yang belum disimpan
  let piCache = {}, piCfg = null, piError = '';
  let allTags = [];
  let piTimer = 0, piToken = 0;
  let qTimer = null;
  // Kunjungan aktif (elemen, indeks baris, timer potongan); dilepas oleh unmount().
  let view = null;
  // Bila lebih dari PROGRESSIVE_MIN baris cocok belum terpasang (buka halaman, kosongkan cari, reset filter),
  // pasang FIRST_ROWS baris dulu (sudah memenuhi layar); sisanya menyusul CHUNK_ROWS baris per frame. Diukur pada 288 tag nyata: potongan 80 menjaga setiap frame
  // di bawah ~70 ms (CPU 1x) dengan total waktu hampir sama; potongan 290 menyisakan satu frame panjang.
  const PROGRESSIVE_MIN = 150, FIRST_ROWS = 60, CHUNK_ROWS = 80;
  // Kolom yang dicocokkan pencarian (data asli, bukan draf).
  const SEARCH_KEYS = ['label', 'description', 'equipment_id', 'manufacturer', 'model', 'spec', 'location', 'pi_tag', 'pi_var_name'];
  let iconOptions = null;              // [[nilai, label]] pilihan ikon, dihitung sekali

  const count = () => Object.values(edits).reduce((a, e) => a + Object.keys(e).length, 0);
  const areaName = (s) => s.area || 'No area';

  async function render(sheet, ctx) {
    stopPiRefresh();
    teardown();
    const [tg, sc] = await Promise.all([
      atlasApi('tagController.php?all=1'),
      // Halaman ini hanya memakai id, kode, judul, dan area scene.
      atlasApi('getScenes.php', { params: { fields: 'list' } }),
    ]);
    if (!sheet.isConnected || (ctx && !ctx.isCurrent())) return;
    const tags = atlasRequire(tg), scenes = atlasRequire(sc);
    allTags = tags;
    piCache = {};
    piError = '';
    // Daftar tag digambar lebih dulu; nilai PI menyusul agar server PI yang
    // lambat atau mati tidak menahan tampilan halaman.
    paint(sheet, tags, scenes);
    startPiRefresh(sheet, true);
  }

  function stopPiRefresh() { piToken++; clearTimeout(piTimer); piTimer = 0; }

  // Perbarui hanya sel nilai PI agar suntingan yang belum disimpan dan fokus
  // pencarian tidak terganggu; konfigurasi ikut dibaca ulang tiap siklus.
  async function startPiRefresh(sheet, immediate = false) {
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
        else { error = atlasErrText(pr, 'PI values could not be loaded.'); break; }
      }
      if (Object.keys(fresh).length) Object.assign(piCache, fresh);
      piError = error;
      // Sel dicari lewat indeks baris (termasuk baris yang sedang tersaring) dan hanya ditulis bila isinya
      // berubah, supaya tabel tidak ditata ulang setiap siklus.
      const v = view;
      if (v && v.sheet === sheet) {
        tags.forEach((t) => {
          const r = v.byId.get(t.id);
          if (!r || !r.tr) return;
          const html = fmtPi(t);
          if (html === r.piHtml) return;
          const cell = r.tr.querySelector('[data-pi]');
          if (cell) { cell.innerHTML = html; r.piHtml = html; }
        });
      }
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
      paintPiNotice(sheet, tags);
      if (token !== piToken || !sheet.isConnected) return;
      piTimer = setTimeout(loop, Math.max(5, Number(piCfg && piCfg.pollInterval) || 60) * 1000);
    };
    piTimer = setTimeout(loop, immediate ? 0 : Math.max(5, Number(piCfg && piCfg.pollInterval) || 60) * 1000);
  }

  // Satu pemberitahuan ringkas di atas tabel bila dua tag atau lebih gagal dibaca dari PI;
  // sel tetap menampilkan "PI error" + kode. Tidak dipakai saat seluruh permintaan gagal
  // (#tagPiError sudah menjelaskannya) atau saat PI belum diatur (sel menulis "PI not configured").
  function paintPiNotice(sheet, tags) {
    const failed = piError ? [] : tags.filter((t) => {
      const d = piCache[t.pi_tag];
      return d && d.status !== 'Not Configured' && (d.error || d.status === 'Error');
    });
    let box = sheet.querySelector('#tagPiNotice');
    if (failed.length < 2) { if (box) box.remove(); return; }
    const codes = [...new Set(failed.map((t) => piCache[t.pi_tag].code).filter(Boolean))].sort();
    const codeText = codes.length ? ` (${codes.length > 1 ? 'Codes' : 'Code'} ${codes.join(', ')})` : '';
    const admin = AtlasShell.isAdmin();
    const text = `PI Historian could not be read for ${atlasPlural(failed.length, 'tag', 'tags')}${codeText}. `
      + (admin ? 'Check the PI point names and the PI connection in Settings.' : 'Check the PI point names, or ask an admin to check the PI connection.');
    if (box && box.dataset.msg === text) return;   // pesan sama: jangan umumkan ulang tiap siklus
    if (!box) {
      const res = sheet.querySelector('#tagResults');
      if (!res) return;
      box = document.createElement('div');
      box.className = 'notice pi-notice';
      box.id = 'tagPiNotice';
      box.setAttribute('role', 'status');
      res.parentNode.insertBefore(box, res);
    }
    box.dataset.msg = text;
    box.innerHTML = `${atlasIcon('alert', 16)}<span class="grow">${escapeHtml(text)}</span>${admin ? '<a class="btn sm" href="#pengaturan">Open Settings</a>' : ''}`;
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
    if (!(diff >= 0)) return 'just now';
    if (diff < 60000) return `${atlasPlural(Math.floor(diff / 1000), 'second', 'seconds')} ago`;
    if (diff < 3600000) return `${atlasPlural(Math.floor(diff / 60000), 'minute', 'minutes')} ago`;
    if (diff < 86400000) return `${atlasPlural(Math.floor(diff / 3600000), 'hour', 'hours')} ago`;
    return `${atlasPlural(Math.floor(diff / 86400000), 'day', 'days')} ago`;
  };

  function fmtPi(t) {
    const d = piCache[t.pi_tag];
    if (!d) return '<span class="dash">-</span>';
    if (d.status === 'Not Configured') return '<span class="muted small">PI not configured</span>';
    // Galat PI ringkas di tabel: satu kata + kode; pesan lengkap tetap di title.
    if (d.error || d.status === 'Error') return `<span class="neg nowrap" title="${escapeHtml(atlasItemErr(d, 'PI error'))}">PI error</span>${d.code ? `<span class="line2 id">${escapeHtml(d.code)}</span>` : ''}`;
    if (d.value === null || d.value === undefined) return '<span class="dash">-</span>';
    const dec = String(d.value).includes('.') ? String(d.value).split('.')[1].length : 0;
    const stale = piIsStale(d, t);
    const text = d.value && typeof d.value === 'object' && d.value.Name ? String(d.value.Name) : atlasFmt.number(d.value, dec);
    const when = d.timestamp ? `${stale ? 'Not updated since' : 'Updated'} ${piAgo(d.timestamp)}` : '';
    return `<span class="${stale ? 'neg' : ''}">${escapeHtml(text)} <span class="muted">${escapeHtml(t.pi_unit || d.uom || '')}</span></span>${when ? `<span class="line2">${escapeHtml(when)}</span>` : ''}`;
  }

  // ---------- markup baris ----------
  const val = (t, k) => (edits[t.id] && k in edits[t.id] ? edits[t.id][k] : t[k] || '');
  const chg = (t, k) => (edits[t.id] && k in edits[t.id] ? ' changed' : '');
  const dsName = (p) => (String(p).startsWith('idb:') ? 'Datasheet (uploaded)' : String(p).split('/').pop());
  const icons = () => iconOptions || (iconOptions = AtlasEntityForms.TAG_ICONS.map((i) => [i, atlasTagIcon(i).label, atlasTagIcon(i).icon]));

  // Baris utama + baris detail yang masih kosong (id tetap ada karena aria-controls menunjuk ke sana).
  function rowHtml(r) {
    const t = r.t;
    const pi = t.pi_tag ? fmtPi(t) : '<span class="dash">-</span>';
    if (t.pi_tag) r.piHtml = pi;
    return `<tr>
          <td><button type="button" class="tag-more-btn" data-more="${t.id}" aria-expanded="false" aria-controls="more-${t.id}" title="Show all data for ${escapeHtml(t.label)}" aria-label="Show all data for ${escapeHtml(t.label)}">${atlasIcon('chevron-right', 14)}</button><a class="plate plate-link${/\s/.test(t.label || '') ? ' plate-wrap' : ''}" href="#viewer" data-open-tag="${t.id}" data-scene="${t.scene_id}" title="Open in Viewer">${escapeHtml(t.label)}</a></td>
          <td><label class="sr" for="d-${t.id}">Description ${escapeHtml(t.label)}</label><input class="cell-edit${chg(t, 'description')}" id="d-${t.id}" data-edit="${t.id}" data-k="description" value="${escapeHtml(val(t, 'description'))}" data-requires="write"></td>
          <td><code class="id">${escapeHtml(t.scene_code)}</code></td>
          <td><label class="sr" for="mf-${t.id}">Manufacturer ${escapeHtml(t.label)}</label><input class="cell-edit${chg(t, 'manufacturer')}" id="mf-${t.id}" data-edit="${t.id}" data-k="manufacturer" value="${escapeHtml(val(t, 'manufacturer'))}" placeholder="Manufacturer" data-requires="write">
            <label class="sr" for="md-${t.id}">Model ${escapeHtml(t.label)}</label><input class="cell-edit sub${chg(t, 'model')}" id="md-${t.id}" data-edit="${t.id}" data-k="model" value="${escapeHtml(val(t, 'model'))}" placeholder="Model" data-requires="write"></td>
          <td class="pi-cell">${t.pi_tag ? `<code class="id" title="${escapeHtml(t.pi_tag)}">${escapeHtml(t.pi_tag)}</code>` : '<span class="dash">Not linked</span>'}</td>
          <td class="num" data-pi="${t.id}">${pi}</td>
          <td class="ds-cell">${t.datasheet_url ? `<a class="link" data-ds="${t.id}" data-file="${escapeHtml(t.datasheet_url)}" target="_blank" rel="noopener">${escapeHtml(dsName(t.datasheet_url))}</a>` : ''}
            <label class="btn sm ds-up" for="ds-${t.id}" data-requires="write">${t.datasheet_url ? 'Replace' : 'Upload'}</label><input type="file" class="sr" id="ds-${t.id}" data-ds-up="${t.id}" accept="application/pdf,.pdf" aria-label="Upload datasheet ${escapeHtml(t.label)}"></td>
        </tr><tr class="tag-more" id="more-${t.id}" hidden></tr>`;
  }

  // Isi baris detail; nilai draf di edits ikut dipakai, jadi baris yang dibangun belakangan tetap benar.
  function detailHtml(t) {
    const icon = val(t, 'icon') || ATLAS_TAG_ICON_DEFAULT;
    return `<td colspan="7">
          <div class="tag-more-grid">
            <div class="field"><label for="ml-${t.id}">Tag number</label><input class="input sm${chg(t, 'label')}" id="ml-${t.id}" data-edit="${t.id}" data-k="label" value="${escapeHtml(val(t, 'label'))}" maxlength="200" autocomplete="off" data-requires="write"></div>
            <div class="field"><label for="mi-${t.id}">Icon</label><select class="input sm${chg(t, 'icon')}" id="mi-${t.id}" data-edit="${t.id}" data-k="icon" data-requires="write">${icons().map(([i, label, ic]) => `<option value="${i}" data-icon="${ic}" ${icon === i ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
            <div class="field"><label for="me-${t.id}">Equipment ID</label><input class="input sm${chg(t, 'equipment_id')}" id="me-${t.id}" data-edit="${t.id}" data-k="equipment_id" value="${escapeHtml(val(t, 'equipment_id'))}" data-requires="write"></div>
            <div class="field"><label for="mt-${t.id}">Install date</label><input class="input sm${chg(t, 'install_date')}" type="date" id="mt-${t.id}" data-edit="${t.id}" data-k="install_date" value="${escapeHtml(val(t, 'install_date'))}" data-requires="write"></div>
            <div class="field"><label for="ms-${t.id}">Specification</label><input class="input sm${chg(t, 'spec')}" id="ms-${t.id}" data-edit="${t.id}" data-k="spec" value="${escapeHtml(val(t, 'spec'))}" data-requires="write"></div>
            <div class="field"><label for="mlc-${t.id}">Location</label><input class="input sm${chg(t, 'location')}" id="mlc-${t.id}" data-edit="${t.id}" data-k="location" value="${escapeHtml(val(t, 'location'))}" data-requires="write"></div>
            <div class="field"><label for="mp-${t.id}">PI point</label><input class="input sm mono${chg(t, 'pi_tag')}" id="mp-${t.id}" data-edit="${t.id}" data-k="pi_tag" value="${escapeHtml(val(t, 'pi_tag'))}" placeholder="e.g. CDU.PI1011.PV" data-requires="write"></div>
            <div class="field"><label for="mu-${t.id}">PI unit</label><input class="input sm${chg(t, 'pi_unit')}" id="mu-${t.id}" data-edit="${t.id}" data-k="pi_unit" value="${escapeHtml(val(t, 'pi_unit'))}" data-requires="write"></div>
            <div class="field"><label for="mv-${t.id}">PI variable name</label><input class="input sm mono${chg(t, 'pi_var_name')}" id="mv-${t.id}" data-edit="${t.id}" data-k="pi_var_name" value="${escapeHtml(val(t, 'pi_var_name'))}" data-requires="write"></div>
            <div class="field"><label for="mb-${t.id}">PI stale limit (minutes)</label><input class="input sm${chg(t, 'pi_stale_minutes')}" id="mb-${t.id}" data-edit="${t.id}" data-k="pi_stale_minutes" value="${escapeHtml(val(t, 'pi_stale_minutes'))}" inputmode="numeric" min="1" max="10080" placeholder="Default limit" aria-describedby="mbh-${t.id}" data-requires="write"><span class="hint" id="mbh-${t.id}">Leave empty for the default limit from Settings.</span></div>
            <div class="field"><label for="mk-${t.id}">Link</label><input class="input sm${chg(t, 'link')}" id="mk-${t.id}" data-edit="${t.id}" data-k="link" value="${escapeHtml(val(t, 'link'))}" inputmode="url" placeholder="https://…" data-requires="write"></div>
          </div>
        </td>`;
  }

  function sceneOptionsHtml(v) {
    return `<option value="">All scenes</option>${v.scenes.filter((s) => !area || areaName(s) === area).map((s) => `<option value="${s.id}" ${String(s.id) === sceneFilter ? 'selected' : ''}>${escapeHtml(s.scene_id)} ${escapeHtml(s.title || '')}</option>`).join('')}`;
  }

  // Scene terpilih yang tidak ada (lagi) atau di luar area dilepas, sama seperti sebelumnya.
  function checkSceneFilter(scenes) {
    if (!sceneFilter) return;
    const picked = scenes.find((s) => String(s.id) === sceneFilter);
    if (!picked || (area && areaName(picked) !== area)) sceneFilter = '';
  }

  // ---------- render penuh (sekali per kunjungan) ----------
  function paint(sheet, tags, scenes) {
    if (!sheet.isConnected) return;
    teardown();
    const sceneById = new Map(scenes.map((s) => [s.id, s]));
    const areas = [...new Set(scenes.map(areaName))];
    checkSceneFilter(scenes);
    // Satu catatan per tag: area, kunci scene, dan teks cari dihitung sekali per kunjungan.
    const recs = tags.map((t) => ({
      t, tr: null, more: null, built: false, show: false, piHtml: null,
      area: areaName(sceneById.get(t.scene_id) || {}),
      scene: String(t.scene_id),
      hay: SEARCH_KEYS.map((k) => String(t[k] || '').toLowerCase()),
    }));
    const v = view = {
      sheet, tags, scenes, recs, byId: new Map(recs.map((r) => [r.t.id, r])), opened: new Set(),
      matched: 0, optArea: area, results: null, section: null, tbody: null, empty: null, countEl: null, sceneSel: null, frame: 0, timer: 0,
    };
    applyFilter(v);
    const noDs = tags.filter((t) => !t.datasheet_url).length;
    sheet.innerHTML = `<div class="view page-view">
      <section class="page-head">
        <div class="title-row">
          <div><h1>Equipment tags</h1><p class="sub">${atlasPlural(tags.length, 'tag', 'tags')} in ${atlasPlural(new Set(tags.map((t) => t.scene_id)).size, 'scene', 'scenes')}.${noDs ? ` ${atlasPlural(noDs, 'tag has', 'tags have')} no datasheet yet.` : ''} Live values are read from PI Historian.</p></div>
          <div class="actions"><button type="button" class="btn" id="tagCsv" ${tags.length ? '' : 'disabled'}>${atlasIcon('unduh')}Download CSV</button><button type="button" class="btn primary" id="tagNew" data-requires="write">Add tag</button></div>
        </div>
        <div class="toolbar">
          <div class="filter">${atlasIcon('cari')}<label class="sr" for="tagQ">Search tags</label><input id="tagQ" placeholder="Search tag, description, manufacturer, location" value="${escapeHtml(q)}" autocomplete="off"></div>
          <label class="sr" for="tagArea">Area</label>
          <select class="select" id="tagArea"><option value="">All areas</option>${areas.map((a) => `<option ${area === a ? 'selected' : ''}>${escapeHtml(a)}</option>`).join('')}</select>
          <label class="sr" for="tagScene">Scene</label>
          <select class="select" id="tagScene">${sceneOptionsHtml(v)}</select>
          <span class="grow"></span><span class="count">${v.matched} of ${atlasPlural(tags.length, 'tag', 'tags')}</span>
        </div>
      </section>
      ${piError ? `<div class="error-box" id="tagPiError" role="alert">${escapeHtml(piError)}</div>` : ''}
      <div id="tagResults"></div><div class="stagebar" id="stageBar" ${count() ? '' : 'hidden'}>
        <span class="dot" aria-hidden="true"></span><span><strong id="stageCount">${atlasPlural(count(), 'unsaved change', 'unsaved changes')}</strong> <span class="muted">Changed cells are highlighted.</span></span>
        <span class="stage-acts"><button type="button" class="btn" id="stageDiscard">Discard changes</button><button type="button" class="btn primary" id="stageSave" data-requires="write">Save all</button></span>
      </div>
    </div>`;
    v.results = sheet.querySelector('#tagResults');
    v.countEl = sheet.querySelector('.toolbar .count');
    v.sceneSel = sheet.querySelector('#tagScene');
    // Tabel dibangun lepas dulu, lalu dipasang sekali (atau diganti empty state bila tidak ada yang cocok).
    const box = document.createElement('div');
    box.innerHTML = `<section class="page-table"><table class="data" id="tagTable">
        <thead><tr><th style="width:110px">Tag</th><th>Description</th><th style="width:90px">Scene</th><th>Manufacturer and model</th><th>PI point</th><th class="num" style="width:130px">Last value</th><th style="width:170px">Datasheet</th></tr></thead>
        <tbody></tbody></table></section>`;
    v.section = box.firstElementChild;
    v.tbody = v.section.querySelector('tbody');
    const left = sync(v, firstBudget(v));
    paintResults(v);
    wire(v);
    if (left) nextRows(v);
  }

  // ---------- filter dan baris ----------
  // Cocok/tidak dihitung dari data, jadi hitungan "X of N tags" benar walau baris bertahap belum lengkap.
  function applyFilter(v) {
    const ql = q.toLowerCase();
    let n = 0;
    for (const r of v.recs) {
      r.show = (!area || r.area === area) && (!sceneFilter || r.scene === sceneFilter) && (!ql || r.hay.some((h) => h.includes(ql)));
      if (r.show) n++;
    }
    v.matched = n;
  }

  const attached = (v, r) => !!r.tr && r.tr.parentNode === v.tbody;
  function firstBudget(v) {
    let missing = 0;
    for (const r of v.recs) if (r.show && !attached(v, r)) missing++;
    return missing > PROGRESSIVE_MIN ? FIRST_ROWS : Infinity;
  }

  // Samakan isi tbody dengan hasil filter: baris yang tidak cocok dilepas (elemen, draf, dan fokusnya tetap
  // tersimpan), lalu paling banyak `budget` baris cocok yang belum terpasang dipasang di posisinya (dibangun
  // dulu bila belum ada). Baris yang terpasang selalu berurutan seperti data. Mengembalikan sisa baris cocok
  // yang belum terpasang (untuk potongan berikutnya).
  function sync(v, budget) {
    const add = new Set();
    let left = 0;
    for (const r of v.recs) {
      if (!r.show || attached(v, r)) continue;
      if (add.size < budget) add.add(r); else left++;
    }
    const need = [...add].filter((r) => !r.tr);
    if (need.length) {
      const box = v.tbody.firstElementChild ? document.createElement('tbody') : v.tbody;
      box.insertAdjacentHTML('beforeend', need.map(rowHtml).join(''));
      const els = [...box.children];
      need.forEach((r, i) => { r.tr = els[2 * i]; r.more = els[2 * i + 1]; });
      box.querySelectorAll('[data-file]').forEach(async (a) => { const u = await atlasFileUrl(a.dataset.file); if (u) a.href = u; });
    }
    let ref = v.tbody.firstElementChild;
    for (const r of v.recs) {
      if (!r.tr) continue;
      if (r.tr.parentNode === v.tbody) {
        ref = r.more.nextElementSibling;
        if (!r.show) { r.tr.remove(); r.more.remove(); }
      } else if (add.has(r)) {
        v.tbody.insertBefore(r.tr, ref);
        v.tbody.insertBefore(r.more, ref);
      }
    }
    return left;
  }

  // Satu potongan baris per frame: rAF lalu setTimeout = sesudah frame sebelumnya dilukis.
  function nextRows(v) {
    v.frame = requestAnimationFrame(() => {
      v.frame = 0;
      v.timer = setTimeout(() => {
        v.timer = 0;
        if (view !== v || !v.sheet.isConnected) return;
        if (sync(v, CHUNK_ROWS)) nextRows(v);
      }, 0);
    });
  }
  function stopRows(v) {
    if (v.frame) cancelAnimationFrame(v.frame);
    if (v.timer) clearTimeout(v.timer);
    v.frame = 0; v.timer = 0;
  }

  // Tabel bila ada yang cocok, empty state (teks sama seperti dulu) bila tidak; hitungan dari data.
  function paintResults(v) {
    v.countEl.textContent = `${v.matched} of ${atlasPlural(v.tags.length, 'tag', 'tags')}`;
    if (v.matched) {
      if (v.empty) { v.empty.remove(); v.empty = null; }
      if (v.section.parentNode !== v.results) v.results.appendChild(v.section);
      return;
    }
    v.section.remove();
    if (!v.empty) {
      v.empty = document.createElement('div');
      v.empty.className = 'empty';
      v.results.appendChild(v.empty);
    }
    const filtered = q || area || sceneFilter;
    v.empty.innerHTML = `<span class="grow">${filtered ? `No tags match${q ? ` "${escapeHtml(q)}"` : ''}.` : 'No tags yet. Tags are placed directly on the panorama from the Viewer.'}</span>${filtered ? '<button type="button" class="btn sm" id="tagClear">Clear filters</button>' : ''}`;
    const clear = v.empty.querySelector('#tagClear');
    if (clear) clear.onclick = () => clearFilters(v);
  }

  // Pengganti redraw lama: hasil filter baru, semua baris detail tertutup lagi, tabel tidak di-parse ulang.
  function refilter(v) {
    if (view !== v || !v.sheet.isConnected) return;
    stopRows(v);
    const picked = sceneFilter;
    checkSceneFilter(v.scenes);
    // Pilihan scene mengikuti area yang dipilih; dibangun ulang hanya bila area (atau scene yang dilepas) berubah.
    if (v.optArea !== area || picked !== sceneFilter) { v.optArea = area; v.sceneSel.innerHTML = sceneOptionsHtml(v); }
    closeAll(v);
    applyFilter(v);
    const left = sync(v, firstBudget(v));
    paintResults(v);
    if (left) nextRows(v);
  }

  function clearFilters(v) {
    q = ''; area = ''; sceneFilter = '';
    v.sheet.querySelector('#tagQ').value = '';
    v.sheet.querySelector('#tagArea').value = '';
    v.sceneSel.value = '';
    refilter(v);
  }

  // ---------- baris detail ----------
  function setOpen(v, r, open) {
    r.more.hidden = !open;
    const b = r.tr.querySelector('[data-more]');
    b.setAttribute('aria-expanded', String(open));
    b.innerHTML = atlasIcon(open ? 'chevron-down' : 'chevron-right', 14);
    if (open) v.opened.add(r); else v.opened.delete(r);
  }
  function closeAll(v) {
    [...v.opened].forEach((r) => setOpen(v, r, false));
  }
  function toggleMore(v, btn) {
    const r = v.byId.get(Number(btn.dataset.more));
    if (!r || !r.more) return;
    if (!r.built) { r.more.innerHTML = detailHtml(r.t); r.built = true; }
    setOpen(v, r, r.more.hidden);
  }

  // ---------- staging ----------
  function updateStage(sheet) {
    const bar = sheet.querySelector('#stageBar');
    bar.hidden = !count();
    sheet.querySelector('#stageCount').textContent = atlasPlural(count(), 'unsaved change', 'unsaved changes');
  }

  function stage(v, inp) {
    const r = v.byId.get(Number(inp.dataset.edit));
    if (!r) return;
    const t = r.t, k = inp.dataset.k;
    edits[t.id] = edits[t.id] || {};
    if (String(inp.value) === String(t[k] ?? '')) delete edits[t.id][k]; else edits[t.id][k] = inp.value;
    if (!Object.keys(edits[t.id]).length) delete edits[t.id];
    inp.classList.toggle('changed', !!(edits[t.id] && k in edits[t.id]));
    updateStage(v.sheet);
  }

  // Kembalikan sel bertanda .changed ke nilai asli (sama dengan render baru tanpa draf).
  function resetRow(r) {
    [r.tr, r.built ? r.more : null].forEach((el) => {
      if (!el) return;
      el.querySelectorAll('.changed').forEach((c) => {
        const orig = r.t[c.dataset.k] || '';
        if (c.tagName === 'SELECT') {
          const want = orig || ATLAS_TAG_ICON_DEFAULT;
          c.value = want;
          if (c.value !== want) c.selectedIndex = 0;
        } else c.value = orig;
        c.classList.remove('changed');
      });
    });
  }

  async function uploadDatasheet(v, inp) {
    const file = inp.files[0]; if (!file) return;
    const r = v.byId.get(Number(inp.dataset.dsUp));
    if (!r) return;
    const t = r.t;
    const up = await atlasApi('tagController.php', { method: 'POST', form: { action: 'upload_datasheet' }, files: { datasheet: file } });
    if (!atlasToast.respond(up)) { inp.value = ''; return; }
    const res = await atlasApi('tagController.php', { method: 'POST', json: { action: 'bulk_update', updates: [{ id: t.id, datasheet_url: up.path }] } });
    if (res.status !== 'success') { atlasToast.respond(res); return; }
    if (t.datasheet_url && String(t.datasheet_url).startsWith('idb:')) await AtlasStore.deleteBlob(t.datasheet_url);
    await AtlasShell.dataChanged();
    AtlasShell.refresh();
  }

  // Listener dipasang sekali per kunjungan. Router mengganti #appSheet dengan elemen baru setiap pindah rute,
  // jadi listener delegasi di lembar lama ikut terbuang.
  function wire(v) {
    const { sheet, tags } = v;
    sheet.addEventListener('click', (e) => {
      if (view !== v || !(e.target instanceof Element)) return;
      const more = e.target.closest('[data-more]');
      if (more) { toggleMore(v, more); return; }
      // Tanpa preventDefault: href="#viewer" tetap membuka Viewer sesudah antrean diisi.
      const open = e.target.closest('[data-open-tag]');
      if (open) AtlasViewer.queue({ sceneId: Number(open.dataset.scene), select: { kind: 'tag', id: Number(open.dataset.openTag) } });
    });
    // Input teks memakai 'input', select memakai 'change' (seperti listener per sel dulu).
    sheet.addEventListener('input', (e) => {
      const el = e.target;
      if (view === v && el instanceof Element && el.tagName !== 'SELECT' && el.matches('[data-edit]')) stage(v, el);
    });
    sheet.addEventListener('change', (e) => {
      const el = e.target;
      if (view !== v || !(el instanceof Element)) return;
      if (el.tagName === 'SELECT' && el.matches('[data-edit]')) stage(v, el);
      else if (el.matches('[data-ds-up]')) uploadDatasheet(v, el);
    });
    const qi = sheet.querySelector('#tagQ');
    qi.oninput = () => {
      q = qi.value;
      // Tabel bisa berisi ratusan tag; tunda filter sampai ketukan berhenti.
      clearTimeout(qTimer);
      qTimer = setTimeout(() => refilter(v), 200);
    };
    sheet.querySelector('#tagArea').onchange = (e) => { area = e.target.value; refilter(v); };
    v.sceneSel.onchange = (e) => { sceneFilter = e.target.value; refilter(v); };
    sheet.querySelector('#stageDiscard').onclick = () => {
      const ids = Object.keys(edits);
      edits = {};
      ids.forEach((id) => { const r = v.byId.get(Number(id)); if (r) resetRow(r); });
      closeAll(v);
      updateStage(sheet);
      atlasToast.info('Changes discarded.');
    };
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
        { key: 'label', label: 'Tag' }, { key: 'description', label: 'Description' }, { key: 'scene_code', label: 'Scene' }, { key: 'equipment_id', label: 'Equipment ID' },
        { key: 'manufacturer', label: 'Manufacturer' }, { key: 'model', label: 'Model' }, { key: 'spec', label: 'Specification' }, { key: 'location', label: 'Location' },
        { key: 'install_date', label: 'Install date' }, { key: 'pi_tag', label: 'PI point' }, { key: 'pi_unit', label: 'PI unit' },
        { key: 'icon', label: 'Icon' }, { key: 'link', label: 'Link' }, { key: 'pi_var_name', label: 'PI variable' }, { key: 'pi_stale_minutes', label: 'PI stale limit (minutes)' },
        { label: 'Datasheet', value: (t) => (t.datasheet_url ? (String(t.datasheet_url).startsWith('idb:') ? 'uploaded' : t.datasheet_url) : '') },
      ];
      atlasDownload('equipment-tags.csv', atlasCsv(tags, cols));
      atlasToast.success(`Equipment tags downloaded successfully (${atlasPlural(tags.length, 'row', 'rows')}).`);
    };
  }

  // Hentikan baris bertahap dan lepas indeks baris kunjungan aktif.
  function teardown() {
    const v = view;
    view = null;
    if (!v) return;
    stopRows(v);
    v.recs = [];
    v.byId.clear();
    v.opened.clear();
  }

  AtlasShell.register('tag', {
    render,
    unmount() { stopPiRefresh(); clearTimeout(qTimer); teardown(); piCache = {}; piCfg = null; piError = ''; allTags = []; },
  });
})();
