// ==========================================
// PETA: Leaflet lokal (../lib/leaflet.js) dengan tile OpenStreetMap. Setara viewer-minimap.js dan map-picker.js aplikasi.
// Tile butuh internet; bila gagal dimuat, peta menampilkan catatan dan penanda scene tetap tampil.
// Uji mengganti alamat tile lewat window.__atlasTileUrl (dipasang tests/lib/browser.mjs), supaya tidak bergantung pada internet.
// ==========================================
const ATLAS_MAP_OSM = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATLAS_MAP_OFFLINE = 'The base map could not be loaded. Check your internet connection; scene points are still shown.';
const ATLAS_MAP_FALLBACK = [-1.2400, 116.8100];   // kilang Balikpapan, dipakai bila belum ada scene berkoordinat
const ATLAS_CARDINAL = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

const atlasMapTiles = () => window.__atlasTileUrl || ATLAS_MAP_OSM;
const atlasHasCoord = (s) => !!s && s.latitude !== null && s.latitude !== '' && s.longitude !== null && s.longitude !== ''
  && Number.isFinite(Number(s.latitude)) && Number.isFinite(Number(s.longitude)) && !(Number(s.latitude) === 0 && Number(s.longitude) === 0);
const atlasCardinal = (deg) => ATLAS_CARDINAL[Math.round((((Number(deg) % 360) + 360) % 360) / 45) % 8];

function atlasMap(el, { center = ATLAS_MAP_FALLBACK, zoom = 16, interactive = true } = {}) {
  const map = L.map(el, {
    zoomControl: interactive, dragging: interactive, doubleClickZoom: interactive, touchZoom: interactive, keyboard: interactive,
    boxZoom: false, scrollWheelZoom: false, attributionControl: true,
    // Tanpa animasi zoom: peta sering dibuang saat layar dirender ulang, dan Leaflet melempar galat bila
    // peta dibuang di tengah animasi (_onZoomTransitionEnd membaca pane yang sudah hilang).
    zoomAnimation: false, markerZoomAnimation: false,
  }).setView(center, zoom);
  map.attributionControl.setPrefix(false);
  const layer = L.tileLayer(atlasMapTiles(), { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  let warned = false;
  layer.on('tileerror', () => {
    if (warned) return;
    warned = true;
    el.classList.add('map-airgapped');
    const p = document.createElement('p');
    p.className = 'map-offline'; p.setAttribute('role', 'status'); p.textContent = ATLAS_MAP_OFFLINE;
    el.appendChild(p);
  });
  return map;
}

function atlasMapPin(latlng, { current = false, draggable = false, label = '', id = null } = {}) {
  const size = current ? 16 : 12;
  const marker = L.marker(latlng, { draggable, keyboard: true, title: label, alt: label,
    icon: L.divIcon({ className: 'map-pin' + (current ? ' current' : ''), iconSize: [size, size] }) });
  if (id !== null) marker.on('add', () => { const e = marker.getElement(); if (e) e.dataset.scene = String(id); });
  return marker;
}

function atlasMapCenter(scenes) {
  const v = (scenes || []).filter(atlasHasCoord);
  if (!v.length) return ATLAS_MAP_FALLBACK.slice();
  return [v.reduce((a, s) => a + Number(s.latitude), 0) / v.length, v.reduce((a, s) => a + Number(s.longitude), 0) / v.length];
}

// Minimap Viewer: semua scene berkoordinat, scene aktif ditandai, kompas dengan sektor pandang selebar hfov.
// Mengembalikan { root, sceneId, mount(slot), update({ heading, hfov }), destroy() }. Peta Leaflet baru dibuat setelah
// mount pertama, saat browser senggang (Leaflet butuh elemen yang sudah di halaman untuk mengukur ukurannya); mount
// berikutnya hanya memindah root. Kompas (update) sudah bekerja sebelum peta jadi.
function atlasSceneMap({ scenes, currentId, heading = null, hfov = 100, onPick = null }) {
  const root = document.createElement('div');
  root.className = 'minimap'; root.id = 'minimap';
  const cur = scenes.find((s) => String(s.id) === String(currentId));
  if (!atlasHasCoord(cur)) {
    root.innerHTML = '<p class="map-empty">No coordinates for this scene yet.</p>';
    return { root, sceneId: currentId, mount(slot) { slot.replaceWith(root); }, update() {}, destroy() {} };
  }
  root.innerHTML = `<div class="map-canvas"></div>
    <svg class="map-compass" viewBox="0 0 64 64" role="img" aria-label="View direction on the map">
      <circle cx="32" cy="32" r="27" class="ring"/><line x1="32" y1="3" x2="32" y2="10" class="north"/>
      <g class="sector"><path d=""/></g><text x="32" y="36" text-anchor="middle"></text></svg>`;
  let map = null, buildJob = 0, sizeJob = 0;
  // Peta dibangun di tugas terpisah saat browser senggang (paling lambat 250 ms), bukan di tengah
  // render inspector, supaya pembukaan scene tidak menjadi satu tugas panjang. Tinggi .minimap tetap
  // (CSS), jadi tidak ada pergeseran tata letak saat peta muncul.
  const idle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 250 }) : setTimeout(fn, 0));
  const cancelIdle = (id) => (typeof cancelIdleCallback === 'function' ? cancelIdleCallback(id) : clearTimeout(id));
  function build() {
    map = atlasMap(root.querySelector('.map-canvas'), { center: [Number(cur.latitude), Number(cur.longitude)], zoom: 17 });
    scenes.filter(atlasHasCoord).forEach((s) => {
      const m = atlasMapPin([Number(s.latitude), Number(s.longitude)], { current: s.id === cur.id, label: `${s.scene_id} ${s.title || ''}`.trim(), id: s.id }).addTo(map);
      if (s.id !== cur.id && onPick) m.on('click', () => onPick(s.id));
    });
  }
  const compass = root.querySelector('.map-compass'), sector = root.querySelector('.sector'), path = sector.querySelector('path'), label = root.querySelector('.map-compass text');
  let last = { heading: undefined, hfov: undefined };
  function update(next) {
    const h = next.heading === undefined ? last.heading : next.heading;
    const w = next.hfov === undefined ? last.hfov : next.hfov;
    if (w !== last.hfov) {
      const half = Math.min(170, Math.max(5, Number(w) / 2)) * Math.PI / 180, r = 24;
      const p = (a) => `${(32 + r * Math.sin(a)).toFixed(1)},${(32 - r * Math.cos(a)).toFixed(1)}`;
      path.setAttribute('d', `M32,32 L${p(-half)} A${r},${r} 0 ${half * 2 > Math.PI ? 1 : 0} 1 ${p(half)} Z`);
    }
    sector.style.display = h === null ? 'none' : '';
    // Tanpa arah pandang (mis. panorama gagal dimuat) kompas hanya berupa lingkaran kosong: sembunyikan seluruhnya.
    compass.style.display = h === null ? 'none' : '';
    sector.setAttribute('transform', `rotate(${h === null ? 0 : Number(h).toFixed(1)} 32 32)`);
    label.textContent = h === null ? '' : atlasCardinal(h);
    last = { heading: h, hfov: w };
  }
  update({ heading, hfov });
  return {
    root, sceneId: cur.id, update,
    mount(slot) {
      slot.replaceWith(root);
      if (map) {
        // Ukuran dibaca ulang di frame berikutnya, sekali, setelah inspector selesai ditulis
        // (membaca ukuran di tengah render memaksa tata letak ulang).
        if (!sizeJob) sizeJob = requestAnimationFrame(() => { sizeJob = 0; if (map && root.isConnected) map.invalidateSize(); });
      } else if (!buildJob) {
        // Leaflet butuh elemen yang sudah di halaman; bila root sudah dilepas, peta dibangun pada mount berikutnya.
        buildJob = idle(() => { buildJob = 0; if (!map && root.isConnected) build(); });
      }
    },
    destroy() {
      if (buildJob) cancelIdle(buildJob);
      if (sizeJob) cancelAnimationFrame(sizeJob);
      buildJob = 0; sizeJob = 0;
      if (map) map.remove();
      map = null;
    },
  };
}

Object.assign(window, { atlasMap, atlasMapPin, atlasMapCenter, atlasSceneMap, atlasHasCoord, atlasCardinal, atlasMapTiles });
