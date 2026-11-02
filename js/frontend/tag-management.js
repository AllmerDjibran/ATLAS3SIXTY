// ==========================================
// INFO TAG MANAGEMENT (HOTSPOT + POPUP + CRUD DI CONFIG)
// Depends on: utils.js (escapeHtml), pannellum-viewer.js (viewer, scenesData),
//             nav-link-management.js (viewerSceneId, startCustomPicker,
//             getEditedScene, findSceneById), pi-historian.js
// Backend: tagController.php (GET/POST/DELETE)
// ==========================================

const TAG_API = 'tagController.php';

const TAG_ICON_OPTIONS = [
    '📌', 'ℹ️', '⭐', '🏛', '🌳', '🚗', '🏠', '⚠️', '📷', '🎵', '💡',
    '⚙', '🔩', '⚡', '🌡', '💧', '🔥', '🧪', '📡', '🛢', '🔧', '💨', '🏭', '⚗️'
];

// Registry global: "sceneId::tagId" -> objek tag (dipakai juga oleh pi-historian.js)
window._atlasTagRegistry = {};
window._atlasOpenTagKey = null;

function getAtlasTag(key) {
    return window._atlasTagRegistry[key] || null;
}

let currentSceneTags = [];     // Tag milik scene yang sedang diedit di Config
let activeTagHotspotIds = [];  // ID hotspot tag yang aktif di viewer
let editingTagId = null;       // null = mode tambah
let tagFormBaseline = null;    // snapshot nilai form saat mode edit (aturan "tidak ada perubahan")

function tagsEl(id) { return document.getElementById(id); }

// ==========================================
// REGISTRY & HOTSPOT DI VIEWER
// ==========================================

function rebuildAtlasTagRegistry(sceneId, tags) {
    Object.keys(window._atlasTagRegistry).forEach(key => {
        if (key.startsWith(sceneId + '::')) delete window._atlasTagRegistry[key];
    });
    (tags || []).forEach(tag => {
        window._atlasTagRegistry[sceneId + '::' + tag.id] = tag;
    });
}

function loadViewerTags(sceneId) {
    if (!sceneId) return;

    fetch(`${TAG_API}?scene_id=${encodeURIComponent(sceneId)}`)
        .then(response => response.json())
        .then(result => {
            // Abaikan respons usang: viewer sudah pindah scene
            if (String(sceneId) !== String(viewerSceneId)) return;

            clearViewerTagHotspots();

            const tags = result.status === 'success' ? (result.data || []) : [];
            rebuildAtlasTagRegistry(sceneId, tags);
            tags.forEach(tag => addTagHotspotToViewer(sceneId, tag));

            // Polling nilai PI khusus tag ber-pi_tag di scene ini
            if (typeof atlasPiStartPollingForScene === 'function') {
                atlasPiStartPollingForScene(tags);
                atlasUpdateHotspotPiBadges();
            }
        })
        .catch(error => {
            console.error('Gagal memuat tag:', error);
        });
}

function clearViewerTagHotspots() {
    hideTagPopup();
    if (viewer) {
        activeTagHotspotIds.forEach(id => {
            try { viewer.removeHotSpot(id); } catch (e) { /* abaikan */ }
        });
    }
    activeTagHotspotIds = [];
}

function addTagHotspotToViewer(sceneId, tag) {
    if (!viewer || typeof viewer.addHotSpot !== 'function') return;

    const hotspotId = 'tag-' + tag.id;
    try { viewer.removeHotSpot(hotspotId); } catch (e) { /* abaikan */ }

    try {
        viewer.addHotSpot({
            id: hotspotId,
            type: 'custom',
            pitch: parseFloat(tag.pitch) || 0,
            yaw: parseFloat(tag.yaw) || 0,
            cssClass: 'atlas-tag-hotspot',
            createTooltipFunc: renderAtlasTagHotspot,
            createTooltipArgs: sceneId + '::' + tag.id
        });
        activeTagHotspotIds.push(hotspotId);
    } catch (err) {
        console.error('Gagal menambahkan hotspot tag:', err);
    }
}

// Build ulang pill dari registry (key string surviving Pannellum clone)
function renderAtlasTagHotspot(hotSpotDiv, key) {
    const tag = getAtlasTag(key);
    if (!tag) return;

    hotSpotDiv.setAttribute('data-tag-key', key);
    const pill = document.createElement('div');
    pill.className = 'atlas-tag-pill';
    pill.innerHTML =
        `<span class="atlas-tag-icon">${escapeHtml(tag.icon || '📌')}</span>` +
        `<span class="atlas-tag-label">${escapeHtml(tag.label || '')}</span>`;

    pill.addEventListener('click', (e) => {
        e.stopPropagation();
        // Saat mode picker aktif, klik tag tidak membuka popup
        if (pickingHotspotMode || pickingArrivalMode || pickerResultHandler) return;
        openTagPopup(getAtlasTag(key));
    });

    hotSpotDiv.appendChild(pill);
}

// ==========================================
// POPUP TAG (window detail di tengah + latar gelap)
// ==========================================

function applyInlineFormat(el, rawText) {
    let s = escapeHtml(rawText);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*(.+?)\*/g, '<em>$1</em>');
    s = s.replace(/`(.+?)`/g, '<code>$1</code>');
    el.innerHTML = s;
}

// Baris mengandung "|" dikelompokkan menjadi tabel; baris biasa jadi paragraf
function renderTagPopupDesc(el, text) {
    el.innerHTML = '';
    if (!text) return;

    const lines = text.split('\n');
    let i = 0;

    while (i < lines.length) {
        if (lines[i].includes('|')) {
            const tableLines = [];
            while (i < lines.length && lines[i].includes('|')) {
                tableLines.push(lines[i]);
                i++;
            }
            const table = document.createElement('table');
            table.className = 'popup-desc-table';
            tableLines.forEach((tl, rowIdx) => {
                const tr = document.createElement('tr');
                tl.split('|').map(c => c.trim()).forEach(cellText => {
                    const cell = document.createElement(rowIdx === 0 ? 'th' : 'td');
                    applyInlineFormat(cell, cellText);
                    tr.appendChild(cell);
                });
                table.appendChild(tr);
            });
            el.appendChild(table);
        } else {
            const textLines = [];
            while (i < lines.length && !lines[i].includes('|')) {
                textLines.push(lines[i]);
                i++;
            }
            const block = textLines.join('\n').trim();
            if (block) {
                const p = document.createElement('p');
                p.className = 'popup-desc-text';
                applyInlineFormat(p, block);
                el.appendChild(p);
            }
        }
    }
}

function openTagPopup(tag) {
    if (!tag) return;

    tagsEl('tagPopupIcon').textContent = tag.icon || '📌';
    tagsEl('tagPopupLabel').textContent = tag.label || '(tanpa label)';
    renderTagPopupDesc(tagsEl('tagPopupDesc'), tag.description || '');

    // Section equipment & PI (pi-historian.js)
    if (typeof atlasInjectEquipmentSection === 'function') atlasInjectEquipmentSection(tag);
    if (typeof atlasInjectPiSection === 'function') atlasInjectPiSection(tag);

    const linkEl = tagsEl('tagPopupLink');
    const safeLink = atlasSafeUrl(tag.link);
    if (safeLink) {
        linkEl.href = safeLink;
        linkEl.classList.remove('hidden');
    } else {
        linkEl.classList.add('hidden');
    }

    window._atlasOpenTagKey = (tag.scene_id || '') + '::' + tag.id;
    tagsEl('tagPopup').classList.remove('hidden');
}

function hideTagPopup() {
    window._atlasOpenTagKey = null;
    const popup = tagsEl('tagPopup');
    if (popup) popup.classList.add('hidden');
}

// ==========================================
// DAFTAR TAG DI PANEL CONFIG
// ==========================================

function loadConfigTags(sceneId) {
    if (!sceneId) return;

    fetch(`${TAG_API}?scene_id=${encodeURIComponent(sceneId)}`)
        .then(response => response.json())
        .then(result => {
            // Abaikan respons usang (user sudah pindah scene di Config)
            if (String(sceneId) !== String(getConfigSceneId())) return;

            if (result.status === 'success') {
                currentSceneTags = result.data || [];
            } else {
                currentSceneTags = [];
                console.error('Gagal memuat tag:', result.message);
            }
            renderTagsList();
        })
        .catch(error => {
            console.error('Gagal memuat tag:', error);
        });
}

function renderTagsList() {
    const container = tagsEl('tagsContainer');
    if (!container) return;

    if (!currentSceneTags.length) {
        container.innerHTML = '<div class="no-links-text">Belum ada tag pada scene ini.</div>';
        return;
    }

    container.innerHTML = '';
    currentSceneTags.forEach(tag => {
        const row = document.createElement('div');
        row.className = 'nav-link-item';
        if (editingTagId && String(editingTagId) === String(tag.id)) row.classList.add('is-editing');

        const piChip = tag.pi_tag
            ? `<span class="tag-item-badge" title="${escapeHtml(tag.pi_tag)}">📊 PI</span>` : '';
        const equipChip = tag.equipment_id
            ? `<span class="tag-item-badge" title="${escapeHtml(tag.equipment_id)}">🔧 ${escapeHtml(tag.equipment_id)}</span>` : '';
        const pitchVal = parseFloat(tag.pitch) || 0;
        const yawVal = parseFloat(tag.yaw) || 0;

        row.innerHTML = `
            <div class="nav-link-main">
                <div class="nav-link-glyph">${escapeHtml(tag.icon || '📌')}</div>
                <div class="nav-link-text">
                    <div class="nav-link-title">${escapeHtml(tag.label || '(tanpa label)')} ${equipChip}${piChip}</div>
                    <div class="nav-link-meta">pitch ${pitchVal.toFixed(1)}°, yaw ${yawVal.toFixed(1)}°</div>
                </div>
            </div>
            <div class="nav-link-actions">
                <button type="button" class="btn-sm btnEditTag" data-id="${tag.id}" title="Edit">✏️</button>
                <button type="button" class="btn-sm btnDeleteTag" data-id="${tag.id}" title="Hapus">🗑️</button>
            </div>
        `;
        container.appendChild(row);
    });

    container.querySelectorAll('.btnEditTag').forEach(btn => {
        btn.addEventListener('click', () => {
            const tag = currentSceneTags.find(t => String(t.id) === btn.dataset.id);
            if (tag) openTagForm(tag);
        });
    });
    container.querySelectorAll('.btnDeleteTag').forEach(btn => {
        btn.addEventListener('click', () => deleteTag(btn.dataset.id));
    });
}

// Dipanggil scene-management.js saat scene dipilih di Config
function setupConfigTags(sceneId, sceneChanged) {
    const section = tagsEl('tagsConfigSection');
    if (!section) return;

    if (!sceneId) {
        section.classList.add('hidden');
        closeTagForm();
        const container = tagsEl('tagsContainer');
        if (container) container.innerHTML = '<div class="no-links-text">Simpan scene terlebih dahulu untuk menambahkan tag.</div>';
        return;
    }

    section.classList.remove('hidden');
    if (sceneChanged) closeTagForm();
    loadConfigTags(sceneId);
}

// Setelah tag scene berubah: segarkan daftar Config; viewer ikut hanya jika
// sedang menampilkan scene yang sama.
function refreshTags(sceneId) {
    if (!sceneId) return;
    if (typeof dmInvalidate === 'function') dmInvalidate('tag');
    loadConfigTags(sceneId);
    if (String(viewerSceneId) === String(sceneId)) {
        loadViewerTags(sceneId);
    }
}

// ==========================================
// FORM TAMBAH / EDIT TAG
// ==========================================

function populateTagIconOptions() {
    const select = tagsEl('tagIcon');
    if (!select || select.options.length) return;
    TAG_ICON_OPTIONS.forEach(ic => {
        const opt = document.createElement('option');
        opt.value = ic;
        opt.textContent = ic;
        select.appendChild(opt);
    });
}

function openTagForm(existingTag) {
    const formWrap = tagsEl('tagFormWrap');
    if (!formWrap) return;

    populateTagIconOptions();
    const configSceneId = getConfigSceneId();
    if (!configSceneId) {
        atlasToast.warning('Simpan scene ini terlebih dahulu sebelum menambahkan tag.');
        return;
    }

    if (existingTag) {
        editingTagId = existingTag.id;
        tagsEl('tagFormTitle').textContent = 'Edit Tag';
        tagsEl('tagIcon').value = existingTag.icon || '📌';
        tagsEl('tagLabelInput').value = existingTag.label || '';
        tagsEl('tagDescInput').value = existingTag.description || '';
        tagsEl('tagLinkInput').value = existingTag.link || '';
        tagsEl('tagPitchInput').value = existingTag.pitch ?? '';
        tagsEl('tagYawInput').value = existingTag.yaw ?? '';
        tagsEl('tagEquipId').value = existingTag.equipment_id || '';
        tagsEl('tagManufacturer').value = existingTag.manufacturer || '';
        tagsEl('tagModel').value = existingTag.model || '';
        tagsEl('tagSpec').value = existingTag.spec || '';
        tagsEl('tagLocation').value = existingTag.location || '';
        tagsEl('tagInstallDate').value = existingTag.install_date || '';
        tagsEl('tagDatasheetUrl').value = existingTag.datasheet_url || '';
        tagsEl('tagPiTag').value = existingTag.pi_tag || '';
        tagsEl('tagPiVarName').value = existingTag.pi_var_name || '';
        tagsEl('tagPiUnit').value = existingTag.pi_unit || '';
        tagsEl('tagPiStale').value = existingTag.pi_stale_minutes ?? '';
        // Snapshot SETELAH form terisi penuh; dibandingkan saat Save (atlasIsDirty).
        tagFormBaseline = atlasSnapshot(formWrap);
    } else {
        editingTagId = null;
        tagFormBaseline = null;
        tagsEl('tagFormTitle').textContent = 'Tambah Tag';
        tagsEl('tagIcon').value = '📌';
        ['tagLabelInput', 'tagDescInput', 'tagLinkInput', 'tagPitchInput', 'tagYawInput',
            'tagEquipId', 'tagManufacturer', 'tagModel', 'tagSpec', 'tagLocation',
            'tagInstallDate', 'tagDatasheetUrl', 'tagPiTag', 'tagPiVarName', 'tagPiUnit', 'tagPiStale']
            .forEach(id => { tagsEl(id).value = ''; });
    }

    formWrap.classList.remove('hidden');
    renderTagsList();
    if (typeof atlasUpdateTagFormPreview === 'function') atlasUpdateTagFormPreview();
    formWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    // Tag baru: langsung buka picker posisi (posisi wajib diisi)
    if (!existingTag) pickTagPosition();
}

function closeTagForm() {
    const formWrap = tagsEl('tagFormWrap');
    if (formWrap) formWrap.classList.add('hidden');

    const wasEditing = editingTagId !== null;
    editingTagId = null;
    tagFormBaseline = null;
    if (wasEditing) renderTagsList();
}

// Tentukan posisi tag lewat crosshair viewer pada scene yang sedang diedit
function pickTagPosition() {
    const scene = getEditedScene();
    if (!scene) {
        atlasToast.error('Data scene yang sedang diedit tidak ditemukan. Simpan atau pilih scene terlebih dahulu.');
        return;
    }

    let startPitch = scene.default_pitch;
    let startYaw = scene.default_yaw;
    const p = tagsEl('tagPitchInput')?.value;
    const y = tagsEl('tagYawInput')?.value;
    if (p !== '' && p !== undefined) startPitch = p;
    if (y !== '' && y !== undefined) startYaw = y;

    atlasConfigReturn.remember('tagFormWrap');
    startCustomPicker(
        scene, startYaw, startPitch,
        'Geser (drag) panorama hingga crosshair mengarah ke posisi tag, lalu Simpan.',
        (pitch, yaw) => {
            tagsEl('tagPitchInput').value = pitch.toFixed(2);
            tagsEl('tagYawInput').value = yaw.toFixed(2);
            const tabConfig = tagsEl('tabConfig');
            if (tabConfig) tabConfig.click();
        },
        () => {
            const tabConfig = tagsEl('tabConfig');
            if (tabConfig) tabConfig.click();
            // Form tetap terbuka; posisi boleh diatur nanti lewat tombol 🎯
        }
    );
}

async function saveTag() {
    const sceneId = getConfigSceneId();
    const label = tagsEl('tagLabelInput').value.trim();
    const pitch = tagsEl('tagPitchInput').value;
    const yaw = tagsEl('tagYawInput').value;

    if (!sceneId) {
        atlasToast.warning('Scene ini belum tersimpan.');
        return;
    }
    if (!label) {
        atlasToast.warning('Label tag wajib diisi.');
        return;
    }
    if (pitch === '' || yaw === '') {
        atlasToast.warning('Posisi tag belum ditentukan. Klik "🎯 Atur dari Viewer" lalu arahkan crosshair ke posisi tag.');
        return;
    }

    // Mode edit: tolak save tanpa perubahan (tanpa fetch). Mode tambah baru tidak kena guard ini.
    if (editingTagId && !atlasIsDirty(tagsEl('tagFormWrap'), tagFormBaseline)) {
        atlasToast.noChange();
        return;
    }

    const formData = new FormData();
    if (editingTagId) formData.append('tag_id', editingTagId);
    formData.append('scene_id', sceneId);
    formData.append('icon', tagsEl('tagIcon').value || '📌');
    formData.append('label', label);
    formData.append('description', tagsEl('tagDescInput').value.trim());
    formData.append('link', tagsEl('tagLinkInput').value.trim());
    formData.append('pitch', pitch);
    formData.append('yaw', yaw);
    formData.append('equipment_id', tagsEl('tagEquipId').value.trim());
    formData.append('manufacturer', tagsEl('tagManufacturer').value.trim());
    formData.append('model', tagsEl('tagModel').value.trim());
    formData.append('spec', tagsEl('tagSpec').value.trim());
    formData.append('location', tagsEl('tagLocation').value.trim());
    formData.append('install_date', tagsEl('tagInstallDate').value);
    formData.append('datasheet_url', tagsEl('tagDatasheetUrl').value.trim());
    formData.append('pi_tag', tagsEl('tagPiTag').value.trim());
    formData.append('pi_var_name', tagsEl('tagPiVarName').value.trim());
    formData.append('pi_unit', tagsEl('tagPiUnit').value.trim());
    formData.append('pi_stale_minutes', tagsEl('tagPiStale').value.trim());

    try {
        const response = await fetch(TAG_API, { method: 'POST', body: formData });
        const result = await response.json();
        atlasToast.respond(result, 'Gagal menyimpan tag.');

        if (result.status === 'success') {
            closeTagForm();
            refreshTags(sceneId);
        }
    } catch (error) {
        console.error('Gagal menyimpan tag:', error);
        atlasToast.connectionError('menyimpan tag');
    }
}

async function deleteTag(id) {
    if (!await atlasConfirm({ message: 'Hapus tag ini?' })) return;

    fetch(TAG_API, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'id=' + encodeURIComponent(id)
    })
        .then(response => response.json())
        .then(result => {
            atlasToast.respond(result, 'Gagal menghapus tag.');
            if (result.status === 'success') {
                if (String(editingTagId) === String(id)) closeTagForm();
                refreshTags(getConfigSceneId());
            }
        })
        .catch(error => {
            console.error('Gagal menghapus tag:', error);
            atlasToast.connectionError('menghapus tag');
        });
}

// ==========================================
// WIRING
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    populateTagIconOptions();

    const btnAddTag = tagsEl('btnAddConfigTag');
    if (btnAddTag) btnAddTag.addEventListener('click', () => openTagForm(null));

    const btnPickTag = tagsEl('btnPickTagPosition');
    if (btnPickTag) btnPickTag.addEventListener('click', (e) => {
        e.preventDefault();
        pickTagPosition();
    });

    const btnSaveTag = tagsEl('btnSaveTag');
    if (btnSaveTag) btnSaveTag.addEventListener('click', saveTag);

    const btnCancelTag = tagsEl('btnCancelTag');
    if (btnCancelTag) btnCancelTag.addEventListener('click', closeTagForm);

    // Popup close
    const btnPopupClose = tagsEl('tagPopupClose');
    if (btnPopupClose) btnPopupClose.addEventListener('click', hideTagPopup);

    const popup = tagsEl('tagPopup');
    if (popup) popup.addEventListener('click', (e) => {
        if (e.target === popup) hideTagPopup();
    });
});
