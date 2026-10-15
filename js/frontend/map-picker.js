// ==========================================
// LEAFLET MAP PICKER (CONFIG - KOORDINAT)
// ==========================================
let pickerMap = null; 
let pickerMarker = null; // Ubah nama/jadikan global agar bisa diakses fungsi lain

document.addEventListener('DOMContentLoaded', () => {
    const mapContainer = document.getElementById('coordinatePickerMap');
    if (!mapContainer) return;

    // Inisialisasi peta (Default ke Malang/lokasi awal, nanti akan di-pan otomatis oleh scene)
    pickerMap = L.map('coordinatePickerMap').setView([-7.9826, 112.6308], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(pickerMap);

    const latInput = document.getElementById('latInput');
    const lngInput = document.getElementById('lngInput');

    pickerMap.on('click', function(e) {
        const lat = e.latlng.lat.toFixed(6);
        const lng = e.latlng.lng.toFixed(6);
        latInput.value = lat;
        lngInput.value = lng;

        if (pickerMarker) {
            pickerMarker.setLatLng(e.latlng);
        } else {
            pickerMarker = L.marker(e.latlng, { draggable: true, icon: atlasMarkerIcon }).addTo(pickerMap);
            pickerMarker.on('dragend', function(event) {
                const pos = event.target.getLatLng();
                latInput.value = pos.lat.toFixed(6);
                lngInput.value = pos.lng.toFixed(6);
            });
        }
    });

    function updateMarkerFromInputs() {
        const lat = parseFloat(latInput.value);
        const lng = parseFloat(lngInput.value);
        if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
            const newLatLng = [lat, lng];
            if (pickerMarker) {
                pickerMarker.setLatLng(newLatLng);
            } else {
                pickerMarker = L.marker(newLatLng, { draggable: true, icon: atlasMarkerIcon }).addTo(pickerMap);
                pickerMarker.on('dragend', function(event) {
                    const pos = event.target.getLatLng();
                    latInput.value = pos.lat.toFixed(6);
                    lngInput.value = pos.lng.toFixed(6);
                });
            }
            pickerMap.setView(newLatLng, pickerMap.getZoom()); // Pakai setView agar terpusat
        }
    }

    if (latInput && lngInput) {
        latInput.addEventListener('change', updateMarkerFromInputs);
        lngInput.addEventListener('change', updateMarkerFromInputs);
    }
});

/**
 * Fungsi global untuk menggeser peta & memperbarui marker secara otomatis berdasarkan koordinat scene
 */
function setMapLocation(lat, lng) {
    if (!pickerMap) return;

    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);

    if (!isNaN(parsedLat) && !isNaN(parsedLng)) {
        const targetLatLng = [parsedLat, parsedLng];

        // Beri sedikit jeda jika peta baru pertama kali dirender / panel baru dibuka
        setTimeout(() => {
            pickerMap.invalidateSize();
            pickerMap.setView(targetLatLng, 16); // Zoom level 16 cukup ideal untuk detail lokasi scene

            if (pickerMarker) {
                pickerMarker.setLatLng(targetLatLng);
            } else {
                pickerMarker = L.marker(targetLatLng, { draggable: true, icon: atlasMarkerIcon }).addTo(pickerMap);
                pickerMarker.on('dragend', function(event) {
                    const pos = event.target.getLatLng();
                    const latInput = document.getElementById('latInput');
                    const lngInput = document.getElementById('lngInput');
                    if (latInput) latInput.value = pos.lat.toFixed(6);
                    if (lngInput) lngInput.value = pos.lng.toFixed(6);
                });
            }
        }, 150);
    } else {
        // Jika latitude/longitude kosong, hapus marker jika ada
        if (pickerMarker && pickerMap) {
            pickerMap.removeLayer(pickerMarker);
            pickerMarker = null;
        }
    }
}

/**
 * Panggil fungsi ini ketika panel config / tab konfigurasi diklik atau dibuka
 */
function refreshMapSize() {
    if (pickerMap) {
        setTimeout(() => {
            pickerMap.invalidateSize();
        }, 300);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const tabConfig = document.getElementById('tabConfig');
    if (tabConfig) {
        tabConfig.addEventListener('click', () => {
            if (typeof refreshMapSize === 'function') {
                refreshMapSize();
            }
        });
    }
});