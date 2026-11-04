// ==========================================
// PANNELLUM VIEWER & DYNAMIC SCENE LOADER
// ==========================================
let viewer = null;
let scenesData = []; 
let viewerTabActivated = false;   // panorama baru dimuat setelah tab Viewer dibuka
let sceneDropdownSignature = '';  // hindari membangun ulang <select> bila data sama

document.addEventListener('DOMContentLoaded', () => {
    // Halaman login tidak punya navbar; akun pending punya tab tapi disembunyikan.
    // Keduanya tidak boleh memanggil endpoint ber-sesi (akan 403).
    const tabViewer = document.getElementById('tabViewer');
    if (!tabViewer || tabViewer.classList.contains('hidden')) return;

    // Ambil data pertama kali saat halaman dimuat (panorama ditunda sampai tab dibuka)
    fetchScenesFromDB(false);

    // Ketika tab viewer diklik, otomatis ambil data terbaru dari database & resize viewer
    if (tabViewer) {
        tabViewer.addEventListener('click', () => {
            viewerTabActivated = true;
            // Ambil data terbaru secara senyap saat tab dibuka
            fetchScenesFromDB(false);

            if (viewer) {
                setTimeout(() => { viewer.resize(); }, 300);
            }
        });
    }
});

/**
 * Mengambil data scene dari getScenes.php (dipakai bersama lewat atlasLoadScenes)
 * @param {boolean} showNotification - Apakah ingin menampilkan alert sukses saat di-refresh manual
 * @param {boolean} force - Paksa request baru setelah data scene berubah
 */
function fetchScenesFromDB(showNotification = false, force = false) {
    return atlasLoadScenes(force)
        .then(result => {
            if (result.status === 'success' && result.data && result.data.length > 0) {
                // Cek apakah ada data baru dengan membandingkan panjang data atau ID teratas
                const isNewData = scenesData.length === 0 || result.data[0].id !== scenesData[0].id;
                
                scenesData = result.data;

                // Bangun ulang dropdown hanya jika daftar/title berubah (10k scene = mahal)
                const signature = scenesData.map(s => s.id + ':' + (s.title || '')).join('\u0001');
                if (signature !== sceneDropdownSignature) {
                    sceneDropdownSignature = signature;
                    populateSceneDropdown(scenesData);
                }

                // Muat panorama pertama hanya setelah tab Viewer benar-benar dibuka,
                // supaya halaman Dashboard tidak mengunduh gambar besar di awal.
                if (!viewer && scenesData.length > 0 && viewerTabActivated) {
                    const firstScene = scenesData[0];
                    loadPannellumViewer(
                        firstScene.panorama, 
                        firstScene.default_yaw, 
                        firstScene.default_pitch, 
                        firstScene.h_fov || 100, 
                        firstScene.north_offset || 0,
                        firstScene.id // ✅ Tambahkan ini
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
    if (!selectElement) return;
    const currentValue = selectElement.value; // Simpan pilihan aktif saat ini (jika ada)
    
    selectElement.innerHTML = ''; 

    scenes.forEach((scene, index) => {
        const option = document.createElement('option');
        option.value = index; 
        option.textContent = scene.title;
        selectElement.appendChild(option);
    });

    // Prioritaskan scene yang benar-benar tampil di viewer. Setelah scene dihapus,
    // index lama bisa bergeser dan menunjuk scene yang salah.
    const activeIndex = (typeof viewerSceneId !== 'undefined' && viewerSceneId !== null)
        ? scenes.findIndex(s => String(s.id) === String(viewerSceneId))
        : -1;
    if (activeIndex !== -1) {
        selectElement.value = activeIndex;
    } else if (currentValue !== "" && currentValue < scenes.length) {
        selectElement.value = currentValue;
    }
}

// ==========================================
// CACHE PANORAMA DI SISI KLIEN
// ==========================================
// Pannellum memuat gambar lewat URL. Agar panorama yang sudah pernah dibuka tidak
// diunduh dan di-parse ulang, gambar diambil sekali sebagai Blob lalu disimpan:
//   - memori    : object URL, membuat perpindahan scene dalam sesi yang sama instan
//   - IndexedDB : blob, tetap tersedia setelah halaman di-reload
// Nama file panorama berasal dari nama acak dan isinya tidak pernah berubah, jadi
// URL aman dipakai sebagai kunci. Bila IndexedDB/fetch gagal, URL asli dipakai lagi.
const PANO_CACHE_MEMORY_LIMIT = 6;
const PANO_CACHE_MEMORY_BYTES_LIMIT = 128 * 1024 * 1024; // panorama 50 MB jangan menahan 6 blob sekaligus
const PANO_CACHE_DB_NAME = 'atlas-panorama-cache';
const PANO_CACHE_STORE = 'panoramas';
const PANO_CACHE_DB_LIMIT = 20;
const panoCacheMemory = new Map();   // url absolut -> { url: object URL, size } (paling baru di akhir)
const panoCachePending = new Map();  // url absolut -> Promise object URL (dedupe)
let panoCacheMemoryBytes = 0;
let panoCacheActiveKey = null;       // scene yang sedang tampil: URL-nya tidak boleh dicabut
let panoCacheDbPromise = null;
let viewerLoadToken = 0;             // validasi scene terakhir saat cache masih dimuat

function panoCacheKey(path) {
    try {
        const url = new URL(path, document.baseURI);
        return (url.protocol === 'http:' || url.protocol === 'https:') ? url.href : '';
    } catch (e) {
        return '';
    }
}

function panoCacheDb() {
    if (panoCacheDbPromise) return panoCacheDbPromise;
    panoCacheDbPromise = new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) { reject(new Error('IndexedDB tidak tersedia')); return; }
        const req = indexedDB.open(PANO_CACHE_DB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(PANO_CACHE_STORE)) {
                const store = db.createObjectStore(PANO_CACHE_STORE, { keyPath: 'url' });
                store.createIndex('savedAt', 'savedAt');
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB gagal dibuka'));
    });
    return panoCacheDbPromise;
}

function panoCacheDbGet(key) {
    return panoCacheDb().then(db => new Promise((resolve, reject) => {
        const req = db.transaction(PANO_CACHE_STORE, 'readonly')
            .objectStore(PANO_CACHE_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
    }));
}

function panoCacheDbPut(key, blob) {
    return panoCacheDb().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(PANO_CACHE_STORE, 'readwrite');
        tx.objectStore(PANO_CACHE_STORE).put({ url: key, blob, savedAt: Date.now() });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
    }));
}

// Buang entri tertua bila cache melebihi batas agar disk pengguna tidak penuh.
function panoCacheDbPrune(protectKey) {
    return panoCacheDb().then(db => new Promise(resolve => {
        const tx = db.transaction(PANO_CACHE_STORE, 'readwrite');
        const store = tx.objectStore(PANO_CACHE_STORE);
        const countReq = store.count();
        countReq.onsuccess = () => {
            let extra = countReq.result - PANO_CACHE_DB_LIMIT;
            if (extra <= 0) return;
            const cursorReq = store.index('savedAt').openCursor();
            cursorReq.onsuccess = (ev) => {
                const cursor = ev.target.result;
                if (!cursor || extra <= 0) return;
                if (cursor.value.url !== protectKey) {
                    cursor.delete();
                    extra--;
                }
                cursor.continue();
            };
        };
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
    })).catch(() => false);
}

function panoCacheTrimMemory(protectKey) {
    while (panoCacheMemory.size > PANO_CACHE_MEMORY_LIMIT || panoCacheMemoryBytes > PANO_CACHE_MEMORY_BYTES_LIMIT) {
        let victimKey = null;
        for (const key of panoCacheMemory.keys()) {
            // Scene yang sedang tampil dan scene yang baru masuk tidak boleh dicabut;
            // kalau keduanya satu-satunya isi cache, batas boleh terlampaui sedikit.
            if (key !== protectKey && key !== panoCacheActiveKey) { victimKey = key; break; }
        }
        if (!victimKey) break;
        const victim = panoCacheMemory.get(victimKey);
        panoCacheMemory.delete(victimKey);
        panoCacheMemoryBytes -= victim.size || 0;
        URL.revokeObjectURL(victim.url);
    }
}

// ---------- Status pemuatan panorama ----------
// Dua mode: "download" (belum pernah dibuka, progress bar) dan "load"
// (sudah di cache, cukup spinner karena tidak ada transfer jaringan).

function panoStatusEl() {
    return document.getElementById('panoStatus');
}

function panoStatusShow(mode) {
    const el = panoStatusEl();
    if (!el) return;
    el.classList.remove('hidden', 'is-download', 'is-load', 'is-indeterminate');
    el.classList.add(mode === 'download' ? 'is-download' : 'is-load');
    const text = el.querySelector('.pano-status-text');
    if (text) text.textContent = mode === 'download' ? 'Mengunduh panorama…' : 'Memuat panorama…';
    const fill = el.querySelector('.pano-status-fill');
    if (fill) fill.style.width = '0%';
    const detail = el.querySelector('.pano-status-detail');
    if (detail) detail.textContent = '';
}

function panoStatusProgress(key, loaded, total) {
    if (key !== panoCacheActiveKey) return; // progres scene lama diabaikan
    const el = panoStatusEl();
    if (!el || el.classList.contains('hidden') || !el.classList.contains('is-download')) return;
    const fill = el.querySelector('.pano-status-fill');
    const detail = el.querySelector('.pano-status-detail');
    if (!total) {
        el.classList.add('is-indeterminate');
        return;
    }
    el.classList.remove('is-indeterminate');
    const percent = Math.min(100, Math.round(loaded / total * 100));
    if (fill) fill.style.width = percent + '%';
    if (detail) detail.textContent = `${percent}% · ${panoFormatBytes(loaded)} / ${panoFormatBytes(total)}`;
}

function panoStatusHide() {
    panoStatusEl()?.classList.add('hidden');
}

function panoFormatBytes(bytes) {
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
    if (bytes >= 1024) return Math.round(bytes / 1024) + ' KB';
    return bytes + ' B';
}

// Unduh lewat XHR agar onprogress bisa memberi persentase tanpa menyalin chunk manual.
function panoFetchBlob(url, onProgress) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.responseType = 'blob';
        xhr.onprogress = (e) => {
            if (e.lengthComputable) onProgress(e.loaded, e.total);
            else onProgress(e.loaded, 0);
        };
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response);
            else reject(new Error('HTTP ' + xhr.status));
        };
        xhr.onerror = () => reject(new Error('Jaringan gagal'));
        xhr.send();
    });
}

// Kembalikan URL (biasanya object URL) yang siap dipakai Pannellum. Dedupe lewat
// panoCachePending sehingga klik cepat pada scene yang sama tidak memicu fetch ganda.
function atlasPanoramaCachedUrl(path) {
    const key = panoCacheKey(path);
    if (!key) return Promise.resolve(path);

    const memHit = panoCacheMemory.get(key);
    if (memHit) {
        panoCacheMemory.delete(key);
        panoCacheMemory.set(key, memHit);
        return Promise.resolve(memHit.url);
    }
    if (panoCachePending.has(key)) return panoCachePending.get(key);

    const task = (async () => {
        let blob = null;
        try {
            const rec = await panoCacheDbGet(key);
            if (rec && rec.blob) blob = rec.blob;
        } catch (e) { /* IndexedDB tidak tersedia: lanjut ke jaringan */ }

        if (!blob) {
            if (key === panoCacheActiveKey) panoStatusShow('download');
            blob = await panoFetchBlob(key, (loaded, total) => panoStatusProgress(key, loaded, total));
            panoCacheDbPut(key, blob)
                .then(() => panoCacheDbPrune(key))
                .catch(() => { /* cache persisten opsional */ });
        }
        // Unduhan selesai (atau cache hit): sisa waktu adalah decode Pannellum.
        if (key === panoCacheActiveKey) panoStatusShow('load');

        const objectUrl = URL.createObjectURL(blob);
        const prev = panoCacheMemory.get(key);
        if (prev) {
            panoCacheMemoryBytes -= prev.size || 0;
            URL.revokeObjectURL(prev.url);
            panoCacheMemory.delete(key);
        }
        panoCacheMemory.set(key, { url: objectUrl, size: blob.size });
        panoCacheMemoryBytes += blob.size;
        panoCacheTrimMemory(key);
        return objectUrl;
    })().catch(err => {
        console.warn('Cache panorama dilewati:', err);
        if (key === panoCacheActiveKey) panoStatusShow('load'); // Pannellum memuat URL asli
        return path;
    }).finally(() => {
        panoCachePending.delete(key);
    });

    panoCachePending.set(key, task);
    return task;
}

// Fungsi pemuat Pannellum Viewer
function loadPannellumViewer(imagePath, defaultYaw = 0, defaultPitch = 0, hfov = 100, northOffset = 0, sceneId = null) {
    // Catat scene yang diminta SEGERA (bukan menunggu event 'load'), agar pemilihan
    // scene yang cepat tidak memakai nilai scene sebelumnya. null = preview file lokal.
    if (typeof viewerSceneId !== 'undefined') viewerSceneId = sceneId || null;

    if (viewer) {
        // Bersihkan hotspot nav link milik scene sebelumnya sebelum viewer di-destroy
        if (typeof clearViewerHotspots === 'function') {
            clearViewerHotspots();
        }
        viewer.destroy();
        viewer = null;
    }

    // Token memastikan hanya scene yang dipilih TERAKHIR yang dibuat, meskipun
    // resolusi cache scene sebelumnya selesai belakangan.
    const loadToken = ++viewerLoadToken;
    const buildViewer = (resolvedPath) => {
        if (loadToken !== viewerLoadToken) return;
        mountPannellumViewer(resolvedPath, defaultYaw, defaultPitch, hfov, northOffset, sceneId);
    };

    const isLocalPreview = /^(blob:|data:)/i.test(String(imagePath || ''));
    // Object URL scene yang sedang/diminta tampil tidak boleh dicabut oleh trim cache.
    panoCacheActiveKey = isLocalPreview ? null : (panoCacheKey(imagePath) || null);

    // Tampilkan status segera; berubah ke mode unduh bila cache miss.
    panoStatusShow('load');

    if (isLocalPreview) {
        buildViewer(imagePath);   // preview file lokal tidak perlu cache
        return;
    }
    atlasPanoramaCachedUrl(imagePath).then(buildViewer);
}

function mountPannellumViewer(imagePath, defaultYaw, defaultPitch, hfov, northOffset, sceneId) {
    const currentViewer = pannellum.viewer('panorama', {
        "type": "equirectangular",
        "panorama": imagePath,
        "autoLoad": true,
        "yaw": parseFloat(defaultYaw) || 0,
        "pitch": parseFloat(defaultPitch) || 0,
        "hfov": parseFloat(hfov) || 100,
        "compass": false,
        "northOffset": parseFloat(northOffset) || 0,
        "showControls": true,
        "showZoomCtrl": false,
        "showFullscreenCtrl": false,
        // Teks hotspot/judul dari data di-escape (cegah XSS lewat innerHTML Pannellum)
        "escapeHTML": true
    });
    viewer = currentViewer;

    currentViewer.on('load', () => {
        // Instance lama yang sudah di-destroy masih bisa menyelesaikan load-nya
        // belakangan; abaikan agar hotspot scene lama tidak menimpa scene yang tampil.
        if (viewer !== currentViewer) return;
        panoStatusHide();
        if (typeof loadViewerHotspots === 'function' && sceneId) {
            loadViewerHotspots(sceneId);
        }
    });

    currentViewer.on('error', () => {
        if (viewer !== currentViewer) return;
        panoStatusHide(); // biarkan indikator error bawaan Pannellum terlihat
    });

    // Sinkronkan kompas custom begitu viewer siap
    if (typeof startCompassSync === 'function') {
        startCompassSync();
    }

    // Dropdown viewer harus menampilkan scene yang benar-benar sedang tampil
    if (sceneId) {
        const selectElement = document.getElementById('sceneSelect');
        if (selectElement) {
            const targetIndex = scenesData.findIndex(s => String(s.id) === String(sceneId));
            if (targetIndex !== -1) selectElement.value = targetIndex;
        }
        // Hotspot (nav link + observation) dimuat lewat event 'load' di atas,
        // karena addHotSpot gagal jika dipanggil sebelum panorama siap.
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
            scene.north_offset || 0,
            scene.id // <-- Pastikan scene.id diteruskan di sini agar nav link ikut dimuat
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

// State picker orientasi: preview panorama dari file yang sedang dipilih di form
let orientationPickerPreview = null; // { scene, yaw, pitch } viewer sebelum preview
let orientationPickerBlobUrl = null; // object URL file panorama yang sedang dipreview

function setSceneSelectorHidden(hidden) {
    const panel = document.getElementById('sceneSelectorPanel');
    if (panel) panel.classList.toggle('hidden', hidden);
}

// True bila user memilih file panorama BARU di form (bukan file "gaung" scene tersimpan).
function hasNewPanoramaFile() {
    const upload = document.getElementById('panoramaUpload');
    const file = upload && upload.files && upload.files[0];
    if (!file) return false;
    return !(typeof window.panoramaIsEchoed === 'function' && window.panoramaIsEchoed());
}

// Tampilkan file panorama dari form di viewer. Dipakai scene baru maupun scene lama
// yang gambarnya baru diganti tetapi belum disimpan — yang tampil harus gambar baru,
// bukan panorama tersimpan di database.
function previewSelectedPanorama() {
    const upload = document.getElementById('panoramaUpload');
    const file = upload && upload.files && upload.files[0];
    if (!file) {
        atlasToast.warning('Pilih file panorama terlebih dahulu, atau simpan scene ini lalu tekan "Atur dari Viewer".');
        return false;
    }

    // Ingat scene yang tampil sekarang agar bisa dipulihkan setelah picker ditutup
    orientationPickerPreview = null;
    if (typeof viewerSceneId !== 'undefined' && viewerSceneId && typeof findSceneById === 'function') {
        const prevScene = findSceneById(viewerSceneId);
        if (prevScene) {
            orientationPickerPreview = {
                scene: prevScene,
                yaw: viewer ? viewer.getYaw() : prevScene.default_yaw,
                pitch: viewer ? viewer.getPitch() : prevScene.default_pitch
            };
        }
    }

    if (orientationPickerBlobUrl) URL.revokeObjectURL(orientationPickerBlobUrl);
    orientationPickerBlobUrl = URL.createObjectURL(file);

    // Preview file lokal tanpa ID scene (loadPannellumViewer mengosongkan viewerSceneId)
    loadPannellumViewer(
        orientationPickerBlobUrl,
        document.getElementById('default_yaw_input')?.value || 0,
        document.getElementById('default_pitch_input')?.value || 0,
        document.getElementById('hfovInput')?.value || 100,
        document.getElementById('cfgNorthOffset')?.value || 0,
        null
    );
    return true;
}

// Tutup mode picker: tampilkan lagi pemilih scene; jika viewer sedang mempreview
// file lokal, pulihkan scene sebelumnya dan lepaskan object URL.
function closeOrientationPicker() {
    const overlay = document.getElementById('orientationPickerOverlay');
    if (overlay) overlay.classList.add('hidden');
    setSceneSelectorHidden(false);

    const prev = orientationPickerPreview;
    orientationPickerPreview = null;
    if (prev && prev.scene && typeof showSceneInViewer === 'function') {
        showSceneInViewer(prev.scene, prev.yaw, prev.pitch);
        if (orientationPickerBlobUrl) {
            URL.revokeObjectURL(orientationPickerBlobUrl);
            orientationPickerBlobUrl = null;
        }
    }
    // Database kosong (tidak ada scene sebelumnya): biarkan preview tetap tampil,
    // object URL tidak dilepas agar gambarnya tidak hilang.
}

document.addEventListener('DOMContentLoaded', () => {
    const btnPick = document.getElementById('btnPickOrientation');
    const overlay = document.getElementById('orientationPickerOverlay');
    const btnSave = document.getElementById('btnSaveOrientation');
    const btnCancel = document.getElementById('btnCancelOrientation');
    
    const inputYaw = document.getElementById('default_yaw_input');
    const inputPitch = document.getElementById('default_pitch_input');
    const panoForm = document.getElementById('panoForm'); 
    
    if (btnPick) {
        btnPick.addEventListener('click', (e) => {
            e.preventDefault();
            
            if (!overlay) {
                atlasToast.error('Elemen overlay "orientationPickerOverlay" belum tersedia di halaman.');
                return;
            }

            // Pindahkan otomatis ke tab Viewer saat mode picker dibuka
            const tabViewer = document.getElementById('tabViewer');
            if (tabViewer) {
                tabViewer.click();
            }

            // Prioritas utama: file panorama yang BARU dipilih di form. Baik pada scene
            // baru maupun scene lama yang gambarnya diganti (belum disimpan), viewer harus
            // menampilkan file itu — bukan panorama lama yang masih tersimpan di database.
            const editedId = document.getElementById('formEditId')?.value || '';
            if (hasNewPanoramaFile()) {
                previewSelectedPanorama();
            } else if (editedId) {
                // Viewer bisa saja sedang menampilkan scene lain (pemilihan Viewer & Config
                // independen). Pastikan yang tampil adalah scene yang sedang diedit, agar
                // yaw/pitch tidak salah scene.
                if (typeof viewerSceneId !== 'undefined' && String(viewerSceneId) !== String(editedId)) {
                    const editedScene = (typeof findSceneById === 'function') ? findSceneById(editedId) : null;
                    if (editedScene) {
                        if (typeof showSceneInViewer === 'function') {
                            showSceneInViewer(editedScene, editedScene.default_yaw, editedScene.default_pitch);
                        } else {
                            loadPannellumViewer(
                                editedScene.panorama,
                                editedScene.default_yaw,
                                editedScene.default_pitch,
                                editedScene.h_fov || 100,
                                editedScene.north_offset || 0,
                                editedScene.id
                            );
                        }
                    }
                }
            } else if (!previewSelectedPanorama()) {
                // Scene baru tanpa file: jangan tampilkan scene lain sebagai pengganti
                const tabConfig = document.getElementById('tabConfig');
                if (tabConfig) tabConfig.click();
                return;
            }

            if (typeof viewer === 'undefined' || !viewer) {
                atlasToast.warning('Panorama belum bisa dimuat di viewer.');
                return;
            }

            // Pemilih scene disembunyikan selama penentuan yaw/pitch agar tidak ada
            // perpindahan scene yang membuat nilai yang diambil berasal dari panorama lain.
            setSceneSelectorHidden(true);
            overlay.classList.remove('hidden');

            setTimeout(() => {
                if (viewer && typeof viewer.resize === 'function') {
                    viewer.resize();
                }
            }, 100);
        });
    }

    if (btnCancel) {
        btnCancel.addEventListener('click', () => {
            closeOrientationPicker();

            // Cancel juga kembali ke tab Config (sebelumnya user tertahan di Viewer)
            const tabConfig = document.getElementById('tabConfig');
            if (tabConfig) tabConfig.click();
        });
    }

    if (btnSave) {
        btnSave.addEventListener('click', () => {
            if (typeof viewer !== 'undefined' && viewer) {
                // 1. Ambil nilai yaw dan pitch kamera saat ini dari viewer
                let currentYaw = viewer.getYaw();
                let currentPitch = viewer.getPitch();

                // Normalisasi Yaw agar berada di rentang 0 - 360 derajat
                currentYaw = (currentYaw % 360 + 360) % 360;

                // Masukkan ke dalam input form
                if (inputYaw) inputYaw.value = currentYaw.toFixed(2);
                if (inputPitch) inputPitch.value = currentPitch.toFixed(2);
                [inputYaw, inputPitch].forEach((el) => {
                    if (!el) return;
                    el.classList.remove('field-flash');
                    void el.offsetWidth;
                    el.classList.add('field-flash');
                });
            }

            // Sembunyikan overlay + kembalikan pemilih scene
            closeOrientationPicker();

            // 2. Kembali ke halaman/tab Config secara otomatis
            // (Sesuaikan ID tombol/tab config di aplikasi Anda, misal: 'tabConfig' atau 'btnConfig')
            const tabConfig = document.getElementById('tabConfig') || document.querySelector('[href="#panelConfig"]') || document.querySelector('.tab-config');
            if (tabConfig) {
                tabConfig.click();
            } else {
                // Fallback: Jika menggunakan sistem kelas/tampilan panel biasa
                const panelConfig = document.getElementById('panelConfig');
                if (panelConfig) {
                    panelConfig.classList.remove('hidden');
                }
            }

            // 3. Otomatis simpan ke database
            if (panoForm) {
                const sceneIdInput = document.getElementById('sceneId');
                if (sceneIdInput && sceneIdInput.value.trim() !== "") {
                    // Beri jeda sedikit agar transisi tab berjalan mulus sebelum request submit dikirim
                    setTimeout(() => {
                        const submitEvent = new Event('submit', { cancelable: true, bubbles: true });
                        panoForm.dispatchEvent(submitEvent);
                    }, 200);
                } else {
                    atlasToast.warning('Arah pandang sudah dimasukkan ke form, tetapi Scene ID masih kosong. Lengkapi data scene lainnya lalu simpan scene ini terlebih dahulu.');
                }
            }
        });
    }
});