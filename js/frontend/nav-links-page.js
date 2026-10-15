// ==========================================
// HALAMAN NAV LINKS (manajemen lintas scene, layout ala AssetVerse)
// Depends on: nav-link-management.js (findSceneById, symbolGlyph, startCustomPicker,
//             viewerSceneId, loadViewerHotspots), utils.js (escapeHtml)
// Backend: navLinkController.php (GET/POST/DELETE)
// ==========================================

let nlxLinks = [];       // nav link scene sumber yang sedang dipilih
let nlxSceneId = '';     // scene sumber terpilih di halaman ini
let nlxEditingId = null; // null = tambah baru, terisi = edit
let nlxBaseline = null;  // snapshot nilai form saat mode edit (aturan "tidak ada perubahan")

function nlxEl(id) { return document.getElementById(id); }

function nlxSourceList() {
    return (typeof allScenes !== 'undefined' && allScenes.length)
        ? allScenes
        : (typeof scenesData !== 'undefined' ? scenesData : []);
}

document.addEventListener('DOMContentLoaded', () => {
    const tab = nlxEl('tabNavLinks');
    if (!tab || !nlxEl('nlxSceneSelect')) return; // panel tidak dirender untuk role visitor

    tab.addEventListener('click', () => {
        nlxPopulateSceneSelect();
        const sel = nlxEl('nlxSceneSelect');
        if (!nlxSceneId && sel.value) nlxSceneId = sel.value;
        if (nlxSceneId) nlxLoad(nlxSceneId);
    });

    nlxEl('nlxSceneSelect').addEventListener('change', (e) => {
        nlxCloseForm();
        nlxSceneId = e.target.value;
        if (nlxSceneId) nlxLoad(nlxSceneId);
        else nlxRenderList();
    });

    nlxEl('nlxBtnAdd').addEventListener('click', nlxAdd);
    nlxEl('nlxBtnSave').addEventListener('click', nlxSave);
    nlxEl('nlxBtnCancel').addEventListener('click', nlxCloseForm);
    nlxEl('nlxBtnRepin').addEventListener('click', () => nlxPickArrowPosition());
    nlxEl('nlxBtnPinArrival').addEventListener('click', nlxPickArrivalView);
    nlxEl('nlxBtnResetArrival').addEventListener('click', () => {
        nlxEl('nlxTargetPitch').value = '';
        nlxEl('nlxTargetYaw').value = '';
    });
});

// ==========================================
// SCENE SUMBER & DAFTAR
// ==========================================

function nlxPopulateSceneSelect() {
    const sel = nlxEl('nlxSceneSelect');
    if (!sel) return;

    const previous = nlxSceneId || sel.value;
    sel.innerHTML = '<option value="">Pilih scene...</option>';
    nlxSourceList().forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = (s.scene_id || ('#' + s.id)) + (s.title ? ' — ' + s.title : '');
        sel.appendChild(opt);
    });
    if (previous) sel.value = previous;
}

function nlxLoad(sceneId) {
    fetch(`navLinkController.php?scene_id=${encodeURIComponent(sceneId)}`)
        .then(r => r.json())
        .then(result => {
            if (String(sceneId) !== String(nlxSceneId)) return; // respons usang
            nlxLinks = result.status === 'success' ? (result.data || []) : [];
            nlxRenderList();
        })
        .catch(err => console.error('Gagal memuat nav link:', err));
}

function nlxRenderList() {
    const list = nlxEl('nlxList');
    if (!list) return;

    const count = nlxEl('nlxRowCount');
    if (count) count.textContent = nlxLinks.length ? `${nlxLinks.length} link` : '';

    if (!nlxSceneId) {
        list.innerHTML = '<div class="no-links-text">Pilih scene sumber untuk melihat daftar nav link.</div>';
        return;
    }
    if (!nlxLinks.length) {
        list.innerHTML = '<div class="no-links-text">Belum ada nav link. Klik + Tambah Link untuk menempatkan panah.</div>';
        return;
    }

    list.innerHTML = '';
    nlxLinks.forEach(link => {
        const targetName = link.target_scene_title || link.target_scene_name || ('Scene #' + link.target_scene_id);
        const pitch = parseFloat(link.pitch) || 0;
        const yaw = parseFloat(link.yaw) || 0;
        const arrival = (link.target_pitch !== null && link.target_pitch !== undefined && link.target_pitch !== '')
            ? ` · kedatangan p:${parseFloat(link.target_pitch).toFixed(0)}° y:${parseFloat(link.target_yaw || 0).toFixed(0)}°`
            : '';

        const row = document.createElement('div');
        row.className = 'nav-link-item' + (String(nlxEditingId) === String(link.id) ? ' is-editing' : '');
        row.innerHTML = `
            <div class="nav-link-main">
                <div class="nav-link-glyph">${symbolGlyph(link.symbol)}</div>
                <div class="nav-link-text">
                    <div class="nav-link-title">${escapeHtml(link.label || '(Tanpa label)')}</div>
                    <div class="nav-link-meta">→ ${escapeHtml(targetName)} · p:${pitch.toFixed(1)}° y:${yaw.toFixed(1)}°${escapeHtml(arrival)}</div>
                </div>
            </div>
            <div class="nav-link-actions">
                <button type="button" class="btn-sm nlxEdit" data-id="${link.id}" title="Edit">✏️</button>
                <button type="button" class="btn-sm nlxDelete" data-id="${link.id}" title="Hapus">🗑️</button>
            </div>
        `;
        list.appendChild(row);
    });

    list.querySelectorAll('.nlxEdit').forEach(btn =>
        btn.addEventListener('click', () => {
            const link = nlxLinks.find(l => String(l.id) === btn.dataset.id);
            if (link) nlxOpenForm(link);
        }));
    list.querySelectorAll('.nlxDelete').forEach(btn =>
        btn.addEventListener('click', () => nlxDelete(btn.dataset.id)));
}

// ==========================================
// FORM TAMBAH / EDIT
// ==========================================

function nlxPopulateTargetSelect() {
    const sel = nlxEl('nlxTargetScene');
    if (!sel) return;
    const previous = sel.value;
    sel.innerHTML = '<option value="" disabled selected>Pilih scene tujuan...</option>';
    nlxSourceList()
        .filter(s => String(s.id) !== String(nlxSceneId))
        .forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.id;
            opt.textContent = (s.scene_id || ('#' + s.id)) + (s.title ? ' — ' + s.title : '');
            sel.appendChild(opt);
        });
    if (previous) sel.value = previous;
}

function nlxOpenForm(link) {
    const form = nlxEl('nlxForm');
    if (!form) return;

    nlxPopulateTargetSelect();
    form.classList.remove('hidden');

    if (link) {
        nlxEditingId = link.id;
        nlxEl('nlxFormTitle').textContent = 'Edit Nav Link';
        nlxEl('nlxTargetScene').value = link.target_scene_id;
        nlxEl('nlxLabel').value = link.label || '';
        nlxEl('nlxSymbol').value = link.symbol || 'up';
        nlxEl('nlxPitch').value = link.pitch ?? '';
        nlxEl('nlxYaw').value = link.yaw ?? '';
        nlxEl('nlxTargetPitch').value = link.target_pitch ?? '';
        nlxEl('nlxTargetYaw').value = link.target_yaw ?? '';
        // Snapshot SETELAH form terisi penuh; dibandingkan saat Save (atlasIsDirty).
        nlxBaseline = atlasSnapshot(form);
    } else {
        nlxEditingId = null;
        nlxEl('nlxFormTitle').textContent = 'Tambah Nav Link';
        nlxEl('nlxTargetScene').value = '';
        nlxEl('nlxLabel').value = '';
        nlxEl('nlxSymbol').value = 'up';
        nlxEl('nlxPitch').value = '';
        nlxEl('nlxYaw').value = '';
        nlxEl('nlxTargetPitch').value = '';
        nlxEl('nlxTargetYaw').value = '';
    }

    nlxRenderList();
    form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function nlxCloseForm() {
    const form = nlxEl('nlxForm');
    if (form) form.classList.add('hidden');
    nlxEditingId = null;
    nlxBaseline = null;
    nlxRenderList();
}

function nlxAdd() {
    if (!nlxSceneId) {
        atlasToast.warning('Pilih scene sumber terlebih dahulu.');
        return;
    }
    nlxOpenForm(null);
    // Alur AssetVerse: tambah link langsung disusul penempatan panah di panorama
    nlxPickArrowPosition();
}

// ==========================================
// PICKER POSISI PANAH & ARRIVAL VIEW
// ==========================================

function nlxBackToPage() {
    const tab = nlxEl('tabNavLinks');
    if (tab) tab.click();
    setTimeout(() => {
        const form = nlxEl('nlxForm');
        if (form && !form.classList.contains('hidden')) {
            form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, 50);
}

function nlxPickArrowPosition() {
    const scene = findSceneById(nlxSceneId);
    if (!scene) {
        atlasToast.error('Data scene sumber tidak ditemukan.');
        return;
    }

    const p = nlxEl('nlxPitch').value;
    const y = nlxEl('nlxYaw').value;
    const startPitch = p !== '' ? p : scene.default_pitch;
    const startYaw = y !== '' ? y : scene.default_yaw;

    startCustomPicker(
        scene, startYaw, startPitch,
        'Geser panorama hingga crosshair mengarah ke posisi panah, lalu Konfirmasi.',
        (pitch, yaw) => {
            nlxEl('nlxPitch').value = pitch.toFixed(2);
            nlxEl('nlxYaw').value = yaw.toFixed(2);
            nlxBackToPage();
        },
        () => nlxBackToPage()
    );
}

function nlxPickArrivalView() {
    const targetId = nlxEl('nlxTargetScene').value;
    if (!targetId) {
        atlasToast.warning('Pilih Scene Tujuan terlebih dahulu.');
        return;
    }
    const targetScene = findSceneById(targetId);
    if (!targetScene) {
        atlasToast.error('Data scene tujuan tidak ditemukan.');
        return;
    }

    const p = nlxEl('nlxTargetPitch').value;
    const y = nlxEl('nlxTargetYaw').value;
    const startPitch = p !== '' ? p : targetScene.default_pitch;
    const startYaw = y !== '' ? y : targetScene.default_yaw;

    startCustomPicker(
        targetScene, startYaw, startPitch,
        'Anda melihat scene TUJUAN. Arahkan crosshair ke arah pandang kedatangan, lalu Konfirmasi.',
        (pitch, yaw) => {
            nlxEl('nlxTargetPitch').value = pitch.toFixed(2);
            nlxEl('nlxTargetYaw').value = yaw.toFixed(2);
            nlxBackToPage();
        },
        () => nlxBackToPage()
    );
}

// ==========================================
// SIMPAN / HAPUS
// ==========================================

async function nlxSave() {
    const targetSceneId = nlxEl('nlxTargetScene').value;
    const pitch = nlxEl('nlxPitch').value;
    const yaw = nlxEl('nlxYaw').value;

    if (!nlxSceneId) { atlasToast.warning('Scene sumber belum dipilih.'); return; }
    if (!targetSceneId) { atlasToast.warning('Pilih scene tujuan terlebih dahulu.'); return; }
    if (pitch === '' || yaw === '') { atlasToast.warning('Posisi panah belum ditentukan — klik 📍 Pin Posisi di Panorama.'); return; }

    // Mode edit: tolak save tanpa perubahan (tanpa fetch). Mode tambah baru tidak kena guard ini.
    if (nlxEditingId && !atlasIsDirty(nlxEl('nlxForm'), nlxBaseline)) {
        atlasToast.noChange();
        return;
    }

    const formData = new FormData();
    if (nlxEditingId) formData.append('nav_link_id', nlxEditingId);
    formData.append('scene_id', nlxSceneId);
    formData.append('target_scene_id', targetSceneId);
    formData.append('label', nlxEl('nlxLabel').value.trim());
    formData.append('symbol', nlxEl('nlxSymbol').value);
    formData.append('pitch', pitch);
    formData.append('yaw', yaw);
    const tp = nlxEl('nlxTargetPitch').value;
    const ty = nlxEl('nlxTargetYaw').value;
    if (tp !== '') formData.append('target_pitch', tp);
    if (ty !== '') formData.append('target_yaw', ty);

    try {
        const response = await fetch('navLinkController.php', { method: 'POST', body: formData });
        const result = await response.json();

        atlasToast.respond(result, 'Gagal menyimpan nav link.');
        if (result.status === 'success') {
            nlxCloseForm();
            nlxLoad(nlxSceneId);
            if (String(viewerSceneId) === String(nlxSceneId)) {
                loadViewerHotspots(nlxSceneId);
            }
        }
    } catch (err) {
        console.error('Gagal menyimpan nav link:', err);
        atlasToast.connectionError('menyimpan nav link');
    }
}

async function nlxDelete(id) {
    const link = nlxLinks.find(l => String(l.id) === String(id));
    const label = (link && link.label) || '(Tanpa label)';
    if (!await atlasConfirm({ message: 'Hapus nav link "' + label + '"?' })) return;

    fetch('navLinkController.php', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'id=' + encodeURIComponent(id)
    })
        .then(r => r.json())
        .then(result => {
            atlasToast.respond(result, 'Gagal menghapus nav link.');
            if (result.status === 'success') {
                if (String(nlxEditingId) === String(id)) nlxCloseForm();
                nlxLoad(nlxSceneId);
                if (String(viewerSceneId) === String(nlxSceneId)) {
                    loadViewerHotspots(nlxSceneId);
                }
            }
        })
        .catch(err => {
            console.error('Gagal menghapus nav link:', err);
            atlasToast.connectionError('menghapus nav link');
        });
}
