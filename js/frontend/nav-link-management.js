// ==========================================
// NAV LINK MANAGEMENT (HOTSPOT CRUD + RENDER DI VIEWER)
// Depends on: utils.js (escapeHtml), pannellum-viewer.js (viewer, scenesData,
//             loadPannellumViewer), scene-management.js (allScenes, formEditId)
// Backend: navLinkController.php (GET/POST/DELETE)
// ==========================================

let currentNavLinks = [];      // Nav link milik scene yang sedang tampil di viewer
let activeHotspotIds = [];     // ID hotspot yang sedang aktif di pannellum viewer
let editingNavLinkId = null;   // null = mode tambah, terisi = mode edit
let navLinkFormBaseline = null; // snapshot nilai form saat mode edit (aturan "tidak ada perubahan")
let viewerSceneId = null;      // Scene yang hotspot-nya sedang dirender di viewer (bisa beda dari scene yang diedit di Config)
let pickingHotspotMode = false;
let pickingArrivalMode = false;
let pickerResultHandler = null; // Picker kustom (mis. dari modul Observations): callback(pitch, yaw) saat Konfirmasi
let pickerCancelHandler = null; // Picker kustom: callback saat Cancel

let navLinksContainerEl = null;

document.addEventListener('DOMContentLoaded', () => {
    navLinksContainerEl = document.getElementById('navLinksContainer');

    injectNavLinkStyles();

    // Tombol "+ Tambah Nav Link"
    const btnAddNavLink = document.getElementById('btnAddNavLink');
    if (btnAddNavLink) {
        btnAddNavLink.addEventListener('click', () => {
            const currentSceneId = document.getElementById('formEditId')?.value;
            if (!currentSceneId) {
                atlasToast.warning('Simpan scene ini terlebih dahulu sebelum menambahkan nav link.');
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

    // Tombol Konfirmasi pada overlay picker (dipakai untuk posisi hotspot DAN arah kedatangan)
    const btnSaveHotspotPicker = document.getElementById('btnSaveHotspotPicker');
    if (btnSaveHotspotPicker) {
        btnSaveHotspotPicker.addEventListener('click', (e) => {
            e.preventDefault();
            if (!viewer || typeof viewer.getPitch !== 'function') {
                atlasToast.warning('Viewer belum siap.');
                return;
            }

            // Baca mode SEBELUM keluar dari picker (karena flag di-reset saat keluar)
            const isArrival = pickingArrivalMode;

            // 1. Ambil pitch & yaw dari titik tengah (crosshair) viewer
            const pitch = viewer.getPitch();
            const yaw = ((viewer.getYaw() % 360) + 360) % 360;

            // Picker kustom (bukan nav link): serahkan hasilnya ke pemanggil
            if (pickerResultHandler) {
                const handler = pickerResultHandler;
                closeCustomPickerOverlay();
                handler(pitch, yaw);
                return;
            }

            // 2. Masukkan ke input yang sesuai dengan mode picker
            const pitchInput = document.getElementById(isArrival ? 'navLinkTargetPitch' : 'navLinkPitchInput');
            const yawInput = document.getElementById(isArrival ? 'navLinkTargetYaw' : 'navLinkYawInput');
            if (pitchInput) pitchInput.value = pitch.toFixed(2);
            if (yawInput) yawInput.value = yaw.toFixed(2);

            // 3a. Kembali ke Config dengan form nav link TETAP TERBUKA
            exitHotspotPickingModeAndKeepFormOpen();
        });
    }

    // Tombol Cancel pada overlay picking hotspot
    const btnCancelHotspotPicker = document.getElementById('btnCancelHotspotPicker');
    if (btnCancelHotspotPicker) {
        btnCancelHotspotPicker.addEventListener('click', (e) => {
            e.preventDefault();

            // Picker kustom (bukan nav link): panggil callback cancel milik pemanggil
            if (pickerResultHandler) {
                const onCancel = pickerCancelHandler;
                closeCustomPickerOverlay();
                if (onCancel) onCancel();
                return;
            }

            exitHotspotPickingModeAndCloseForm();
        });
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
// MEMUAT & MERENDER NAV LINK
// ==========================================

// ID scene yang sedang diedit di tab Config
function getConfigSceneId() {
    return document.getElementById('formEditId')?.value || '';
}

// Dipanggil saat scene dipilih di Config: muat daftar nav link (Config) + hotspot di viewer
function loadNavLinks(sceneId) {
    loadConfigNavLinks(sceneId);
    loadViewerHotspots(sceneId);
}

// Muat nav link untuk DAFTAR di tab Config (scene yang sedang diedit).
// Tidak menyentuh hotspot di viewer.
function loadConfigNavLinks(sceneId) {
    if (!sceneId) return;

    fetch(`navLinkController.php?scene_id=${encodeURIComponent(sceneId)}`)
        .then(response => response.json())
        .then(result => {
            // Abaikan respons usang: user sudah pindah ke scene lain di Config
            if (String(sceneId) !== String(getConfigSceneId())) return;

            if (result.status === 'success') {
                currentNavLinks = result.data || [];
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

// Muat nav link untuk HOTSPOT di viewer (scene yang sedang tampil di viewer).
// Tidak menyentuh daftar di tab Config.
function loadViewerHotspots(sceneId) {
    if (!sceneId) return;
    viewerSceneId = sceneId;

    // Marker observation (observation-management.js) ikut dimuat untuk scene yang tampil di viewer
    if (typeof loadViewerObservations === 'function') {
        loadViewerObservations(sceneId);
    }

    // Hotspot info tag (tag-management.js) juga mengikuti scene viewer
    if (typeof loadViewerTags === 'function') {
        loadViewerTags(sceneId);
    }

    fetch(`navLinkController.php?scene_id=${encodeURIComponent(sceneId)}`)
        .then(response => response.json())
        .then(result => {
            // Abaikan respons usang: viewer sudah pindah ke scene lain
            if (String(sceneId) !== String(viewerSceneId)) return;

            clearViewerHotspots();

            if (result.status === 'success') {
                (result.data || []).forEach(link => addHotspotToViewer(link));
            } else {
                console.error('Gagal memuat nav link:', result.message);
            }
        })
        .catch(error => {
            console.error('Gagal memuat nav link:', error);
        });
}

// Setelah nav link scene tertentu berubah (simpan/hapus): perbarui daftar Config,
// dan perbarui hotspot viewer HANYA jika viewer memang sedang menampilkan scene tersebut.
function refreshNavLinks(sceneId) {
    if (!sceneId) return;
    if (typeof dmInvalidate === 'function') dmInvalidate('nav');
    loadConfigNavLinks(sceneId);
    if (String(viewerSceneId) === String(sceneId)) {
        loadViewerHotspots(sceneId);
    }
}

function clearViewerHotspots() {
    // Popup tag (tag-management.js) tidak relevan lagi saat viewer berganti scene
    if (typeof hideTagPopup === 'function') hideTagPopup();

    if (!Array.isArray(activeHotspotIds)) {
        activeHotspotIds = [];
    }
    if (!viewer) {
        activeHotspotIds = [];
        return;
    }
    activeHotspotIds.forEach(id => {
        try { viewer.removeHotSpot(id); } catch (e) { /* abaikan */ }
    });
    activeHotspotIds = [];
}

function addHotspotToViewer(link) {
    if (!viewer || typeof viewer.addHotSpot !== 'function') return;

    if (!Array.isArray(activeHotspotIds)) {
        activeHotspotIds = [];
    }

    const hotspotId = 'navlink-' + link.id;

    try {
        if (typeof viewer.removeHotSpot === 'function') {
            viewer.removeHotSpot(hotspotId);
        }
    } catch (e) {
        // Abaikan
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

function renderNavLinkHotspot(hotSpotDiv, args) {
    hotSpotDiv.classList.add('navlink-hotspot');
    hotSpotDiv.innerHTML = `
        <div class="navlink-hotspot-icon navlink-symbol-${escapeHtml(args.symbol)}">${symbolGlyph(args.symbol)}</div>
        <div class="navlink-hotspot-label">${escapeHtml(args.label)}</div>
    `;
    hotSpotDiv.addEventListener('click', () => {
        // Saat mode picker aktif, klik pada hotspot tidak boleh memindahkan scene
        if (pickingHotspotMode || pickingArrivalMode || pickerResultHandler) return;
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

    const selectElement = document.getElementById('sceneSelect');
    if (selectElement && typeof scenesData !== 'undefined') {
        const targetIndex = scenesData.findIndex(s => String(s.id) === String(targetSceneId));
        if (targetIndex !== -1) {
            selectElement.value = targetIndex;
        }
    }

    if (typeof updateMiniMap === 'function') {
        updateMiniMap(targetScene);
    }
}

// ==========================================
// DAFTAR NAV LINK DI PANEL CONFIG
// ==========================================

function renderNavLinksList() {
    if (!navLinksContainerEl) navLinksContainerEl = document.getElementById('navLinksContainer');
    if (!navLinksContainerEl) return;

    if (!currentNavLinks || currentNavLinks.length === 0) {
        navLinksContainerEl.innerHTML = '<div class="no-links-text">Belum ada nav link yang ditambahkan.</div>';
        return;
    }

    navLinksContainerEl.innerHTML = '';

    currentNavLinks.forEach(link => {
        const row = document.createElement('div');
        row.className = 'nav-link-item';
        if (editingNavLinkId && String(editingNavLinkId) === String(link.id)) {
            row.classList.add('is-editing'); // tandai nav link yang sedang diedit
        }

        const targetName = link.target_scene_title || link.target_scene_name || ('Scene #' + link.target_scene_id);
        const pitchVal = parseFloat(link.pitch) || 0;
        const yawVal = parseFloat(link.yaw) || 0;

        row.innerHTML = `
            <div class="nav-link-main">
                <div class="nav-link-glyph">${symbolGlyph(link.symbol)}</div>
                <div class="nav-link-text">
                    <div class="nav-link-title">${escapeHtml(link.label || '(Tanpa label)')}</div>
                    <div class="nav-link-meta">→ ${escapeHtml(targetName)} · pitch ${pitchVal.toFixed(1)}°, yaw ${yawVal.toFixed(1)}°</div>
                </div>
            </div>
            <div class="nav-link-actions">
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

async function deleteNavLink(id) {
    if (!await atlasConfirm({ message: 'Hapus nav link ini?' })) return;

    fetch('navLinkController.php', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'id=' + encodeURIComponent(id)
    })
        .then(response => response.json())
        .then(result => {
            atlasToast.respond(result, 'Gagal menghapus nav link.');
            if (result.status === 'success') {
                refreshNavLinks(getConfigSceneId());
            }
        })
        .catch(error => {
            console.error('Gagal menghapus nav link:', error);
            atlasToast.connectionError('menghapus nav link');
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
        // Snapshot SETELAH form terisi penuh; dibandingkan saat Save (atlasIsDirty).
        navLinkFormBaseline = atlasSnapshot(formWrap);
    } else {
        editingNavLinkId = null;
        navLinkFormBaseline = null;
        document.getElementById('navLinkFormTitle').textContent = 'Tambah Nav Link';
        document.getElementById('navLinkTargetScene').value = '';
        document.getElementById('navLinkLabel').value = '';
        document.getElementById('navLinkSymbol').value = 'up';
        document.getElementById('navLinkPitchInput').value = 0;
        document.getElementById('navLinkYawInput').value = 0;
        document.getElementById('navLinkTargetPitch').value = '';
        document.getElementById('navLinkTargetYaw').value = '';
    }

    // Tandai baris yang sedang diedit & pastikan form kelihatan
    renderNavLinksList();
    formWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function closeNavLinkForm() {
    const formWrap = document.getElementById('navLinkFormWrap');
    if (formWrap) formWrap.classList.add('hidden');

    const wasEditing = editingNavLinkId !== null;
    editingNavLinkId = null;
    navLinkFormBaseline = null;
    if (wasEditing) renderNavLinksList(); // hapus penanda baris yang sedang diedit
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
        atlasToast.warning('Scene ini belum tersimpan.');
        return;
    }
    if (!targetSceneId) {
        atlasToast.warning('Pilih scene tujuan terlebih dahulu.');
        return;
    }

    // Mode edit: tolak save tanpa perubahan (tanpa fetch). Mode tambah baru tidak kena guard ini.
    const formWrap = document.getElementById('navLinkFormWrap');
    if (editingNavLinkId && formWrap && !atlasIsDirty(formWrap, navLinkFormBaseline)) {
        atlasToast.noChange();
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
        atlasToast.respond(result, 'Gagal menyimpan nav link.');

        if (result.status === 'success') {
            closeNavLinkForm();
            refreshNavLinks(currentSceneId);
        }
    } catch (error) {
        console.error('Gagal menyimpan nav link:', error);
        atlasToast.connectionError('menyimpan nav link');
    }
}

// ==========================================
// MODE PENENTUAN POSISI HOTSPOT (CROSSHAIR) DENGAN AUTO-INIT
// ==========================================

// Scene yang sedang diedit di form Config
function getEditedScene() {
    const editedId = document.getElementById('formEditId')?.value;
    if (!editedId) return null;
    return findSceneById(editedId);
}

function findSceneById(id) {
    const sourceList = (typeof allScenes !== 'undefined' && allScenes.length)
        ? allScenes
        : (typeof scenesData !== 'undefined' ? scenesData : []);
    return sourceList.find(s => String(s.id) === String(id)) || null;
}

// Tampilkan sebuah scene di viewer + sinkronkan dropdown & minimap
function showSceneInViewer(scene, yaw, pitch) {
    loadPannellumViewer(
        scene.panorama,
        yaw || 0,
        pitch || 0,
        scene.h_fov || 100,
        scene.north_offset || 0,
        scene.id
    );

    const selectElement = document.getElementById('sceneSelect');
    if (selectElement && typeof scenesData !== 'undefined') {
        const idx = scenesData.findIndex(s => String(s.id) === String(scene.id));
        if (idx !== -1) selectElement.value = idx;
    }
    if (typeof updateMiniMap === 'function') updateMiniMap(scene);
}

// Buka overlay crosshair untuk mode 'hotspot' atau 'arrival'
function openPickerOverlay(mode, scene, startYaw, startPitch, instruction) {
    const overlay = document.getElementById('hotspotPickerOverlay');
    if (!overlay) {
        atlasToast.error('Elemen overlay "hotspotPickerOverlay" belum ditambahkan ke HTML!');
        return;
    }
    if (typeof loadPannellumViewer !== 'function') {
        atlasToast.error('Viewer belum tersedia.');
        return;
    }

    // Picker nav link tidak boleh terbajak oleh handler picker kustom yang tertinggal
    if (mode !== 'custom') {
        pickerResultHandler = null;
        pickerCancelHandler = null;
    }
    if (typeof hideObservationCard === 'function') hideObservationCard();

    // Pindah ke tab Viewer lebih dulu agar container panorama punya ukuran
    const tabViewer = document.getElementById('tabViewer');
    if (tabViewer) tabViewer.click();

    showSceneInViewer(scene, startYaw, startPitch);

    const instructionEl = document.getElementById('hotspotPickerInstruction');
    if (instructionEl) instructionEl.textContent = instruction;

    overlay.classList.remove('hidden');
    pickingHotspotMode = (mode === 'hotspot');
    pickingArrivalMode = (mode === 'arrival');

    setTimeout(() => {
        if (viewer && typeof viewer.resize === 'function') viewer.resize();
    }, 100);
}

// Picker kustom untuk modul lain (mis. Observations): tampilkan crosshair pada `scene`.
// onConfirm(pitch, yaw) dipanggil saat Konfirmasi, onCancel() saat Cancel.
// Pemanggil bertanggung jawab pindah tab lagi setelahnya.
function startCustomPicker(scene, startYaw, startPitch, instruction, onConfirm, onCancel) {
    if (!document.getElementById('hotspotPickerOverlay')) {
        atlasToast.error('Elemen overlay "hotspotPickerOverlay" belum ditambahkan ke HTML!');
        return;
    }
    openPickerOverlay('custom', scene, startYaw, startPitch, instruction);
    pickerResultHandler = onConfirm;
    pickerCancelHandler = onCancel || null;
}

// Tutup overlay picker kustom dan reset state-nya
function closeCustomPickerOverlay() {
    pickerResultHandler = null;
    pickerCancelHandler = null;
    pickingHotspotMode = false;
    pickingArrivalMode = false;

    const overlay = document.getElementById('hotspotPickerOverlay');
    if (overlay) overlay.classList.add('hidden');
}

// Picker posisi hotspot (di scene yang sedang diedit)
function enableHotspotPickingMode() {
    const scene = getEditedScene();
    if (!scene) {
        atlasToast.error('Data scene yang sedang diedit tidak ditemukan. Simpan atau pilih scene terlebih dahulu.');
        return;
    }

    // Posisi awal crosshair: posisi hotspot saat ini (mode edit) atau orientasi default scene
    let startPitch = scene.default_pitch;
    let startYaw = scene.default_yaw;
    if (editingNavLinkId) {
        const p = document.getElementById('navLinkPitchInput')?.value;
        const y = document.getElementById('navLinkYawInput')?.value;
        if (p !== '' && p !== undefined) startPitch = p;
        if (y !== '' && y !== undefined) startYaw = y;
    }

    openPickerOverlay(
        'hotspot', scene, startYaw, startPitch,
        'Geser (drag) panorama hingga titik tengah (crosshair) mengarah ke posisi hotspot yang diinginkan.'
    );
    atlasConfigReturn.remember('navLinkFormWrap');
}

// Picker arah pandang kedatangan (di scene TUJUAN)
function enableArrivalPickingMode() {
    const targetSelect = document.getElementById('navLinkTargetScene');
    const targetId = targetSelect ? targetSelect.value : '';

    if (!targetId) {
        atlasToast.warning('Silakan pilih Scene Tujuan terlebih dahulu sebelum mengatur arah pandang kedatangan.');
        if (targetSelect) targetSelect.focus();
        return;
    }

    const targetScene = findSceneById(targetId);
    if (!targetScene) {
        atlasToast.error('Data scene tujuan tidak ditemukan.');
        return;
    }

    // Posisi awal crosshair: nilai kedatangan yang sudah ada, atau orientasi default scene tujuan
    let startPitch = targetScene.default_pitch;
    let startYaw = targetScene.default_yaw;
    const p = document.getElementById('navLinkTargetPitch')?.value;
    const y = document.getElementById('navLinkTargetYaw')?.value;
    if (p !== '' && p !== undefined) startPitch = p;
    if (y !== '' && y !== undefined) startYaw = y;

    openPickerOverlay(
        'arrival', targetScene, startYaw, startPitch,
        'Anda sedang melihat scene tujuan. Geser (drag) panorama hingga crosshair mengarah ke arah pandang kedatangan yang diinginkan.'
    );
    atlasConfigReturn.remember('navLinkFormWrap');
}

// Keluar dari mode picker lalu kembali ke tab Config.
// keepFormOpen = true  -> Konfirmasi: form nav link tetap terbuka untuk dilanjutkan
// keepFormOpen = false -> Cancel: form nav link ditutup
function exitHotspotPicker(keepFormOpen) {
    const wasArrival = pickingArrivalMode;
    pickingHotspotMode = false;
    pickingArrivalMode = false;

    const overlay = document.getElementById('hotspotPickerOverlay');
    if (overlay) overlay.classList.add('hidden');

    // Setelah memilih arah kedatangan, viewer sedang menampilkan scene tujuan.
    // Kembalikan ke scene yang sedang diedit.
    if (wasArrival) {
        const editedScene = getEditedScene();
        if (editedScene) {
            showSceneInViewer(editedScene, editedScene.default_yaw, editedScene.default_pitch);
        }
    }

    const tabConfig = document.getElementById('tabConfig');
    if (tabConfig) tabConfig.click();

    const formWrap = document.getElementById('navLinkFormWrap');
    if (!formWrap) return;

    if (keepFormOpen) {
        formWrap.classList.remove('hidden');
        // Scroll ke form ditangani atlasConfigReturn saat tabConfig diklik di atas
    } else {
        closeNavLinkForm();
    }
}

function exitHotspotPickingModeAndKeepFormOpen() {
    exitHotspotPicker(true);
}

function exitHotspotPickingModeAndCloseForm() {
    exitHotspotPicker(false);
}

// ==========================================
// STYLING HOTSPOT NAV LINK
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
            position: relative;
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
        .navlink-hotspot-icon::before {
            content: '';
            position: absolute;
            inset: -5px;
            border-radius: 50%;
            border: 2px solid rgba(233, 69, 96, .55);
            animation: gsv-pulse 1.8s ease-out infinite;
            pointer-events: none;
        }
        @keyframes gsv-pulse {
            0%   { transform: scale(.72); opacity: .9; }
            100% { transform: scale(1.55); opacity: 0; }
        }
        .navlink-hotspot:hover .navlink-hotspot-icon {
            transform: scale(1.15);
        }
        .navlink-hotspot-label {
            margin-top: 4px;
            padding: 2px 8px;
            background: rgba(15, 30, 48, 0.85);
            color: #fff;
            font-size: 11px;
            border-radius: 4px;
            white-space: nowrap;
            font-family: sans-serif;
        }
    `;
    document.head.appendChild(style);
}

// ==========================================
// ARRIVAL POSITION PICKER (UNTUK SCENE TUJUAN)
// ==========================================

const btnPickArrivalPosition = document.getElementById('btnPickArrivalPosition');
if (btnPickArrivalPosition) {
    btnPickArrivalPosition.addEventListener('click', (e) => {
        e.preventDefault();
        enableArrivalPickingMode();
    });
}

// Tombol Reset Arrival Position
const btnResetArrivalPosition = document.getElementById('btnResetArrivalPosition');
if (btnResetArrivalPosition) {
    btnResetArrivalPosition.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('navLinkTargetPitch').value = '';
        document.getElementById('navLinkTargetYaw').value = '';
        atlasToast.info('Yaw & Pitch kedatangan dikosongkan (menggunakan default scene tujuan).');
    });
}