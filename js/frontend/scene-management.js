// ==========================================
// SCENE MANAGEMENT (CONFIG FORM, LIST, CRUD)
// Depends on: utils.js (escapeHtml), pannellum-viewer.js (loadPannellumViewer)
// ==========================================
let allScenes = [];
let activeSceneId = null;
let lastEditedSceneId = null; // Scene terakhir yang dimuat ke form (untuk mendeteksi perpindahan scene)
let pendingConfigPreviewScene = null; // preview panorama yang menunggu tab Config dibuka

// Deklarasikan variabel global untuk elemen nav link
let navLinksSection, formEditId;

// File panorama scene yang sedang dibuka, dipakai agar namanya tampil di "choose file"
// dan bisa dibaca EXIF-nya tanpa user harus mengupload ulang.
let panoEchoPath = null;
const panoEchoCache = new Map();

// ==========================================
// BASELINE FORM SCENE (aturan "Tidak ada perubahan untuk disimpan", mode edit)
// Snapshot diambil SETELAH form terisi penuh (populateForm / reset scene baru).
// ==========================================
let panoFormBaseline = null;

function panoCaptureBaseline() {
    const panoForm = document.getElementById('panoForm');
    panoFormBaseline = panoForm ? atlasSnapshot(panoForm) : null;
}

// True bila user memilih file panorama BARU (bukan "gaung" file scene yang tersimpan).
// atlasSnapshot tidak melihat isi input file, jadi perubahan file dicek terpisah.
function panoNewFileSelected() {
    const inp = document.getElementById('panoramaUpload');
    return !!(inp && inp.files.length && !(window.panoramaIsEchoed && window.panoramaIsEchoed()));
}

function echoScenePanorama(panoPath) {
    panoEchoPath = panoPath || null;
    if (typeof window.setScenePanoramaFile !== 'function') return;
    if (!panoPath) {
        window.clearPanoramaSelection();
        return;
    }
    const cached = panoEchoCache.get(panoPath);
    if (cached) {
        window.setScenePanoramaFile(cached);
        return;
    }
    fetch(panoPath)
        .then(res => res.ok ? res.blob() : Promise.reject(new Error('status ' + res.status)))
        .then(blob => {
            const file = new File([blob], panoPath.split('/').pop(), { type: blob.type || 'image/jpeg' });
            if (panoEchoCache.size > 6) panoEchoCache.clear();
            panoEchoCache.set(panoPath, file);
            // user mungkin sudah pindah scene selama file diunduh
            if (panoEchoPath === panoPath) window.setScenePanoramaFile(file);
        })
        .catch(err => console.warn('Gagal memuat file panorama scene:', err));
}

// Simpan isi form scene. Dipakai tombol "Simpan Scene" dan penerapan data EXIF.
async function submitPanoForm() {
    const panoForm = document.getElementById('panoForm');
    if (!panoForm) return null;

    const hiddenIdInput = document.getElementById('formEditId') || panoForm.querySelector("input[name='id']");
    const editingId = hiddenIdInput ? hiddenIdInput.value : null;

    // Mode edit + nilai form sama dengan baseline + tidak ada file baru -> tidak ada yang disimpan.
    if (editingId && panoFormBaseline && !atlasIsDirty(panoForm, panoFormBaseline) && !panoNewFileSelected()) {
        atlasToast.noChange();
        return { status: 'no_change', message: 'Tidak ada perubahan untuk disimpan' };
    }

    const formData = new FormData(panoForm);

    // File di input bisa jadi hanya "gaung" file scene yang tersimpan.
    // Bila user tidak memilih file baru, jangan dikirim ulang agar file tidak duplikat.
    if (window.panoramaIsEchoed && window.panoramaIsEchoed()) formData.delete('panoramaUpload');

    try {
        const response = await fetch("configFormController.php", { method: "POST", body: formData });
        const result = await response.json();
        atlasToast.respond(result, 'Scene tersimpan.');

        if (result.status === "success") {
            // Scene baru: pilih baris yang baru dibuat, jangan kembali ke scene sebelumnya.
            const savedId = result.id || editingId;
            loadScenes(savedId, true);

            if (typeof fetchScenesFromDB === 'function') {
                fetchScenesFromDB(false);
            }

            setTimeout(() => {
                if (typeof refreshActiveMiniMap === 'function') {
                    refreshActiveMiniMap();
                }
                // Jika viewer sedang menampilkan scene yang barusan disimpan,
                // muat ulang agar perubahan (panorama/orientasi) langsung terlihat
                if (savedId && typeof viewerSceneId !== 'undefined' && String(viewerSceneId) === String(savedId)) {
                    const refreshed = (typeof scenesData !== 'undefined' && scenesData.length ? scenesData : allScenes)
                        .find(s => String(s.id) === String(savedId));
                    if (refreshed && typeof loadPannellumViewer === 'function') {
                        loadPannellumViewer(
                            refreshed.panorama,
                            refreshed.default_yaw,
                            refreshed.default_pitch,
                            refreshed.h_fov || 100,
                            refreshed.north_offset || 0,
                            refreshed.id
                        );
                    }
                }
            }, 400);
        }
        return result;
    } catch (error) {
        console.error("Error:", error);
        atlasToast.connectionError('menyimpan data scene');
        return null;
    }
}

// ==========================================
// DIAL NORTH OFFSET
// Klik atau drag jarum kompas untuk mengisi #cfgNorthOffset.
// ==========================================

function northOffsetDialAngle(value) {
    const angle = parseFloat(value);
    return isFinite(angle) ? ((angle % 360) + 360) % 360 : 0;
}

function updateNorthOffsetDial(value) {
    const needle = document.getElementById('northDialNeedle');
    if (!needle) return;

    const input = document.getElementById('cfgNorthOffset');
    const raw = value === undefined ? (input ? input.value : '') : value;
    needle.setAttribute('transform', `rotate(${northOffsetDialAngle(raw).toFixed(2)},40,40)`);
}

function setNorthOffsetFromDialPointer(e) {
    const dial = document.getElementById('northOffsetDial');
    const input = document.getElementById('cfgNorthOffset');
    if (!dial || !input) return;

    const rect = dial.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    if (dx === 0 && dy === 0) return;

    // 0° = utara (atas), bertambah searah jarum jam.
    const angle = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
    const rounded = Math.round(angle) % 360;
    input.value = rounded;
    updateNorthOffsetDial(rounded);
}

function initNorthOffsetDial() {
    const dial = document.getElementById('northOffsetDial');
    const input = document.getElementById('cfgNorthOffset');
    if (!dial || dial.dataset.dialReady === '1') return;
    dial.dataset.dialReady = '1';

    let dragging = false;
    dial.style.touchAction = 'none';
    dial.style.cursor = 'pointer';

    dial.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        dragging = true;
        setNorthOffsetFromDialPointer(e);
        if (dial.setPointerCapture) {
            try { dial.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
        }
    });
    dial.addEventListener('pointermove', (e) => {
        if (dragging) setNorthOffsetFromDialPointer(e);
    });
    const endDrag = (e) => {
        dragging = false;
        if (dial.hasPointerCapture && dial.hasPointerCapture(e.pointerId)) {
            dial.releasePointerCapture(e.pointerId);
        }
    };
    dial.addEventListener('pointerup', endDrag);
    dial.addEventListener('pointercancel', endDrag);

    if (input) input.addEventListener('input', () => updateNorthOffsetDial(input.value));
    updateNorthOffsetDial();
}

document.addEventListener('DOMContentLoaded', () => {
    // Tanpa navbar (login/akun pending) jangan memuat scene dari endpoint ber-sesi.
    if (!document.getElementById('tabViewer')) return;

    // Inisialisasi variabel elemen di dalam DOMContentLoaded agar elemen pasti sudah ada
    navLinksSection = document.getElementById('navLinksSection');
    formEditId = document.getElementById('formEditId');

    initNorthOffsetDial();

    // Daftar scene di panel Config baru dimuat saat tab Config pertama kali dibuka.
    // Dengan ribuan scene, membangun seluruh daftar di awal (panel masih tersembunyi)
    // hanya membuang waktu saat halaman pertama tampil.
    let configScenesRequested = false;
    function ensureConfigScenesLoaded() {
        if (configScenesRequested) return;
        configScenesRequested = true;
        loadScenes();
    }

    // Preview panorama yang tertunda diterapkan saat tab Config benar-benar dibuka.
    const tabConfig = document.getElementById('tabConfig');
    if (tabConfig) {
        tabConfig.addEventListener('click', () => {
            ensureConfigScenesLoaded();
            if (!pendingConfigPreviewScene) return;
            const scene = pendingConfigPreviewScene;
            pendingConfigPreviewScene = null;
            applyConfigPanoramaPreview(scene);
        });
        if (configPanelIsActive()) ensureConfigScenesLoaded();
    }

    const searchSceneInput = document.getElementById("searchScene");
    const panoForm = document.getElementById("panoForm");
    const btnDeleteScene = document.getElementById("btnDeleteScene");
    const btnNewScene = document.getElementById("btnNewScene");
    const panoramaUpload = document.getElementById('panoramaUpload');
    const imagePreview = document.getElementById('imagePreview');
    const imagePreviewPlaceholder = document.getElementById('imagePreviewPlaceholder');

    if (btnNewScene) {
        btnNewScene.addEventListener("click", () => {
            panoForm.reset();

            const editIdInput = document.getElementById('formEditId') || panoForm.querySelector("input[name='id']");
            if (editIdInput) editIdInput.value = "";

            if (panoramaUpload) panoramaUpload.setAttribute("required", "required");

            if (imagePreview) {
                imagePreview.src = "";
                imagePreview.classList.add("hidden");
            }
            if (imagePreviewPlaceholder) {
                imagePreviewPlaceholder.classList.remove("hidden");
                imagePreviewPlaceholder.style.display = "block";
            }

            if (typeof window.clearPanoramaSelection === 'function') window.clearPanoramaSelection();

            if (btnDeleteScene) btnDeleteScene.classList.add("hidden");
            document.querySelectorAll(".scene-item").forEach(el => el.classList.remove("active"));

            // PANGGIL FUNGSI MODE NEW SCENE DI SINI
            setupNewSceneMode();
            panoCaptureBaseline();
        });
    }

    if (panoForm) {
        panoForm.addEventListener("submit", async function(e) {
            e.preventDefault();
            await submitPanoForm();
        });
    }

    if (btnDeleteScene) {
        btnDeleteScene.addEventListener("click", async () => {
            const hiddenIdInput = document.getElementById('formEditId') || panoForm.querySelector("input[name='id']");
            const sceneIdVal = document.getElementById("sceneId").value;

            if (!hiddenIdInput || !hiddenIdInput.value) {
                atlasToast.warning('Tidak ada scene yang dipilih untuk dihapus.');
                return;
            }

            const lanjut = await atlasConfirm({
                message: 'Hapus panorama "' + sceneIdVal + '"? Tindakan ini tidak dapat dibatalkan.'
            });
            if (!lanjut) return;

            try {
                const deletedId = hiddenIdInput.value;
                const formData = new FormData();
                formData.append("id", deletedId);
                const response = await fetch("deleteScene.php", { method: "POST", body: formData });
                const result = await response.json();

                atlasToast.respond(result, 'Scene gagal dihapus.');
                if (result.status === "success") {
                    if (btnNewScene) btnNewScene.click();
                    activeSceneId = null;
                    loadScenes(null, true);
                    refreshScenesAfterDelete(deletedId);
                }
            } catch (error) {
                console.error("Error:", error);
                atlasToast.connectionError('menghapus data scene');
            }
        });
    }

    if (searchSceneInput) {
        searchSceneInput.addEventListener("input", (e) => {
            const keyword = e.target.value.toLowerCase();
            const filtered = allScenes.filter(scene =>
                scene.scene_id.toLowerCase().includes(keyword) ||
                (scene.area && scene.area.toLowerCase().includes(keyword))
            );
            renderSceneList(filtered);
        });
    }
});

// Setelah scene dihapus lewat Config: buang datanya dari cache Data Manager,
// segarkan daftar scene global, dan pindahkan viewer bila scene itu sedang tampil.
function refreshScenesAfterDelete(deletedId) {
    if (typeof dmOnSceneDeleted === 'function') dmOnSceneDeleted(deletedId);
    if (typeof fetchScenesFromDB !== 'function') return;

    const reload = fetchScenesFromDB(false);
    if (!reload || typeof reload.then !== 'function') return;

    reload.then(() => {
        if (typeof viewerSceneId === 'undefined' || String(viewerSceneId) !== String(deletedId)) return;
        const next = (typeof scenesData !== 'undefined' ? scenesData : [])[0];
        if (!next || typeof loadPannellumViewer !== 'function') return;
        loadPannellumViewer(
            next.panorama,
            next.default_yaw,
            next.default_pitch,
            next.h_fov || 100,
            next.north_offset || 0,
            next.id
        );
        if (typeof updateMiniMap === 'function') updateMiniMap(next);
    });
}

function loadScenes(targetSceneId = null, force = false) {
    const container = document.getElementById('sceneListContainer');
    if (!container) return;

    container.innerHTML = '<div class="loading-text">Memuat data...</div>';

    atlasLoadScenes(force)
        .then(result => {
            if (result.status === 'success') {
                allScenes = result.data;
                
                if (targetSceneId) {
                    activeSceneId = targetSceneId;
                } else if (!activeSceneId && allScenes.length > 0) {
                    activeSceneId = allScenes[0].id;
                }

                renderSceneList(allScenes);
            } else {
                container.innerHTML = `<div class="loading-text" style="color:red;">Gagal memuat: ${escapeHtml(result.message || '')}</div>`;
            }
        })
        .catch(error => {
            console.error('Error fetching scenes:', error);
            container.innerHTML = '<div class="loading-text" style="color:red;">Terjadi kesalahan koneksi.</div>';
        });
}

let sceneListRenderToken = 0;

function renderSceneList(scenes) {
    const container = document.getElementById('sceneListContainer');
    if (!container) return;

    // Token membatalkan render sebelumnya bila daftar difilter ulang saat masih berjalan.
    const token = ++sceneListRenderToken;
    container.innerHTML = '';
    if (scenes.length === 0) {
        container.innerHTML = '<div class="empty-text">Belum ada scene tersedia.</div>';
        return;
    }

    const CHUNK = 100;
    let index = 0;

    const appendChunk = () => {
        if (token !== sceneListRenderToken) return;
        const frag = document.createDocumentFragment();
        const end = Math.min(index + CHUNK, scenes.length);

        for (; index < end; index++) {
            const scene = scenes[index];
            const item = document.createElement('div');
            item.className = 'scene-item';
            item.dataset.id = scene.id;

            item.innerHTML = `
            <div class="scene-item-info">
                <strong>${escapeHtml(scene.scene_id)}</strong>
                <small>${escapeHtml(scene.area || 'Tanpa Area')}</small>
            </div>
        `;

            item.addEventListener('click', function() {
                activeSceneId = scene.id;
                document.querySelectorAll('.scene-item').forEach(el => el.classList.remove('active'));
                item.classList.add('active');

                // Viewer TIDAK ikut berpindah scene: pemilihan Config & Viewer independen.
                // (Posisi picking selalu memindahkan viewer lewat showSceneInViewer saat dibutuhkan.)
                populateForm(scene);
            });

            const isMatchActive = activeSceneId ? String(scene.id) === String(activeSceneId) : (index === 0);

            if (isMatchActive) {
                populateForm(scene);
                item.classList.add('active');
                activeSceneId = scene.id;
            }

            frag.appendChild(item);
        }

        container.appendChild(frag);
        if (index < scenes.length) requestAnimationFrame(appendChunk);
    };

    appendChunk();
}

function populateForm(scene) {
    let editIdInput = document.getElementById('formEditId');
    const panoForm = document.getElementById('panoForm');

    if (!editIdInput && panoForm) {
        editIdInput = document.createElement("input");
        editIdInput.type = "hidden";
        editIdInput.name = "id";
        editIdInput.id = "formEditId";
        panoForm.appendChild(editIdInput);
    }
    if (editIdInput) editIdInput.value = scene.id;

    const panoUploadInput = document.getElementById('panoramaUpload');
    if (panoUploadInput) {
        panoUploadInput.removeAttribute('required');
    }

    document.getElementById('sceneId').value = scene.scene_id || '';
    document.getElementById('area').value = scene.area || '';

    const latInput = document.getElementById('latInput');
    const lngInput = document.getElementById('lngInput');
    if (latInput) latInput.value = scene.latitude || '';
    if (lngInput) lngInput.value = scene.longitude || '';

    setMapLocation(scene.latitude, scene.longitude);

    document.getElementById('captureDateTime').value = scene.capture_date || '';

    const yawInput = document.querySelector('input[name="default_yaw"]');
    if (yawInput) yawInput.value = scene.default_yaw || '';

    const pitchInput = document.querySelector('input[name="default_pitch"]');
    if (pitchInput) pitchInput.value = scene.default_pitch || '';

    const hfovInput = document.querySelector('input[name="hfov"]');
    if (hfovInput) hfovInput.value = scene.h_fov || '';

    const northOffsetInput = document.getElementById('cfgNorthOffset');
    if (northOffsetInput) northOffsetInput.value = scene.north_offset || '';
    updateNorthOffsetDial(scene.north_offset || 0);

    const btnDelete = document.getElementById('btnDeleteScene');
    if (btnDelete) btnDelete.classList.remove('hidden');

    // Preview panorama mengunduh file yang sama untuk kedua kalinya (<img>) dan
    // ketiga kalinya (blob untuk EXIF). Muat hanya saat tab Config terbuka.
    if (configPanelIsActive()) {
        pendingConfigPreviewScene = null;
        applyConfigPanoramaPreview(scene);
    } else {
        pendingConfigPreviewScene = scene;
    }

    // PANGGIL FUNGSI MODE EDIT DI SINI KETIKA FORM DIISI OLEH SCENE YANG DIPILIH
    setupEditMode(scene);

    // Form sudah terisi penuh -> jadikan kondisi ini baseline deteksi "tidak ada perubahan"
    panoCaptureBaseline();
}

function configPanelIsActive() {
    const panel = document.getElementById('panelConfig');
    return !!panel && !panel.classList.contains('hidden');
}

// Bagian berat populateForm(): menampilkan gambar pratinjau dan menyiapkan file
// panorama untuk pembacaan EXIF. Dipanggil saat Config aktif atau saat tab dibuka.
function applyConfigPanoramaPreview(scene) {
    if (!scene) return;

    const imgPreview = document.getElementById('imagePreview');
    const placeholder = document.getElementById('imagePreviewPlaceholder');
    if (imgPreview && placeholder && scene.panorama) {
        imgPreview.src = scene.panorama;
        imgPreview.classList.remove('hidden');
        placeholder.classList.add('hidden');
    }

    // Tampilkan file panorama scene ini di "choose file" + siapkan untuk baca EXIF
    echoScenePanorama(scene.panorama);
}

// ==========================================
// PENGATUR VISIBILITAS PANEL NAV LINK
// ==========================================

function setupEditMode(sceneData) {
    if (!navLinksSection) navLinksSection = document.getElementById('navLinksSection');
    if (!formEditId) formEditId = document.getElementById('formEditId');

    if (formEditId) formEditId.value = sceneData.id; 
    if (navLinksSection) navLinksSection.classList.remove('hidden'); // Tampilkan panel Nav Link

    // Pindah ke scene lain -> tutup form tambah/edit nav link yang masih terbuka.
    // (Jika scene-nya sama, misalnya setelah "Simpan Scene", form dibiarkan apa adanya.)
    const sceneChanged = String(lastEditedSceneId) !== String(sceneData.id);
    lastEditedSceneId = sceneData.id;
    if (sceneChanged && typeof closeNavLinkForm === 'function') {
        closeNavLinkForm();
    }
    
    // Muat daftar nav link scene ini untuk tab Config SAJA.
    // Hotspot di viewer mengikuti panorama yang benar-benar tampil (via loadPannellumViewer),
    // bukan scene yang sedang dipilih di Config.
    if (typeof loadConfigNavLinks === 'function') {
        loadConfigNavLinks(sceneData.id);
    } else if (typeof loadNavLinks === 'function') {
        loadNavLinks(sceneData.id);
    }

    // Panel Observation (observation-management.js) mengikuti scene yang sedang diedit
    if (typeof setupConfigObservations === 'function') {
        setupConfigObservations(sceneData.id, sceneChanged);
    }

    // Panel Info Tag (tag-management.js) juga mengikuti scene yang sedang diedit
    if (typeof setupConfigTags === 'function') {
        setupConfigTags(sceneData.id, sceneChanged);
    }
}

function setupNewSceneMode() {
    if (!navLinksSection) navLinksSection = document.getElementById('navLinksSection');
    if (!formEditId) formEditId = document.getElementById('formEditId');

    if (formEditId) formEditId.value = ''; 
    if (navLinksSection) navLinksSection.classList.add('hidden'); // Sembunyikan panel Nav Link
    updateNorthOffsetDial(0);

    // Mode scene baru: pastikan form nav link tertutup dan state-nya direset
    lastEditedSceneId = null;
    if (typeof closeNavLinkForm === 'function') {
        closeNavLinkForm();
    }

    // Mode scene baru: hotspot di viewer TIDAK dihapus; viewer tetap menampilkan
    // scene pilihannya sendiri (independen dari Config)

    const navLinksContainer = document.getElementById('navLinksContainer');
    if (navLinksContainer) {
        navLinksContainer.innerHTML = '<div class="no-links-text">Simpan scene terlebih dahulu untuk menambahkan nav link.</div>';
    }

    // Mode scene baru: panel observation juga disembunyikan & direset
    if (typeof setupConfigObservations === 'function') {
        setupConfigObservations(null, true);
    }

    // Mode scene baru: panel info tag juga disembunyikan & direset
    if (typeof setupConfigTags === 'function') {
        setupConfigTags(null, true);
    }
}