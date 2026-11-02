// ==========================================
// MINIMAP LEAFLET & KOMPAS UNTUK VIEWER 360
// Depends on: pannellum-viewer.js (variabel global `viewer`, `scenesData`)
// ==========================================
let miniMap = null;
let miniMapMarker = null;
let compassPollId = null;

// Fallback koordinat jika scene belum punya lat/lng (mis. sebelum data dimuat)
const MINIMAP_DEFAULT_LATLNG = [-7.9826, 112.6308];

function viewerPanelVisible() {
    const panel = document.getElementById('panelViewer');
    return !!panel && !panel.classList.contains('hidden');
}

document.addEventListener('DOMContentLoaded', () => {
    initMiniMap();

    // Kompas hanya perlu berdetak saat Viewer terlihat.
    if (viewerPanelVisible()) startCompassSync();

    // Pastikan ukuran minimap & kompas tersinkron saat tab Viewer dibuka
    // (container tersembunyi tidak punya ukuran, jadi Leaflet perlu di-refresh)
    const tabViewer = document.getElementById('tabViewer');
    if (tabViewer) {
        tabViewer.addEventListener('click', () => {
            setTimeout(() => {
                if (miniMap) miniMap.invalidateSize();
                startCompassSync();
            }, 300);
        });
    }

    ['tabConfig', 'tabNavLinks', 'tabTagEditor', 'tabObservations',
        'tabReports', 'tabProcedures', 'tabDashboard', 'tabUsers'].forEach(id => {
        document.getElementById(id)?.addEventListener('click', stopCompassSync);
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopCompassSync();
        else if (viewerPanelVisible()) startCompassSync();
    });
});

/**
 * Inisialisasi peta Leaflet di dalam #miniMapContainer (sekali saja).
 */
function initMiniMap() {
    const container = document.getElementById('miniMapContainer');
    if (!container || miniMap) return;

    miniMap = L.map('miniMapContainer', {
        zoomControl: false,
        attributionControl: false,
        dragging: true,
        scrollWheelZoom: false
    }).setView(MINIMAP_DEFAULT_LATLNG, 17);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19
    }).addTo(miniMap);
}

/**
 * Perbarui posisi marker & pusat minimap sesuai koordinat scene yang aktif.
 * @param {Object} scene - objek scene dari scenesData (butuh latitude & longitude)
 */
function updateMiniMap(scene) {
    if (!scene) {
        console.warn("updateMiniMap: Objek scene kosong/undefined.");
        return;
    }

    const lat = parseFloat(scene.latitude);
    const lng = parseFloat(scene.longitude);

    if (isNaN(lat) || isNaN(lng)) {
        console.warn(`updateMiniMap: Koordinat tidak valid untuk scene "${scene.scene_id || scene.title}". Lat: ${scene.latitude}, Lng: ${scene.longitude}`);
        return;
    }

    if (!miniMap) initMiniMap();
    if (!miniMap) return;

    const latlng = [lat, lng];

    if (miniMapMarker) {
        miniMapMarker.setLatLng(latlng);
    } else {
        miniMapMarker = L.marker(latlng, { icon: atlasMiniMarkerIcon }).addTo(miniMap);
    }

    // Gunakan setView dengan zoom tetap atau default 17 agar peta langsung bergeser
    miniMap.setView(latlng, miniMap.getZoom() || 17);

    // Pastikan ukuran peta disegarkan
    setTimeout(() => {
        if (miniMap) miniMap.invalidateSize();
    }, 200);
}

// ---- Kompas + sektor FOV: mengikuti arah pandang (yaw/hfov) viewer Pannellum ----

function startCompassSync() {
    stopCompassSync();
    if (document.hidden || !viewerPanelVisible()) return;
    compassPollId = setInterval(updateCompassNeedle, 100);
}

function stopCompassSync() {
    if (compassPollId) {
        clearInterval(compassPollId);
        compassPollId = null;
    }
}

/* Path sektor SVG untuk hfov (derajat) dengan radius r; sektor mengarah ke atas
   (utara = 0°), grup yang diputar JS mengikuti yaw. Port dari AssetVerse. */
function _fovSectorPath(hfovDeg, r) {
    const capped = Math.min(hfovDeg, 358);        // hindari arc 360° degenerate
    const half = (capped / 2) * Math.PI / 180;
    const cx = 50, cy = 50;
    const x1 = cx + r * Math.sin(-half);
    const y1 = cy - r * Math.cos(-half);
    const x2 = cx + r * Math.sin(half);
    const y2 = cy - r * Math.cos(half);
    const largeArc = capped >= 180 ? 1 : 0;
    return `M${cx},${cy} L${x1.toFixed(2)},${y1.toFixed(2)} A${r},${r} 0 ${largeArc},1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`;
}

const FOV_CARDINALS = [
    [337.5, 360, 'North'], [0, 22.5, 'North'],
    [22.5, 67.5, 'NE'],    [67.5, 112.5, 'East'],
    [112.5, 157.5, 'SE'],  [157.5, 202.5, 'South'],
    [202.5, 247.5, 'SW'],  [247.5, 292.5, 'West'],
    [292.5, 337.5, 'NW']
];

function _fovCardinal(deg) {
    const d = ((deg % 360) + 360) % 360;
    for (const [lo, hi, name] of FOV_CARDINALS) {
        if (d >= lo && d < hi) return name;
    }
    return 'North';
}

let _fovLastYaw = null, _fovLastHfov = null, _fovLastOffset = null;

function updateCompassNeedle() {
    const arcGroup = document.getElementById('fovArcGroup');
    const arcPath = document.getElementById('fovArc');
    if (!arcGroup || !arcPath || !viewer || typeof viewer.getYaw !== 'function') return;

    try {
        const yaw = viewer.getYaw();
        const hfov = typeof viewer.getHfov === 'function' ? viewer.getHfov() : 100;
        const northOffset = (typeof viewer.getNorthOffset === 'function' ? viewer.getNorthOffset() : 0) || 0;
        if (yaw === _fovLastYaw && hfov === _fovLastHfov && northOffset === _fovLastOffset) return;
        _fovLastYaw = yaw; _fovLastHfov = hfov; _fovLastOffset = northOffset;

        // northOffset = yaw saat kamera menghadap True North; heading kompas = yaw - northOffset
        const trueYaw = yaw - northOffset;

        arcGroup.setAttribute('transform', `rotate(${trueYaw.toFixed(2)},50,50)`);
        arcPath.setAttribute('d', _fovSectorPath(hfov, 40));

        const display = ((trueYaw % 360) + 360) % 360;
        const yawLabel = document.getElementById('fovYawLabel');
        const cardLabel = document.getElementById('fovCardinal');
        if (yawLabel) yawLabel.textContent = display.toFixed(0) + '°';
        if (cardLabel) cardLabel.textContent = _fovCardinal(display);
    } catch (e) { /* viewer belum siap */ }
}

/**
 * Memperbarui posisi minimap secara langsung berdasarkan data scene aktif saat ini
 * Dapat dipanggil dari luar (misal setelah form config disimpan)
 */
function refreshActiveMiniMap() {
    // Jika variabel scenesData dan activeSceneId tersedia di global scope
    if (typeof scenesData !== 'undefined' && scenesData.length > 0) {
        // Cari scene yang sedang aktif saat ini
        let activeScene = null;
        
        // Cek apakah activeSceneId dari scene-management.js tersedia
        if (typeof activeSceneId !== 'undefined' && activeSceneId !== null) {
            activeScene = scenesData.find(s => String(s.id) === String(activeSceneId));
        }
        
        // Jika tidak ketemu, fallback ke scene pertama atau dari dropdown viewer
        if (!activeScene) {
            const selectElement = document.getElementById('sceneSelect');
            if (selectElement && selectElement.value !== "") {
                activeScene = scenesData[selectElement.value];
            } else {
                activeScene = scenesData[0];
            }
        }

        if (activeScene) {
            updateMiniMap(activeScene);
        }
    }
}