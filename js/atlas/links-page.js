// ==========================================
// TAUTAN SCENE (setara halaman Nav Links aplikasi, komposisi baru): pertanyaan layar = "Bisakah setiap scene
// dicapai dan ditinggalkan?". Hitungan keluar/masuk dan catatan dihitung dari navLinkController.
// Data nyata ratusan scene dan tautan, jadi:
// - hitungan keluar/masuk dibaca dari indeks Map yang dibangun sekali per perubahan data (bukan links.filter
//   untuk setiap scene di setiap render);
// - ganti pilihan hanya membangun ulang tombol aksi, panel detail, dan aria-current dua baris; tabel tetap;
// - klik/Enter baris dan tombol detail memakai delegasi event (bukan dua listener per baris);
// - daftar panjang: baris pertama ikut render awal, sisanya ditambahkan satu potongan per frame;
// - opsi filter Scene diisi penuh saat kontrolnya difokus atau ditekan;
// - tag dan observation hanya dipakai tanda pita cakrawala, jadi tabel dilukis tanpa menunggu keduanya.
// ==========================================
(() => {
  // Sengaja bertahan antar-kunjungan: pilihan, filter area/scene, dan kata cari.
  let sel = null, area = '', sceneFilter = '', q = '';
  // Kunjungan aktif (elemen, data, timer, pita); dilepas oleh unmount().
  let view = null;
  const NONE = [];
  // Di atas PROGRESSIVE_MIN scene, render awal hanya FIRST_ROWS baris (sudah memenuhi layar) dan sisanya
  // menyusul CHUNK_ROWS baris per frame. Potongan besar dan sedikit: setiap frame menata ulang tabel.
  const PROGRESSIVE_MIN = 150, FIRST_ROWS = 60, CHUNK_ROWS = 290;
  const areaName = (x) => x.area || 'No area';
  const pushTo = (map, key, item) => { const list = map.get(key); if (list) list.push(item); else map.set(key, [item]); };

  async function render(sheet, ctx) {
    const live = () => sheet.isConnected && (!ctx || ctx.isCurrent());
    // Keempat permintaan berangkat bersamaan seperti sebelumnya. php -S melayaninya bergiliran, jadi tabel
    // (cukup scene + tautan) dilukis dulu; tanda tag/observation pada pita menyusul saat keduanya tiba.
    const scenesReq = atlasApi('getScenes.php');
    const linksReq = atlasApi('navLinkController.php?all=1');
    const marksReq = Promise.all([atlasApi('tagController.php?all=1'), atlasApi('observationController.php')]);
    const [sc, ln] = await Promise.all([scenesReq, linksReq]);
    if (!live()) return;
    const data = { scenes: atlasRequire(sc).slice().sort((a, b) => a.id - b.id), links: atlasRequire(ln), tags: NONE, obs: NONE };
    const v = paint(sheet, ctx, data);
    const [tg, ob] = await marksReq;
    if (!live()) return;
    try {
      data.tags = atlasRequire(tg);
      data.obs = atlasRequire(ob);
    } catch (e) {
      // Router mengganti isi lembar dengan pesan galat; hentikan baris bertahap dan pita lebih dulu.
      teardown();
      throw e;
    }
    indexMarks(data);
    if (view === v) drawHorizon(v);
  }

  // ---------- indeks data ----------
  function index(data) {
    const outBy = new Map(), inBy = new Map(), byId = new Map(), pos = new Map();
    data.scenes.forEach((s, i) => { byId.set(s.id, s); pos.set(s.id, i); });
    for (const l of data.links) { pushTo(outBy, l.scene_id, l); pushTo(inBy, l.target_scene_id, l); }
    const areaOf = (id) => areaName(byId.get(id) || {});
    const areas = [...new Set(data.scenes.map(areaName))];
    // Area pulau = area yang tidak punya satu pun tautan ke/dari area lain.
    let islands = [];
    if (areas.length > 1) {
      const cross = new Set();
      for (const l of data.links) {
        const a = areaOf(l.scene_id), b = areaOf(l.target_scene_id);
        if (a !== b) { cross.add(a); cross.add(b); }
      }
      islands = areas.filter((a) => !cross.has(a));
    }
    // Teks cari sama dengan data-q baris: scene_id, judul, area.
    const keys = data.scenes.map((x) => [x.scene_id, x.title, areaName(x)].join(' ').toLowerCase());
    data.idx = { ...(data.idx || {}), outBy, inBy, byId, pos, areas, islands, islandSet: new Set(islands), keys };
    if (!data.idx.tagsBy) indexMarks(data);
  }
  function indexMarks(data) {
    const tagsBy = new Map(), obsBy = new Map();
    for (const t of data.tags) pushTo(tagsBy, t.scene_id, t);
    for (const o of data.obs) pushTo(obsBy, o.scene_id, o);
    data.idx.tagsBy = tagsBy;
    data.idx.obsBy = obsBy;
  }
  const outOf = (idx, id) => idx.outBy.get(id) || NONE;
  const inOf = (idx, id) => idx.inBy.get(id) || NONE;
  function rowCells(x, idx) {
    const o = outOf(idx, x.id).length, i = inOf(idx, x.id).length;
    const note = !o ? '<span class="neg">No outgoing links</span>' : !i ? '<span class="neg">No incoming links</span>' : idx.islandSet.has(areaName(x)) ? '<span class="muted">Only within area</span>' : '';
    return { o, i, note };
  }

  // ---------- potongan HTML ----------
  // Kode scene membuka scene itu di Viewer; antrean diisi di onClick.
  const sceneLink = (id, code) => `<a class="plate plate-link" href="#viewer" data-open-scene="${id}" title="Open in Viewer">${escapeHtml(code)}</a>`;
  function rowHtml(x, idx) {
    const { o, i, note } = rowCells(x, idx);
    return `<tr class="row-link" tabindex="0" data-sel="${x.id}" data-q="${escapeHtml([x.scene_id, x.title, areaName(x)].join(' '))}" data-area="${escapeHtml(areaName(x))}" aria-current="${x.id === sel}"><td>${sceneLink(x.id, x.scene_id)} <span style="margin-left:8px">${escapeHtml(x.title)}</span></td><td class="num">${o}</td><td class="num">${i}</td><td>${note}</td></tr>`;
  }
  function subHtml(data) {
    const { scenes, links, idx } = data;
    const deadEnds = scenes.filter((s) => !idx.outBy.has(s.id));
    const unreachable = scenes.filter((s) => !idx.inBy.has(s.id));
    // Daftar scene bisa ratusan; ringkas agar kalimat pembuka tidak mendorong tabel keluar layar.
    const names = (arr) => (arr.length > 4
      ? `${arr.slice(0, 4).map((s) => escapeHtml(s.scene_id)).join(', ')} and ${atlasPlural(arr.length - 4, 'other scene', 'other scenes')}`
      : arr.map((s) => escapeHtml(s.scene_id)).join(', '));
    const notes = [];
    if (deadEnds.length) notes.push(`<strong>${names(deadEnds)} ${deadEnds.length === 1 ? 'has' : 'have'} no outgoing links.</strong>`);
    if (unreachable.length) notes.push(`<strong>${names(unreachable)} cannot be reached.</strong>`);
    if (idx.islands.length) notes.push(`Area ${idx.islands.map((a) => escapeHtml(a.toLowerCase())).join(' and ')} ${idx.islands.length === 1 ? 'is' : 'are'} not connected to other areas yet.`);
    return `${atlasPlural(links.length, 'link', 'links')} between ${atlasPlural(scenes.length, 'scene', 'scenes')}. ${notes.join(' ') || 'Every scene can be reached and left.'}`;
  }
  function actionsHtml(s) {
    return AtlasShell.canWrite() && s ? `<button type="button" class="btn primary" id="linkAdd" data-requires="write">Add link from ${escapeHtml(s.scene_id)}</button>` : '';
  }
  function detailHtml(s, idx) {
    const write = AtlasShell.canWrite();
    const outs = outOf(idx, s.id), ins = inOf(idx, s.id);
    return `
          <div class="head">
            <div class="sel-kind">${sceneLink(s.id, s.scene_id)}<span class="muted">${escapeHtml(areaName(s))}</span></div>
            <h2 id="h-tl">${escapeHtml(s.title)}</h2>
          </div>
          <div class="body">
            <div id="tlHorizon"></div>
            <div><h3 class="section-title">Out of this scene</h3>
              ${outs.length ? `<div class="scroll-5-table"><table class="data"><thead><tr><th>Arrow label</th><th>Target</th><th class="num">Yaw</th><th></th></tr></thead><tbody>${outs.map((l) => `<tr><td>${escapeHtml(l.label || '-')}</td><td>${sceneLink(l.target_scene_id, l.target_scene_name)}</td><td class="num">${Math.round(l.yaw)}°</td>
                <td class="row-acts">${write ? `<button type="button" class="btn sm text" data-edit-link="${l.id}" data-requires="write">Edit</button><button type="button" class="btn sm text danger" data-del-link="${l.id}" data-requires="write">Delete</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
              : `<div class="empty"><span class="grow">No outgoing arrows yet. People who enter ${escapeHtml(s.scene_id)} must use the scene list to move on.</span></div>`}
            </div>
            <div><h3 class="section-title">Into this scene</h3>
              ${ins.length ? `<div class="scroll-5-table"><table class="data"><thead><tr><th>From</th><th>Arrow label</th></tr></thead><tbody>${ins.map((l) => `<tr><td>${sceneLink(l.scene_id, l.scene_code)}</td><td>${escapeHtml(l.label || '-')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No scene links here yet.</p>'}
            </div>
          </div>
        `;
  }
  const optionHtml = (x) => `<option value="${x.id}" ${String(x.id) === sceneFilter ? 'selected' : ''}>${escapeHtml(x.scene_id)} ${escapeHtml(x.title || '')}</option>`;
  // full = false: hanya 'All scenes' + scene terpilih (daftar lengkap diisi saat kontrol difokus/ditekan).
  function sceneOptionsHtml(data, full) {
    if (!full) {
      const picked = sceneFilter ? data.idx.byId.get(Number(sceneFilter)) : null;
      return `<option value="">All scenes</option>${picked ? optionHtml(picked) : ''}`;
    }
    return `<option value="">All scenes</option>${data.scenes.filter((x) => !area || areaName(x) === area).map(optionHtml).join('')}`;
  }

  // ---------- render penuh (sekali per kunjungan) ----------
  function paint(sheet, ctx, data) {
    teardown();
    index(data);
    const { scenes, idx } = data;
    if (!idx.byId.has(sel)) sel = (scenes.find((s) => !idx.outBy.has(s.id)) || scenes[0] || {}).id ?? null;
    if (area && !idx.areas.includes(area)) area = '';
    if (sceneFilter) {
      const picked = idx.byId.get(Number(sceneFilter));
      if (!picked || (area && areaName(picked) !== area)) sceneFilter = '';
    }
    const s = idx.byId.get(sel);
    const firstRows = scenes.length > PROGRESSIVE_MIN ? scenes.slice(0, FIRST_ROWS) : scenes;
    sheet.innerHTML = `<div class="view page-view">
      <section class="page-head">
        <div class="title-row">
          <div><h1>Scene links</h1><p class="sub">${subHtml(data)}</p></div>
          <div class="actions">${actionsHtml(s)}</div>
        </div>
        ${scenes.length ? `<div class="toolbar">
          <div class="filter">${atlasIcon('cari')}<label class="sr" for="linkQ">Search scenes</label><input id="linkQ" placeholder="Search ID, title, or area" value="${escapeHtml(q)}" autocomplete="off"></div>
          <label class="sr" for="linkArea">Area</label>
          <select class="select" id="linkArea"><option value="">All areas</option>${idx.areas.map((a) => `<option ${area === a ? 'selected' : ''}>${escapeHtml(a)}</option>`).join('')}</select>
          <label class="sr" for="linkScene">Scene</label>
          <select class="select" id="linkScene">${sceneOptionsHtml(data, false)}</select>
          <span class="grow"></span><span class="count" id="linkCount">${atlasPlural(scenes.length, 'scene', 'scenes')}</span>
        </div>` : ''}
      </section>
      ${scenes.length ? `<div class="split pane-split links-split">
        <section class="page-table links-table" aria-label="Scene list and link counts">
          <table class="data" id="linkTable"><thead><tr><th>Scene</th><th class="num">Out</th><th class="num">In</th><th>Notes</th></tr></thead><tbody>${firstRows.map((x) => rowHtml(x, idx)).join('')}</tbody></table>
          <p class="muted small" id="linkNoMatch" hidden>No scenes match the search.</p>
        </section>
        ${s ? `<article class="detail" aria-labelledby="h-tl">${detailHtml(s, idx)}</article>` : ''}
      </div>` : '<div class="empty"><span class="grow">No scenes yet, so no links yet.</span></div>'}
    </div>`;
    const v = view = { sheet, ctx, data, tbody: null, hits: null, hz: null, hzEl: null, frame: 0, timer: 0 };
    drawHorizon(v);
    const root = sheet.firstElementChild;
    root.addEventListener('click', (e) => onClick(v, e));
    const table = sheet.querySelector('#linkTable');
    if (!table) return v;
    v.tbody = table.tBodies[0];
    table.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const tr = e.target.closest('tr[data-sel]');
      // Enter pada kode scene milik tautannya sendiri, bukan memilih baris.
      if (!tr || !v.tbody.contains(tr) || e.target.closest('a')) return;
      e.preventDefault();
      select(v, Number(tr.dataset.sel));
    });

    const linkQ = sheet.querySelector('#linkQ');
    const linkArea = sheet.querySelector('#linkArea');
    const linkScene = sheet.querySelector('#linkScene');
    let filled = false;
    const fill = () => { if (filled) return; filled = true; linkScene.innerHTML = sceneOptionsHtml(data, true); };
    // Daftar lengkap (bisa ratusan scene) baru diisi saat dropdown dibuka (combo.js).
    linkScene.addEventListener('atlas-combo-open', fill);
    linkQ.oninput = () => { q = linkQ.value; applyFilter(v); };
    linkArea.onchange = () => {
      area = linkArea.value;
      const picked = data.idx.byId.get(Number(sceneFilter));
      if (sceneFilter && area && (picked?.area || 'No area') !== area) sceneFilter = '';
      filled = false;
      linkScene.innerHTML = sceneOptionsHtml(data, false);
      applyFilter(v);
    };
    linkScene.onchange = () => {
      sceneFilter = linkScene.value;
      if (sceneFilter && Number(sceneFilter) !== sel) select(v, Number(sceneFilter));
      applyFilter(v);
    };
    applyFilter(v);
    if (v.tbody.rows.length < scenes.length) nextRows(v);
    return v;
  }

  // Satu potongan baris per frame: rAF lalu setTimeout = sesudah frame sebelumnya dilukis.
  function nextRows(v) {
    v.frame = requestAnimationFrame(() => {
      v.frame = 0;
      v.timer = setTimeout(() => { v.timer = 0; appendRows(v); }, 0);
    });
  }
  function appendRows(v) {
    if (view !== v || !v.tbody.isConnected) return;
    const { scenes, idx } = v.data;
    const from = v.tbody.rows.length, to = Math.min(scenes.length, from + CHUNK_ROWS);
    let html = '';
    for (let i = from; i < to; i++) html += rowHtml(scenes[i], idx);
    v.tbody.insertAdjacentHTML('beforeend', html);
    hideRows(v, from);
    if (to < scenes.length) nextRows(v);
  }

  // ---------- filter ----------
  // Cocok/tidak dihitung dari data (urutan baris = urutan data.scenes), jadi hitungan "N of M scenes" benar
  // walau baris bertahap belum semuanya ada.
  function applyFilter(v) {
    const { scenes, idx } = v.data;
    const needle = q.trim().toLowerCase();
    const hits = v.hits = new Uint8Array(scenes.length);
    let shown = 0;
    for (let i = 0; i < scenes.length; i++) {
      const x = scenes[i];
      const hit = (!needle || idx.keys[i].includes(needle)) && (!area || areaName(x) === area) && (!sceneFilter || String(x.id) === sceneFilter);
      if (hit) { hits[i] = 1; shown++; }
    }
    hideRows(v, 0);
    v.sheet.querySelector('#linkNoMatch').hidden = shown > 0;
    v.sheet.querySelector('#linkCount').textContent = `${shown} of ${atlasPlural(scenes.length, 'scene', 'scenes')}`;
  }
  function hideRows(v, from) {
    const rows = v.tbody.rows;
    for (let i = from; i < rows.length; i++) {
      const hide = !v.hits[i];
      if (rows[i].hidden !== hide) rows[i].hidden = hide;
    }
  }

  // ---------- pilihan dan panel detail ----------
  const rowOf = (v, id) => { const i = v.data.idx.pos.get(id); return i === undefined ? null : v.tbody?.rows[i] || null; };
  function select(v, id) {
    if (sel === id) return;
    rowOf(v, sel)?.setAttribute('aria-current', 'false');
    sel = id;
    rowOf(v, sel)?.setAttribute('aria-current', 'true');
    showSelection(v);
  }
  function showSelection(v) {
    const s = v.data.idx.byId.get(sel);
    const actions = v.sheet.querySelector('.page-head .actions');
    if (actions) actions.innerHTML = actionsHtml(s);
    const detail = v.sheet.querySelector('.links-split .detail');
    if (detail && s) detail.innerHTML = detailHtml(s, v.data.idx);
    drawHorizon(v);
  }
  function drawHorizon(v) {
    const el = v.sheet.querySelector('#tlHorizon');
    const s = v.data.idx.byId.get(sel);
    // Panel detail dibangun ulang = elemen pita baru: lepas ResizeObserver dan listener pita lama.
    if (v.hz && v.hzEl !== el) { v.hz.destroy(); v.hz = null; v.hzEl = null; }
    if (!el || !s) return;
    const idx = v.data.idx;
    v.hz = atlasHorizon(el, { marks: [
      ...(idx.tagsBy.get(s.id) || NONE).map((t) => ({ kind: 'tag', yaw: Number(t.yaw), label: t.label })),
      ...(idx.obsBy.get(s.id) || NONE).filter((o) => o.status !== 'Closed').map((o) => ({ kind: 'obs', yaw: Number(o.yaw), label: o.title, status: ATLAS_STATUS_KEY[o.status] || 'open' })),
      ...outOf(idx, s.id).map((l) => ({ kind: 'link', yaw: Number(l.yaw), label: l.label })),
    ], fov: { yaw: Number(s.default_yaw || 0), width: 90 }, northOffset: s.north_offset, big: true, label: `Positions of tags, observations, and link arrows in ${s.scene_id}` });
    v.hzEl = el;
  }

  function onClick(v, e) {
    const t = e.target;
    // Tanpa preventDefault: href="#viewer" tetap membuka Viewer sesudah antrean diisi.
    const open = t.closest('[data-open-scene]');
    if (open) { AtlasViewer.queue({ sceneId: Number(open.dataset.openScene) }); return; }
    const tr = t.closest('tr[data-sel]');
    if (tr && v.tbody && v.tbody.contains(tr)) { select(v, Number(tr.dataset.sel)); return; }
    if (t.closest('#linkAdd')) { AtlasViewer.queue({ sceneId: sel, mode: 'link' }); location.hash = '#viewer'; return; }
    const edit = t.closest('[data-edit-link]');
    if (edit) { AtlasViewer.queue({ sceneId: sel, editLink: Number(edit.dataset.editLink) }); location.hash = '#viewer'; return; }
    const del = t.closest('[data-del-link]');
    if (del) deleteLink(v, Number(del.dataset.delLink));
  }

  async function deleteLink(v, id) {
    const l = v.data.links.find((x) => x.id === id);
    if (!l) return;
    const ok = await atlasConfirm({ title: 'Delete link?', message: `Arrow "${l.label || 'no label'}" from ${l.scene_code} to ${l.target_scene_name} will be deleted.`, confirmText: 'Delete link', danger: true });
    if (!ok) return;
    const r = await atlasApi('navLinkController.php', { method: 'DELETE', form: { id: String(l.id) } });
    if (atlasToast.respond(r)) {
      v.data.links = v.data.links.filter((link) => link.id !== l.id);
      if (view === v && v.sheet.isConnected) linksChanged(v);
      await AtlasShell.dataChanged();
    }
  }

  // Sesudah hapus: indeks ulang, lalu perbarui panel + pita dulu (sebelum tabel disentuh, supaya pengukuran
  // lebar pita tidak menata ulang tabel), kalimat pembuka, dan hanya sel baris yang nilainya berubah.
  function linksChanged(v) {
    const before = v.data.idx;
    index(v.data);
    const { scenes, idx } = v.data;
    if (!idx.byId.has(sel)) sel = (scenes.find((s) => !idx.outBy.has(s.id)) || scenes[0] || {}).id ?? null;
    showSelection(v);
    const sub = v.sheet.querySelector('.page-head .sub');
    if (sub) sub.innerHTML = subHtml(v.data);
    const rows = v.tbody ? v.tbody.rows : [];
    for (let i = 0; i < rows.length; i++) {
      const was = rowCells(scenes[i], before), now = rowCells(scenes[i], idx);
      const c = rows[i].cells;
      if (was.o !== now.o) c[1].textContent = String(now.o);
      if (was.i !== now.i) c[2].textContent = String(now.i);
      if (was.note !== now.note) c[3].innerHTML = now.note;
      const cur = String(scenes[i].id === sel);
      if (rows[i].getAttribute('aria-current') !== cur) rows[i].setAttribute('aria-current', cur);
    }
  }

  // Hentikan baris bertahap dan lepas pita cakrawala (ResizeObserver + listener) kunjungan aktif.
  function teardown() {
    const v = view;
    view = null;
    if (!v) return;
    if (v.frame) cancelAnimationFrame(v.frame);
    if (v.timer) clearTimeout(v.timer);
    if (v.hz) v.hz.destroy();
    v.hz = null;
  }

  AtlasShell.register('tautan', { render, unmount: teardown });
})();
