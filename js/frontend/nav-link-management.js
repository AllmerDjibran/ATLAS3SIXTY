// ==========================================
// NAV LINK MANAGEMENT (HOTSPOT CRUD + RENDER DI VIEWER)
// Depends on: utils.js (escapeHtml), pannellum-viewer.js (viewer, scenesData,
//             loadPannellumViewer), scene-management.js (allScenes, formEditId)
// Backend: navLinkController.php (GET/POST/DELETE)
// ==========================================

let currentNavLinks = [];      // Nav link milik scene yang sedang tampil di viewer
let activeHotspotIds = [];     // ID hotspot yang sedang aktif di pannellum viewer
let editingNavLinkId = null;   // null = mode tambah, terisi = mode edit
let pickingHotspotMode = false;
let pickingArrivalMode = false;

let navLinksContainerEl = null;

document.addEventListener('DOMContentLoaded', () => {
    navLinksContainerEl = document.getElementById('navLinksContainer');

    injectNavLinkStyles();

    // Klik pada area panorama dipakai untuk menangkap posisi (pitch/yaw) hotspot
    const panoramaEl = document.getElementById('panorama');
    if (panoramaEl) {
        panoramaEl.addEventListener('click', handlePanoramaClickForHotspot);
    }

    // Tombol "+ Tambah Nav Link"
    const btnAddNavLink = document.getElementById('btnAddNavLink');
    if (btnAddNavLink) {
        btnAddNavLink.addEventListener('click', () => {
            const currentSceneId = document.getElementById('formEditId')?.value;
            if (!currentSceneId) {
                alert('Simpan scene ini terlebih dahulu sebelum menambahkan nav link.');
                return;
            }
            openNavLinkForm(null);
        });
    }

    // Tombol "📍 Klik di Viewer" untuk menentukan posisi hotspot
    const btnPickHotspotPosition = document.getElementById('btnPickHotspotPosition');
    if (btnPickHotspotPosition) {
        btnPickHotspotPosition.addEventListener('click', (e) => {
            e.preventDefault();
            enableHotspotPickingMode();
        });
    }

    // Tombol Cancel pada overlay picking
    const btnCancelHotspotPicker = document.getElementById('btnCancelHotspotPicker');
    if (btnCancelHotspotPicker) {
        btnCancelHotspotPicker.addEventListener('click', () => exitHotspotPickingMode());
    }

    // Tombol Simpan pada form nav link
    const btnSaveNavLink = document.getElementById('btnSaveNavLink');
    if (btnSaveNavLink) {
        btnSaveNavLink.addEventListener('click', saveNavLink);
    }

    // Tombol Batal pada form nav link
    const btnCancelNavLink = document.getElementById('btnCancelNavLink');
    if (btnCancelNavLink) {
        btnCancelNavLink.addEventListener('click', closeNavLinkForm);
    }
});

// ==========================================
// MEMUAT & MERENDER NAV LINK (dipanggil dari pannellum-viewer.js & scene-management.js)
// ==========================================

/**
 * Alias, dipanggil oleh scene-management.js (setupEditMode) saat sebuah scene dibuka untuk diedit.
 */
function loadNavLinks(sceneId) {
    loadViewerHotspots(sceneId);
}

/**
 * Mengambil nav link dari backend untuk sebuah scene, lalu merender ulang
 * daftar di panel Config maupun hotspot di viewer Pannellum.
 */
function loadViewerHotspots(sceneId) {
    if (!sceneId) return;

    fetch(`navLinkController.php?scene_id=${encodeURIComponent(sceneId)}`)
        .then(response => response.json())
        .then(result => {
            clearViewerHotspots();

            if (result.status === 'success') {
                currentNavLinks = result.data || [];
                currentNavLinks.forEach(link => addHotspotToViewer(link));
            } else {
                currentNavLinks = [];
                console.error('Gagal memuat nav link:', result.message);
            }

            renderNavLinksList();
        })
        .catch(error => {
            console.error('Gagal memuat nav link:', error);
        });
}

/**
 * Menghapus semua hotspot nav link yang sedang tampil dari viewer Pannellum aktif.
 */
function clearViewerHotspots() {
    if (!Array.isArray(activeHotspotIds)) {
        activeHotspotIds = [];
    }
    if (!viewer) {
        activeHotspotIds = [];
        return;
    }
    activeHotspotIds.forEach(id => {
        try { viewer.removeHotSpot(id); } catch (e) { /* hotspot mungkin sudah tidak ada */ }
    });
    activeHotspotIds = [];
}

/**
 * Menambahkan satu hotspot nav link ke viewer Pannellum yang sedang aktif.
 */
function addHotspotToViewer(link) {
    // Pastikan objek viewer Pannellum benar-benar ada dan method addHotspot tersedia
    if (!viewer || typeof viewer.addHotSpot !== 'function') return;

    // Pastikan activeHotspotIds berupa array
    if (!Array.isArray(activeHotspotIds)) {
        activeHotspotIds = [];
    }

    const hotspotId = 'navlink-' + link.id;

    // Cek apakah hotspot dengan ID yang sama sudah ada di viewer, hapus dulu jika ada untuk menghindari duplikasi/konflik
    try {
        if (typeof viewer.removeHotSpot === 'function') {
            viewer.removeHotSpot(hotspotId);
        }
    } catch (e) {
        // Abaikan jika belum ada
    }

    try {
        viewer.addHotSpot({
            id: hotspotId,
            pitch: parseFloat(link.pitch) || 0,
            yaw: parseFloat(link.yaw) || 0,
            type: 'info',
            createTooltipFunc: renderNavLinkHotspot,
            createTooltipArgs: {
                symbol: link.symbol || 'up',
                label: link.label || link.target_scene_title || link.target_scene_name || 'Pindah scene',
                targetSceneId: link.target_scene_id,
                targetYaw: link.target_yaw,
                targetPitch: link.target_pitch
            }
        });
        
        if (!activeHotspotIds.includes(hotspotId)) {
            activeHotspotIds.push(hotspotId);
        }
    } catch (err) {
        console.error('Gagal menambahkan hotspot nav link:', err);
    }
}

/**
 * Dipanggil oleh Pannellum untuk membangun tampilan kustom sebuah hotspot nav link.
 */
function renderNavLinkHotspot(hotSpotDiv, args) {
    hotSpotDiv.classList.add('navlink-hotspot');
    hotSpotDiv.innerHTML = `
        <div class="navlink-hotspot-icon navlink-symbol-${escapeHtml(args.symbol)}">${symbolGlyph(args.symbol)}</div>
        <div class="navlink-hotspot-label">${escapeHtml(args.label)}</div>
    `;
    hotSpotDiv.addEventListener('click', () => {
        navigateToSceneById(args.targetSceneId, args.targetYaw, args.targetPitch);
    });
}

function symbolGlyph(symbol) {
    const map = {
        up: '⬆️', down: '⬇️', left: '⬅️', right: '➡️',
        'up-right': '↗️', 'up-left': '↖️', 'down-right': '↘️', 'down-left': '↙️'
    };
    return map[symbol] || '⬆️';
}

/**
 * Memindahkan viewer ke scene tujuan saat sebuah hotspot nav link diklik.
 */
function navigateToSceneById(targetSceneId, targetYaw, targetPitch) {
    const sourceList = (typeof scenesData !== 'undefined' && scenesData.length) ? scenesData : allScenes;
    const targetScene = (sourceList || []).find(s => String(s.id) === String(targetSceneId));

    if (!targetScene) {
        console.warn('Target scene tidak ditemukan, memuat ulang daftar scene...');
        if (typeof fetchScenesFromDB === 'function') fetchScenesFromDB(false);
        return;
    }

    loadPannellumViewer(
        targetScene.panorama,
        (targetYaw !== null && targetYaw !== undefined && targetYaw !== '') ? targetYaw : targetScene.default_yaw,
        (targetPitch !== null && targetPitch !== undefined && targetPitch !== '') ? targetPitch : targetScene.default_pitch,
        targetScene.h_fov || 100,
        targetScene.north_offset || 0,
        targetScene.id
    );

    // Sinkronkan dropdown pemilih scene di panel Viewer (jika ada)
    const selectElement = document.getElementById('sceneSelect');
    if (selectElement && typeof scenesData !== 'undefined') {
        const targetIndex = scenesData.findIndex(s => String(s.id) === String(targetSceneId));
        if (targetIndex !== -1) {
            selectElement.value = targetIndex; // ✅ Gunakan indeks array yang sesuai dengan option.value
        }
    }

    if (typeof updateMiniMap === 'function') {
        updateMiniMap(targetScene);
    }
}

// ==========================================
// DAFTAR NAV LINK DI PANEL CONFIG (LIST, EDIT, DELETE)
// ==========================================

function renderNavLinksList() {
    if (!navLinksContainerEl) navLinksContainerEl = document.getElementById('navLinksContainer');
    if (!navLinksContainerEl) return;

    if (!currentNavLinks || currentNavLinks.length === 0) {
        navLinksContainerEl.innerHTML = '<div class="no-links-text" style="color: #778; font-style: italic; font-size: 0.9em;">Belum ada nav link yang ditambahkan.</div>';
        return;
    }

    navLinksContainerEl.innerHTML = '';

    currentNavLinks.forEach(link => {
        const row = document.createElement('div');
        row.className = 'nav-link-item';
        row.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:8px 10px; background:#fff; border:1px solid #e2e6ee; border-radius:6px; transition: background .15s;';

        const targetName = link.target_scene_title || link.target_scene_name || ('Scene #' + link.target_scene_id);
        const pitchVal = parseFloat(link.pitch) || 0;
        const yawVal = parseFloat(link.yaw) || 0;

        row.innerHTML = `
            <div>
                <strong>${symbolGlyph(link.symbol)} ${escapeHtml(link.label || '(Tanpa label)')}</strong>
                <div style="font-size:.8em;color:#667;">→ ${escapeHtml(targetName)} · pitch ${pitchVal.toFixed(1)}°, yaw ${yawVal.toFixed(1)}°</div>
            </div>
            <div style="display:flex; gap:6px;">
                <button type="button" class="btn-sm btnEditNavLink" data-id="${link.id}" title="Edit">✏️</button>
                <button type="button" class="btn-sm btnDeleteNavLink" data-id="${link.id}" title="Hapus">🗑️</button>
            </div>
        `;

        navLinksContainerEl.appendChild(row);
    });

    navLinksContainerEl.querySelectorAll('.btnEditNavLink').forEach(btn => {
        btn.addEventListener('click', () => startEditNavLink(btn.dataset.id));
    });
    navLinksContainerEl.querySelectorAll('.btnDeleteNavLink').forEach(btn => {
        btn.addEventListener('click', () => deleteNavLink(btn.dataset.id));
    });
}

function startEditNavLink(id) {
    const link = currentNavLinks.find(l => String(l.id) === String(id));
    if (link) openNavLinkForm(link);
}

function deleteNavLink(id) {
    if (!confirm('Hapus nav link ini?')) return;

    fetch('navLinkController.php', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'id=' + encodeURIComponent(id)
    })
        .then(response => response.json())
        .then(result => {
            alert(result.message);
            if (result.status === 'success') {
                const currentSceneId = document.getElementById('formEditId')?.value;
                if (currentSceneId) loadViewerHotspots(currentSceneId);
            }
        })
        .catch(error => {
            console.error('Gagal menghapus nav link:', error);
            alert('Terjadi kesalahan koneksi saat menghapus nav link.');
        });
}

// ==========================================
// FORM TAMBAH / EDIT NAV LINK
// ==========================================

function openNavLinkForm(existingLink) {
    const formWrap = document.getElementById('navLinkFormWrap');
    if (!formWrap) return;

    populateTargetSceneOptions();
    formWrap.classList.remove('hidden');

    if (existingLink) {
        editingNavLinkId = existingLink.id;
        document.getElementById('navLinkFormTitle').textContent = 'Edit Nav Link';
        document.getElementById('navLinkTargetScene').value = existingLink.target_scene_id;
        document.getElementById('navLinkLabel').value = existingLink.label || '';
        document.getElementById('navLinkSymbol').value = existingLink.symbol || 'up';
        document.getElementById('navLinkPitchInput').value = existingLink.pitch ?? 0;
        document.getElementById('navLinkYawInput').value = existingLink.yaw ?? 0;
        document.getElementById('navLinkTargetPitch').value = existingLink.target_pitch ?? '';
        document.getElementById('navLinkTargetYaw').value = existingLink.target_yaw ?? '';
    } else {
        editingNavLinkId = null;
        document.getElementById('navLinkFormTitle').textContent = 'Tambah Nav Link';
        document.getElementById('navLinkTargetScene').value = '';
        document.getElementById('navLinkLabel').value = '';
        document.getElementById('navLinkSymbol').value = 'up';
        document.getElementById('navLinkPitchInput').value = 0;
        document.getElementById('navLinkYawInput').value = 0;
        document.getElementById('navLinkTargetPitch').value = '';
        document.getElementById('navLinkTargetYaw').value = '';
    }
}

function closeNavLinkForm() {
    const formWrap = document.getElementById('navLinkFormWrap');
    if (formWrap) formWrap.classList.add('hidden');
    editingNavLinkId = null;
}

function populateTargetSceneOptions() {
    const select = document.getElementById('navLinkTargetScene');
    if (!select) return;

    const currentSceneId = document.getElementById('formEditId')?.value;
    const previousValue = select.value;
    const sourceList = (typeof allScenes !== 'undefined' && allScenes.length) ? allScenes : scenesData;

    select.innerHTML = '<option value="" disabled selected>Pilih scene tujuan...</option>';

    (sourceList || [])
        .filter(s => String(s.id) !== String(currentSceneId))
        .forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.id;
            opt.textContent = s.scene_id + (s.area ? ' (' + s.area + ')' : '');
            select.appendChild(opt);
        });

    if (previousValue) select.value = previousValue;
}

async function saveNavLink() {
    const currentSceneId = document.getElementById('formEditId')?.value;
    const targetSceneId = document.getElementById('navLinkTargetScene').value;

    if (!currentSceneId) {
        alert('Scene ini belum tersimpan.');
        return;
    }
    if (!targetSceneId) {
        alert('Pilih scene tujuan terlebih dahulu.');
        return;
    }

    const formData = new FormData();
    if (editingNavLinkId) formData.append('nav_link_id', editingNavLinkId);
    formData.append('scene_id', currentSceneId);
    formData.append('target_scene_id', targetSceneId);
    formData.append('label', document.getElementById('navLinkLabel').value.trim());
    formData.append('symbol', document.getElementById('navLinkSymbol').value);
    formData.append('pitch', document.getElementById('navLinkPitchInput').value || 0);
    formData.append('yaw', document.getElementById('navLinkYawInput').value || 0);

    const targetPitch = document.getElementById('navLinkTargetPitch').value;
    const targetYaw = document.getElementById('navLinkTargetYaw').value;
    if (targetPitch !== '') formData.append('target_pitch', targetPitch);
    if (targetYaw !== '') formData.append('target_yaw', targetYaw);

    try {
        const response = await fetch('navLinkController.php', { method: 'POST', body: formData });
        const result = await response.json();
        alert(result.message);

        if (result.status === 'success') {
            closeNavLinkForm();
            loadViewerHotspots(currentSceneId);
        }
    } catch (error) {
        console.error('Gagal menyimpan nav link:', error);
        alert('Terjadi kesalahan koneksi saat menyimpan nav link.');
    }
}

// ==========================================
// MODE PENENTUAN POSISI HOTSPOT (KLIK PADA PANORAMA)
// ==========================================

function enableHotspotPickingMode() {
    const overlay = document.getElementById('hotspotPickerOverlay');
    if (!overlay) {
        alert('Elemen overlay "hotspotPickerOverlay" belum ditambahkan ke HTML!');
        return;
    }
    if (typeof viewer === 'undefined' || !viewer) {
        alert('Viewer belum aktif atau panorama belum dimuat. Buka tab Viewer terlebih dahulu setidaknya sekali.');
        return;
    }

    // Pindahkan otomatis ke tab Viewer saat mode picker dibuka
    const tabViewer = document.getElementById('tabViewer');
    if (tabViewer) tabViewer.click();

    overlay.classList.remove('hidden');
    pickingHotspotMode = true;

    setTimeout(() => {
        if (viewer && typeof viewer.resize === 'function') viewer.resize();
    }, 100);
}

function handlePanoramaClickForHotspot(event) {
    if (!viewer || typeof viewer.mouseEventToCoords !== 'function') return;

    const coords = viewer.mouseEventToCoords(event);
    if (!coords) return;

    const [pitch, yaw] = coords;
    const normalizedYaw = ((yaw % 360) + 360) % 360;

    // JIKA DALAM MODE PICKER KEDATANGAN (ARRIVAL)
    if (pickingArrivalMode) {
        document.getElementById('navLinkTargetPitch').value = pitch.toFixed(2);
        document.getElementById('navLinkTargetYaw').value = normalizedYaw.toFixed(2);
        
        pickingArrivalMode = false;
        alert('Posisi kedatangan berhasil disimpan!');
        
        // Kembalikan viewer ke scene utama yang sedang diedit
        const currentSceneId = document.getElementById('formEditId')?.value;
        if (currentSceneId) {
            const sourceList = (typeof allScenes !== 'undefined' && allScenes.length) ? allScenes : scenesData;
            const currentScene = (sourceList || []).find(s => String(s.id) === String(currentSceneId));
            if (currentScene) {
                loadPannellumViewer(
                    currentScene.panorama,
                    currentScene.default_yaw,
                    currentScene.default_pitch,
                    currentScene.h_fov || 100,
                    currentScene.north_offset || 0,
                    currentScene.id
                );
            }
        }
        
        // Kembali ke panel config / form
        returnToConfigPanel();
        return;
    }

    // JIKA DALAM MODE PICKER HOTSPOT BIASA
    if (pickingHotspotMode) {
        const pitchInput = document.getElementById('navLinkPitchInput');
        const yawInput = document.getElementById('navLinkYawInput');
        if (pitchInput) pitchInput.value = pitch.toFixed(2);
        if (yawInput) yawInput.value = normalizedYaw.toFixed(2);

        exitHotspotPickingMode();
    }
}

// Helper untuk kembali ke panel config
function returnToConfigPanel() {
    const tabConfig = document.getElementById('tabConfig') || document.querySelector('[href="#panelConfig"]') || document.querySelector('.tab-config');
    if (tabConfig) {
        tabConfig.click();
    } else {
        const panelConfig = document.getElementById('panelConfig');
        if (panelConfig) panelConfig.classList.remove('hidden');
    }
    const formWrap = document.getElementById('navLinkFormWrap');
    if (formWrap) formWrap.classList.remove('hidden');
}

function exitHotspotPickingMode() {
    pickingHotspotMode = false;

    const overlay = document.getElementById('hotspotPickerOverlay');
    if (overlay) overlay.classList.add('hidden');

    // Kembali ke tab/panel Config
    const tabConfig = document.getElementById('tabConfig') || document.querySelector('[href="#panelConfig"]') || document.querySelector('.tab-config');
    if (tabConfig) {
        tabConfig.click();
    } else {
        const panelConfig = document.getElementById('panelConfig');
        if (panelConfig) panelConfig.classList.remove('hidden');
    }

    const formWrap = document.getElementById('navLinkFormWrap');
    if (formWrap) formWrap.classList.remove('hidden');
}

// ==========================================
// STYLING HOTSPOT NAV LINK (disuntikkan sekali)
// ==========================================

function injectNavLinkStyles() {
    if (document.getElementById('navlink-styles')) return;

    const style = document.createElement('style');
    style.id = 'navlink-styles';
    style.textContent = `
        .navlink-hotspot {
            display: flex;
            flex-direction: column;
            align-items: center;
            cursor: pointer;
            user-select: none;
        }
        .navlink-hotspot-icon {
            width: 34px;
            height: 34px;
            border-radius: 50%;
            background: rgba(233, 69, 96, 0.9);
            border: 2px solid #fff;
            box-shadow: 0 2px 10px rgba(0,0,0,.45);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 16px;
            transition: transform .15s ease;
        }
        .navlink-hotspot:hover .navlink-hotspot-icon {
            transform: scale(1.15);
        }
        .navlink-hotspot-label {
            margin-top: 4px;
            padding: 2px 8px;
            background: rgba(26, 26, 46, 0.85);
            color: #fff;
            font-size: 11px;
            border-radius: 4px;
            white-space: nowrap;
            font-family: sans-serif;
        }
        .nav-link-item:hover {
            background: #f3f5fa !important;
        }
    `;
    document.head.appendChild(style);
}

document.getElementById('btnPickArrivalPosition').addEventListener('click', function(e) {
    e.preventDefault();
    const targetSceneSelect = document.getElementById('navLinkTargetScene');
    const selectedTargetId = targetSceneSelect.value;

    if (!selectedTargetId) {
        alert('Silakan pilih Scene Tujuan terlebih dahulu sebelum mengatur arah pandang kedatangan dari viewer.');
        targetSceneSelect.focus();
        return;
    }

    // Ambil daftar scene dari variabel global yang tersedia di project Anda
    const sourceList = (typeof allScenes !== 'undefined' && allScenes.length) ? allScenes : (typeof scenesData !== 'undefined' ? scenesData : []);
    const targetSceneData = sourceList.find(s => String(s.id) === String(selectedTargetId) || String(s.scene_id) === String(selectedTargetId));
    
    if (!targetSceneData) {
        alert('Data scene tujuan tidak ditemukan.');
        return;
    }

    // Pindahkan otomatis ke tab Viewer
    const tabViewer = document.getElementById('tabViewer');
    if (tabViewer) tabViewer.click();

    // Muat panorama scene tujuan ke viewer secara sementara untuk diatur sudut pandangnya
    if (typeof loadPannellumViewer === 'function') {
        loadPannellumViewer(
            targetSceneData.panorama,
            targetSceneData.default_yaw || 0,
            targetSceneData.default_pitch || 0,
            targetSceneData.h_fov || 100,
            targetSceneData.north_offset || 0,
            targetSceneData.id
        );
        
        // Aktifkan mode picker kedatangan dan nonaktifkan mode hotspot biasa
        pickingArrivalMode = true;
        pickingHotspotMode = false;
        
        alert('Viewer beralih ke scene tujuan. Geser pandangan ke arah kedatangan yang diinginkan, lalu klik di dalam panorama untuk menyimpan posisi.');
    }
});

// Tombol Reset Arrival Position
const btnResetArrivalPosition = document.getElementById('btnResetArrivalPosition');
if (btnResetArrivalPosition) {
    btnResetArrivalPosition.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('navLinkTargetPitch').value = '';
        document.getElementById('navLinkTargetYaw').value = '';
        alert('Yaw & Pitch kedatangan dikosongkan (menggunakan default scene tujuan).');
    });
}