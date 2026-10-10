// ==========================================
// OBSERVATION MANAGEMENT
// - Tab Observations: daftar, filter, form tambah/edit (admin & contributor)
// - Marker observation di viewer + kartu detail
// Depends on: utils.js (escapeHtml), pannellum-viewer.js (viewer),
//             nav-link-management.js (startCustomPicker, showSceneInViewer, findSceneById, viewerSceneId)
// ==========================================
const OBS_API = 'observationController.php';

let obsData = [];          // Semua observation (untuk tab Observations)
let obsTypes = [];         // Daftar tipe dari observationController (harus sama dengan CHECK(type) di DB)
let obsStatuses = ['Open', 'In Progress', 'Closed'];
let obsScenes = [];        // Daftar scene
let obsCanEdit = false;    // Admin & contributor
let obsEditingId = null;   // null = mode tambah
let obsSaving = false;
let obsPhotoObjectUrl = null;

// State marker di viewer
let viewerObsSceneId = null;   // Scene yang observation-nya sedang dirender di viewer
let viewerObsMarkerIds = [];   // ID hotspot marker yang aktif
let obsCardCurrent = null;     // Observation yang sedang ditampilkan di kartu detail

// ---------- Helper ----------

function obsEl(id) {
    return document.getElementById(id);
}

async function obsRequest(url, options) {
    const response = await fetch(url, options);
    let result;
    try {
        result = await response.json();
    } catch (e) {
        throw new Error('Respons server tidak valid.');
    }
    if (result.status !== 'success') {
        throw new Error(result.message || 'Terjadi kesalahan.');
    }
    return result;
}

// Waktu di database disimpan dalam UTC: "YYYY-MM-DD HH:MM:SS"
function obsFormatDateTime(utcString) {
    if (!utcString) return '-';
    const d = new Date(String(utcString).replace(' ', 'T') + 'Z');
    return isNaN(d) ? String(utcString) : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

function obsFormatDate(dateString) {
    if (!dateString) return '-';
    const d = new Date(dateString + 'T00:00:00');
    return isNaN(d) ? String(dateString) : d.toLocaleDateString('id-ID', { dateStyle: 'medium' });
}

function obsTodayString() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function obsIsOverdue(o) {
    return o.status !== 'Closed' && !!o.due_date && o.due_date < obsTodayString();
}

function obsIsClosed(o) {
    return o.status === 'Closed';
}

// 'In Progress' -> 'in-progress' (untuk class CSS)
function obsStatusClass(status) {
    return String(status || 'Open').toLowerCase().replace(/\s+/g, '-');
}

// Warna dari database hanya dipakai jika formatnya hex yang valid
function obsSafeColor(color) {
    return (typeof color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(color)) ? color : '#7b8b96';
}

function obsPickerActive() {
    return (typeof pickerResultHandler !== 'undefined' && !!pickerResultHandler)
        || (typeof pickingHotspotMode !== 'undefined' && pickingHotspotMode)
        || (typeof pickingArrivalMode !== 'undefined' && pickingArrivalMode);
}

function obsBadgesHtml(o) {
    const typeBadge = o.type_name
        ? `<span class="obs-badge obs-badge-type"><i class="obs-dot" style="background:${obsSafeColor(o.type_color)}"></i>${escapeHtml(o.type_name)}</span>`
        : '';
    const statusBadge = `<span class="obs-badge obs-badge-${obsStatusClass(o.status)}">${escapeHtml(o.status || 'Open')}</span>`;
    const overdueBadge = obsIsOverdue(o) ? '<span class="obs-badge obs-badge-overdue">Terlambat</span>' : '';
    return typeBadge + statusBadge + overdueBadge;
}

// ==========================================
// TAB OBSERVATIONS
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    const panel = obsEl('panelObservations');
    const tab = obsEl('tabObservations');
    // Tab tidak tersedia untuk user ini (belum login / belum approved)
    if (!panel || !tab || tab.classList.contains('hidden')) return;

    obsCanEdit = panel.dataset.canEdit === '1';

    ['obsSearch'].forEach(id => {
        const el = obsEl(id);
        if (el) el.addEventListener('input', renderObservationList);
    });
    ['obsFilterStatus', 'obsFilterType', 'obsFilterScene'].forEach(id => {
        const el = obsEl(id);
        if (el) el.addEventListener('change', renderObservationList);
    });

    // Aksi pada kartu daftar (delegasi event)
    const list = obsEl('obsList');
    if (list) {
        list.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-action]');
            if (!btn) return;
            const o = obsData.find(x => String(x.id) === String(btn.dataset.id));
            if (!o) return;

            if (btn.dataset.action === 'view') viewObservationInViewer(o);
            if (btn.dataset.action === 'edit') openObsForm(o);
            if (btn.dataset.action === 'delete') deleteObservation(o);
        });
    }

    if (obsCanEdit) {
        const btnNew = obsEl('btnNewObservation');
        if (btnNew) btnNew.addEventListener('click', () => openObsForm(null));

        const form = obsEl('obsForm');
        if (form) form.addEventListener('submit', submitObsForm);

        ['btnCloseObsForm', 'btnCancelObsForm'].forEach(id => {
            const el = obsEl(id);
            if (el) el.addEventListener('click', closeObsForm);
        });

        const btnPick = obsEl('btnPickObsPosition');
        if (btnPick) btnPick.addEventListener('click', pickObsPosition);

        // Ganti scene -> posisi lama tidak berlaku lagi untuk panorama yang baru
        const sceneSelect = obsEl('obsScene');
        if (sceneSelect) {
            sceneSelect.addEventListener('change', () => {
                obsEl('obsPitch').value = '';
                obsEl('obsYaw').value = '';
            });
        }

        const photoInput = obsEl('obsPhoto');
        if (photoInput) photoInput.addEventListener('change', onObsPhotoSelected);
    }

    // --- Form observation di tab Config (mirip form nav link) ---
    const btnAddCfgObs = obsEl('btnAddConfigObs');
    if (btnAddCfgObs) {
        btnAddCfgObs.addEventListener('click', () => {
            if (!obsEl('formEditId')?.value) {
                alert('Simpan scene ini terlebih dahulu sebelum menambahkan observation.');
                return;
            }
            openCfgObsForm(null);
        });
    }

    const cfgContainer = obsEl('cfgObsContainer');
    if (cfgContainer) {
        cfgContainer.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-cfgobs]');
            if (!btn) return;
            if (btn.dataset.cfgobs === 'edit') {
                const o = cfgObsData.find(x => String(x.id) === String(btn.dataset.id));
                if (o) openCfgObsForm(o);
            }
            if (btn.dataset.cfgobs === 'delete') deleteCfgObs(btn.dataset.id);
        });
    }

    const btnCancelCfg = obsEl('btnCancelCfgObs');
    if (btnCancelCfg) btnCancelCfg.addEventListener('click', closeCfgObsForm);
    const btnSaveCfg = obsEl('btnSaveCfgObs');
    if (btnSaveCfg) btnSaveCfg.addEventListener('click', saveCfgObsForm);
    const btnPickCfg = obsEl('btnPickCfgObsPosition');
    if (btnPickCfg) btnPickCfg.addEventListener('click', pickCfgObsPosition);
    const cfgPhotoInput = obsEl('cfgObsPhoto');
    if (cfgPhotoInput) cfgPhotoInput.addEventListener('change', onCfgPhotoSelected);

    loadObservations();
    // Data selalu disegarkan saat tab dibuka
    tab.addEventListener('click', () => loadObservations());
});

async function loadObservations() {
    const list = obsEl('obsList');
    try {
        const [obsRes, sceneRes] = await Promise.all([
            obsRequest(OBS_API),
            obsRequest('getScenes.php')
        ]);
        obsData = obsRes.data || [];
        obsTypes = obsRes.types || [];
        if (Array.isArray(obsRes.statuses) && obsRes.statuses.length) {
            obsStatuses = obsRes.statuses;
        }
        obsScenes = sceneRes.data || [];

        populateObsFilters();
        populateObsFormSelects();
        renderObservationList();
    } catch (err) {
        console.error('Gagal memuat observation:', err);
        if (list) {
            // TypeError dari fetch() = server tidak terjangkau / koneksi putus ("Failed to fetch")
            const isNetwork = err instanceof TypeError;
            list.innerHTML = `
                <div class="obs-load-error">
                    <span class="loading-text" style="color: var(--danger);">
                        ${isNetwork
                            ? 'Tidak dapat terhubung ke server. Pastikan server (XAMPP/PHP) masih berjalan, lalu muat ulang halaman.'
                            : 'Gagal memuat: ' + escapeHtml(err.message)}
                    </span>
                    <button type="button" class="btn-sm" id="btnRetryObservations">↻ Coba Lagi</button>
                </div>`;
            const btnRetry = obsEl('btnRetryObservations');
            if (btnRetry) btnRetry.addEventListener('click', loadObservations);
        }
    }
}

function obsSceneLabel(scene) {
    const code = scene.scene_id || scene.id;
    return scene.area ? `${code} — ${scene.area}` : String(code);
}

// Isi ulang <select> sambil mempertahankan pilihan yang sedang aktif
function obsFillSelect(select, firstOptionsHtml, items, valueFn, labelFn) {
    if (!select) return;
    const current = select.value;
    select.innerHTML = firstOptionsHtml + items.map(item =>
        `<option value="${escapeHtml(String(valueFn(item)))}">${escapeHtml(labelFn(item))}</option>`
    ).join('');
    if (current !== '' && Array.from(select.options).some(opt => opt.value === current)) {
        select.value = current;
    }
}

function populateObsFilters() {
    obsFillSelect(obsEl('obsFilterType'),
        '<option value="">Semua tipe</option><option value="__none">Tanpa tipe</option>',
        obsTypes, t => t.name, t => t.name);
    obsFillSelect(obsEl('obsFilterScene'),
        '<option value="">Semua scene</option>',
        obsScenes, s => s.id, obsSceneLabel);
}

function populateObsFormSelects() {
    if (!obsCanEdit) return;

    obsFillSelect(obsEl('obsScene'),
        '<option value="" disabled selected>Pilih scene...</option>',
        obsScenes, s => s.id, obsSceneLabel);
    obsFillSelect(obsEl('obsType'),
        '<option value="">— Tanpa tipe —</option>',
        obsTypes, t => t.name, t => t.name);
}

function renderObservationList() {
    const list = obsEl('obsList');
    if (!list) return;

    const q = (obsEl('obsSearch')?.value || '').trim().toLowerCase();
    const fStatus = obsEl('obsFilterStatus')?.value || '';
    const fType = obsEl('obsFilterType')?.value || '';
    const fScene = obsEl('obsFilterScene')?.value || '';

    const filtered = obsData.filter(o => {
        if (fStatus && o.status !== fStatus) return false;
        if (fType === '__none') {
            if (o.type) return false;
        } else if (fType && String(o.type) !== fType) {
            return false;
        }
        if (fScene && String(o.scene_id) !== fScene) return false;
        if (q) {
            const haystack = [o.title, o.description, o.pic, o.type_name, o.scene_code]
                .map(v => String(v || '').toLowerCase()).join(' ');
            if (!haystack.includes(q)) return false;
        }
        return true;
    });

    // Ringkasan
    const summary = obsEl('obsSummary');
    if (summary) {
        const openCount = filtered.filter(o => o.status === 'Open').length;
        const overdueCount = filtered.filter(obsIsOverdue).length;
        summary.innerHTML = `<strong>${filtered.length}</strong> observation · <strong>${openCount}</strong> open`
            + (overdueCount > 0 ? ` · <span class="obs-summary-overdue"><strong>${overdueCount}</strong> terlambat</span>` : '');
    }

    if (filtered.length === 0) {
        list.innerHTML = `<div class="no-links-text">${obsData.length === 0 ? 'Belum ada observation.' : 'Tidak ada observation yang cocok dengan filter.'}</div>`;
        return;
    }

    list.innerHTML = filtered.map(o => {
        const isEditing = obsEditingId !== null && String(obsEditingId) === String(o.id);
        const photo = o.photo
            ? `<a class="obs-card-photo" href="${escapeHtml(o.photo)}" target="_blank" rel="noopener" title="Buka foto"><img src="${escapeHtml(o.photo)}" alt="" loading="lazy"></a>`
            : '<div class="obs-card-photo obs-card-photo-empty">📷</div>';
        const desc = o.description ? `<p class="obs-card-desc">${escapeHtml(o.description)}</p>` : '';

        const editActions = obsCanEdit
            ? `<button type="button" class="btn-sm" data-action="edit" data-id="${o.id}" title="Edit">✏️</button>
               <button type="button" class="btn-sm btnDeleteNavLink" data-action="delete" data-id="${o.id}" title="Hapus">🗑️</button>`
            : '';

        return `
            <article class="obs-card${obsIsClosed(o) ? ' is-closed' : ''}${isEditing ? ' is-editing' : ''}">
                ${photo}
                <div class="obs-card-body">
                    <h4 class="obs-card-title">${escapeHtml(o.title)}</h4>
                    <div class="obs-badges">${obsBadgesHtml(o)}</div>
                    ${desc}
                    <dl class="obs-meta">
                        <div><dt>Scene</dt><dd>${escapeHtml(o.scene_code || '-')}</dd></div>
                        <div><dt>PIC</dt><dd>${escapeHtml(o.pic || '-')}</dd></div>
                        <div><dt>Due date</dt><dd class="${obsIsOverdue(o) ? 'is-overdue' : ''}">${escapeHtml(obsFormatDate(o.due_date))}</dd></div>
                        <div><dt>Status diubah</dt><dd>${escapeHtml(obsFormatDateTime(o.status_changed_at))}</dd></div>
                    </dl>
                </div>
                <div class="obs-card-actions">
                    <button type="button" class="btn-sm" data-action="view" data-id="${o.id}" title="Lihat marker di viewer">📍 Lihat</button>
                    ${editActions}
                </div>
            </article>`;
    }).join('');
}

// ---------- Form ----------

function openObsForm(o) {
    if (!obsCanEdit) return;
    const panel = obsEl('obsFormPanel');
    const root = obsEl('panelObservations');
    const form = obsEl('obsForm');
    if (!panel || !root || !form) return;

    populateObsFormSelects();
    form.reset();
    resetObsPhotoPreview();

    obsEditingId = o ? o.id : null;
    obsEl('obsId').value = o ? o.id : '';
    obsEl('obsFormTitle').textContent = o ? 'Edit Observation' : 'Observation Baru';

    if (o) {
        obsEl('obsScene').value = String(o.scene_id);
        obsEl('obsPitch').value = Number(o.pitch).toFixed(2);
        obsEl('obsYaw').value = Number(o.yaw).toFixed(2);
        obsEl('obsTitle').value = o.title || '';
        obsEl('obsDescription').value = o.description || '';
        obsEl('obsType').value = o.type || '';
        obsEl('obsStatus').value = o.status || 'Open';
        obsEl('obsPic').value = o.pic || '';
        obsEl('obsDue').value = o.due_date || '';
        obsEl('obsStatusInfo').textContent = 'Status terakhir diubah: ' + obsFormatDateTime(o.status_changed_at);

        if (o.photo) {
            showObsPhotoPreview(o.photo);
            obsEl('obsRemovePhotoWrap').classList.remove('hidden');
        }
    } else {
        obsEl('obsStatusInfo').textContent = '';
    }

    panel.classList.remove('hidden');
    root.classList.add('obs-form-open');
    renderObservationList(); // tandai kartu yang sedang diedit
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function closeObsForm() {
    const panel = obsEl('obsFormPanel');
    const root = obsEl('panelObservations');
    if (panel) panel.classList.add('hidden');
    if (root) root.classList.remove('obs-form-open');

    obsEditingId = null;
    resetObsPhotoPreview();
    renderObservationList();
}

function showObsPhotoPreview(src) {
    const wrap = obsEl('obsPhotoPreviewWrap');
    const img = obsEl('obsPhotoPreview');
    if (!wrap || !img) return;
    img.src = src;
    wrap.classList.remove('hidden');
}

function resetObsPhotoPreview() {
    if (obsPhotoObjectUrl) {
        URL.revokeObjectURL(obsPhotoObjectUrl);
        obsPhotoObjectUrl = null;
    }
    const wrap = obsEl('obsPhotoPreviewWrap');
    const img = obsEl('obsPhotoPreview');
    if (wrap) wrap.classList.add('hidden');
    if (img) img.src = '';
    const removeWrap = obsEl('obsRemovePhotoWrap');
    if (removeWrap) removeWrap.classList.add('hidden');
    const removeCb = obsEl('obsRemovePhoto');
    if (removeCb) removeCb.checked = false;
}

function onObsPhotoSelected() {
    const input = obsEl('obsPhoto');
    const file = input && input.files && input.files[0];
    if (!file) return;

    if (obsPhotoObjectUrl) URL.revokeObjectURL(obsPhotoObjectUrl);
    obsPhotoObjectUrl = URL.createObjectURL(file);
    showObsPhotoPreview(obsPhotoObjectUrl);

    // Foto baru menggantikan yang lama, jadi opsi "hapus" tidak relevan
    const removeCb = obsEl('obsRemovePhoto');
    if (removeCb) removeCb.checked = false;
}

async function submitObsForm(e) {
    e.preventDefault();
    if (obsSaving) return;

    if (!obsEl('obsScene').value) {
        alert('Pilih scene terlebih dahulu.');
        return;
    }
    if (obsEl('obsPitch').value === '' || obsEl('obsYaw').value === '') {
        alert('Tentukan posisi marker dengan tombol "Atur dari Viewer".');
        return;
    }
    if (!obsEl('obsTitle').value.trim()) {
        alert('Judul wajib diisi.');
        obsEl('obsTitle').focus();
        return;
    }

    const formData = new FormData(obsEl('obsForm'));
    formData.set('action', 'save');

    const btn = obsEl('btnSaveObservation');
    obsSaving = true;
    if (btn) btn.disabled = true;

    try {
        const result = await obsRequest(OBS_API, { method: 'POST', body: formData });
        closeObsForm();
        await loadObservations();
        refreshViewerObservations();
        alert(result.message);
    } catch (err) {
        alert(err.message);
    } finally {
        obsSaving = false;
        if (btn) btn.disabled = false;
    }
}

async function deleteObservation(o) {
    if (!obsCanEdit) return;
    if (!confirm(`Hapus observation "${o.title}"?`)) return;

    const formData = new FormData();
    formData.set('action', 'delete');
    formData.set('id', o.id);

    try {
        await obsRequest(OBS_API, { method: 'POST', body: formData });
        if (obsEditingId !== null && String(obsEditingId) === String(o.id)) closeObsForm();
        if (obsCardCurrent && String(obsCardCurrent.id) === String(o.id)) hideObservationCard();
        await loadObservations();
        refreshViewerObservations();
    } catch (err) {
        alert(err.message);
    }
}

// ---------- Picker posisi marker (crosshair di viewer) ----------

function returnToObservationsTab() {
    const tab = obsEl('tabObservations');
    if (tab) tab.click();

    const panel = obsEl('obsFormPanel');
    if (panel && !panel.classList.contains('hidden')) {
        setTimeout(() => panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80);
    }
}

function pickObsPosition() {
    const sceneId = obsEl('obsScene').value;
    if (!sceneId) {
        alert('Pilih scene terlebih dahulu sebelum menentukan posisi marker.');
        obsEl('obsScene').focus();
        return;
    }

    const scene = obsScenes.find(s => String(s.id) === String(sceneId));
    if (!scene) {
        alert('Data scene tidak ditemukan.');
        return;
    }
    if (typeof startCustomPicker !== 'function') {
        alert('Modul viewer belum siap.');
        return;
    }

    hideObservationCard();

    // Crosshair mulai dari posisi marker saat ini (jika ada), atau orientasi default scene
    const p = obsEl('obsPitch').value;
    const y = obsEl('obsYaw').value;
    const startPitch = p !== '' ? p : scene.default_pitch;
    const startYaw = y !== '' ? y : scene.default_yaw;

    startCustomPicker(
        scene, startYaw, startPitch,
        'Geser (drag) panorama hingga crosshair mengarah ke titik temuan yang ingin ditandai.',
        (pitch, yaw) => {
            obsEl('obsPitch').value = pitch.toFixed(2);
            obsEl('obsYaw').value = yaw.toFixed(2);
            returnToObservationsTab();
        },
        () => returnToObservationsTab()
    );
}

// ---------- Lihat di viewer / edit dari viewer ----------

function viewObservationInViewer(o) {
    const scene = obsScenes.find(s => String(s.id) === String(o.scene_id))
        || (typeof findSceneById === 'function' ? findSceneById(o.scene_id) : null);
    if (!scene || typeof showSceneInViewer !== 'function') {
        alert('Scene untuk observation ini tidak ditemukan.');
        return;
    }

    const tabViewer = obsEl('tabViewer');
    if (tabViewer) tabViewer.click();

    // Memuat scene (marker observation ikut dimuat lewat loadViewerHotspots) dan menghadap ke marker
    showSceneInViewer(scene, o.yaw, o.pitch);
    setTimeout(() => openObservationCard(o), 150);
}

function editObservationFromViewer(o) {
    if (!obsCanEdit) return;
    const tab = obsEl('tabObservations');
    if (tab) tab.click();
    openObsForm(o);
}

// ==========================================
// MARKER OBSERVATION DI VIEWER
// ==========================================

// Dipanggil dari loadViewerHotspots() (nav-link-management.js) setiap viewer menampilkan scene
function loadViewerObservations(sceneId) {
    if (!sceneId) return;
    viewerObsSceneId = sceneId;

    // Kartu detail milik scene lain tidak relevan lagi
    if (obsCardCurrent && String(obsCardCurrent.scene_id) !== String(sceneId)) {
        hideObservationCard();
    }

    obsRequest(`${OBS_API}?scene_id=${encodeURIComponent(sceneId)}`)
        .then(result => {
            // Abaikan respons usang: viewer sudah pindah ke scene lain
            if (String(sceneId) !== String(viewerObsSceneId)) return;

            clearViewerObservations();
            (result.data || []).forEach(addObservationMarker);

            // Sinkronkan kartu yang sedang terbuka dengan data terbaru
            if (obsCardCurrent) {
                const fresh = (result.data || []).find(x => String(x.id) === String(obsCardCurrent.id));
                if (fresh) openObservationCard(fresh);
                else hideObservationCard();
            }
        })
        .catch(err => console.error('Gagal memuat marker observation:', err));
}

function refreshViewerObservations() {
    if (typeof viewerSceneId !== 'undefined' && viewerSceneId) {
        loadViewerObservations(viewerSceneId);
    }
}

function clearViewerObservations() {
    if (viewer && typeof viewer.removeHotSpot === 'function') {
        viewerObsMarkerIds.forEach(id => {
            try { viewer.removeHotSpot(id); } catch (e) { /* abaikan */ }
        });
    }
    viewerObsMarkerIds = [];
}

function addObservationMarker(o) {
    if (!viewer || typeof viewer.addHotSpot !== 'function') return;

    const hotspotId = 'obs-' + o.id;
    try {
        if (typeof viewer.removeHotSpot === 'function') viewer.removeHotSpot(hotspotId);
    } catch (e) { /* abaikan */ }

    try {
        viewer.addHotSpot({
            id: hotspotId,
            pitch: parseFloat(o.pitch) || 0,
            yaw: parseFloat(o.yaw) || 0,
            type: 'info',
            cssClass: 'obs-hotspot',
            createTooltipFunc: renderObservationMarker,
            createTooltipArgs: o
        });
        viewerObsMarkerIds.push(hotspotId);
    } catch (err) {
        console.error('Gagal menambahkan marker observation:', err);
    }
}

function renderObservationMarker(hotSpotDiv, o) {
    const closed = obsIsClosed(o);
    const classes = 'obs-pin' + (closed ? ' is-closed' : '') + (obsIsOverdue(o) ? ' is-overdue' : '');

    hotSpotDiv.innerHTML = `
        <div class="${classes}" style="--obs-color: ${obsSafeColor(o.type_color)};">${closed ? '✓' : '!'}</div>
        <div class="obs-hotspot-label">${escapeHtml(o.title)}</div>
    `;
    hotSpotDiv.addEventListener('click', () => {
        // Saat mode picker aktif, klik marker tidak boleh membuka kartu
        if (obsPickerActive()) return;
        openObservationCard(o);
    });
}

// ---------- Kartu detail di viewer ----------

function ensureObservationCard() {
    let card = obsEl('observationDetailCard');
    if (card) return card;

    const host = obsEl('panelViewer');
    if (!host) return null;

    card = document.createElement('div');
    card.id = 'observationDetailCard';
    card.className = 'obs-detail-card hidden';
    host.appendChild(card);

    // Aksi pada kartu (delegasi event)
    card.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn || !obsCardCurrent) return;

        if (btn.dataset.act === 'close') hideObservationCard();
        if (btn.dataset.act === 'edit') editObservationFromViewer(obsCardCurrent);
        if (btn.dataset.act === 'change-status') showObsStatusEditor();
        if (btn.dataset.act === 'cancel-status') resetObsStatusEditor();
        if (btn.dataset.act === 'save-status') saveObsStatusFromEditor();
    });

    return card;
}

async function openObservationCard(o) {
    const card = ensureObservationCard();
    if (!card) return;

    obsCardCurrent = o;

    // Ambil data terbaru + riwayat status dari server untuk window detail
    let detail = o;
    let history = [];
    try {
        const res = await obsRequest(`${OBS_API}?id=${encodeURIComponent(o.id)}`);
        detail = res.data || o;
        history = res.history || [];
    } catch (err) {
        console.error('Gagal memuat detail observation:', err);
    }
    // Viewer sudah pindah ke observation lain saat fetch berjalan
    if (!obsCardCurrent || String(obsCardCurrent.id) !== String(o.id)) return;
    obsCardCurrent = detail;

    const photo = detail.photo
        ? `<a class="obs-detail-photo" href="${escapeHtml(detail.photo)}" target="_blank" rel="noopener" title="Buka foto"><img src="${escapeHtml(detail.photo)}" alt=""></a>`
        : '';
    const desc = detail.description ? `<p class="obs-detail-desc">${escapeHtml(detail.description)}</p>` : '';
    const actions = obsCanEdit ? obsDefaultActionsHtml() : '';

    const historyList = history.length
        ? `<ol class="obs-history">${history.map(h => `
               <li>
                   <span class="obs-badge obs-badge-${obsStatusClass(h.status)}">${escapeHtml(h.status)}</span>
                   <span class="obs-history-meta">${escapeHtml(h.changed_by || '-')} · ${escapeHtml(obsFormatDateTime(h.changed_at))}</span>
               </li>`).join('')}
           </ol>`
        : '<p class="obs-history-empty">Riwayat status belum tersedia.</p>';
    const historyHtml = `
        <details class="obs-history-details">
            <summary>Status history <span class="obs-history-count">(${history.length})</span></summary>
            ${historyList}
        </details>`;

    card.innerHTML = `
        <div class="obs-detail-head">
            <div>
                <h4>${escapeHtml(detail.title)}</h4>
                <div class="obs-badges">${obsBadgesHtml(detail)}</div>
            </div>
            <button type="button" class="obs-detail-close" data-act="close" title="Tutup">✕</button>
        </div>
        <div class="obs-detail-body">
            ${photo}
            ${desc}
            <dl class="obs-meta">
                <div><dt>Area</dt><dd>${escapeHtml(detail.scene_area || '-')}</dd></div>
                <div><dt>Scene</dt><dd>${escapeHtml(detail.scene_code || '-')}</dd></div>
                <div><dt>PIC</dt><dd>${escapeHtml(detail.pic || '-')}</dd></div>
                <div><dt>Due date</dt><dd class="${obsIsOverdue(detail) ? 'is-overdue' : ''}">${escapeHtml(obsFormatDate(detail.due_date))}</dd></div>
                <div><dt>Created by</dt><dd>${escapeHtml(detail.created_by || '-')}</dd></div>
                <div><dt>Created at</dt><dd>${escapeHtml(obsFormatDateTime(detail.created_at))}</dd></div>
            </dl>
            ${historyHtml}
        </div>
        ${actions}
    `;
    card.classList.remove('hidden');
}

// ---------- Baris aksi kartu: mode default vs mode ganti status ----------

function obsDefaultActionsHtml() {
    return `<div class="obs-detail-actions">
                <button type="button" class="btn-sm" data-act="change-status">🔄 Ganti Status</button>
                <button type="button" class="btn-sm" data-act="edit">✏️ Edit</button>
            </div>`;
}

function showObsStatusEditor() {
    const bar = obsEl('observationDetailCard')?.querySelector('.obs-detail-actions');
    if (!bar || !obsCardCurrent) return;

    const current = obsCardCurrent.status || '';
    bar.outerHTML = `
        <div class="obs-detail-actions obs-status-editor">
            <label class="obs-status-editor-label">Status baru:
                <select id="obsStatusSelect" class="obs-status-select">
                    ${obsStatuses.map(s => `<option value="${escapeHtml(s)}"${s === current ? ' selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                </select>
            </label>
            <div class="obs-status-editor-buttons">
                <button type="button" class="btn-sm" data-act="cancel-status">Batal</button>
                <button type="button" class="btn-sm obs-save-status" data-act="save-status">💾 Save</button>
            </div>
        </div>`;
}

function resetObsStatusEditor() {
    const bar = obsEl('observationDetailCard')?.querySelector('.obs-detail-actions');
    if (bar) bar.outerHTML = obsDefaultActionsHtml();
}

async function saveObsStatusFromEditor() {
    const select = obsEl('obsStatusSelect');
    if (!select || !obsCardCurrent) return;

    const newStatus = select.value;
    if (newStatus === obsCardCurrent.status) {
        resetObsStatusEditor();
        return;
    }
    if (!confirm(`Ubah status menjadi "${newStatus}" dan simpan ke database?`)) return;

    await setObservationStatus(obsCardCurrent, newStatus);
}

function hideObservationCard() {
    const card = obsEl('observationDetailCard');
    if (card) card.classList.add('hidden');
    obsCardCurrent = null;
}

async function setObservationStatus(o, status) {
    if (!obsCanEdit) return;

    const formData = new FormData();
    formData.set('action', 'set_status');
    formData.set('id', o.id);
    formData.set('status', status);

    try {
        const result = await obsRequest(OBS_API, { method: 'POST', body: formData });
        openObservationCard(result.data);   // kartu langsung menampilkan status + riwayat terbaru
        refreshViewerObservations();         // warna marker ikut berubah
        loadObservations();                  // daftar di tab Observations ikut diperbarui
    } catch (err) {
        alert(err.message);
    }
}

// ==========================================
// FORM OBSERVATION DI TAB CONFIG (MIRIP NAV LINK)
// Scene = scene yang sedang diedit di Config (formEditId)
// ==========================================

let cfgObsData = [];        // Observation milik scene yang sedang diedit di Config
let cfgObsEditingId = null; // null = mode tambah
let cfgObsSaving = false;
let cfgObsPhotoObjectUrl = null;

// Dipanggil dari scene-management.js saat scene dipilih / mode scene baru
function setupConfigObservations(sceneId, sceneChanged) {
    const section = obsEl('obsConfigSection');
    if (!section) return;

    if (!sceneId) {
        section.classList.add('hidden');
        closeCfgObsForm();
        const container = obsEl('cfgObsContainer');
        if (container) {
            container.innerHTML = '<div class="no-links-text">Simpan scene terlebih dahulu untuk menambahkan observation.</div>';
        }
        return;
    }

    section.classList.remove('hidden');
    if (sceneChanged) closeCfgObsForm(); // pindah scene -> form lama tidak relevan
    loadConfigObservations(sceneId);
}

function loadConfigObservations(sceneId) {
    if (!sceneId) return;

    obsRequest(`${OBS_API}?scene_id=${encodeURIComponent(sceneId)}`)
        .then(result => {
            // Abaikan respons usang: user sudah pindah ke scene lain di Config
            if (String(sceneId) !== String(obsEl('formEditId')?.value)) return;

            cfgObsData = result.data || [];
            if (Array.isArray(result.types) && result.types.length) obsTypes = result.types;
            if (Array.isArray(result.statuses) && result.statuses.length) obsStatuses = result.statuses;
            renderConfigObsList();
        })
        .catch(err => {
            console.error('Gagal memuat observation di Config:', err);
            const container = obsEl('cfgObsContainer');
            if (container) {
                container.innerHTML = '<div class="no-links-text">Gagal memuat observation.</div>';
            }
        });
}

function renderConfigObsList() {
    const container = obsEl('cfgObsContainer');
    if (!container) return;

    if (cfgObsData.length === 0) {
        container.innerHTML = '<div class="no-links-text">Belum ada observation pada scene ini.</div>';
        return;
    }

    container.innerHTML = cfgObsData.map(o => {
        const isEditing = cfgObsEditingId !== null && String(cfgObsEditingId) === String(o.id);
        const typeBadge = o.type_name
            ? `<span class="obs-badge obs-badge-type"><i class="obs-dot" style="background:${obsSafeColor(o.type_color)}"></i>${escapeHtml(o.type_name)}</span>`
            : '';
        return `
            <div class="nav-link-item${isEditing ? ' is-editing' : ''}">
                <div class="nav-link-main">
                    <div class="nav-link-glyph">${obsIsClosed(o) ? '✓' : '!'}</div>
                    <div class="nav-link-text">
                        <div class="nav-link-title">${escapeHtml(o.title)}</div>
                        <div class="nav-link-meta obs-config-meta">
                            <span class="obs-badge obs-badge-${obsStatusClass(o.status)}">${escapeHtml(o.status)}</span>
                            ${typeBadge}
                            <span>PIC: ${escapeHtml(o.pic || '-')} · Due: ${escapeHtml(obsFormatDate(o.due_date))}</span>
                        </div>
                    </div>
                </div>
                <div class="nav-link-actions">
                    <button type="button" class="btn-sm" data-cfgobs="edit" data-id="${o.id}" title="Edit">✏️</button>
                    <button type="button" class="btn-sm btnDeleteNavLink" data-cfgobs="delete" data-id="${o.id}" title="Hapus">🗑️</button>
                </div>
            </div>`;
    }).join('');
}

function fillCfgObsTypeSelect() {
    obsFillSelect(obsEl('cfgObsType'),
        '<option value="">— Tanpa tipe —</option>',
        obsTypes, t => t.name, t => t.name);
}

function openCfgObsForm(o) {
    const wrap = obsEl('cfgObsFormWrap');
    if (!wrap) return;

    fillCfgObsTypeSelect();

    cfgObsEditingId = o ? o.id : null;
    obsEl('cfgObsFormTitle').textContent = o ? 'Edit Observation' : 'Tambah Observation';
    obsEl('cfgObsTitle').value = o ? (o.title || '') : '';
    obsEl('cfgObsDesc').value = o ? (o.description || '') : '';
    obsEl('cfgObsType').value = o ? (o.type || '') : '';
    obsEl('cfgObsStatus').value = o ? (o.status || 'Open') : 'Open';
    obsEl('cfgObsPic').value = o ? (o.pic || '') : '';
    obsEl('cfgObsDue').value = o ? (o.due_date || '') : '';
    obsEl('cfgObsPitch').value = o ? Number(o.pitch).toFixed(2) : '';
    obsEl('cfgObsYaw').value = o ? Number(o.yaw).toFixed(2) : '';
    showCfgObsPhoto(o && o.photo ? o.photo : null);

    wrap.classList.remove('hidden');
    renderConfigObsList(); // tandai baris yang sedang diedit
    wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function closeCfgObsForm() {
    const wrap = obsEl('cfgObsFormWrap');
    if (wrap) wrap.classList.add('hidden');

    const wasEditing = cfgObsEditingId !== null;
    cfgObsEditingId = null;
    showCfgObsPhoto(null);
    if (wasEditing) renderConfigObsList();
}

// null = reset; string = tampilkan foto tersimpan di server
function showCfgObsPhoto(existingPath) {
    if (cfgObsPhotoObjectUrl) {
        URL.revokeObjectURL(cfgObsPhotoObjectUrl);
        cfgObsPhotoObjectUrl = null;
    }
    const input = obsEl('cfgObsPhoto');
    if (input) input.value = '';
    const img = obsEl('cfgObsPhotoPreview');
    const previewWrap = obsEl('cfgObsPhotoPreviewWrap');
    const removeWrap = obsEl('cfgObsRemovePhotoWrap');
    const removeCb = obsEl('cfgObsRemovePhoto');
    if (removeCb) removeCb.checked = false;

    if (existingPath) {
        if (img) img.src = existingPath;
        if (previewWrap) previewWrap.classList.remove('hidden');
        if (removeWrap) removeWrap.classList.remove('hidden');
    } else {
        if (img) img.src = '';
        if (previewWrap) previewWrap.classList.add('hidden');
        if (removeWrap) removeWrap.classList.add('hidden');
    }
}

function onCfgPhotoSelected() {
    const input = obsEl('cfgObsPhoto');
    const file = input && input.files && input.files[0];
    if (!file) return;

    if (cfgObsPhotoObjectUrl) URL.revokeObjectURL(cfgObsPhotoObjectUrl);
    cfgObsPhotoObjectUrl = URL.createObjectURL(file);

    const img = obsEl('cfgObsPhotoPreview');
    const previewWrap = obsEl('cfgObsPhotoPreviewWrap');
    if (img) img.src = cfgObsPhotoObjectUrl;
    if (previewWrap) previewWrap.classList.remove('hidden');

    // Foto baru menggantikan yang lama, jadi opsi "hapus" tidak relevan
    const removeCb = obsEl('cfgObsRemovePhoto');
    if (removeCb) removeCb.checked = false;
    const removeWrap = obsEl('cfgObsRemovePhotoWrap');
    if (removeWrap) removeWrap.classList.add('hidden');
}

function pickCfgObsPosition() {
    const sceneId = obsEl('formEditId')?.value;
    const scene = sceneId && typeof findSceneById === 'function' ? findSceneById(sceneId) : null;
    if (!scene) {
        alert('Data scene yang sedang diedit tidak ditemukan. Simpan atau pilih scene terlebih dahulu.');
        return;
    }
    if (typeof startCustomPicker !== 'function') {
        alert('Modul viewer belum siap.');
        return;
    }

    hideObservationCard();
    const backToConfig = () => {
        const tabConfig = obsEl('tabConfig');
        if (tabConfig) tabConfig.click();
    };

    // Crosshair mulai dari posisi marker saat ini (jika ada), atau orientasi default scene
    const p = obsEl('cfgObsPitch').value;
    const y = obsEl('cfgObsYaw').value;
    const startPitch = p !== '' ? p : scene.default_pitch;
    const startYaw = y !== '' ? y : scene.default_yaw;

    startCustomPicker(
        scene, startYaw, startPitch,
        'Geser (drag) panorama hingga crosshair mengarah ke titik temuan yang ingin ditandai.',
        (pitch, yaw) => {
            obsEl('cfgObsPitch').value = pitch.toFixed(2);
            obsEl('cfgObsYaw').value = yaw.toFixed(2);
            backToConfig();
        },
        backToConfig
    );
}

async function saveCfgObsForm() {
    if (cfgObsSaving) return;

    const sceneId = obsEl('formEditId')?.value;
    if (!sceneId) {
        alert('Scene ini belum tersimpan.');
        return;
    }
    if (!obsEl('cfgObsTitle').value.trim()) {
        alert('Judul wajib diisi.');
        obsEl('cfgObsTitle').focus();
        return;
    }
    if (obsEl('cfgObsPitch').value === '' || obsEl('cfgObsYaw').value === '') {
        alert('Tentukan posisi marker dengan tombol "Atur dari Viewer".');
        return;
    }

    const formData = new FormData();
    formData.set('action', 'save');
    if (cfgObsEditingId !== null) formData.set('id', cfgObsEditingId);
    formData.set('scene_id', sceneId);
    formData.set('title', obsEl('cfgObsTitle').value.trim());
    formData.set('description', obsEl('cfgObsDesc').value.trim());
    formData.set('type', obsEl('cfgObsType').value);
    formData.set('status', obsEl('cfgObsStatus').value);
    formData.set('pic', obsEl('cfgObsPic').value.trim());
    formData.set('due_date', obsEl('cfgObsDue').value);
    formData.set('pitch', obsEl('cfgObsPitch').value);
    formData.set('yaw', obsEl('cfgObsYaw').value);

    const photoInput = obsEl('cfgObsPhoto');
    if (photoInput && photoInput.files && photoInput.files[0]) {
        formData.set('photo', photoInput.files[0]);
    }
    if (obsEl('cfgObsRemovePhoto')?.checked) {
        formData.set('remove_photo', '1');
    }

    const btn = obsEl('btnSaveCfgObs');
    cfgObsSaving = true;
    if (btn) btn.disabled = true;

    try {
        const result = await obsRequest(OBS_API, { method: 'POST', body: formData });
        closeCfgObsForm();
        loadConfigObservations(sceneId);
        refreshViewerObservations();
        alert(result.message);
    } catch (err) {
        alert(err.message);
    } finally {
        cfgObsSaving = false;
        if (btn) btn.disabled = false;
    }
}

async function deleteCfgObs(id) {
    const o = cfgObsData.find(x => String(x.id) === String(id));
    if (!o || !confirm(`Hapus observation "${o.title}"?`)) return;

    const formData = new FormData();
    formData.set('action', 'delete');
    formData.set('id', id);

    try {
        await obsRequest(OBS_API, { method: 'POST', body: formData });
        if (cfgObsEditingId !== null && String(cfgObsEditingId) === String(id)) closeCfgObsForm();
        if (obsCardCurrent && String(obsCardCurrent.id) === String(id)) hideObservationCard();
        loadConfigObservations(obsEl('formEditId')?.value);
        refreshViewerObservations();
    } catch (err) {
        alert(err.message);
    }
}
