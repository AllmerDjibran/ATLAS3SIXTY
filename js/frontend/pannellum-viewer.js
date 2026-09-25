// ==========================================
// PANNELLUM VIEWER & DYNAMIC SCENE LOADER
// ==========================================
let viewer = null;
let scenesData = []; 

document.addEventListener('DOMContentLoaded', () => {
    // Ambil data pertama kali saat halaman dimuat
    fetchScenesFromDB(false);

    // Ketika tab viewer diklik, otomatis ambil data terbaru dari database & resize viewer
    const tabViewer = document.getElementById('tabViewer');
    if (tabViewer) {
        tabViewer.addEventListener('click', () => {
            // Ambil data terbaru secara senyap saat tab dibuka
            fetchScenesFromDB(false);

            if (viewer) {
                setTimeout(() => { viewer.resize(); }, 300);
            }
        });
    }
});

/**
 * Mengambil data scene dari getScenes.php
 * @param {boolean} showNotification - Apakah ingin menampilkan alert sukses saat di-refresh manual
 */
function fetchScenesFromDB(showNotification = false) {
    fetch('getScenes.php')
        .then(response => response.json())
        .then(result => {
            if (result.status === 'success' && result.data.length > 0) {
                // Cek apakah ada data baru dengan membandingkan panjang data atau ID teratas
                const isNewData = scenesData.length === 0 || result.data[0].id !== scenesData[0].id;
                
                scenesData = result.data;
                populateSceneDropdown(scenesData);

                // Jika viewer belum ada sama sekali, muat scene pertama secara otomatis
                if (!viewer && scenesData.length > 0) {
                    const firstScene = scenesData[0];
                    loadPannellumViewer(
                        firstScene.panorama, 
                        firstScene.default_yaw, 
                        firstScene.default_pitch, 
                        firstScene.h_fov || 100, 
                        firstScene.north_offset || 0
                    );

                    if (typeof updateMiniMap === 'function') {
                        updateMiniMap(firstScene);
                    }
                }

                if (showNotification) {
                    console.log('Daftar scene berhasil diperbarui.');
                }
            } else {
                const selectElement = document.getElementById('sceneSelect');
                selectElement.innerHTML = '<option value="" disabled>Tidak ada scene tersedia</option>';
            }
        })
        .catch(error => {
            console.error('Gagal memuat scene:', error);
        });
}

// Memasukkan data ke dalam elemen <select>
function populateSceneDropdown(scenes) {
    const selectElement = document.getElementById('sceneSelect');
    const currentValue = selectElement.value; // Simpan pilihan aktif saat ini (jika ada)
    
    selectElement.innerHTML = ''; 

    scenes.forEach((scene, index) => {
        const option = document.createElement('option');
        option.value = index; 
        option.textContent = scene.title;
        selectElement.appendChild(option);
    });

    // Jika sebelumnya user sedang memilih index tertentu, pertahankan jika masih valid
    if (currentValue !== "" && currentValue < scenes.length) {
        selectElement.value = currentValue;
    }
}

// Fungsi pemuat Pannellum Viewer
function loadPannellumViewer(imagePath, defaultYaw = 0, defaultPitch = 0, hfov = 100, northOffset = 0) {
    if (viewer) {
        viewer.destroy();
    }
    viewer = pannellum.viewer('panorama', {
        "type": "equirectangular",
        "panorama": imagePath,
        "autoLoad": true,
        "yaw": parseFloat(defaultYaw) || 0,
        "pitch": parseFloat(defaultPitch) || 0,
        "hfov": parseFloat(hfov) || 100,
        // Kompas bawaan Pannellum dimatikan karena sudah digantikan oleh
        // kompas custom di panel minimap (lihat viewer-minimap.js)
        "compass": false,
        "northOffset": parseFloat(northOffset) || 0,
        "showControls": true,
        "showZoomCtrl": false,
        "showFullscreenCtrl": false
    });

    // Sinkronkan kompas custom begitu viewer siap
    if (typeof startCompassSync === 'function') {
        startCompassSync();
    }
}

// Handler ketika dropdown scene diubah
function onSceneChange(selectElement) {
    const index = selectElement.value;
    const scene = scenesData[index];

    if (scene && viewer) {
        loadPannellumViewer(
            scene.panorama,
            scene.default_yaw,
            scene.default_pitch,
            scene.h_fov || 100,
            scene.north_offset || 0
        );

        if (typeof updateMiniMap === 'function') {
            updateMiniMap(scene);
        }
    }
}

// Fungsi refresh ukuran viewer
function refreshPannellumViewer() {
    if (viewer) {
        setTimeout(() => {
            viewer.resize(); 
        }, 300); 
    }
}

// Tambahkan fungsi ini untuk mengaktifkan kontrol kustom pojok kiri bawah
document.addEventListener('DOMContentLoaded', () => {
    const btnZoomIn = document.getElementById('customZoomIn');
    const btnZoomOut = document.getElementById('customZoomOut');
    const btnFullscreen = document.getElementById('customFullscreen');

    if (btnZoomIn) {
        btnZoomIn.addEventListener('click', () => {
            if (viewer && typeof viewer.setHfov === 'function') {
                const currentHfov = viewer.getHfov();
                // Angka '15' adalah besar lompatan zoom, '200' adalah durasi milidetik (buat lebih kecil misal 100 atau 0 agar instan)
                viewer.setHfov(Math.max(currentHfov - 15, 20), false, 150); 
            }
        });
    }

    if (btnZoomOut) {
        btnZoomOut.addEventListener('click', () => {
            if (viewer && typeof viewer.setHfov === 'function') {
                const currentHfov = viewer.getHfov();
                // Lompatan zoom out sebesar 15 dengan durasi animasi singkat (150ms)
                viewer.setHfov(Math.min(currentHfov + 15, 120), false, 150); 
            }
        });
    }

    if (btnFullscreen) {
        btnFullscreen.addEventListener('click', () => {
            if (viewer && typeof viewer.toggleFullscreen === 'function') {
                viewer.toggleFullscreen();
            }
        });
    }
});