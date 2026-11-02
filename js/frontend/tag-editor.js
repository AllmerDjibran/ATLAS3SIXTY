// ==========================================
// TAG EDITOR (tabel massal semua tag + export CSV)
// Tab: Tag Editor. Dependensi: utils.js, nav-link-management.js
// (startCustomPicker/findSceneById), tag-management.js (refreshTags,
// loadViewerTags), pannellum-viewer.js (viewerSceneId).
// Backend: tagController.php (?all=1, action=bulk_update JSON, DELETE)
// ==========================================

let teTags = [];           // seluruh tag dari server (baris hasil JOIN scene)
let teDirty = {};          // { tagId: {field: value} } perubahan yang belum disimpan
let teSceneFilter = '';    // '' = semua scene
let teSearch = '';
let teLoaded = false;

const TE_TAG_COLS = [
    { key: 'scene',        label: 'Scene',        type: 'readonly', width: '120px' },
    { key: 'icon',         label: 'Icon',         type: 'select',   width: '70px'  },
    { key: 'label',        label: 'Label *',      type: 'text',     width: '150px' },
    { key: 'pitch',        label: 'Pitch °',      type: 'number',   width: '76px'  },
    { key: 'yaw',          label: 'Yaw °',        type: 'number',   width: '76px'  },
    { key: 'description',  label: 'Description',  type: 'textarea', width: '220px' },
    { key: 'equipment_id', label: 'Equip ID',     type: 'text',     width: '110px' },
    { key: 'manufacturer', label: 'Manufacturer', type: 'text',     width: '120px' },
    { key: 'model',        label: 'Model',        type: 'text',     width: '110px' },
    { key: 'spec',         label: 'Spec',         type: 'text',     width: '130px' },
    { key: 'location',     label: 'Location',     type: 'text',     width: '120px' },
    { key: 'pi_tag',       label: 'PI Tag Path',  type: 'text',     width: '170px' },
    { key: 'pi_var_name',  label: 'PI Variable',  type: 'text',     width: '130px' },
    { key: 'pi_unit',      label: 'PI Unit',      type: 'text',     width: '84px'  },
    { key: 'link',         label: 'Link URL',     type: 'text',     width: '150px' },
    { key: '_actions',     label: '',             type: 'actions',  width: '64px'  },
];

function teEl(id) { return document.getElementById(id); }

// ==========================================
// RENDER
// ==========================================

function renderTagEditor() {
    // Tab Tag Editor kini memakai Data Manager; markup tabel lama (teHead/teBody)
    // sudah tidak dirender. Tanpa guard ini, klik tab tetap memanggil
    // tagController.php?all=1 padahal tidak ada yang bisa ditampilkan.
    if (!teEl('teHead') || !teEl('teBody')) return;

    // Wiring toolbar hanya sekali
    if (!renderTagEditor._wired) {
        renderTagEditor._wired = true;
        teEl('teSceneFilter')?.addEventListener('change', (e) => {
            teSceneFilter = e.target.value;
            teRenderTable();
        });
        const si = teEl('teSearch');
        if (si) si.addEventListener('input', () => {
            teSearch = si.value.trim().toLowerCase();
            teEl('teSearchClear').classList.toggle('hidden', !si.value);
            teRenderTable();
        });
        teEl('teSearchClear')?.addEventListener('click', () => {
            si.value = ''; teSearch = '';
            teEl('teSearchClear').classList.add('hidden');
            teRenderTable();
        });
        teEl('teBtnSaveAll')?.addEventListener('click', teSaveAll);
        teEl('teBtnDiscardAll')?.addEventListener('click', () => {
            teDirty = {};
            teUpdateUnsavedBanner();
            teRenderTable();
        });
        teEl('teBtnExportCsv')?.addEventListener('click', teExportCsv);
    }

    loadAllTags();
}

function loadAllTags() {
    teLoaded = true;
    fetch(TAG_API + '?all=1')
        .then(r => r.json())
        .then(result => {
            if (result.status !== 'success') {
                console.error('Gagal memuat semua tag:', result.message);
                teTags = [];
            } else {
                teTags = result.data || [];
            }
            tePopulateSceneFilter();
            teRenderTable();
        })
        .catch(err => console.error('Gagal memuat semua tag:', err));
}

function tePopulateSceneFilter() {
    const sel = teEl('teSceneFilter');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = '<option value="">All Scenes</option>';
    const seen = {};
    teTags.forEach(t => {
        if (seen[t.scene_id]) return;
        seen[t.scene_id] = true;
        const opt = document.createElement('option');
        opt.value = t.scene_id;
        opt.textContent = t.scene_title || ('Scene #' + t.scene_id);
        sel.appendChild(opt);
    });
    if (prev) sel.value = prev;
}

function teMergedData(tag) {
    return Object.assign({}, tag, teDirty[tag.id] || {});
}

function teRenderTable() {
    const head = teEl('teHead');
    const body = teEl('teBody');
    const empty = teEl('teEmpty');
    if (!head || !body) return;

    head.innerHTML = '<tr>' + TE_TAG_COLS.map(c =>
        `<th style="min-width:${c.width};width:${c.width}">${c.label}</th>`).join('') + '</tr>';

    const rows = teTags.filter(tag => {
        if (teSceneFilter && String(tag.scene_id) !== String(teSceneFilter)) return false;
        if (!teSearch) return true;
        const d = teMergedData(tag);
        const hay = [d.label, d.description, d.equipment_id, d.pi_tag, tag.scene_title].join(' ').toLowerCase();
        return hay.includes(teSearch);
    });

    teEl('teRowCount').textContent = `${rows.length} tag`;
    body.innerHTML = '';

    if (!rows.length) {
        empty.classList.remove('hidden');
        return;
    }
    empty.classList.add('hidden');

    rows.forEach(tag => {
        const tr = document.createElement('tr');
        if (teDirty[tag.id]) tr.classList.add('te-row-dirty');
        const data = teMergedData(tag);

        TE_TAG_COLS.forEach(col => {
            const td = document.createElement('td');

            if (col.type === 'readonly') {
                td.className = 'te-cell-readonly';
                td.textContent = tag.scene_title || ('Scene #' + tag.scene_id);

            } else if (col.type === 'actions') {
                td.className = 'te-cell-actions';
                const btnPin = document.createElement('button');
                btnPin.type = 'button';
                btnPin.className = 'te-btn-pin';
                btnPin.title = 'Re-pin pada panorama';
                btnPin.textContent = '📍';
                btnPin.addEventListener('click', () => teRepinTag(tag));
                const btnDel = document.createElement('button');
                btnDel.type = 'button';
                btnDel.className = 'te-btn-del';
                btnDel.title = 'Hapus tag';
                btnDel.textContent = '🗑';
                btnDel.addEventListener('click', () => teDeleteTag(tag));
                td.append(btnPin, btnDel);

            } else if (col.type === 'select') {
                const sel = document.createElement('select');
                sel.className = 'te-input te-input-icon';
                TAG_ICON_OPTIONS.forEach(ic => {
                    const opt = document.createElement('option');
                    opt.value = ic;
                    opt.textContent = ic;
                    if (ic === data[col.key]) opt.selected = true;
                    sel.appendChild(opt);
                });
                sel.addEventListener('change', () => teStageEdit(tag, col.key, sel.value, tr));
                td.appendChild(sel);

            } else if (col.type === 'textarea') {
                const ta = document.createElement('textarea');
                ta.className = 'te-input te-input-textarea';
                ta.value = data[col.key] || '';
                ta.rows = 2;
                ta.addEventListener('input', () => teStageEdit(tag, col.key, ta.value, tr));
                td.appendChild(ta);

            } else if (col.type === 'number') {
                const inp = document.createElement('input');
                inp.type = 'number';
                inp.step = 'any';
                inp.className = 'te-input te-input-num';
                inp.value = data[col.key] ?? '';
                inp.addEventListener('input', () => teStageEdit(tag, col.key, inp.value, tr));
                td.appendChild(inp);

            } else {
                const inp = document.createElement('input');
                inp.type = 'text';
                inp.className = 'te-input';
                inp.value = data[col.key] || '';
                inp.addEventListener('input', () => teStageEdit(tag, col.key, inp.value, tr));
                td.appendChild(inp);
            }

            tr.appendChild(td);
        });

        body.appendChild(tr);
    });

    teUpdateUnsavedBanner();
}

function teStageEdit(tag, field, value, tr) {
    if (!teDirty[tag.id]) teDirty[tag.id] = {};
    teDirty[tag.id][field] = value;
    if (tr) tr.classList.add('te-row-dirty');
    teUpdateUnsavedBanner();
}

function teUpdateUnsavedBanner() {
    const banner = teEl('teUnsavedBanner');
    if (banner) banner.classList.toggle('hidden', !Object.keys(teDirty).length);
}

// ==========================================
// SAVE / DELETE / RE-PIN
// ==========================================

async function teSaveAll() {
    const updates = Object.entries(teDirty).map(([id, patch]) => ({ id: parseInt(id, 10), ...patch }));
    if (!updates.length) {
        atlasToast.noChange();
        return;
    }

    try {
        const response = await fetch(TAG_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ updates })
        });
        const result = await response.json();

        if (result.status !== 'success') {
            atlasToast.error(result.message || 'Gagal menyimpan.');
            return;
        }

        // Terapkan data terbaru dari server
        const fresh = result.data || [];
        fresh.forEach(row => {
            const idx = teTags.findIndex(t => String(t.id) === String(row.id));
            if (idx >= 0) teTags[idx] = row;
            // Scene yang tersentuh: segarkan daftar Config & hotspot viewer bila perlu
            if (typeof refreshTags === 'function' && String(row.scene_id) === String(getConfigSceneId())) {
                refreshTags(row.scene_id);
            }
        });

        teDirty = {};
        teRenderTable();
        atlasToast.success(result.message || 'Tag tersimpan.');
    } catch (err) {
        console.error('Gagal simpan massal tag:', err);
        atlasToast.connectionError('menyimpan tag');
    }
}

async function teDeleteTag(tag) {
    if (!await atlasConfirm({ message: 'Hapus tag "' + (tag.label || '') + '"?' })) return;

    fetch(TAG_API, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'id=' + encodeURIComponent(tag.id)
    })
        .then(r => r.json())
        .then(result => {
            atlasToast.respond(result, 'Gagal menghapus tag.');
            if (result.status === 'success') {
                teTags = teTags.filter(t => String(t.id) !== String(tag.id));
                delete teDirty[tag.id];
                teRenderTable();
                if (typeof refreshTags === 'function') refreshTags(tag.scene_id);
            }
        })
        .catch(() => atlasToast.connectionError('menghapus tag'));
}

// Re-pin: buka crosshair picker pada scene milik tag, hasil masuk ke dirty cells
async function teRepinTag(tag) {
    if (Object.keys(teDirty).length) {
        const lanjut = await atlasConfirm({
            message: 'Ada perubahan belum disimpan. Lanjut re-pin (perubahan tetap tersimpan di tabel)?',
            title: 'Konfirmasi',
            confirmText: 'Ya, lanjutkan',
            danger: false
        });
        if (!lanjut) return;
    }

    const scene = (typeof findSceneById === 'function') ? findSceneById(tag.scene_id) : null;
    if (!scene) {
        atlasToast.error('Data scene tag ini tidak ditemukan.');
        return;
    }

    startCustomPicker(
        scene,
        tag.yaw ?? scene.default_yaw,
        tag.pitch ?? scene.default_pitch,
        'Geser (drag) panorama hingga crosshair mengarah ke posisi tag, lalu Simpan.',
        (pitch, yaw) => {
            teStageEdit(tag, 'pitch', pitch.toFixed(2));
            teStageEdit(tag, 'yaw', yaw.toFixed(2));
            teRenderTable();
            const tabEditor = teEl('tabTagEditor');
            if (tabEditor) tabEditor.click();
        },
        () => {
            const tabEditor = teEl('tabTagEditor');
            if (tabEditor) tabEditor.click();
        }
    );
}

// ==========================================
// EXPORT CSV
// ==========================================

function teExportCsv() {
    const rows = [['Scene', 'ID', 'Icon', 'Label', 'Pitch', 'Yaw', 'Description',
        'EquipID', 'Manufacturer', 'Model', 'Spec', 'Location',
        'PITag', 'PIVar', 'PIUnit', 'LinkURL']];

    teTags.forEach(tag => {
        const d = teMergedData(tag);
        rows.push([
            d.scene_title || d.scene_id, d.id, d.icon || '',
            d.label || '', d.pitch ?? '', d.yaw ?? '',
            (d.description || '').replace(/\n/g, ' | '),
            d.equipment_id || '', d.manufacturer || '', d.model || '',
            d.spec || '', d.location || '',
            d.pi_tag || '', d.pi_var_name || '', d.pi_unit || '',
            d.link || ''
        ]);
    });

    const csv = rows.map(r =>
        r.map(v => `"${atlasCsvCell(v).replace(/"/g, '""')}"`).join(',')
    ).join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `atlas_tags_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

// ==========================================
// WIRING
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    const tab = teEl('tabTagEditor');
    if (!tab) return; // panel tidak dirender untuk role ini

    tab.addEventListener('click', renderTagEditor);
});
