// ==========================================
// LAYAR SCENE (setara partials/configPage.php + scene-management.js + image-preview.js aplikasi).
// Scene baru dari foto 360° milik pengguna: rasio 2:1 diperiksa, foto yang lebih lebar dari batas tekstur
// kartu grafis diperkecil, EXIF (GPS, tanggal) hanya dipakai lewat tombol "Pakai data file".
// ==========================================

// Batas lebar tekstur WebGL laptop ini (dibatasi 16384). window.__atlasMaxTexture untuk uji.
function atlasMaxTexture() {
  if (window.__atlasMaxTexture) return window.__atlasMaxTexture;
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    return Math.min(gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 4096, 16384);
  } catch (e) { return 4096; }
}

// Memeriksa dan menyiapkan file panorama. Melempar Error dengan pesan untuk pengguna.
async function atlasPreparePanorama(file) {
  const ext = String(file.name || '').toLowerCase().split('.').pop();
  if (!['jpg', 'jpeg', 'png'].includes(ext) || (file.type && !/^image\/(jpeg|png)$/.test(file.type))) throw new Error('Invalid file format. Only JPG, JPEG, and PNG are allowed. (Code E-008)');
  if (file.size > 50 * 1024 * 1024) throw new Error('Panorama files can be at most 50 MB. (Code E-008)');
  let bmp;
  try { bmp = await createImageBitmap(file); } catch (e) { throw new Error('This file cannot be read as an image. Choose a JPG or PNG photo. (Code E-008)'); }
  const width = bmp.width, height = bmp.height;
  if (Math.abs(width / height - 2) > 0.02) { bmp.close(); throw new Error(`The photo must be a 360° equirectangular panorama with a 2:1 ratio. This photo is ${width} × ${height}. (Code E-008)`); }
  const max = atlasMaxTexture();
  if (width <= max) { bmp.close(); return { blob: file, width, height, downscaled: false, originalWidth: width, originalHeight: height }; }
  const w = max, h = Math.round(max / 2);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.92));
  const name = String(file.name).replace(/\.[^.]+$/, '') + '.jpg';
  return { blob: new File([blob], name, { type: 'image/jpeg' }), width: w, height: h, downscaled: true, originalWidth: width, originalHeight: height };
}

(() => {
  let sel = null;           // id scene terpilih, atau 'new'
  let prepared = null;      // hasil atlasPreparePanorama untuk file yang dipilih
  // Baca GPS & tanggal (setara image-preview.js aplikasi): file terakhir yang dipilih, hasil EXIF yang menunggu diterapkan.
  let lastFile = null, pendingExif = null, readToken = 0;
  let pickerMap = null, pickerPin = null;   // peta pemilih koordinat (setara map-picker.js aplikasi)
  let flashHint = null;                     // pesan EXIF yang ditampilkan lagi setelah halaman dirender ulang
  let sq = '';                              // pencarian daftar scene
  // Formulir tag/temuan/tautan yang sedang terbuka di bawah formulir scene. Tetap ada saat pengguna pindah
  // ke Viewer untuk memilih titik, lalu dipulihkan saat kembali: { sceneId, kind, item, values, pos, media, dirty }.
  let entityDraft = null;
  let horizonRef = null;
  let sceneDraft = null, rememberDraft = null, previewUrl = null, exifController = null;
  let generation = 0, fileToken = 0;
  const revokePreview = () => { if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = null; };
  let data = { scenes: [], tags: [], links: [], obs: [] };
  const EF = AtlasEntityForms;
  const n = (v) => (v === null || v === undefined ? '' : String(v));

  async function load() {
    const [s, t, l, o] = await Promise.all([atlasApi('getScenes.php'), atlasApi('tagController.php?all=1'), atlasApi('navLinkController.php?all=1'), atlasApi('observationController.php')]);
    return {
      scenes: atlasRequire(s).slice().sort((a, b) => a.id - b.id),
      tags: atlasRequire(t), links: atlasRequire(l), obs: atlasRequire(o),
    };
  }
  const counts = (id) => ({
    tags: data.tags.filter((t) => t.scene_id === id).length,
    links: data.links.filter((l) => l.scene_id === id || l.target_scene_id === id).length,
    obs: data.obs.filter((o) => o.scene_id === id).length,
  });

  function listHtml() {
    const needle = sq.trim().toLowerCase();
    const shown = data.scenes.filter((s) => !needle || [s.scene_id, s.title, s.area].some((v) => String(v || '').toLowerCase().includes(needle)));
    if (!shown.length) return `<p class="muted small">No scenes match "${escapeHtml(sq.trim())}".</p><button type="button" class="btn sm" id="sceneQClear">Clear search</button>`;
    const areas = [...new Set(shown.map((s) => s.area || 'No area'))];
    return areas.map((a) => `<div class="grp">${escapeHtml(a)}</div>${shown.filter((s) => (s.area || 'No area') === a).map((s) => `
      <a href="#scene" data-pick="${s.id}" aria-current="${String(s.id) === String(sel)}"><span class="t"><span class="plate">${escapeHtml(s.scene_id)}</span><span>${escapeHtml(s.title)}</span></span>${s.north_offset === null ? '<span class="flag">No north</span>' : ''}</a>`).join('')}`).join('');
  }

  function subHtml(s) {
    if (!s) return 'Upload a 360 equirectangular photo (2:1 ratio), then fill in the scene data.';
    if (s.north_offset === null) return '<strong>North direction not set,</strong> so the Viewer compass and the map sector do not appear yet.';
    const c = counts(s.id);
    return `${atlasPlural(c.tags, 'tag', 'tags')}, ${atlasPlural(c.links, 'link', 'links')}, and ${atlasPlural(c.obs, 'observation', 'observations')} in this scene.`;
  }
  const marksFor = (s) => (s ? [
    ...data.tags.filter((t) => t.scene_id === s.id).map((t) => ({ kind: 'tag', yaw: Number(t.yaw), label: t.label })),
    ...data.obs.filter((o) => o.scene_id === s.id && o.status !== 'Closed').map((o) => ({ kind: 'obs', yaw: Number(o.yaw), label: o.title, status: ATLAS_STATUS_KEY[o.status] || 'open' })),
    ...data.links.filter((l) => l.scene_id === s.id).map((l) => ({ kind: 'link', yaw: Number(l.yaw), label: l.label })),
  ] : []);

  // ---------- tag, temuan, dan tautan scene ini (setara seksi Tag, Observation, dan Nav Link di Config lama) ----------
  function entitiesHtml(s) {
    if (!s) return '<p class="muted" id="seNote">Save the scene first to add tags, observations, and links.</p>';
    const tags = data.tags.filter((t) => t.scene_id === s.id);
    const obs = data.obs.filter((o) => o.scene_id === s.id);
    const links = data.links.filter((l) => l.scene_id === s.id);
    const deg = (v) => `${Math.round(Number(v))}°`;
    const acts = (kind, x, name) => `<td class="num se-acts"><button type="button" class="btn sm text" data-se-edit="${kind}:${x.id}" aria-label="Edit ${escapeHtml(name)}">Edit</button><button type="button" class="btn sm text danger" data-se-del="${kind}:${x.id}" aria-label="Delete ${escapeHtml(name)}">Delete</button></td>`;
    const sec = (id, kind, newId, title, add, rows, empty) => `<section class="se-sec" id="${id}" aria-labelledby="${id}-h">
      <div class="list-head"><h2 class="section-title" id="${id}-h">${title}</h2><button type="button" class="btn sm" id="${newId}" data-requires="write">${add}</button></div>
      ${rows || `<p class="muted small">${empty}</p>`}<div class="se-slot" data-slot="${kind}"></div></section>`;
    return sec('seTags', 'tag', 'seTagNew', 'Tags in this scene', 'Add tag', tags.length ? `<table class="data"><thead><tr><th>Tag number</th><th>PI point</th><th class="num">Yaw</th><th class="num"><span class="sr">Actions</span></th></tr></thead><tbody>${tags.map((t) => `<tr>
        <td><a class="link cell-truncate" href="#viewer" data-se-open="tag:${t.id}" title="Open in Viewer">${escapeHtml(t.label)}</a>${t.description ? `<span class="line2">${escapeHtml(t.description)}</span>` : ''}</td>
        <td>${t.pi_tag ? `<code class="id">${escapeHtml(t.pi_tag)}</code>` : '<span class="dash">-</span>'}</td><td class="num">${deg(t.yaw)}</td>${acts('tag', t, t.label)}</tr>`).join('')}</tbody></table>` : '', 'No tags in this scene yet.')
      + sec('seObs', 'obs', 'seObsNew', 'Observations in this scene', 'Add observation', obs.length ? `<table class="data"><thead><tr><th>Observation</th><th>Status</th><th class="num">Due</th><th class="num"><span class="sr">Actions</span></th></tr></thead><tbody>${obs.map((o) => `<tr>
        <td><a class="link cell-truncate" href="#viewer" data-se-open="obs:${o.id}" title="Open in Viewer">${escapeHtml(o.title)}</a><span class="line2">${atlasObsTypeHtml(o.type)}${o.pic ? '<span class="meta-part">' + escapeHtml(o.pic) + '</span>' : ''}</span></td>
        <td><span class="status ${atlasStatusClass(o.status)}">${escapeHtml(atlasStatusLabel[o.status])}</span></td>
        <td class="num">${o.due_date ? escapeHtml(atlasFmt.dateShort(o.due_date)) : '<span class="dash">-</span>'}</td>${acts('obs', o, o.title)}</tr>`).join('')}</tbody></table>` : '', 'No observations in this scene yet.')
      + sec('seLinks', 'link', 'seLinkNew', 'Links from this scene', 'Add link', links.length ? `<table class="data"><thead><tr><th>Target</th><th>Arrow label</th><th class="num">Yaw</th><th class="num"><span class="sr">Actions</span></th></tr></thead><tbody>${links.map((l) => `<tr>
        <td><a class="plate plate-link" href="#viewer" data-se-open="link:${l.id}" title="Open in Viewer">${escapeHtml(l.target_scene_name)}</a></td><td>${l.label ? escapeHtml(l.label) : '<span class="dash">-</span>'}</td>
        <td class="num">${deg(l.yaw)}</td>${acts('link', l, l.label || 'link to ' + l.target_scene_name)}</tr>`).join('')}</tbody></table>` : '', 'No links from this scene yet.');
  }

  function formHtml(s) {
    const isNew = !s;
    const areas = [...new Set(data.scenes.map((x) => x.area).filter(Boolean))];
    const field = (id, label, value, attrs = '', hint = '') => `<div class="field"><label for="${id}">${label}</label><input class="input" id="${id}" value="${escapeHtml(value)}" ${attrs}>${hint ? `<span class="hint" id="${id}-h">${hint}</span>` : ''}</div>`;
    return `<form id="sceneForm" novalidate>
      <div class="title-row">
        <div><div class="crumb"><span>Scene</span><span>/</span><span>${escapeHtml(s ? s.area || 'No area' : 'New')}</span></div>
          <div class="title-line"><h1>${isNew ? 'New scene' : `${escapeHtml(s.title)}`}</h1>${isNew ? '' : `<span class="plate">${escapeHtml(s.scene_id)}</span>`}</div>
          <p class="sub" id="sfSub">${subHtml(s)}</p></div>
        <div class="actions">${isNew ? '' : '<button type="button" class="btn" id="sceneOpenViewer">View in Viewer</button>'}</div>
      </div>
      ${isNew ? '' : (() => { const c = counts(s.id); return `<nav class="jump-index" aria-label="Parts of this scene"><button type="button" data-jump="sfPreview">Photo and position</button><button type="button" data-jump="seTags">Tags <span class="count">${c.tags}</span></button><button type="button" data-jump="seObs">Observations <span class="count">${c.obs}</span></button><button type="button" data-jump="seLinks">Links <span class="count">${c.links}</span></button></nav>`; })()}
      <div class="pano-preview" id="sfPreview">${isNew ? '<p class="preview-empty">The panorama preview appears after the photo is uploaded.</p>' : '<img alt="" id="sfPreviewImg">'}</div>
      <div class="file-row">
        <span class="id" id="sfFileInfo">${isNew ? '' : escapeHtml(String(s.panorama).startsWith('idb:') ? 'Photo uploaded in the prototype' : String(s.panorama).split('/').pop())}</span>
        <label class="btn sm file-btn" for="sf-file">${isNew ? 'Upload 360 photo <span class="req" aria-hidden="true">*</span>' : 'Replace photo'}</label>
        <input type="file" id="sf-file" accept="image/jpeg,image/png" class="sr" aria-describedby="sf-file-h">
        <span class="sr" id="sf-file-h">Equirectangular photo with a 2:1 ratio, JPG or PNG, up to 50 MB.</span>
      </div>
      <div class="form-grid" style="margin-top:20px">
        ${field('sf-sceneId', 'Scene ID <span class="req" aria-hidden="true">*</span>', s ? s.scene_id : '', 'autocomplete="off" placeholder="e.g. TK-04" aria-required="true"')}
        <div class="field"><label for="sf-area">Area</label><input class="input" id="sf-area" list="sfAreas" value="${escapeHtml(s ? s.area || '' : '')}" autocomplete="off"><datalist id="sfAreas">${areas.map((a) => `<option value="${escapeHtml(a)}"></option>`).join('')}</datalist></div>
        <div class="field full"><label for="sf-title">Title</label><input class="input" id="sf-title" value="${escapeHtml(s ? s.title : '')}" autocomplete="off"></div>
        ${field('sf-latitude', 'Latitude', s ? n(s.latitude) : '', 'inputmode="decimal"')}
        ${field('sf-longitude', 'Longitude', s ? n(s.longitude) : '', 'inputmode="decimal"')}
        <div class="field full">
          <div class="exif-row"><button type="button" class="btn sm" id="sfReadExif">Read GPS &amp; date (EXIF)</button>
            <button type="button" class="btn sm primary" id="sfUseExif" hidden>Use image coordinates &amp; date</button></div>
          <p class="hint exif-hint" id="sfExifHint" role="status"></p>
        </div>
        <div class="field full"><span class="label" id="sfMap-l">Location on map</span><div class="coord-map" id="sfMap" aria-labelledby="sfMap-l"></div>
          <span class="hint">Click the map or drag the marker to fill in coordinates. The base map needs internet.</span></div>
        ${field('sf-capture', 'Capture time', s && s.capture_date ? String(s.capture_date).slice(0, 16) : '', 'type="datetime-local"')}
        ${field('sf-hfov', 'Camera H.FOV (°)', s ? n(s.h_fov) : '90', 'inputmode="decimal"')}
      </div>
      <h2 class="plain-title" style="margin-top:28px">Direction and initial view</h2>
      <p class="muted" style="margin-bottom:12px">The strip below is the 360° of this panorama. The grey sector is the view when the scene opens.</p>
      <div id="sfHorizon"></div>
      <div class="form-grid split-50" style="margin-top:16px">
        <div class="field"><label for="sf-north">North offset (°)</label>
          <div class="north-pair">
            <input class="input" id="sf-north" value="${escapeHtml(s ? n(s.north_offset) : '')}" inputmode="decimal" placeholder="Not set" aria-describedby="sf-north-h">
            ${isNew ? '' : '<button type="button" class="btn" id="sfNorthViewer">Set in Viewer</button>'}
          </div>
          <span class="hint" id="sf-north-h">Compass heading at yaw 0, 0-359°. Easiest to set from the Viewer with the "This direction is north" button.</span>
        </div>
        <div class="field"><span class="label">Initial view</span><div class="pair">
          <label class="sr" for="sf-yaw">Yaw</label><input class="input" id="sf-yaw" value="${escapeHtml(s ? n(s.default_yaw) : '0')}" inputmode="decimal" aria-label="Initial view yaw">
          <label class="sr" for="sf-pitch">Pitch</label><input class="input" id="sf-pitch" value="${escapeHtml(s ? n(s.default_pitch) : '0')}" inputmode="decimal" aria-label="Initial view pitch">
          ${isNew ? '' : '<button type="button" class="btn" id="sfFromViewer">Set from Viewer</button>'}</div></div>
      </div>
      <span class="err" id="sceneForm-err" role="alert" hidden></span>
      <div class="form-foot">
        ${isNew ? '' : '<button type="button" class="btn text danger" id="sceneDelete" data-requires="write">Delete scene</button>'}
        <span class="grow"></span>
        <button type="button" class="btn" id="sceneCancel" ${isNew ? '' : 'disabled'}>${isNew ? 'Cancel' : 'Discard changes'}</button>
        <button type="submit" class="btn primary" data-requires="write">${isNew ? 'Save scene' : 'Save changes'}</button>
      </div>
    </form>`;
  }

  async function render(sheet) {
    const token = ++generation;
    await atlasEnsureLib('leaflet');
    if (token !== generation || !sheet.isConnected) return;
    const loaded = await load();
    if (token !== generation || !sheet.isConnected) return;
    data = loaded;
    sheet.innerHTML = `<div class="view scene-view"><div class="scene-editor">
      <nav aria-label="Scene list"><div class="list-head"><span class="section-title" style="margin:0">Scene</span><button type="button" class="btn sm" id="sceneNew" data-requires="write">New scene</button></div>
        <div class="filter scene-q" ${data.scenes.length ? '' : 'hidden'}>${atlasIcon('cari')}<label class="sr" for="sceneQ">Search scenes</label><input id="sceneQ" placeholder="Search ID, title, or area" value="${escapeHtml(sq)}" autocomplete="off"></div>
        <div class="scene-list"></div></nav>
      <div class="scene-config"></div>
    </div></div>`;
    sheet.querySelector('.scene-list').onclick = (e) => {
      const picked = e.target.closest('[data-pick]');
      if (picked) {
        e.preventDefault();
        if (String(sel) === picked.dataset.pick) return;
        sel = Number(picked.dataset.pick); sceneDraft = null;
        paintScene(sheet);
      } else if (e.target.closest('#sceneQClear')) {
        sq = ''; sheet.querySelector('#sceneQ').value = '';
        redrawList(sheet); sheet.querySelector('#sceneQ').focus();
      }
    };
    // Indeks lompat: tombol (bukan href="#...") supaya hash rute tidak berubah.
    sheet.querySelector('.scene-config').addEventListener('click', (e) => {
      const j = e.target.closest('[data-jump]'); if (!j) return;
      const target = sheet.querySelector(`#${j.dataset.jump}`);
      if (target) target.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    sheet.querySelector('#sceneQ').oninput = (e) => { sq = e.target.value; redrawList(sheet); };
    sheet.querySelector('#sceneNew').onclick = () => { if (sel !== 'new') { sel = 'new'; sceneDraft = null; paintScene(sheet); } };
    redrawList(sheet);
    paintScene(sheet);
  }

  function redrawList(sheet) {
    sheet.querySelector('.scene-q').hidden = !data.scenes.length;
    sheet.querySelector('.scene-list').innerHTML = data.scenes.length ? listHtml() : '<p class="muted small">No scenes yet.</p>';
  }

  function releaseForm() {
    rememberDraft = null; generation++; fileToken++; readToken++;
    exifController?.abort(); exifController = null;
    revokePreview(); horizonRef?.destroy(); horizonRef = null;
    destroyPicker();
  }

  function paintScene(sheet) {
    if (!sheet.isConnected) return;
    releaseForm();
    if (sel !== 'new' && !data.scenes.some((s) => String(s.id) === String(sel))) sel = data.scenes[0]?.id ?? 'new';
    const s = sel === 'new' ? null : data.scenes.find((x) => String(x.id) === String(sel));
    if (sceneDraft?.id !== sel) sceneDraft = null;
    prepared = sceneDraft?.prepared || null; lastFile = sceneDraft?.lastFile || null; pendingExif = null;
    if (entityDraft && (!s || entityDraft.sceneId !== s.id)) entityDraft = null;
    sheet.querySelectorAll('[data-pick]').forEach((a) => a.setAttribute('aria-current', String(a.dataset.pick === String(sel))));
    const config = sheet.querySelector('.scene-config'), top = config.scrollTop;
    config.innerHTML = `${formHtml(s)}<div class="scene-entities" id="seWrap">${entitiesHtml(s)}</div>`;
    wire(sheet, s);
    config.scrollTop = top;
    if (flashHint) { setHint(sheet, flashHint.text, flashHint.bad); flashHint = null; }
  }

  function destroyPicker() {
    if (pickerMap) pickerMap.remove();
    pickerMap = null; pickerPin = null;
    const dlg = document.getElementById('exifCompareWrap'); if (dlg) dlg.remove();
  }
  function setHint(root, text, bad = false) {
    const h = root.querySelector('#sfExifHint'); if (!h) return;
    h.textContent = text; h.classList.toggle('bad', !!bad);
  }

  function wire(sheet, s) {
    const form = sheet.querySelector('#sceneForm');
    const err = form.querySelector('#sceneForm-err');
    const showErr = (m) => { err.textContent = m; err.hidden = false; };
    const token = generation;
    const isCurrent = () => token === generation && form.isConnected;
    const showStored = () => {
      atlasFileUrl(s.panorama).then((url) => {
        if (!isCurrent() || !url || prepared) return;
        const preview = form.querySelector('#sfPreview');
        if (!preview.querySelector('img')) preview.innerHTML = '<img alt="" id="sfPreviewImg">';
        const img = preview.querySelector('img'), info = form.querySelector('#sfFileInfo');
        info.textContent = String(s.panorama).split('/').pop();
        img.onload = () => { if (isCurrent() && !prepared) info.textContent = `${String(s.panorama).split('/').pop()}, ${img.naturalWidth} × ${img.naturalHeight}`; };
        img.src = url;
      });
    };
    if (s) {
      showStored();
      sheet.querySelector('#sceneOpenViewer').addEventListener('click', () => { AtlasViewer.queue({ sceneId: s.id }); location.hash = '#viewer'; });
      sheet.querySelector('#sfFromViewer').addEventListener('click', () => { AtlasViewer.queue({ sceneId: s.id }); location.hash = '#viewer'; atlasToast.info('Turn the panorama, then click "Set as initial view".'); });
      sheet.querySelector('#sfNorthViewer').addEventListener('click', () => { AtlasViewer.queue({ sceneId: s.id }); location.hash = '#viewer'; atlasToast.info('Turn the panorama to face north, then click "This direction is north".'); });
      sheet.querySelector('#sceneDelete').addEventListener('click', () => removeScene(sheet, s));
    }
    const horizon = horizonRef = atlasHorizon(sheet.querySelector('#sfHorizon'), { marks: marksFor(s), fov: { yaw: Number(s ? s.default_yaw || 0 : 0), width: 90 }, northOffset: s ? s.north_offset : null, big: true, label: 'Initial scene view' });
    const syncHorizon = () => {
      const north = form.querySelector('#sf-north').value.trim();
      horizon.update({ northOffset: north === '' || Number.isNaN(Number(north)) ? null : Number(north), fov: { yaw: Number(form.querySelector('#sf-yaw').value) || 0, width: 90 } });
    };
    form.querySelector('#sf-north').addEventListener('input', syncHorizon);
    form.querySelector('#sf-yaw').addEventListener('input', syncHorizon);

    let base = atlasSnapshot(form);
    const fields = [...form.querySelectorAll('input:not([type=file])')];
    let original = Object.fromEntries(fields.map((el) => [el.id, el.value]));
    rememberDraft = () => {
      sceneDraft = { id: sel, prepared, lastFile, values: Object.fromEntries(fields.filter((el) => el.value !== original[el.id]).map((el) => [el.id, el.value])) };
    };
    for (const [id, value] of Object.entries(sceneDraft?.values || {})) form.querySelector('#' + id).value = value;
    syncHorizon();
    const cancelBtn = form.querySelector('#sceneCancel');
    form.addEventListener('input', () => { if (s) cancelBtn.disabled = !atlasIsDirty(form, base) && !prepared; });
    cancelBtn.addEventListener('click', () => { if (sel === 'new') sel = data.scenes[0]?.id ?? 'new'; sceneDraft = null; paintScene(sheet); });

    // ---------- peta pemilih koordinat (setara map-picker.js aplikasi) ----------
    const latEl = form.querySelector('#sf-latitude'), lngEl = form.querySelector('#sf-longitude'), capEl = form.querySelector('#sf-capture');
    const hasCoord = atlasHasCoord(s);
    pickerMap = atlasMap(form.querySelector('#sfMap'), { center: hasCoord ? [Number(s.latitude), Number(s.longitude)] : atlasMapCenter(data.scenes), zoom: hasCoord ? 16 : 15 });
    const fillFromPin = (ll) => { latEl.value = ll.lat.toFixed(6); lngEl.value = ll.lng.toFixed(6); form.dispatchEvent(new Event('input', { bubbles: true })); };
    const setPin = (ll) => {
      if (pickerPin) { pickerPin.setLatLng(ll); return; }
      pickerPin = atlasMapPin(ll, { current: true, draggable: true, label: 'Scene location' }).addTo(pickerMap);
      pickerPin.on('dragend', () => fillFromPin(pickerPin.getLatLng()));
    };
    if (hasCoord) setPin([Number(s.latitude), Number(s.longitude)]);
    pickerMap.on('click', (e) => { setPin(e.latlng); fillFromPin(e.latlng); });
    const pinFromInputs = () => {
      const lat = parseFloat(latEl.value), lng = parseFloat(lngEl.value);
      if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return;
      setPin([lat, lng]); pickerMap.setView([lat, lng], pickerMap.getZoom());
    };
    latEl.addEventListener('change', pinFromInputs);
    lngEl.addEventListener('change', pinFromInputs);

    // ---------- Baca GPS & tanggal (setara image-preview.js aplikasi) ----------
    const useBtn = form.querySelector('#sfUseExif');
    const hint = (t, bad = false) => setHint(form, t, bad);
    const isJpeg = (f) => /^image\/jpe?g$/i.test(f.type) || /\.jpe?g$/i.test(f.name);
    const noExif = (text) => { pendingExif = null; useBtn.hidden = true; hint(text, true); };
    let exifRead = null, metadataFile = null, preparing = false;
    const readBtn = form.querySelector('#sfReadExif');
    async function sourceFile(signal) {
      if (lastFile) return lastFile;
      if (metadataFile) return metadataFile;
      if (!s?.panorama) return null;
      const url = await atlasFileUrl(s.panorama);
      if (!url) throw new Error('The stored panorama file was not found.');
      const resp = await fetch(url, { headers: { Range: 'bytes=0-131071' }, signal });
      if (!resp.ok) throw new Error(`The stored photo could not be read (HTTP ${resp.status}). Try again.`);
      // Parser EXIF hanya membaca 128 KiB; hentikan unduhan bila server mengabaikan Range.
      const reader = resp.body.getReader(), chunks = [];
      let size = 0;
      try {
        while (size < 131072) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = value.subarray(0, 131072 - size);
          chunks.push(chunk); size += chunk.length;
        }
      } finally { await reader.cancel(); }
      signal.throwIfAborted();
      metadataFile = new File(chunks, String(s.panorama).split('/').pop() || 'panorama.jpg', { type: resp.headers.get('Content-Type') || 'image/jpeg' });
      return metadataFile;
    }
    function readExif() {
      if (exifRead) return exifRead;
      const token = ++readToken;
      const controller = exifController = new AbortController();
      readBtn.disabled = true;
      hint('Reading EXIF…');
      exifRead = (async () => {
        try {
          const file = await sourceFile(controller.signal);
          if (token !== readToken || !sheet.isConnected) return;
          if (!file) { noExif('Choose an image file first.'); return; }
          if (!isJpeg(file)) { noExif('EXIF GPS & date are only available in JPEG files.'); return; }
          const e = await atlasReadExif(file);
          if (token !== readToken || !sheet.isConnected) return;
          if (!e) { noExif('This image has no EXIF data (GPS/date).'); return; }
          pendingExif = { fileName: file.name, ...e };
          useBtn.hidden = false;
          const parts = [];
          if (e.lat !== null && e.lon !== null) parts.push(`GPS ${e.lat.toFixed(6)}, ${e.lon.toFixed(6)}`);
          if (e.captureDate) parts.push(`Date ${e.captureDate.replace('T', ' ')}`);
          hint(`EXIF read: ${parts.join(' | ')}. Press "Use image coordinates & date" to apply it.`);
        } catch (e) {
          if (token === readToken && sheet.isConnected && e.name !== 'AbortError') noExif(`${e.message || 'The stored photo could not be read. Try again.'} (Code E-008)`);
        } finally {
          if (token === readToken) { exifRead = null; readBtn.disabled = false; exifController = null; }
        }
      })();
      return exifRead;
    }
    readBtn.addEventListener('click', readExif);

    function applyExif(e) {
      if (e.lat !== null && e.lon !== null) {
        latEl.value = e.lat.toFixed(6); lngEl.value = e.lon.toFixed(6);
        setPin([e.lat, e.lon]); pickerMap.setView([e.lat, e.lon], 16);
      }
      if (e.captureDate) capEl.value = e.captureDate.slice(0, 16);
      form.dispatchEvent(new Event('input', { bubbles: true }));
    }
    // Scene baru: hanya mengisi form. Scene yang sudah ada: langsung disimpan, seperti applyExifAndSave aplikasi.
    async function applyAndSave(e) {
      applyExif(e);
      if (!s) { hint('Image coordinates & date applied. Press "Save scene" to save.'); return; }
      if (!prepared && !atlasIsDirty(form, base)) { hint('No changes to save.'); return; }
      hint('Saving scene with image data…');
      const r = await save({ flash: 'Saved: the scene now uses the image coordinates & date.' });
      if (r.status !== 'success') hint(atlasErrText(r, 'The scene could not be saved.'), true);
    }
    useBtn.addEventListener('click', () => {
      if (!pendingExif) return;
      const cur = { lat: latEl.value.trim(), lng: lngEl.value.trim(), dt: capEl.value };
      if (!cur.lat && !cur.lng && !cur.dt) { applyAndSave(pendingExif); return; }
      openCompare(pendingExif, cur);
    });

    // Dialog pembanding: data scene sekarang vs data gambar, masing-masing dengan peta kecil.
    function openCompare(e, cur) {
      const fmtDt = (v) => (v ? String(v).slice(0, 16).replace('T', ' ') : '');
      const img = { lat: e.lat !== null ? e.lat.toFixed(6) : '', lng: e.lon !== null ? e.lon.toFixed(6) : '', dt: fmtDt(e.captureDate) };
      const now = { lat: cur.lat, lng: cur.lng, dt: fmtDt(cur.dt) };
      const sameNum = (a, b) => a !== '' && b !== '' && Math.abs(Number(a) - Number(b)) < 1e-6;
      const rows = [['Latitude', 'lat', sameNum], ['Longitude', 'lng', sameNum], ['Capture date', 'dt', (a, b) => a === b]];
      const col = (title, v) => `<section><h3 class="section-title">${title}</h3><dl class="kv">${rows.map(([label, k, same]) => {
        const val = v[k], diff = val !== '' && !same(now[k], img[k]);
        return `<dt>${label}</dt><dd class="num${diff ? ' diff' : ''}">${val ? escapeHtml(val) : '<span class="dash">-</span>'}</dd>`;
      }).join('')}</dl><div class="exif-map" id="${v === now ? 'exifMapCur' : 'exifMapImg'}"></div></section>`;
      const wrap = document.createElement('div');
      wrap.className = 'exif-backdrop'; wrap.id = 'exifCompareWrap';
      wrap.innerHTML = `<div class="exif-dialog" id="exifCompare" role="dialog" aria-modal="true" aria-labelledby="exifCmpTitle">
        <h2 id="exifCmpTitle">Use coordinates and date from the image?</h2>
        <p class="muted">Different values are shown in bold. The scene data is replaced if you choose "Replace with image data".</p>
        <div class="exif-cols">${col('Current scene data', now)}${col(`Image data <span class="muted small">${escapeHtml(e.fileName)}</span>`, img)}</div>
        <div class="atlas-dialog-actions"><button type="button" class="btn" id="exifCancel">Cancel</button><button type="button" class="btn primary" id="exifOverwrite">Replace with image data</button></div>
      </div>`;
      document.body.appendChild(wrap);   // di luar #sheet supaya latar gelap menutup seluruh aplikasi; dibuang destroyPicker saat pindah layar
      const maps = [];
      const mini = (id, v) => {
        const el = wrap.querySelector('#' + id);
        if (v.lat === '' || v.lng === '' || Number.isNaN(Number(v.lat)) || Number.isNaN(Number(v.lng))) { el.classList.add('map-empty'); el.textContent = 'No coordinates yet'; return; }
        const m = atlasMap(el, { center: [Number(v.lat), Number(v.lng)], zoom: 16, interactive: false });
        atlasMapPin([Number(v.lat), Number(v.lng)], { current: true }).addTo(m);
        maps.push(m);
      };
      mini('exifMapCur', now); mini('exifMapImg', img);
      const opener = document.activeElement;
      const close = () => { maps.forEach((m) => m.remove()); wrap.remove(); if (opener && document.contains(opener)) opener.focus(); };
      wrap.querySelector('#exifCancel').addEventListener('click', close);
      wrap.querySelector('#exifOverwrite').addEventListener('click', () => { const ex = pendingExif; close(); applyAndSave(ex); });
      wrap.addEventListener('click', (ev) => { if (ev.target === wrap) close(); });
      wrap.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') { ev.preventDefault(); close(); return; }
        if (ev.key !== 'Tab') return;
        const f = [...wrap.querySelectorAll('button')], i = f.indexOf(document.activeElement);
        if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); } else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
      });
      wrap.querySelector('#exifCancel').focus();
    }

    function showPrepared() {
      revokePreview();
      const file = lastFile || prepared.blob;
      form.querySelector('#sfFileInfo').textContent = `${file.name}, ${prepared.originalWidth} × ${prepared.originalHeight}${prepared.downscaled ? `, downscaled to ${prepared.width} × ${prepared.height} so it can be shown on this laptop` : ''}`;
      const prev = form.querySelector('#sfPreview');
      prev.innerHTML = '<img alt="" id="sfPreviewImg">';
      previewUrl = URL.createObjectURL(prepared.blob);
      prev.querySelector('img').src = previewUrl;
    }
    form.querySelector('#sf-file').addEventListener('change', async (e) => {
      err.hidden = true;
      const file = e.target.files[0]; if (!file) return;
      const token = ++fileToken;
      readToken++;
      if (exifController) exifController.abort();
      exifRead = null; readBtn.disabled = true; pendingExif = null; useBtn.hidden = true;
      preparing = true;
      form.querySelector('#sfFileInfo').textContent = 'Checking photo…';
      try {
        const next = await atlasPreparePanorama(file);
        if (token !== fileToken || !sheet.isConnected) return;
        prepared = next; lastFile = file;
        showPrepared();
        if (prepared.downscaled) atlasToast.info(`Photo downscaled to ${prepared.width} × ${prepared.height} so it can be shown on this laptop.`);
        if (s) cancelBtn.disabled = false;
      } catch (ex) {
        if (token !== fileToken || !sheet.isConnected) return;
        e.target.value = '';
        if (prepared) showPrepared(); else form.querySelector('#sfFileInfo').textContent = '';
        showErr(ex.message);
        return;
      } finally {
        if (token === fileToken) { preparing = false; readBtn.disabled = false; }
      }
      await readExif();
    });

    async function save({ flash = null } = {}) {
      if (preparing) { showErr('Wait until the photo has been checked. (Code E-006)'); return { status: 'error', code: 'E-006', message: 'The photo is still being checked.' }; }
      if (!isCurrent() || form.querySelector('button[type=submit]').disabled) return { status: 'error', code: 'E-006', message: 'Saving is in progress.' };
      err.hidden = true;
      const v = (id) => form.querySelector(id).value;
      const payload = {
        id: s ? String(s.id) : '', sceneId: v('#sf-sceneId'), title: v('#sf-title'), area: v('#sf-area'), latitude: v('#sf-latitude'), longitude: v('#sf-longitude'),
        captureDateTime: v('#sf-capture'), hfov: v('#sf-hfov'), cfgNorthOffset: v('#sf-north'), default_yaw: v('#sf-yaw'), default_pitch: v('#sf-pitch'),
      };
      const submitted = atlasSnapshot(form), values = Object.fromEntries(fields.map((el) => [el.id, el.value])), savedFile = prepared;
      const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
      const r = await atlasApi('configFormController.php', { method: 'POST', form: payload, files: savedFile ? { panoramaUpload: savedFile.blob } : {} });
      btn.disabled = false;
      if (r.status !== 'success') { if (isCurrent()) showErr(atlasErrText(r)); atlasToast.respond(r); return r; }
      atlasToast.respond(r);
      if (sheet.isConnected) {
        data.scenes = data.scenes.filter((x) => x.id !== r.data.id).concat(r.data).sort((a, b) => a.id - b.id);
        for (const row of [...data.tags, ...data.obs, ...data.links]) {
          if (row.scene_id === r.data.id) Object.assign(row, { scene_code: r.data.scene_id, scene_title: r.data.title, scene_area: r.data.area });
        }
        for (const link of data.links) {
          if (link.target_scene_id === r.data.id) Object.assign(link, { target_scene_name: r.data.scene_id, target_scene_title: r.data.title });
        }
        redrawList(sheet);
      }
      if (isCurrent()) {
        sceneDraft = null;
        if (prepared === savedFile) { prepared = null; lastFile = null; revokePreview(); form.querySelector('#sf-file').value = ''; }
        if (!s) {
          sel = r.id;
          if (flash) flashHint = { text: flash };
          paintScene(sheet);
        } else {
          Object.assign(s, r.data); base = submitted; original = values;
          form.querySelector('h1').textContent = `${s.title}`;
          form.querySelector('.crumb span:last-child').textContent = s.area || 'No area';
          form.querySelector('#sfSub').innerHTML = subHtml(s);
          form.querySelector('#sfAreas').innerHTML = [...new Set(data.scenes.map((x) => x.area).filter(Boolean))].map((a) => `<option value="${escapeHtml(a)}"></option>`).join('');
          cancelBtn.disabled = !prepared && !atlasIsDirty(form, base);
          if (savedFile && !prepared) showStored();
          if (flash) setHint(sheet, flash);
        }
      }
      await AtlasShell.dataChanged();
      return r;
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); err.hidden = true;
      if (s && !prepared && !atlasIsDirty(form, base)) { atlasToast.info('No changes to save'); return; }
      if (!s && !prepared) { showErr('Upload a 360 photo first.'); return; }
      await save();
    });

    if (s) {
      cancelBtn.disabled = !prepared && !atlasIsDirty(form, base);
      wireEntities(sheet, s, () => !!prepared || atlasIsDirty(form, base));
    }
    pinFromInputs();
    if (prepared) showPrepared();
  }

  // ---------- seksi tag, temuan, dan tautan ----------
  const ENTITY = {
    tag: { list: () => data.tags, formId: 'tagForm', title: (x) => (x ? `Edit tag ${x.label}` : 'New tag'), pick: 'the tag position' },
    obs: { list: () => data.obs, formId: 'obsForm', title: (x) => (x ? 'Edit observation' : 'New observation'), pick: 'the observation position' },
    link: { list: () => data.links, formId: 'linkForm', title: (x) => (x ? 'Edit scene link' : 'New scene link'), pick: 'the link arrow position' },
  };
  function wireEntities(sheet, s, sceneDirty) {
    const wrap = sheet.querySelector('#seWrap');
    const find = (key) => { const [kind, id] = key.split(':'); return { kind, item: ENTITY[kind].list().find((x) => x.id === Number(id)) }; };
    const wireRows = () => {
      wrap.querySelector('#seTagNew').onclick = () => open({ kind: 'tag', item: null });
      wrap.querySelector('#seObsNew').onclick = () => open({ kind: 'obs', item: null });
      wrap.querySelector('#seLinkNew').onclick = () => open({ kind: 'link', item: null });
      wrap.querySelectorAll('[data-se-edit]').forEach((b) => { b.onclick = () => { const f = find(b.dataset.seEdit); if (f.item) open(f); }; });
      wrap.querySelectorAll('[data-se-del]').forEach((b) => { b.onclick = () => { const f = find(b.dataset.seDel); if (f.item) del(f.kind, f.item); }; });
      // Nama di tabel membuka Viewer (href="#viewer"): tag/temuan terpilih, tautan dihadapkan ke panahnya.
      wrap.querySelectorAll('[data-se-open]').forEach((a) => { a.onclick = () => {
        const f = find(a.dataset.seOpen);
        if (!f.item) return;
        // Isian form tag/temuan/tautan yang terbuka disimpan sebagai draf, sama seperti saat memilih titik di Viewer.
        const form = wrap.querySelector('.se-slot form');
        if (entityDraft && form) entityDraft.values = EF.values(form);
        AtlasViewer.queue(f.kind === 'link' ? { sceneId: s.id, yaw: Number(f.item.yaw), pitch: Number(f.item.pitch) } : { sceneId: s.id, select: { kind: f.kind, id: f.item.id } });
      }; });
    };
    const pending = {};
    async function redraw(kind) {
      const token = pending[kind] = (pending[kind] || 0) + 1;
      const [key, url, section] = { tag: ['tags', 'tagController.php?all=1', '#seTags'], obs: ['obs', 'observationController.php', '#seObs'], link: ['links', 'navLinkController.php?all=1', '#seLinks'] }[kind];
      let rows;
      try { rows = atlasRequire(await atlasApi(url)); } catch (e) { if (wrap.isConnected) atlasToast.error(e.atlasCode ? e.message : `${e.message} (Code E-006)`); return; }
      if (!wrap.isConnected || token !== pending[kind]) return;
      data[key] = rows;
      const cur = data.scenes.find((x) => x.id === s.id) || s;
      const next = document.createElement('template'); next.innerHTML = entitiesHtml(cur);
      const target = wrap.querySelector(section), source = next.content.querySelector(section);
      if (entityDraft?.kind === kind) source.querySelector('.se-slot').replaceWith(target.querySelector('.se-slot'));
      target.replaceWith(source);
      const sub = sheet.querySelector('#sfSub'); if (sub) sub.innerHTML = subHtml(cur);
      if (horizonRef) horizonRef.update({ marks: marksFor(cur) });
      wireRows();
    }
    async function del(kind, item) {
      const r = await EF.remove(kind, item, s.scene_id);
      if (!r || !atlasToast.respond(r)) return;
      if (entityDraft && entityDraft.kind === kind && entityDraft.item && entityDraft.item.id === item.id) entityDraft = null;
      await AtlasShell.dataChanged();
      await redraw(kind);
    }

    // st = { kind, item, values?, pos?, media?, dirty? }
    function open(st) {
      const cfg = ENTITY[st.kind], item = st.item;
      st.sceneId = s.id;
      if (st.pos === undefined) st.pos = item ? { pitch: item.pitch, yaw: item.yaw } : null;
      if (st.kind === 'obs' && !st.media) st.media = item && item.media ? item.media.slice() : [];
      entityDraft = st;
      wrap.querySelectorAll('.se-slot').forEach((x) => { x.innerHTML = ''; });
      const d = st.kind === 'link' ? EF.linkData(item, s.id) : null;
      const body = st.kind === 'tag' ? EF.tagFields(item) : st.kind === 'obs' ? EF.obsFields(item)
        : EF.linkFields(d, data.scenes.filter((x) => x.id !== s.id), '<button type="button" class="btn sm" id="seArrival">Set view on arrival</button>');
      const slot = wrap.querySelector(`[data-slot="${st.kind}"]`);
      slot.innerHTML = `<form id="${cfg.formId}" class="edit-form se-form" novalidate>
        <h3 class="sel-title">${escapeHtml(cfg.title(item))}</h3>
        <div class="entity-pos"><span class="label">Position in panorama <span class="req" aria-hidden="true">*</span></span><span class="num" id="se-pos">${EF.posText(st.pos)}</span>
          <button type="button" class="btn sm" id="sePlace">${EF.hasPos(st.pos) ? 'Move in panorama' : 'Place in panorama'}</button></div>
        ${body}
        <span class="err" id="${cfg.formId}-err" role="alert" hidden></span>
        <div class="form-actions"><button type="button" class="btn" data-form-cancel>Cancel</button><button type="submit" class="btn primary">Save</button></div>
      </form>`;
      const form = slot.querySelector('form');
      const err = form.querySelector('.err');
      const showErr = (m) => { err.textContent = m; err.hidden = false; };
      const base = atlasSnapshot(form);
      if (st.values) EF.restore(form, st.values);
      if (st.kind === 'obs') EF.wireObsMedia(form, st.media, () => { st.dirty = true; });
      if (st.kind === 'link') EF.wireLinkTarget(form, data.scenes);
      form.querySelector('[data-form-cancel]').addEventListener('click', () => { entityDraft = null; slot.innerHTML = ''; });

      async function pickPoint(arrivalView) {
        err.hidden = true;
        let sceneId = s.id, text = cfg.pick;
        if (arrivalView) {
          const target = data.scenes.find((x) => String(x.id) === form.querySelector('#lf-target').value);
          if (!target) { showErr('Choose a target scene first.'); return; }
          sceneId = target.id; text = `the arrival view in ${target.scene_id}`;
        }
        if (sceneDirty()) {
          const ok = await atlasConfirm({ title: 'Go to the Viewer?', message: 'Scene changes and form entries are kept as a draft while you pick a point in the Viewer.', confirmText: 'Continue to Viewer' });
          if (!ok) return;
        }
        st.values = EF.values(form);
        const p = await AtlasViewerEdit.requestPick(sceneId, text, 'scene');
        if (!p) return;
        st.dirty = true;
        if (!arrivalView) st.pos = p;
        else { st.values['lf-tyaw'] = String(Math.round(p.yaw)); st.values['lf-tpitch'] = String(Math.round(p.pitch)); }
      }
      form.querySelector('#sePlace').addEventListener('click', () => pickPoint(false));
      if (st.kind === 'link') form.querySelector('#seArrival').addEventListener('click', () => pickPoint(true));

      form.addEventListener('submit', async (e) => {
        e.preventDefault(); err.hidden = true;
        if (!EF.hasPos(st.pos)) { showErr('Set the position in the panorama first.'); return; }
        if (item && !st.dirty && !st.values && !atlasIsDirty(form, base)) { atlasToast.info('No changes to save'); return; }
        const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
        let r;
        try {
          r = st.kind === 'tag' ? await EF.saveTag(form, item, s.id, st.pos)
            : st.kind === 'obs' ? await EF.saveObs(form, item, s.id, st.pos, st.media)
            : await EF.saveLink(form, d, st.pos);
        } finally { btn.disabled = false; }
        if (r.status !== 'success') { showErr(atlasErrText(r)); if (!r.upload) atlasToast.respond(r); return; }
        atlasToast.respond(r);
        if (entityDraft === st) entityDraft = null;
        await AtlasShell.dataChanged();
        await redraw(st.kind);
      });
      const first = st.values ? form.querySelector('#sePlace') : form.querySelector('input:not([type=hidden]), select, textarea');
      if (first) first.focus({ preventScroll: true });
      form.scrollIntoView({ block: 'nearest' });
    }

    wireRows();
    if (entityDraft && entityDraft.sceneId === s.id) open(entityDraft);
  }

  async function removeScene(sheet, s) {
    const c = counts(s.id);
    const ok = await atlasConfirm({ title: `Delete scene ${s.scene_id}?`, message: `${s.scene_id} ${s.title} will be deleted along with ${atlasPlural(c.tags, 'tag', 'tags')}, ${atlasPlural(c.links, 'link', 'links')}, and ${atlasPlural(c.obs, 'observation', 'observations')}. Its panorama photo is deleted too.`, confirmText: 'Delete scene', danger: true });
    if (!ok) return;
    const r = await atlasApi('deleteScene.php', { method: 'POST', form: { id: String(s.id) } });
    if (!atlasToast.respond(r)) return;
    if (sheet.isConnected) {
      data.scenes = data.scenes.filter((x) => x.id !== s.id);
      data.tags = data.tags.filter((x) => x.scene_id !== s.id);
      data.obs = data.obs.filter((x) => x.scene_id !== s.id);
      data.links = data.links.filter((x) => x.scene_id !== s.id && x.target_scene_id !== s.id);
      redrawList(sheet);
      if (String(sel) === String(s.id)) { sel = null; sceneDraft = null; paintScene(sheet); }
    }
    await AtlasShell.dataChanged();
  }

  AtlasShell.register('scene', { render, unmount() {
    if (location.hash === '#viewer' && rememberDraft) rememberDraft(); else sceneDraft = null;
    releaseForm();
  } });
  window.AtlasScenePage = {
    select(id) { sel = id; },
    // Posisi penanda peta pemilih (dipakai uji).
    pin() { if (!pickerPin) return null; const l = pickerPin.getLatLng(); return { lat: l.lat, lng: l.lng }; },
  };
})();
window.atlasPreparePanorama = atlasPreparePanorama;
window.atlasMaxTexture = atlasMaxTexture;
