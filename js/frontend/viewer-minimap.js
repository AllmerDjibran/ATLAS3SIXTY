// ==========================================
// MINIMAP LEAFLET & KOMPAS UNTUK VIEWER 360
// Depends on: pannellum-viewer.js (variabel global `viewer`, `scenesData`)
// ==========================================
let miniMap = null;
let miniMapMarker = null;
let compassPollId = null;

// Fallback koordinat jika scene belum punya lat/lng (mis. sebelum data dimuat)
const MINIMAP_DEFAULT_LATLNG = [-7.9826, 112.6308];

document.addEventListener('DOMContentLoaded', () => {
    initMiniMap();
    startCompassSync();

    // Pastikan ukuran minimap & kompas tersinkron saat tab Viewer dibuka
    // (container tersembunyi tidak punya ukuran, jadi Leaflet perlu di-refresh)
    const tabViewer = document.getElementById('tabViewer');
    if (tabViewer) {
        tabViewer.addEventListener('click', () => {
            setTimeout(() => {
                if (miniMap) miniMap.invalidateSize();
            }, 300);
        });
    }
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
    if (!scene) return;

    const lat = parseFloat(scene.latitude);
    const lng = parseFloat(scene.longitude);
    if (isNaN(lat) || isNaN(lng)) return;

    if (!miniMap) initMiniMap();
    if (!miniMap) return;

    const latlng = [lat, lng];

    if (miniMapMarker) {
        miniMapMarker.setLatLng(latlng);
    } else {
        miniMapMarker = L.marker(latlng).addTo(miniMap);
    }

    miniMap.setView(latlng, miniMap.getZoom() || 17);

    // Container bisa saja baru terlihat (mis. setelah ganti tab), pastikan
    // Leaflet menghitung ulang ukurannya supaya tile tidak terpotong.
    setTimeout(() => {
        if (miniMap) miniMap.invalidateSize();
    }, 200);
}

// ---- Kompas: jarum mengikuti arah pandang (yaw) viewer Pannellum ----

function startCompassSync() {
    stopCompassSync();
    compassPollId = setInterval(updateCompassNeedle, 100);
}

function stopCompassSync() {
    if (compassPollId) {
        clearInterval(compassPollId);
        compassPollId = null;
    }
}

function updateCompassNeedle() {
    const needle = document.getElementById('viewerCompassNeedle');
    if (!needle || !viewer || typeof viewer.getYaw !== 'function') return;

    const yaw = viewer.getYaw() || 0;
    const northOffset = (typeof viewer.getNorthOffset === 'function' ? viewer.getNorthOffset() : 0) || 0;

    // Jarum menunjuk ke utara sebenarnya relatif terhadap arah pandang saat ini
    const rotation = -(yaw - northOffset);

    needle.style.transform = `rotate(${rotation}deg)`;
}
