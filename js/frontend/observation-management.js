// ==========================================
// OBSERVATION MANAGEMENT
// - Marker observation di viewer + kartu detail
// - Form observation di tab Config
// - Daftar & edit massal kini berada di Data Manager (js/frontend/data-manager.js)
// Depends on: utils.js (escapeHtml), pannellum-viewer.js (viewer),
//             nav-link-management.js (startCustomPicker, showSceneInViewer, findSceneById, viewerSceneId)
// ==========================================
const OBS_API = 'observationController.php';

let obsTypes = [];         // Daftar tipe dari observationController (harus sama dengan CHECK(type) di DB)
let obsStatuses = ['Open', 'In Progress', 'Closed'];
let obsScenes = [];        // Daftar scene
let obsCanEdit = false;    // Admin & contributor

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
    return (typeof color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(color)) ? color : '#75879c';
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
// WIDGET MEDIA (dipakai form Config & modal Data Manager)
// ==========================================
const OBS_MAX_MEDIA = 5;
const OBS_VIDEO_EXTS = ['mp4', 'webm', 'mov', 'm4v'];

function obsMediaIsVideoPath(path) {
    const ext = String(path).split('?').pop().split('.').pop().toLowerCase();
    return OBS_VIDEO_EXTS.includes(ext);
}

function obsCreateMediaWidget(prefix) {
    const listEl = obsEl(prefix + 'MediaList');
    const inputEl = obsEl(prefix + 'MediaInput');
    const hintEl = obsEl(prefix + 'MediaHint');
    const state = { kept: [], pending: [] }; // kept: {path,name,type}; pending: {file,name,type}

    function makeChip(icon, name, isNew, onRemove) {
        const wrap = document.createElement('div');
        wrap.className = 'obs-media-preview-item' + (isNew ? ' obs-media-pending' : '');
        wrap.innerHTML = `${icon} <span class="obs-media-name">${escapeHtml(name)}</span>`
            + (isNew ? ' <span class="obs-media-new-badge">baru</span>' : '');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'obs-media-remove';
        btn.textContent = '✕';
        btn.addEventListener('click', onRemove);
        wrap.appendChild(btn);
        return wrap;
    }

    function render() {
        if (!listEl) return;
        listEl.innerHTML = '';
        state.kept.forEach((m, idx) => {
            listEl.appendChild(makeChip(m.type === 'video' ? '🎬' : '🖼️',
                m.name || m.path, false,
                () => { state.kept.splice(idx, 1); render(); }));
        });
        state.pending.forEach((pm, idx) => {
            listEl.appendChild(makeChip(pm.type === 'video' ? '🎬' : '🖼️',
                pm.name, true,
                () => { state.pending.splice(idx, 1); render(); }));
        });
        if (hintEl) {
            const total = state.kept.length + state.pending.length;
            hintEl.textContent = total
                ? `${total}/${OBS_MAX_MEDIA} media dipilih`
                : 'Maksimal 5 media. Foto JPG/PNG/WEBP maks 8 MB; video MP4/WEBM/MOV maks 25 MB.';
        }
    }

    if (inputEl) {
        inputEl.addEventListener('change', () => {
            const files = Array.from(inputEl.files || []);
            inputEl.value = '';
            for (const file of files) {
                if (state.kept.length + state.pending.length >= OBS_MAX_MEDIA) {
                    atlasToast.warning(`Maksimal ${OBS_MAX_MEDIA} media per observation.`);
                    break;
                }
                const isVideo = file.type.startsWith('video/');
                const isImage = file.type.startsWith('image/');
                if (!isVideo && !isImage) {
                    atlasToast.warning(`"${file.name}" bukan foto atau video.`);
                    continue;
                }
                const maxBytes = isVideo ? 25 * 1024 * 1024 : 8 * 1024 * 1024;
                if (file.size > maxBytes) {
                    atlasToast.warning(isVideo ? 'Ukuran video maksimal 25 MB.' : 'Ukuran foto maksimal 8 MB.');
                    continue;
                }
                state.pending.push({ file, name: file.name, type: isVideo ? 'video' : 'image' });
            }
            render();
        });
    }

    return {
        reset(existing) {
            state.kept = (existing || []).map(m => ({ path: m.path, name: m.name, type: m.type }));
            state.pending = [];
            render();
        },
        // Sidik jari daftar media (terunggah + menunggu unggah). Dipakai untuk
        // mendeteksi "tidak ada perubahan" pada form observation.
        signature() {
            return state.kept.map(m => m.path).join('|') + '#' + state.pending.map(m => m.name).join('|');
        },
        // Unggah file baru satu per satu (ala AssetVerse), lalu isi formData
        // dengan daftar path media final. Melempar Error jika ada upload gagal.
        async uploadAndApply(formData) {
            for (const pm of state.pending) {
                const fd = new FormData();
                fd.set('action', 'upload_media');
                fd.set('file', pm.file, pm.name);
                let json;
                try {
                    const res = await fetch(OBS_API, { method: 'POST', body: fd });
                    json = await res.json();
                } catch (e) {
                    throw new Error(`Upload "${pm.name}" gagal: masalah koneksi.`);
                }
                if (json.status !== 'success') {
                    throw new Error(`Upload "${pm.name}" gagal: ${json.message || 'server error'}`);
                }
                state.kept.push({ path: json.path, name: pm.name, type: pm.type });
            }
            state.pending = [];
            state.kept.forEach(m => formData.append('media_paths[]', m.path));
            formData.set('has_media_field', '1');
        }
    };
}

// ==========================================
// LIGHTBOX MEDIA (foto/video besar di tengah layar)
// ==========================================

function openObsLightbox(m) {
    if (!m) return;
    const img = obsEl('obsLightboxImg');
    const video = obsEl('obsLightboxVideo');
    const box = obsEl('obsLightbox');
    if (!box) return;

    if (m.type === 'video') {
        img.classList.add('hidden');
        img.src = '';
        video.src = m.path;
        video.classList.remove('hidden');
        video.play().catch(() => { /* autoplay diblokir */ });
    } else {
        video.pause();
        video.classList.add('hidden');
        video.src = '';
        img.src = m.path;
        img.classList.remove('hidden');
    }
    box.classList.remove('hidden');
}

function closeObsLightbox() {
    const box = obsEl('obsLightbox');
    if (box) box.classList.add('hidden');
    const video = obsEl('obsLightboxVideo');
    if (video) { video.pause(); video.src = ''; }
    const img = obsEl('obsLightboxImg');
    if (img) img.src = '';
}

document.addEventListener('DOMContentLoaded', () => {
    obsEl('obsLightboxClose')?.addEventListener('click', closeObsLightbox);
    obsEl('obsLightbox')?.addEventListener('click', (e) => {
        if (e.target === obsEl('obsLightbox')) closeObsLightbox();
    });
});

// ==========================================
// TAB OBSERVATIONS
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    // Panel Observations sudah menjadi bagian Data Manager (mode obs)
    // Pakai data-visible, bukan class hidden (panel selalu diawali hidden karena Viewer tab default)
    const dmPanel = obsEl('panelDataManager');
    if (!dmPanel || dmPanel.dataset.visible !== '1') return;

    obsCanEdit = dmPanel.dataset.canEdit === '1';

    // --- Form observation di tab Config (mirip form nav link) ---
    const btnAddCfgObs = obsEl('btnAddConfigObs');
    if (btnAddCfgObs) {
        btnAddCfgObs.addEventListener('click', () => {
            if (!obsEl('formEditId')?.value) {
                atlasToast.warning('Simpan scene ini terlebih dahulu sebelum menambahkan observation.');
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

    loadObservations();
    // Data disegarkan saat tab Observations/Tag/Nav dibuka (obsScenes/types dipakai Data Manager & viewer)
    ['tabObservations', 'tabNavLinks', 'tabTagEditor'].forEach(id => {
        const t = obsEl(id);
        if (t) t.addEventListener('click', () => loadObservations());
    });
});

let obsMetaLoaded = false;   // tipe/status bersifat statis: cukup sekali per halaman
let obsMetaRequest = null;

async function loadObservations() {
    try {
        const scenePromise = atlasLoadScenes();

        // Hanya opsi form yang dibutuhkan di sini (?meta=1), bukan seluruh baris
        // observation. Daftar baris tetap dimuat Data Manager/viewer saat dibuka.
        let meta = null;
        if (!obsMetaLoaded) {
            if (!obsMetaRequest) obsMetaRequest = obsRequest(OBS_API + '?meta=1');
            try {
                meta = await obsMetaRequest;
            } finally {
                obsMetaRequest = null;
            }
        }

        const sceneRes = await scenePromise;
        if (!sceneRes || sceneRes.status !== 'success') {
            throw new Error((sceneRes && sceneRes.message) || 'Gagal memuat daftar scene.');
        }
        if (meta) {
            obsTypes = meta.types || [];
            if (Array.isArray(meta.statuses) && meta.statuses.length) {
                obsStatuses = meta.statuses;
            }
            obsMetaLoaded = true;
        }
        obsScenes = sceneRes.data || [];
    } catch (err) {
        console.error('Gagal memuat observation:', err);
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


// ---------- Lihat di viewer / edit dari viewer ----------

function viewObservationInViewer(o) {
    const scene = obsScenes.find(s => String(s.id) === String(o.scene_id))
        || (typeof findSceneById === 'function' ? findSceneById(o.scene_id) : null);
    if (!scene || typeof showSceneInViewer !== 'function') {
        atlasToast.error('Scene untuk observation ini tidak ditemukan.');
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
    // Form edit kini berada di Data Manager (mode Observations)
    if (typeof dmEditObservation === 'function') dmEditObservation(o);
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
    if (typeof dmInvalidate === 'function') dmInvalidate('obs');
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

    // Pannellum baru membuat array hotSpots saat scene selesai dimuat. Jika fetch
    // scene sebelumnya selesai ketika viewer baru masih memuat, addHotSpot akan
    // error. Lewati dengan tenang: loadViewerHotspots memuat ulang marker begitu
    // scene yang benar siap.
    const cfg = (typeof viewer.getConfig === 'function') ? viewer.getConfig() : null;
    if (cfg && !Array.isArray(cfg.hotSpots)) return;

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

    const mediaArr = detail.media || [];
    const mediaHtml = mediaArr.length
        ? `<div class="obs-media-grid">${mediaArr.map((m, i) => m.type === 'video'
            ? `<div class="obs-media-item obs-media-vid-thumb" data-obs-media="${i}" title="Putar video"><span>▶️</span><span class="obs-media-file-name">${escapeHtml(m.name || 'video')}</span></div>`
            : `<img class="obs-media-item" data-obs-media="${i}" src="${escapeHtml(m.path)}" alt="" loading="lazy" title="Perbesar">`
          ).join('')}</div>`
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
            ${mediaHtml}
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

    card.querySelectorAll('[data-obs-media]').forEach(el => {
        el.addEventListener('click', () => {
            const idx = parseInt(el.dataset.obsMedia, 10);
            openObsLightbox(mediaArr[idx]);
        });
    });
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
        atlasToast.noChange();
        return;
    }
    if (!await atlasConfirm({
        title: 'Ganti status observation',
        message: `Ubah status menjadi "${newStatus}" dan simpan ke database?`,
        confirmText: 'Simpan',
        danger: false
    })) return;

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
        atlasToast.error(err.message || 'Gagal mengganti status observation.');
    }
}

// ==========================================
// FORM OBSERVATION DI TAB CONFIG (MIRIP NAV LINK)
// Scene = scene yang sedang diedit di Config (formEditId)
// ==========================================

let cfgObsData = [];        // Observation milik scene yang sedang diedit di Config
let cfgObsEditingId = null; // null = mode tambah
let cfgObsSaving = false;

// Snapshot nilai form + media saat form edit dibuka, untuk aturan
// "Tidak ada perubahan untuk disimpan".
const CFG_OBS_FIELDS = ['cfgObsTitle', 'cfgObsDesc', 'cfgObsType', 'cfgObsStatus',
    'cfgObsPic', 'cfgObsDue', 'cfgObsPitch', 'cfgObsYaw'];
let cfgObsBaseline = {};
let cfgObsMediaBase = '';

function cfgObsSnapshot() {
    const state = {};
    CFG_OBS_FIELDS.forEach(id => {
        const el = obsEl(id);
        if (el) state[id] = el.value;
    });
    return state;
}

function cfgObsCaptureBaseline() {
    cfgObsBaseline = cfgObsSnapshot();
    cfgObsMediaBase = cfgObsMedia().signature();
}

function cfgObsNothingChanged() {
    if (cfgObsEditingId === null) return false;
    const now = cfgObsSnapshot();
    if (Object.keys(now).some(key => now[key] !== cfgObsBaseline[key])) return false;
    return cfgObsMedia().signature() === cfgObsMediaBase;
}

let cfgObsMediaWidget = null;
function cfgObsMedia() {
    if (!cfgObsMediaWidget) cfgObsMediaWidget = obsCreateMediaWidget('cfgObs');
    return cfgObsMediaWidget;
}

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

async function openCfgObsForm(o) {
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

    cfgObsMedia().reset([]);
    if (o) {
        // Daftar media tersimpan hanya tersedia di endpoint detail
        try {
            const res = await obsRequest(`${OBS_API}?id=${encodeURIComponent(o.id)}`);
            if (cfgObsEditingId !== o.id) return; // user sudah pindah form
            cfgObsMedia().reset((res.data && res.data.media) || []);
        } catch (err) {
            cfgObsMedia().reset([]);
        }
    }

    wrap.classList.remove('hidden');
    renderConfigObsList(); // tandai baris yang sedang diedit
    cfgObsCaptureBaseline();
    wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function closeCfgObsForm() {
    const wrap = obsEl('cfgObsFormWrap');
    if (wrap) wrap.classList.add('hidden');

    const wasEditing = cfgObsEditingId !== null;
    cfgObsEditingId = null;
    if (cfgObsMediaWidget) cfgObsMediaWidget.reset([]);
    if (wasEditing) renderConfigObsList();
}

function pickCfgObsPosition() {
    const sceneId = obsEl('formEditId')?.value;
    const scene = sceneId && typeof findSceneById === 'function' ? findSceneById(sceneId) : null;
    if (!scene) {
        atlasToast.error('Data scene yang sedang diedit tidak ditemukan. Simpan atau pilih scene terlebih dahulu.');
        return;
    }
    if (typeof startCustomPicker !== 'function') {
        atlasToast.warning('Modul viewer belum siap. Buka tab Viewer terlebih dahulu.');
        return;
    }

    hideObservationCard();
    atlasConfigReturn.remember('cfgObsFormWrap');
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
        atlasToast.warning('Scene ini belum tersimpan.');
        return;
    }
    if (!obsEl('cfgObsTitle').value.trim()) {
        atlasToast.warning('Judul wajib diisi.');
        obsEl('cfgObsTitle').focus();
        return;
    }
    if (obsEl('cfgObsPitch').value === '' || obsEl('cfgObsYaw').value === '') {
        atlasToast.warning('Tentukan posisi marker dengan tombol "Atur dari Viewer".');
        return;
    }
    if (cfgObsNothingChanged()) {
        atlasToast.noChange();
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

    const btn = obsEl('btnSaveCfgObs');
    cfgObsSaving = true;
    if (btn) btn.disabled = true;

    try {
        await cfgObsMedia().uploadAndApply(formData);
        const result = await obsRequest(OBS_API, { method: 'POST', body: formData });
        closeCfgObsForm();
        loadConfigObservations(sceneId);
        refreshViewerObservations();
        atlasToast.success(result.message || 'Observation tersimpan.');
    } catch (err) {
        atlasToast.error(err.message || 'Gagal menyimpan observation.');
    } finally {
        cfgObsSaving = false;
        if (btn) btn.disabled = false;
    }
}

async function deleteCfgObs(id) {
    const o = cfgObsData.find(x => String(x.id) === String(id));
    if (!o) return;
    if (!await atlasConfirm({ message: `Observation "${o.title}" akan dihapus permanen.` })) return;

    const formData = new FormData();
    formData.set('action', 'delete');
    formData.set('id', id);

    try {
        await obsRequest(OBS_API, { method: 'POST', body: formData });
        if (cfgObsEditingId !== null && String(cfgObsEditingId) === String(id)) closeCfgObsForm();
        if (obsCardCurrent && String(obsCardCurrent.id) === String(id)) hideObservationCard();
        loadConfigObservations(obsEl('formEditId')?.value);
        refreshViewerObservations();
        atlasToast.deleted('Observation');
    } catch (err) {
        atlasToast.error(err.message || 'Gagal menghapus observation.');
    }
}
