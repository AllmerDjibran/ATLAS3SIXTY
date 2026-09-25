// ==========================================
// LEAFLET MAP PICKER (CONFIG - KOORDINAT)
// ==========================================
let pickerMap = null; // Buat variabel global agar bisa diakses fungsi lain jika diperlukan

document.addEventListener('DOMContentLoaded', () => {
    const mapContainer = document.getElementById('coordinatePickerMap');
    if (!mapContainer) return;

    // Inisialisasi peta
    pickerMap = L.map('coordinatePickerMap').setView([-7.9826, 112.6308], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(pickerMap);

    let marker = null;
    const latInput = document.getElementById('latInput');
    const lngInput = document.getElementById('lngInput');

    pickerMap.on('click', function(e) {
        const lat = e.latlng.lat.toFixed(6);
        const lng = e.latlng.lng.toFixed(6);
        latInput.value = lat;
        lngInput.value = lng;

        if (marker) {
            marker.setLatLng(e.latlng);
        } else {
            marker = L.marker(e.latlng, { draggable: true }).addTo(pickerMap);
            marker.on('dragend', function(event) {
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
            if (marker) {
                marker.setLatLng(newLatLng);
            } else {
                marker = L.marker(newLatLng, { draggable: true }).addTo(pickerMap);
            }
            pickerMap.panTo(newLatLng);
        }
    }

    if (latInput && lngInput) {
        latInput.addEventListener('change', updateMarkerFromInputs);
        lngInput.addEventListener('change', updateMarkerFromInputs);
    }
});

/**
 * Panggil fungsi ini ketika panel config / tab konfigurasi diklik atau dibuka
 */
function refreshMapSize() {
    if (pickerMap) {
        // Berikan jeda agar render CSS/animasi panel selesai sepenuhnya
        setTimeout(() => {
            pickerMap.invalidateSize();
        }, 300); // 300 milidetik biasanya sudah sangat aman
    }
}

// Panggil refreshMapSize ketika tombol tab Config diklik
document.addEventListener('DOMContentLoaded', () => {
    const tabConfig = document.getElementById('tabConfig');
    if (tabConfig) {
        tabConfig.addEventListener('click', () => {
            // Berikan sedikit waktu agar transisi panel / kelas aktif selesai
            if (typeof refreshMapSize === 'function') {
                refreshMapSize();
            }
        });
    }
});