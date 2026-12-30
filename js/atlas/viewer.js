// ==========================================
// VIEWER 360° (melihat dan berpindah). Setara pannellum-viewer.js + viewer-minimap.js aplikasi.
// Pannellum dari ../lib/ dengan escapeHTML: true. Hotspot: div dasar dari Pannellum berisi <button> pelat.
// Mengedit (tambah/pindah/hapus penanda, pandangan awal, utara) ada di viewer-edit.js lewat AtlasViewer.
// ==========================================
const AtlasViewer = (() => {
  const listeners = {};
  let pano = null;           // instans Pannellum
  let raf = 0;
  // PI Historian (setara pi-historian.js aplikasi): pengaturan dibaca sekali per mount, nilai per titik di cache.
  let piCfg = null, piCache = {}, piError = null, piPollTimer = 0, piTickTimer = 0;
  let horizon = null, minimap = null, minimapScenes = null;
  let lastSceneId = null, pending = null, lastView = { yaw: null, pitch: null, hfov: null }, lastHeading = null, lastHfov = null;
  let inspectorOverride = null, holdInspector = false;
  let sceneToken = 0, dataToken = 0, mountToken = 0, piToken = 0;
  let mountedSheet = null, renderContext = null, settleOpen = null;
  const isMounted = () => !!(mountedSheet && mountedSheet.isConnected && (!renderContext?.isCurrent || renderContext.isCurrent()));
  const isSceneCurrent = (token) => isMounted() && token === sceneToken;
  const state = { scenes: [], scene: null, tags: [], links: [], obs: [], selected: null };
  const n180 = (v) => { let x = ((v % 360) + 360) % 360; if (x > 180) x -= 360; return x; };

  const api = {
    loaded: false,
    state,
    get pannellum() { return pano; },
    on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
    emit(evt, data) { (listeners[evt] || []).forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } }); },
    // Layar lain menitipkan scene/penanda yang harus dibuka saat pindah ke #viewer.
    queue(intent) { pending = intent; },
    current() {
      if (!pano || !state.scene) return { scene: state.scene, yaw: null, pitch: null, hfov: null };
      return { scene: state.scene, yaw: n180(pano.getYaw()), pitch: pano.getPitch(), hfov: pano.getHfov() };
    },
    lookAt(yaw, pitch) { if (pano) pano.lookAt(pitch ?? pano.getPitch(), yaw, pano.getHfov(), 600); },
    open: (id, opts) => openScene(id, opts),
    select(kind, id) {
      state.selected = kind ? { kind, id: Number(id) } : null;
      if (kind === 'obs') hydrateObs(Number(id));
      markSelected(); renderInspector();
      // Detail ada di puncak panel. Tidak digeser bila formulir terbuka atau pengguna sedang bekerja di detail (ganti status).
      const el = document.getElementById('inspector');
      if (kind && el && !inspectorOverride && !document.activeElement.closest('.sel-panel')) el.scrollTop = 0;
      api.emit('selected', state.selected);
    },
    reload: () => reloadData(),
    renderInspector: () => renderInspector(),
    setInspector(fn) { inspectorOverride = fn; renderInspector(); },
    hotspotsFor: () => hotspots(),
    // Memasang ulang hotspot dan pita dari state yang ada, tanpa memuat ulang data.
    refreshHotspots() { if (!pano) return; (pano.getConfig().hotSpots || []).slice().forEach((h) => pano.removeHotSpot(h.id)); hotspots().forEach((h) => pano.addHotSpot(h)); renderHorizon(); },
  };

  // ---------- data ----------
  async function loadSceneData(id) {
    const [t, l, o] = await Promise.all([
      atlasApi(`tagController.php?scene_id=${id}`),
      atlasApi(`navLinkController.php?scene_id=${id}`),
      atlasApi(`observationController.php?scene_id=${id}`),
    ]);
    return { tags: atlasRequire(t), links: atlasRequire(l), obs: atlasRequire(o) };
  }
  async function reloadData() {
    if (!isMounted() || !state.scene) return;
    const token = sceneToken, request = ++dataToken, id = state.scene.id;
    try {
      const [sc, data] = await Promise.all([atlasApi('getScenes.php'), loadSceneData(id)]);
      if (!isSceneCurrent(token) || request !== dataToken) return;
      const scenes = atlasRequire(sc).slice().sort((a, b) => a.id - b.id);
      state.scenes = scenes;
      const scene = scenes.find((s) => s.id === id);
      if (!scene) { AtlasShell.refresh(); return; }
      Object.assign(state, data, { scene });
      if (pano) { (pano.getConfig().hotSpots || []).slice().forEach((h) => pano.removeHotSpot(h.id)); hotspots().forEach((h) => pano.addHotSpot(h)); }
      if (state.selected && !findSelected()) state.selected = null;
      renderHead(); renderHorizon(); renderInspector(); markSelected();
      if (pano && api.loaded) startPi();
    } catch (e) { if (isSceneCurrent(token) && request === dataToken) showError(e.atlasCode ? e.message : `${e.message} (Code E-006)`); }
  }

  // ---------- hotspot ----------
  function hotspots() {
    const make = (kind, item, label, cls) => ({
      id: `${kind}-${item.id}`, pitch: Number(item.pitch) || 0, yaw: Number(item.yaw) || 0, cssClass: `hs hs-${kind}`,
      createTooltipFunc: (div) => {
        div.dataset.id = String(item.id); div.dataset.kind = kind;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'hot' + (cls ? ' ' + cls : '');
        if (kind === 'obs') {
          // Ikon mengikuti jenis temuan, warna titik mengikuti status (biru/kuning/hijau).
          const icon = ATLAS_OBS_TYPE_ICON[item.type] || 'clipboard';
          b.dataset.obsType = item.type || '';
          b.dataset.status = STATUS_KEY[item.status] || 'open';
          b.innerHTML = `<span class="obs-type" data-obs-icon="${icon}">${atlasIcon(icon, 13)}</span><span>${escapeHtml(label)}</span>`;
          b.setAttribute('aria-label', [label, ATLAS_OBS_TYPE_LABEL[item.type], STATUS_LABEL[item.status]].filter(Boolean).join(', ').replace(/\s+/g, ' ').trim());
        } else if (kind === 'tag' && item.icon && item.icon !== ATLAS_TAG_ICON_DEFAULT) {
          // Ikon tag outline (bukan emoji); namanya ikut dibacakan lewat aria-label.
          const ti = atlasTagIcon(item.icon);
          b.innerHTML = `${atlasIcon(ti.icon, 13)}<span>${escapeHtml(label)}</span>`;
          b.setAttribute('aria-label', `${label}, ${ti.label}`);
        } else if (kind === 'link') {
          // Lingkaran berpanah navigasi; CSS memutar panah menurut data-dir (nav_links.symbol),
          // arah tak dikenal jatuh ke maju. Label menggantung di bawah, pusat lingkaran = titik hotspot.
          const dir = ATLAS_LINK_SYMBOLS.find(([v]) => v === item.symbol) || ATLAS_LINK_SYMBOLS[0];
          b.dataset.dir = dir[0];
          b.innerHTML = `${atlasIcon('nav', 18)}<span class="go-label">${escapeHtml(label)}</span>`;
          b.setAttribute('aria-label', `${label}, ${dir[1]}`);
        } else b.textContent = label;
        b.setAttribute('aria-pressed', String(!!(state.selected && state.selected.kind === kind && state.selected.id === item.id)));
        div.appendChild(b);
        if (kind === 'tag' && item.pi_tag) { const badge = document.createElement('span'); badge.className = 'pi-badge'; badge.dataset.pi = item.pi_tag; div.appendChild(badge); paintBadge(badge, item); }
      },
      clickHandlerFunc: (e) => { if (e) e.stopPropagation(); onHotspot(kind, item); },
    });
    // Simulasi prosedur: hanya hotspot langkah, penanda lain disembunyikan supaya peserta fokus.
    const extra = api.extraHotspots ? api.extraHotspots(make) : [];
    if (api.simulation) return extra;
    return [
      ...extra,
      ...state.tags.map((t) => make('tag', t, t.label, '')),
      ...state.obs.filter((o) => o.status !== 'Closed').map((o) => make('obs', o, 'Observation', 'obs')),
      ...state.links.map((l) => make('link', l, l.label || ('To ' + l.target_scene_name), 'go')),
    ];
  }
  function onHotspot(kind, item) {
    if (kind === 'step') { api.emit('step-click', item); return; }
    if (api.onHotspotClick && api.onHotspotClick(kind, item) === false) return; // mode edit bisa mencegat klik
    if (kind === 'link') {
      const target = state.scenes.find((s) => s.id === item.target_scene_id);
      openScene(item.target_scene_id, { yaw: item.target_yaw ?? (target ? target.default_yaw : 0), pitch: item.target_pitch ?? (target ? target.default_pitch : 0) });
      return;
    }
    api.select(kind, item.id);
  }
  function markSelected() {
    document.querySelectorAll('#panoView .hs').forEach((div) => {
      const b = div.querySelector('.hot'); if (!b) return;
      b.setAttribute('aria-pressed', String(!!(state.selected && state.selected.kind === div.dataset.kind && String(state.selected.id) === div.dataset.id)));
    });
  }
  const findSelected = () => {
    if (!state.selected) return null;
    const list = state.selected.kind === 'tag' ? state.tags : state.selected.kind === 'obs' ? state.obs : state.links;
    return list.find((x) => x.id === state.selected.id) || null;
  };
  // Lampiran temuan hanya ada di balasan detail; baris daftar cuma punya jumlahnya.
  async function hydrateObs(id) {
    const o = state.obs.find((x) => x.id === id);
    if (!o || o.media) return;
    const token = sceneToken;
    const r = await atlasApi(`observationController.php?id=${id}`);
    if (!isSceneCurrent(token) || !state.obs.includes(o)) return;
    if (r.status !== 'success' || !r.data) { showError(atlasErrText(r, 'Observation details could not be loaded.')); return; }
    o.media = (Array.isArray(r.data.media) ? r.data.media : [])
      .map((m) => (typeof m === 'string' ? m : m && m.path)).filter(Boolean);
    o.created_at = r.data.created_at || o.created_at;
    if (state.selected && state.selected.kind === 'obs' && state.selected.id === id) renderInspector();
  }

  // ---------- render ----------
  function layout() {
    return `<div class="view bleed"><div class="viewer">
      <div class="pano" id="pano">
        <div id="panoView" class="pano-view"></div>
        <div id="panoStatus" class="hidden" role="status" aria-live="polite">
          <div class="pano-status-spinner" aria-hidden="true"></div>
          <div class="pano-status-text">Loading panorama…</div>
          <div class="pano-status-bar" aria-hidden="true"><div class="pano-status-fill"></div></div>
          <div class="pano-status-detail" aria-live="off"></div>
        </div>
        <div class="scrim-top" aria-hidden="true"></div>
        <div class="pano-head">
          <div><div class="crumb" id="panoCrumb"></div><h1 id="panoTitle"></h1></div>
          <div class="scene-pick"><label class="sr" for="scenePick">Choose scene</label><select id="scenePick"></select></div>
        </div>
        <div class="viewer-edit" id="viewerEdit"></div>
        <div class="pano-msg" id="panoMsg" hidden></div>
        <div class="pano-foot">
          <div class="legend"><span id="headingText"></span><span class="k"><i class="lg-tag"></i>Tag</span><span class="k"><i class="lg-obs"></i>Observation</span><span class="k"><i class="lg-link"></i>Link</span><span class="hint-click">Click the strip to turn toward that direction</span></div>
          <div id="horizon"></div>
          <div class="pano-tools">
            <button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in">${atlasIcon('plus')}</button>
            <button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out">${atlasIcon('minus')}</button>
            <button type="button" data-fullscreen aria-label="Full screen" title="Full screen">${atlasIcon('layar')}</button>
          </div>
        </div>
      </div>
      <aside class="inspector" id="inspector" aria-label="Selection details"></aside>
    </div></div>`;
  }
  function renderHead() {
    const s = state.scene; if (!s) return;
    document.getElementById('panoCrumb').innerHTML = `<span>${escapeHtml(s.area || 'No area')}</span><span>/</span><span>${escapeHtml(s.scene_id)}</span>`;
    document.getElementById('panoTitle').textContent = s.title;
    const areas = [...new Set(state.scenes.map((x) => x.area || 'No area'))];
    document.getElementById('scenePick').innerHTML = areas.map((a) => `<optgroup label="${escapeHtml(a)}">${state.scenes.filter((x) => (x.area || 'No area') === a).map((x) => `<option value="${x.id}" ${x.id === s.id ? 'selected' : ''}>${escapeHtml(x.scene_id)}  ${escapeHtml(x.title)}</option>`).join('')}</optgroup>`).join('');
  }
  function marks() {
    const extra = api.extraMarks ? api.extraMarks() : [];
    if (api.simulation) return extra;
    return [
      ...extra,
      ...state.tags.map((t) => ({ kind: 'tag', yaw: Number(t.yaw), label: t.label })),
      ...state.obs.filter((o) => o.status !== 'Closed').map((o) => ({ kind: 'obs', yaw: Number(o.yaw), label: o.title, status: STATUS_KEY[o.status] || 'open' })),
      ...state.links.map((l) => ({ kind: 'link', yaw: Number(l.yaw), label: l.label })),
    ];
  }
  function renderHorizon() {
    const el = document.getElementById('horizon'); if (!el) return;
    const v = api.current();
    horizon = atlasHorizon(el, { marks: marks(), fov: v.yaw === null ? null : { yaw: v.yaw, width: v.hfov }, northOffset: state.scene.north_offset, dark: true, big: true, onPick: (yaw) => api.lookAt(yaw), label: `360-degree horizon of scene ${state.scene.scene_id}` });
  }
  function headingText(yaw) {
    const h = atlasHeading(yaw, state.scene.north_offset);
    return h === null ? `Yaw ${Math.round(n180(yaw))}°` : `Heading ${Math.round(h)}°`;
  }

  // Selector elemen panel yang terfokus, untuk mengembalikan fokus setelah panel digambar ulang.
  // Combobox (combo.js): fokus ada di isian, id ada di <select> sebelumnya; di layar sentuh dilewati
  // supaya papan ketik tidak terbuka lagi.
  function focusedIn(el) {
    const a = document.activeElement;
    if (!el.contains(a)) return null;
    const combo = a.closest('.combo');
    if (combo && matchMedia('(pointer: coarse)').matches) return null;
    const t = combo ? combo.previousElementSibling : a;
    return t.dataset.pickObs ? `[data-pick-obs="${t.dataset.pickObs}"]` : t.id ? `#${t.id}` : null;
  }
  async function renderInspector() {
    if (holdInspector) return;
    const el = document.getElementById('inspector'); if (!el || !state.scene) return;
    if (inspectorOverride) { el.innerHTML = ''; await inspectorOverride(el); return; }
    const sel = findSelected();
    let top = '<section><p class="muted">Select a tag or observation in the panorama to see its details.</p></section>';
    if (sel && state.selected.kind === 'tag') top = tagPanel(sel);
    if (sel && state.selected.kind === 'obs') top = obsPanel(sel);
    const all = state.obs;
    // Menggambar ulang membuang tombol yang terfokus; fokusnya dikembalikan di akhir.
    const focused = focusedIn(el);
    el.innerHTML = `${top}
      <section aria-labelledby="h-obs"><h2 class="section-title" id="h-obs">Observations in this scene</h2>
        ${all.length ? `<ul class="obs-mini">${all.map((o) => {
          const icon = ATLAS_OBS_TYPE_ICON[o.type] || 'clipboard';
          return `<li><span class="status ${statusClass(o.status)}">${escapeHtml(STATUS_LABEL[o.status])}</span><button type="button" class="link" data-pick-obs="${o.id}"><span class="obs-type" data-obs-icon="${icon}">${atlasIcon(icon, 13)}</span><span class="t">${escapeHtml(o.title)}</span></button></li>`;
        }).join('')}</ul>` : '<p class="muted">No observations in this scene yet.</p>'}
      </section>
      <section aria-labelledby="h-map"><h2 class="section-title" id="h-map">Position in area</h2><div id="minimapSlot"></div></section>`;
    el.querySelectorAll('[data-pick-obs]').forEach((b) => b.addEventListener('click', () => {
      const o = state.obs.find((x) => x.id === Number(b.dataset.pickObs));
      api.select('obs', o.id); api.lookAt(Number(o.yaw), Number(o.pitch));
      // Layar sempit: panel ikut gulir halaman, jadi halaman yang dibawa ke detail.
      el.querySelector('.sel-kind')?.scrollIntoView({ block: 'nearest' });
    }));
    el.querySelectorAll('[data-file]').forEach(async (a) => { const url = await atlasFileUrl(a.dataset.file); if (url) a.href = url; });
    el.querySelectorAll('[data-media]').forEach(async (m) => { const url = await atlasFileUrl(m.dataset.media); if (url) m.src = url; });
    el.querySelectorAll('[data-lightbox]').forEach((b) => b.addEventListener('click', () => atlasLightbox.open(sel.media, Number(b.dataset.lightbox))));
    const v = api.current();
    // Peta Leaflet dibuat sekali per scene; saat inspector dirender ulang, elemennya dipindah ke slot baru.
    if (!minimap || minimap.sceneId !== state.scene.id || minimapScenes !== state.scenes) {
      if (minimap) minimap.destroy();
      minimap = atlasSceneMap({ scenes: state.scenes, currentId: state.scene.id, heading: v.yaw === null ? null : atlasHeading(v.yaw, state.scene.north_offset), hfov: v.hfov ?? 100, onPick: (id) => openScene(id) });
      minimapScenes = state.scenes;
    }
    minimap.mount(el.querySelector('#minimapSlot'));
    if (sel && state.selected.kind === 'tag' && sel.pi_tag) paintPi();
    api.emit('inspector-rendered', el);
    if (focused) el.querySelector(focused)?.focus({ preventScroll: true });
  }
  const STATUS_LABEL = { Open: 'Open', 'In Progress': 'In progress', Closed: 'Closed' };
  const STATUS_KEY = { Open: 'open', 'In Progress': 'progress', Closed: 'closed' };
  const statusClass = (s) => ({ Open: 's-terbuka', 'In Progress': 's-dikerjakan', Closed: 's-selesai' })[s] || '';
  window.atlasStatusLabel = STATUS_LABEL; window.atlasStatusClass = statusClass;

  function fileName(p) { return String(p).startsWith('idb:') ? 'Datasheet (uploaded)' : String(p).split('/').pop(); }
  function tagPanel(t) {
    const row = (k, v) => (v ? `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>` : '');
    return `<section class="sel-panel" data-sel="tag-${t.id}">
      <div class="sel-kind">${t.icon && t.icon !== ATLAS_TAG_ICON_DEFAULT ? `<span class="tag-icon" title="${escapeHtml(atlasTagIcon(t.icon).label)}">${atlasIcon(atlasTagIcon(t.icon).icon, 16)}</span>` : ''}<span class="plate">${escapeHtml(t.label)}</span><span class="muted">Equipment tag</span></div>
      <h2 class="sel-title">${escapeHtml(t.description || t.label)}</h2>
      <dl class="kv">${row('Equipment ID', t.equipment_id)}${row('Manufacturer', t.manufacturer)}${row('Model', t.model)}${row('Specification', t.spec)}${row('Location', t.location)}${t.install_date ? `<dt>Installed</dt><dd class="num">${escapeHtml(atlasFmt.date(t.install_date))}</dd>` : ''}
        ${atlasSafeUrl(t.link) ? `<dt>Link</dt><dd><a class="link" id="tagLink" href="${escapeHtml(atlasMediaUrl(atlasSafeUrl(t.link)))}" target="_blank" rel="noopener">Open link</a></dd>` : ''}
        ${t.pi_var_name ? `<dt>PI variable</dt><dd class="mono">${escapeHtml(t.pi_var_name)}</dd>` : ''}
        <dt>Datasheet</dt><dd>${t.datasheet_url ? `<a class="link" data-file="${escapeHtml(t.datasheet_url)}" target="_blank" rel="noopener">${escapeHtml(fileName(t.datasheet_url))}</a>` : '<span class="neg">Not uploaded</span>'}</dd></dl>
      <div id="selActions" class="sel-actions"></div>
    </section>
    <section aria-labelledby="h-pi"><h2 class="section-title" id="h-pi">PI Historian value</h2>
      ${t.pi_tag ? `<div class="live"><span class="v num" id="piValue">-</span><span class="u" id="piUnit">${escapeHtml(t.pi_unit || '')}</span></div><p class="small muted" id="piMeta">Reading <span class="mono">${escapeHtml(t.pi_tag)}</span>…</p>`
        : '<p class="muted">This tag is not linked to a PI point.</p>'}
    </section>`;
  }
  // ---------- PI Historian ----------
  // Ambang basi: batas per tag (1..10080 menit), selain itu batas bawaan Pengaturan, cadangan 5 menit (atlasPiStaleMinutes).
  function piStaleMinutes(t) {
    const own = parseInt(t && t.pi_stale_minutes, 10);
    if (Number.isFinite(own) && own >= 1 && own <= 10080) return own;
    const d = parseInt(piCfg && piCfg.staleMinutes, 10);
    return Number.isFinite(d) && d > 0 ? d : 5;
  }
  // Basi = timestamp terakhir tidak maju melewati ambang (nilai yang sama tidak dianggap basi), seperti atlasPiIsStale.
  const piIsStale = (c, t) => !!(c && c.timestamp && c.status !== 'Not Configured' && !c.error && c.status !== 'Error'
    && AtlasClock.now().getTime() - Date.parse(c.timestamp) > piStaleMinutes(t) * 60000);
  function piAgo(ts) {
    const diff = AtlasClock.now().getTime() - Date.parse(ts);
    if (!(diff >= 0)) return 'just now';
    if (diff < 60000) return `${atlasPlural(Math.floor(diff / 1000), 'second', 'seconds')} ago`;
    if (diff < 3600000) return `${atlasPlural(Math.floor(diff / 60000), 'minute', 'minutes')} ago`;
    if (diff < 86400000) return `${atlasPlural(Math.floor(diff / 3600000), 'hour', 'hours')} ago`;
    return `${atlasPlural(Math.floor(diff / 86400000), 'day', 'days')} ago`;
  }
  function piText(c) {
    if (!c) return '-';
    if (c.status === 'Not Configured') return 'PI not configured';
    if (c.error || c.status === 'Error') return atlasItemErr(c, 'PI error');
    if (c.value === null || c.value === undefined) return '-';
    if (typeof c.value === 'object' && c.value.Name) return String(c.value.Name);   // digital state
    const n = Number(c.value);
    return Number.isNaN(n) ? String(c.value) : new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(n);
  }
  function paintBadge(badge, t) {
    const c = piCache[t.pi_tag];
    const ok = c && c.value !== null && c.value !== undefined && !c.error && c.status !== 'Not Configured' && c.status !== 'Error';
    badge.hidden = !ok;
    if (!ok) return;
    const unit = t.pi_unit || c.uom || '';
    badge.textContent = piText(c) + (unit ? ' ' + unit : '');
    badge.classList.toggle('stale', piIsStale(c, t));
    badge.title = piIsStale(c, t) ? 'Not updated since ' + piAgo(c.timestamp) : 'Updated ' + piAgo(c.timestamp);
  }
  function paintPi() {
    document.querySelectorAll('#panoView .hs-tag .pi-badge').forEach((badge) => {
      const t = state.tags.find((x) => String(x.id) === badge.parentElement.dataset.id);
      if (t) paintBadge(badge, t);
    });
    const v = document.getElementById('piValue'), meta = document.getElementById('piMeta');
    const t = state.selected && state.selected.kind === 'tag' ? state.tags.find((x) => x.id === state.selected.id) : null;
    if (!v || !meta || !t || !t.pi_tag) return;
    const c = piCache[t.pi_tag];
    const tagHtml = `<span class="mono">${escapeHtml(t.pi_tag)}</span>`;
    const retry = '<button type="button" class="link" id="piRetry">Try again</button>';
    if (piError && !c) {
      meta.innerHTML = `<span class="neg">${escapeHtml(piError)}</span> ${retry}`;
      document.getElementById('piRetry').addEventListener('click', () => startPi());
      return;
    }
    if (!c) return;
    v.textContent = piText(c);
    const unit = document.getElementById('piUnit'); if (unit) unit.textContent = c.status === 'Not Configured' ? '' : t.pi_unit || c.uom || '';
    if (c.status === 'Not Configured' || c.error || !c.timestamp) { meta.innerHTML = tagHtml + (piError ? ` <span class="meta-part neg" title="${escapeHtml(piError)}">update failed</span> ${retry}` : ''); if (piError) document.getElementById('piRetry').addEventListener('click', () => startPi()); return; }
    const stale = piIsStale(c, t);
    const errNote = piError ? ` <span class="meta-part neg" title="${escapeHtml(piError)}">update failed</span> ${retry}` : '';
    meta.innerHTML = `<span class="${stale ? 'neg' : ''}">${stale ? 'Not updated since' : 'Updated'} ${escapeHtml(piAgo(c.timestamp))}</span> <span class="meta-part">${tagHtml}, read every ${piCfg ? piCfg.pollInterval : 60} seconds</span>${errNote}`;
    if (piError) document.getElementById('piRetry').addEventListener('click', () => startPi());
  }
  // Membaca semua titik PI di scene aktif dalam satu batch tiap pollInterval detik; penanda basi dihitung ulang tiap detik.
  // Timer berikutnya baru dipasang setelah pembacaan selesai agar request lambat tidak menumpuk.
  async function startPi() {
    stopPi();
    const token = piToken, scene = sceneToken;
    const valid = () => isSceneCurrent(scene) && token === piToken;
    const tags = state.tags.filter((t) => t.pi_tag);
    if (!tags.length) return;
    const refreshCfg = async () => {
      const r = await atlasApi('piController.php?action=settings');
      if (!valid()) return false;
      if (r.status !== 'success') { piError = atlasErrText(r, 'PI values could not be read from the server.'); return false; }
      piCfg = r.data;
      return true;
    };
    const poll = async () => {
      // Pengaturan dibaca ulang tiap siklus supaya perubahan interval/ambang
      // dari halaman Pengaturan langsung berlaku tanpa memuat ulang viewer.
      await refreshCfg();
      if (!valid()) return;
      const paths = tags.map((t) => t.pi_tag);
      const values = [];
      let error = null;
      // Server membatasi 100 tag per batch; pecah agar scene besar tetap terbaca.
      for (let i = 0; i < paths.length; i += 100) {
        const r = await atlasApi('piController.php?action=batch', { method: 'POST', json: { paths: paths.slice(i, i + 100) } });
        if (!valid()) return;
        if (r.status !== 'success') { error = atlasErrText(r, 'PI values could not be read from the server.'); break; }
        if (Array.isArray(r.data)) values.push(...r.data);
      }
      if (error) piError = error;
      else {
        piError = null;
        values.forEach((d) => { piCache[d.piTag] = d; });
      }
      paintPi();
    };
    const loop = async () => {
      piPollTimer = 0;
      await poll();
      if (!valid() || piPollTimer) return;
      piPollTimer = setTimeout(loop, Math.max(5, Number(piCfg && piCfg.pollInterval) || 60) * 1000);
    };
    if (!piCfg && !(await refreshCfg())) { paintPi(); return; }
    // Poll pertama dijadwalkan setelah frame tergambar agar scene tidak
    // menunggu jaringan PI.
    piPollTimer = setTimeout(loop, 0);
    piTickTimer = setInterval(paintPi, 1000);
  }
  function stopPi() { piToken++; clearTimeout(piPollTimer); clearInterval(piTickTimer); piPollTimer = 0; piTickTimer = 0; }
  function obsPanel(o) {
    const due = atlasFmt.relativeDue(o.due_date);
    return `<section class="sel-panel" data-sel="obs-${o.id}">
      <div class="sel-kind"><span class="status ${statusClass(o.status)}">${escapeHtml(STATUS_LABEL[o.status])}</span><code class="id">${escapeHtml(o.observation_id)}</code></div>
      <h2 class="sel-title">${escapeHtml(o.title)}</h2>
      <dl class="kv"><dt>Type</dt><dd>${atlasObsTypeHtml(o.type, 14)}</dd><dt>PIC</dt><dd>${escapeHtml(o.pic || '-')}</dd>
        ${o.found_at ? `<dt>Found</dt><dd>${escapeHtml(atlasFmt.dateTime(atlasUtcLocal(o.found_at)))}</dd>` : ''}<dt>Due</dt><dd>${o.due_date ? `${escapeHtml(atlasFmt.date(o.due_date))}${o.status !== 'Closed' && due ? ` <span class="meta-part ${due.overdue ? 'neg' : ''}">${escapeHtml(due.text)}</span>` : ''}` : '<span class="dash">No due date</span>'}</dd></dl>
      ${o.description ? `<p class="sel-desc">${escapeHtml(o.description)}</p>` : ''}
      ${o.media && o.media.length ? `<div class="media-row">${o.media.map((p, i) => `<button type="button" class="media-thumb" data-lightbox="${i}" aria-label="Open attachment ${i + 1}">${ATLAS_IS_VIDEO(p) ? 'Video' : `<img data-media="${escapeHtml(p)}" alt="">`}</button>`).join('')}</div>` : ''}
      <div id="selActions" class="sel-actions"><a class="btn sm" href="#temuan" data-open-obs="${o.id}">Open in Observations</a></div>
    </section>`;
  }

  // ---------- pannellum ----------
  // Uji dukungan WebGL memakai konteks sekali pakai. Hasil positif disimpan untuk sisa sesi halaman
  // (dulu tiap buka scene membuat konteks baru yang tidak dilepas), dan konteks uji langsung dilepas
  // supaya tidak ikut menghitung batas konteks WebGL browser. Hasil negatif diuji ulang tiap kali.
  let webglOk = false;
  function webglSupported() {
    if (webglOk) return true;
    try {
      const c = document.createElement('canvas');
      const gl = window.WebGLRenderingContext ? (c.getContext('webgl') || c.getContext('experimental-webgl')) : null;
      if (gl) { webglOk = true; const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
    } catch (e) { webglOk = false; }
    return webglOk;
  }
  function openScene(id, opts = {}) {
    const s = state.scenes.find((x) => String(x.id) === String(id));
    if (!s || !isMounted()) return Promise.resolve(false);
    const token = ++sceneToken;
    dataToken++;
    if (settleOpen) settleOpen(false);
    let resolveOpen;
    const done = new Promise((resolve) => { resolveOpen = resolve; });
    const finish = (ok) => { if (settleOpen === finish) settleOpen = null; resolveOpen(ok); };
    settleOpen = finish;
    api.loaded = false;
    stopLoop(); stopPi();
    if (pano) { try { pano.destroy(); } catch (e) { /* abaikan */ } pano = null; }
    // Pendengar scene-opening (mis. setInspector(null) di viewer-edit.js) tidak perlu menggambar
    // inspector scene lama; inspector scene baru digambar beberapa baris di bawah.
    holdInspector = true;
    try { api.emit('scene-opening', { scene: s, opts }); } finally { holdInspector = false; }
    Object.assign(state, { scene: s, tags: [], links: [], obs: [], selected: null });
    lastSceneId = s.id;
    const container = mountedSheet.querySelector('#panoView');
    container.innerHTML = '';
    mountedSheet.querySelector('#panoMsg').hidden = true;
    renderHead(); renderHorizon(); renderInspector();
    const load = async () => {
      try {
        const data = await loadSceneData(s.id);
        if (!isSceneCurrent(token)) return finish(false);
        Object.assign(state, data);
        if (opts.select) state.selected = { kind: opts.select.kind, id: Number(opts.select.id) };
        if (state.selected?.kind === 'obs') hydrateObs(state.selected.id);
        const src = await atlasFileUrl(s.panorama);
        if (!isSceneCurrent(token)) return finish(false);
        if (!src) throw new Error('The panorama file for this scene was not found. Replace the photo from the Scenes page.');
        AtlasPanoCache.setActive(src);
        AtlasPanoCache.show('load');
        const url = await AtlasPanoCache.url(src);
        if (!isSceneCurrent(token)) return finish(false);

        // Deteksi WebGL: bila tidak didukung, sediakan mode foto 2D + daftar hotspot
        if (!webglSupported()) {
          AtlasPanoCache.hide();
          container.innerHTML = `<div class="webgl-fallback" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:24px;text-align:center;box-sizing:border-box;">
            <p style="font-weight:600;font-size:15px;margin:0 0 8px">3D acceleration (WebGL) is not enabled in this browser</p>
            <p class="muted" style="font-size:13px;max-width:480px;margin:0 0 16px">The 360° Viewer needs WebGL. You can still review the panorama photo and choose markers below.</p>
            <a href="${escapeHtml(url)}" target="_blank" rel="noopener" class="btn sm" style="margin-bottom:16px">Open 2D panorama photo</a>
            <div style="max-height:160px;overflow-y:auto;width:100%;max-width:540px;border-top:1px solid var(--border);padding-top:12px">
              <div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center">
                ${(state.tags || []).map((t) => `<button type="button" class="btn xs" data-fb-tag="${t.id}">${atlasIcon('pin', 14)} ${escapeHtml(t.label)}</button>`).join('')}
                ${(state.obs || []).map((o) => `<button type="button" class="btn xs" data-fb-obs="${o.id}">${atlasIcon('clipboard', 14)} ${escapeHtml(o.title_or_description || o.title)}</button>`).join('')}
              </div>
            </div>
          </div>`;
          container.querySelectorAll('[data-fb-tag]').forEach((b) => b.addEventListener('click', () => onHotspot('tag', state.tags.find((x) => x.id === Number(b.dataset.fbTag)))));
          container.querySelectorAll('[data-fb-obs]').forEach((b) => b.addEventListener('click', () => onHotspot('obs', state.obs.find((x) => x.id === Number(b.dataset.fbObs)))));
          api.loaded = true;
          renderInspector();
          return finish(true);
        }

        const target = findSelected();
        const instance = pano = pannellum.viewer(container, {
          type: 'equirectangular', panorama: url, autoLoad: true, escapeHTML: true,
          showControls: false, showZoomCtrl: false, showFullscreenCtrl: false, compass: false, keyboardZoom: true, mouseZoom: true,
          yaw: opts.yaw ?? (target ? Number(target.yaw) : (s.default_yaw ?? 0)), pitch: opts.pitch ?? (target ? Number(target.pitch) : (s.default_pitch ?? 0)),
          hfov: 100, minHfov: 30, maxHfov: 120, northOffset: s.north_offset ?? 0, hotSpots: hotspots(),
        });
        instance.on('load', () => {
          if (!isSceneCurrent(token) || pano !== instance) return finish(false);
          AtlasPanoCache.hide(); api.loaded = true; lastView = { yaw: null }; startLoop(); startPi(); api.emit('scene-opened', s); finish(true);
        });
        instance.on('error', (m) => {
          if (!isSceneCurrent(token) || pano !== instance) return finish(false);
          AtlasPanoCache.hide(); showError('The panorama could not be loaded: ' + String(m).replace(/<[^>]+>/g, '') + ' (Code E-007)'); finish(false);
        });
        renderHorizon(); renderInspector();
      } catch (e) {
        if (isSceneCurrent(token)) { AtlasPanoCache.hide(); showError(`${e.message} (Code E-007)`); }
        finish(false);
      }
    };
    load();
    return done;
  }
  function showError(text) {
    const msg = document.getElementById('panoMsg'); if (!msg) return;
    // Kode galat "(Code E-###)" dijaga satu baris; URL panjang di depannya boleh dipatah (lihat .pano-msg).
    const m = /^([\s\S]*?)\s*(\(Code E-\d{3}\))$/.exec(String(text));
    msg.innerHTML = m ? `${escapeHtml(m[1])} <span class="err-code">${escapeHtml(m[2])}</span>` : escapeHtml(String(text));
    msg.hidden = false;
  }
  function startLoop() {
    const step = () => {
      if (!pano) return;
      const v = api.current();
      if (v.yaw !== lastView.yaw || v.hfov !== lastView.hfov || v.pitch !== lastView.pitch) {
        lastView = v;
        if (horizon) horizon.update({ fov: { yaw: v.yaw, width: v.hfov } });
        const ht = document.getElementById('headingText'); if (ht) ht.textContent = headingText(v.yaw);
        const h = atlasHeading(v.yaw, state.scene.north_offset);
        if (minimap && (lastHeading === null || h === null || Math.abs(h - lastHeading) > 2 || v.hfov !== lastHfov)) { lastHeading = h; lastHfov = v.hfov; minimap.update({ heading: h, hfov: v.hfov }); }
        api.emit('view-changed', v);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function stopLoop() { cancelAnimationFrame(raf); raf = 0; }

  // ---------- rute ----------
  AtlasShell.register('viewer', {
    async render(sheet, context) {
      const mount = ++mountToken;
      mountedSheet = sheet; renderContext = context;
      sheet.innerHTML = layout();
      // Daftar scene diminta bersamaan dengan pemuatan pustaka (atlasApi tidak pernah reject),
      // dan uji WebGL dijalankan sebagai tugas sendiri selagi menunggu jaringan.
      const scenesReq = atlasApi('getScenes.php');
      setTimeout(() => { if (mount === mountToken && isMounted()) webglSupported(); }, 0);
      await Promise.all([atlasEnsureLib('pannellum'), atlasEnsureLib('leaflet')]);
      if (mount !== mountToken || !isMounted()) return;
      const sc = await scenesReq;
      if (mount !== mountToken || !isMounted()) return;
      state.scenes = atlasRequire(sc).slice().sort((a, b) => a.id - b.id);
      if (!state.scenes.length) {
        sheet.querySelector('.pano').innerHTML = `<div class="pano-empty"><h1>360° Viewer</h1><p>No scenes yet. Add the first panorama from the Scenes page.</p>${AtlasShell.canWrite() ? '<a class="btn primary" href="#scene" data-requires="write">Add scene</a>' : ''}</div>`;
        return;
      }
      sheet.querySelector('#scenePick').addEventListener('change', (e) => openScene(Number(e.target.value)));
      sheet.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => { if (pano) pano.setHfov(pano.getHfov() + (b.dataset.zoom === 'in' ? -15 : 15)); }));
      sheet.querySelector('[data-fullscreen]').addEventListener('click', () => {
        const el = document.getElementById('pano');
        try {
          if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
          else if (el.requestFullscreen) el.requestFullscreen().catch(() => atlasToast.info('Full screen is not available in this window.'));
        } catch (e) { atlasToast.info('Full screen is not available in this window.'); }
      });
      sheet.addEventListener('click', (e) => {
        const a = e.target.closest('[data-open-obs]');
        if (a && window.AtlasObservations) AtlasObservations.focus(Number(a.dataset.openObs));
      });
      const intent = pending; pending = null;
      const id = intent && intent.sceneId ? intent.sceneId : (lastSceneId && state.scenes.some((s) => s.id === lastSceneId) ? lastSceneId : state.scenes[0].id);
      const openP = openScene(id, intent ? { select: intent.select, yaw: intent.yaw, pitch: intent.pitch } : {});
      api.emit('mounted', { intent });
      await openP;
    },
    unmount() {
      mountedSheet = null; renderContext = null; mountToken++; dataToken++;
      stopLoop(); stopPi(); piCfg = null; piCache = {}; piError = null;
      sceneToken++;
      if (settleOpen) settleOpen(false);
      if (horizon) horizon.destroy();
      if (pano) { try { pano.destroy(); } catch (e) { /* abaikan */ } pano = null; }
      api.loaded = false; inspectorOverride = null; horizon = null;
      if (window.AtlasPanoCache) AtlasPanoCache.hide();
      if (minimap) minimap.destroy();
      minimap = null; minimapScenes = null;
      api.emit('unmounted');
    },
  });
  // viewer-edit.js memuat ulang sendiri setelah menyimpan; skipNextDataChanged mencegah muat ulang ganda.
  AtlasShell.on('data-changed', () => { if (api.skipNextDataChanged) { api.skipNextDataChanged = false; return; } if (AtlasShell.current() === 'viewer' && pano) reloadData(); });
  return api;
})();
window.AtlasViewer = AtlasViewer;
