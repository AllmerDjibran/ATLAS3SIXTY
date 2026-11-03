// ==========================================
// DATA MANAGER — gabungan Nav Links + Tag Editor + Observations (satu halaman, toggle mode)
// Tabel inline-edit dengan staging "dirty" + Save All / Discard / Download CSV ala AssetVerse.
// Aksi baris: 👁 Lihat (viewer), ✏️ Edit (modal + latar gelap), 📍 Pin posisi, 🗑 Buang.
// Depends on: utils.js (escapeHtml), nav-link-management.js (findSceneById, showSceneInViewer,
//             startCustomPicker, getConfigSceneId, refreshNavLinks, symbolGlyph, viewerSceneId),
//             tag-management.js (TAG_ICON_OPTIONS, refreshTags, openTagPopup),
//             observation-management.js (obsScenes, obsTypes, obsStatuses, viewObservationInViewer),
//             pi-historian.js (piMountSettingsPanels, atlasUpdateTagFormPreview, atlasRefreshSingleValue)
// Backend: navLinkController.php, tagController.php, observationController.php
// ==========================================

const DM_MODES = {
    nav: { label: 'Nav Links',    iconLabel: '🔗 Nav Links',    tabId: 'tabNavLinks',     items: [], dirty: {}, endpoint: 'navLinkController.php?all=1' },
    tag: { label: 'Tag Editor',   iconLabel: '📌 Tag Editor',   tabId: 'tabTagEditor',    items: [], dirty: {}, endpoint: TAG_API + '?all=1' },
    obs: { label: 'Observations', iconLabel: '👁️ Observations', tabId: 'tabObservations', items: [], dirty: {}, endpoint: OBS_API + '?compact=1' },
};

let dmMode = 'nav';
let dmCanEdit = false;
let dmIsAdmin = false;
let dmArea = '';       // filter area ('' = semua)
let dmScene = '';      // filter scene id
let dmStatus = '';
let dmType = '';
let dmSearch = '';
let dmLoaded = {};     // { mode: true }
let dmPendingObsEdit = null;
let dmOptsCache = {};   // cache array opsi <select> per jenis
let dmSearchTimer = null; // debounce input pencarian

function dmEl(id) { return document.getElementById(id); }

function dmCols(mode) { return mode === 'nav' ? DM_NAV_COLS : (mode === 'tag' ? DM_TAG_COLS : DM_OBS_COLS); }

const DM_NAV_COLS = [
    { key: 'scene',        label: 'Scene asal', type: 'scene' },
    { key: 'target_scene_id', label: 'Scene tujuan', type: 'select', opts: 'targetScenes' },
    { key: 'label',        label: 'Label',     type: 'text' },
    { key: 'symbol',       label: 'Simbol',    type: 'select', opts: 'symbols' },
    { key: 'pitch',        label: 'Pitch °',   type: 'number' },
    { key: 'yaw',          label: 'Yaw °',     type: 'number' },
    { key: 'target_pitch', label: 'Arr. Pitch', type: 'number' },
    { key: 'target_yaw',   label: 'Arr. Yaw',  type: 'number' },
    { key: '_actions',     label: 'Aksi',      type: 'actions' },
];

const DM_TAG_COLS = [
    { key: 'scene',        label: 'Scene',        type: 'scene' },
    { key: 'icon',         label: 'Icon',         type: 'select', opts: 'icons' },
    { key: 'label',        label: 'Label *',      type: 'text' },
    { key: 'pitch',        label: 'Pitch °',      type: 'number' },
    { key: 'yaw',          label: 'Yaw °',        type: 'number' },
    { key: 'description',  label: 'Description',  type: 'textarea' },
    { key: 'equipment_id', label: 'Equip ID',     type: 'text' },
    { key: 'manufacturer', label: 'Manufacturer', type: 'text' },
    { key: 'model',        label: 'Model',        type: 'text' },
    { key: 'spec',         label: 'Spec',         type: 'text' },
    { key: 'location',     label: 'Location',     type: 'text' },
    { key: 'pi_tag',       label: 'PI Tag Path',  type: 'text' },
    { key: 'pi_var_name',  label: 'PI Variable',  type: 'text' },
    { key: 'pi_unit',      label: 'PI Unit',      type: 'text' },
    { key: 'pi_stale_minutes', label: 'Stale (mnt)', type: 'number' },
    { key: 'link',         label: 'Link URL',     type: 'text' },
    { key: '_actions',     label: 'Aksi',         type: 'actions' },
];

const DM_OBS_COLS = [
    { key: 'scene',  label: 'Scene',     type: 'scene' },
    { key: 'status', label: 'Status',    type: 'select', opts: 'statuses' },
    { key: 'type',   label: 'Tipe',      type: 'select', opts: 'types' },
    { key: 'title',  label: 'Judul',     type: 'text' },
    { key: 'pic',    label: 'PIC',       type: 'text' },
    { key: 'due_date', label: 'Due',     type: 'text' },
    { key: 'photo',  label: 'Foto/Video', type: 'photo' },
    { key: 'pitch',  label: 'Pitch °',   type: 'number' },
    { key: 'yaw',    label: 'Yaw °',     type: 'number' },
    { key: '_actions', label: 'Aksi',    type: 'actions' },
];

const DM_NAV_SYMBOLS = [
    ['up', '⬆️ Atas'], ['up-right', '↗️ Atas Kanan'], ['right', '➡️ Kanan'], ['down-right', '↘️ Bawah Kanan'],
    ['down', '⬇️ Bawah'], ['down-left', '↙️ Bawah Kiri'], ['left', '⬅️ Kiri'], ['up-left', '↖️ Atas Kiri'],
];

// Daftar scene tempat item mode aktif berada (untuk dropdown filter area/scene)
function dmSceneList() {
    const seen = {};
    const list = [];
    DM_MODES[dmMode].items.forEach(t => {
        if (seen[t.scene_id]) return;
        seen[t.scene_id] = true;
        const src = dmFindScene(t.scene_id);
        list.push({
            id: t.scene_id,
            code: t.scene_code || t.scene_title || ('#' + t.scene_id),
            title: t.scene_title || (src ? src.title : ''),
            area: t.scene_area || (src && src.area ? src.area : ''),
        });
    });
    return list;
}

function dmDirty() { return DM_MODES[dmMode].dirty; }

function dmMerged(item) {
    return Object.assign({}, item, dmDirty()[item.id] || {});
}

function dmScenesSource() {
    return (typeof allScenes !== 'undefined' && allScenes.length)
        ? allScenes
        : (typeof scenesData !== 'undefined' ? scenesData : []);
}

let dmSceneLookupSource = null;
let dmSceneLookup = new Map();

function dmFindScene(id) {
    // Filter/pencarian memanggil ini untuk setiap baris; pencarian linear pada
    // ribuan scene membuat pencarian 100k baris sangat lambat. Map dibangun
    // ulang hanya saat array scene diganti (mis. setelah simpan/hapus scene).
    const src = dmScenesSource();
    if (dmSceneLookupSource !== src) {
        dmSceneLookupSource = src;
        dmSceneLookup = new Map(src.map(s => [String(s.id), s]));
    }
    return dmSceneLookup.get(String(id)) || null;
}

function dmSceneOptionLabel(s) {
    const code = s.scene_id || ('#' + s.id);
    return code + (s.title ? ' — ' + s.title : '') + (s.area ? ' (' + s.area + ')' : '');
}

// Isi <select> dari array, mempertahankan pilihan lama bila masih ada
function dmFillSelect(sel, firstHtml, items, valueFn, labelFn) {
    if (!sel) return;
    const current = sel.value;
    sel.innerHTML = firstHtml + items.map(it =>
        `<option value="${escapeHtml(String(valueFn(it)))}">${escapeHtml(labelFn(it))}</option>`).join('');
    if (current && Array.from(sel.options).some(o => o.value === current)) sel.value = current;
}

// ==========================================
// FILTER
// ==========================================

function dmPopulateFilters() {
    const scenes = dmSceneList();

    const areas = [];
    scenes.forEach(s => { if (s.area && !areas.includes(s.area)) areas.push(s.area); });
    areas.sort();
    dmFillSelect(dmEl('dmAreaFilter'), '<option value="">Semua area</option>', areas, a => a, a => a);

    const sceneOpts = dmArea ? scenes.filter(s => s.area === dmArea) : scenes;
    dmFillSelect(dmEl('dmSceneFilter'), '<option value="">Semua scene</option>', sceneOpts, s => s.id, s => s.code);

    dmFillSelect(dmEl('dmStatusFilter'), '<option value="">Semua status</option>',
        (typeof obsStatuses !== 'undefined' ? obsStatuses : ['Open', 'In Progress', 'Closed']), s => s, s => s);

    dmFillSelect(dmEl('dmTypeFilter'),
        '<option value="">Semua tipe</option><option value="__none">Tanpa tipe</option>',
        (typeof obsTypes !== 'undefined' ? obsTypes : []), t => t.name, t => t.name);
}

function dmFiltered() {
    return DM_MODES[dmMode].items.filter(item => {
        if (dmArea) {
            const sc = dmFindScene(item.scene_id);
            if ((sc && sc.area ? sc.area : '') !== dmArea) return false;
        }
        if (dmScene && String(item.scene_id) !== String(dmScene)) return false;
        if (dmMode === 'obs') {
            const d = dmMerged(item);
            if (dmStatus && (d.status || 'Open') !== dmStatus) return false;
            if (dmType === '__none' && d.type) return false;
            if (dmType && dmType !== '__none' && String(d.type || '') !== dmType) return false;
        }
        if (dmSearch) {
            const d = dmMerged(item);
            const sc = dmFindScene(item.scene_id);
            const hay = [
                d.label, d.title, d.description, d.detailed_description, d.equipment_id, d.pi_tag,
                d.pic, item.scene_title, item.scene_code, item.target_scene_title, item.target_scene_name,
                sc && sc.title,
            ].map(v => String(v || '').toLowerCase()).join(' ');
            if (!hay.includes(dmSearch)) return false;
        }
        return true;
    });
}

// ==========================================
// RENDER TABEL
// ==========================================

let dmRenderToken = 0;

// Windowing hanya untuk tabel besar di layar lebar. Di layout kartu (≤860px)
// seluruh baris dirender seperti sebelumnya karena halaman yang menggulir.
const DM_VIRTUAL_THRESHOLD = 150;
const DM_VIRTUAL_OVERSCAN = 8;
const DM_VIRTUAL_ROW_ESTIMATE = 52;
const dmVirtual = {
    active: false,
    rows: [],
    cols: [],
    heights: [],
    measured: Object.create(null),   // tinggi terukur per mode:id
    layout: null,                    // 'desktop' | 'compact' — cache tinggi tidak boleh tercampur
    viewport: 0,                     // tinggi wrap terakhir yang wajar (tbody kosong membuat wrap mengempis)
    prefix: [0],
    start: -1,
    end: -1,
    filterKey: null,
    token: 0,
    raf: 0,
    measureRaf: 0,
    wrap: null,
    ro: null,
};

function dmVirtualIsCompact() {
    return !!(window.matchMedia && window.matchMedia('(max-width: 860px)').matches);
}

function dmBuildRow(item, cols) {
    const tr = document.createElement('tr');
    tr.dataset.dmId = String(item.id);
    if (dmDirty()[item.id]) tr.classList.add('te-row-dirty');
    const data = dmMerged(item);
    cols.forEach(col => tr.appendChild(dmCell(col, item, data, tr)));
    return tr;
}

function dmCaptureCellFocus() {
    const ae = document.activeElement;
    const body = dmEl('dmBody');
    if (!body || !ae || !body.contains(ae) || !ae.dataset.dmId || !ae.dataset.dmField) return null;
    const focus = { id: ae.dataset.dmId, field: ae.dataset.dmField, start: null, end: null };
    try {
        if (typeof ae.selectionStart === 'number') {
            focus.start = ae.selectionStart;
            focus.end = ae.selectionEnd;
        }
    } catch (e) {
        // select/number tidak mendukung selectionStart
    }
    return focus;
}

function dmRestoreCellFocus(focus) {
    if (!focus) return;
    const body = dmEl('dmBody');
    if (!body) return;
    const el = body.querySelector(
        `[data-dm-id="${focus.id}"][data-dm-field="${focus.field}"]`);
    if (!el) return;
    try {
        el.focus({ preventScroll: true });
        if (focus.start !== null && typeof el.setSelectionRange === 'function') {
            el.setSelectionRange(focus.start, focus.end);
        }
    } catch (e) {
        // fokus hilang saat baris keluar dari window; tidak fatal
    }
}

// Simpan nilai sel yang sedang difokuskan sebelum barisnya di-unmount.
function dmFlushActiveCell() {
    const body = dmEl('dmBody');
    const ae = document.activeElement;
    if (!body || !ae || !body.contains(ae) || !ae.dataset.dmId || !ae.dataset.dmField) return;
    const item = DM_MODES[dmMode].items.find(x => String(x.id) === ae.dataset.dmId);
    if (!item) return;
    dmStage(item, ae.dataset.dmField, ae.value, ae.closest('tr'));
}

// Urutan yang sama dengan server: Open/In Progress dulu, due terdekat, lalu terbaru.
function dmSortObsItems(items) {
    items.sort((a, b) => {
        const ac = a.status === 'Closed' ? 1 : 0;
        const bc = b.status === 'Closed' ? 1 : 0;
        if (ac !== bc) return ac - bc;
        const an = a.due_date ? 0 : 1;
        const bn = b.due_date ? 0 : 1;
        if (an !== bn) return an - bn;
        const ad = a.due_date || '';
        const bd = b.due_date || '';
        if (ad !== bd) return ad < bd ? -1 : 1;
        return Number(b.id) - Number(a.id);
    });
}

function dmVirtualKey() {
    return [dmMode, dmArea, dmScene, dmStatus, dmType, dmSearch].join('\u0001');
}

function dmVirtualItemKey(item) {
    return dmMode + ':' + item.id;
}

function dmVirtualBuildPrefix() {
    const n = dmVirtual.rows.length;
    const prefix = new Array(n + 1);
    prefix[0] = 0;
    for (let i = 0; i < n; i++) {
        prefix[i + 1] = prefix[i] + (dmVirtual.heights[i] || DM_VIRTUAL_ROW_ESTIMATE);
    }
    dmVirtual.prefix = prefix;
}

function dmVirtualIndexAt(y) {
    const prefix = dmVirtual.prefix;
    const n = dmVirtual.rows.length;
    if (!n) return 0;
    let lo = 0, hi = n;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (prefix[mid] <= y) lo = mid + 1;
        else hi = mid;
    }
    return Math.min(n - 1, Math.max(0, lo - 1));
}

function dmVirtualSetup() {
    const body = dmEl('dmBody');
    const wrap = body?.closest('.te-table-wrap');
    if (!wrap || dmVirtual.wrap === wrap) return;
    dmVirtual.wrap = wrap;
    wrap.addEventListener('scroll', () => {
        if (!dmVirtual.active || dmVirtual.raf) return;
        dmVirtual.raf = requestAnimationFrame(() => {
            dmVirtual.raf = 0;
            dmVirtualRenderFrame(false);
        });
    }, { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
        dmVirtual.ro = new ResizeObserver(() => {
            if (dmVirtual.active && !dmVirtualIsCompact()) dmVirtualRenderFrame(true);
        });
        dmVirtual.ro.observe(wrap);
    }
}

function dmVirtualReset(rows, cols) {
    dmVirtual.rows = rows;
    dmVirtual.cols = cols;
    dmVirtual.heights = rows.map(item =>
        dmVirtual.measured[dmVirtualItemKey(item)] || DM_VIRTUAL_ROW_ESTIMATE);
    dmVirtualBuildPrefix();
    dmVirtual.start = -1;
    dmVirtual.end = -1;
}

function dmVirtualSpacer(height, colCount) {
    const tr = document.createElement('tr');
    tr.className = 'dm-spacer';
    const td = document.createElement('td');
    td.colSpan = Math.max(1, colCount);
    td.style.height = Math.max(0, height) + 'px';
    tr.appendChild(td);
    return tr;
}

function dmVirtualRenderFrame(force) {
    const body = dmEl('dmBody');
    const wrap = dmVirtual.wrap;
    if (!dmVirtual.active || !body || !wrap || dmVirtual.token !== dmRenderToken) return;
    if (dmVirtualIsCompact()) return;   // layout kartu memakai jalur render bertahap

    const rows = dmVirtual.rows;
    const cols = dmVirtual.cols;
    if (!rows.length) return;

    const wrapRect = wrap.getBoundingClientRect();
    const bodyTop = body.getBoundingClientRect().top - wrapRect.top + wrap.scrollTop;
    const y = Math.max(0, wrap.scrollTop - bodyTop);
    if (wrap.clientHeight > 80) dmVirtual.viewport = wrap.clientHeight;
    const viewport = dmVirtual.viewport || wrap.clientHeight || 600;

    let start = Math.max(0, dmVirtualIndexAt(y) - DM_VIRTUAL_OVERSCAN);
    let end = Math.min(rows.length, dmVirtualIndexAt(y + viewport) + 1 + DM_VIRTUAL_OVERSCAN);
    if (end <= start) end = Math.min(rows.length, start + 1);
    if (!force && start === dmVirtual.start && end === dmVirtual.end) return;

    const focus = dmCaptureCellFocus();
    dmFlushActiveCell();

    const frag = document.createDocumentFragment();
    frag.appendChild(dmVirtualSpacer(dmVirtual.prefix[start], cols.length));
    for (let i = start; i < end; i++) {
        const tr = dmBuildRow(rows[i], cols);
        tr.dataset.dmIndex = String(i);
        frag.appendChild(tr);
    }
    frag.appendChild(dmVirtualSpacer(dmVirtual.prefix[rows.length] - dmVirtual.prefix[end], cols.length));
    body.replaceChildren(frag);
    dmRestoreCellFocus(focus);

    dmVirtual.start = start;
    dmVirtual.end = end;
    if (dmVirtual.measureRaf) cancelAnimationFrame(dmVirtual.measureRaf);
    dmVirtual.measureRaf = requestAnimationFrame(() => {
        dmVirtual.measureRaf = 0;
        dmVirtualMeasure();
    });
}

function dmVirtualMeasure() {
    const body = dmEl('dmBody');
    if (!dmVirtual.active || dmVirtualIsCompact() || !body || dmVirtual.token !== dmRenderToken) return;

    let changed = false;
    body.querySelectorAll('tr[data-dm-index]').forEach(tr => {
        const index = Number(tr.dataset.dmIndex);
        const item = dmVirtual.rows[index];
        if (!item) return;
        const height = tr.getBoundingClientRect().height;
        if (height > 0 && Math.abs(height - dmVirtual.heights[index]) > 0.5) {
            dmVirtual.heights[index] = height;
            dmVirtual.measured[dmVirtualItemKey(item)] = height;
            changed = true;
        }
    });
    if (!changed) return;

    dmVirtualBuildPrefix();
    const spacers = body.querySelectorAll('tr.dm-spacer td');
    if (spacers.length === 2) {
        spacers[0].style.height = Math.max(0, dmVirtual.prefix[dmVirtual.start]) + 'px';
        spacers[1].style.height =
            Math.max(0, dmVirtual.prefix[dmVirtual.rows.length] - dmVirtual.prefix[dmVirtual.end]) + 'px';
    }
}

function dmRenderTable() {
    const head = dmEl('dmHead');
    const body = dmEl('dmBody');
    if (!head || !body) return;

    dmFlushActiveCell();

    const cols = dmCols(dmMode);
    head.innerHTML = '<tr>' + cols.map(c => `<th>${c.label}</th>`).join('') + '</tr>';

    const rows = dmFiltered();
    const countEl = dmEl('dmRowCount');
    if (countEl) countEl.textContent = `${rows.length} ${DM_MODES[dmMode].label.toLowerCase()}`;

    // Batalkan render sebelumnya yang belum selesai (mis. filter diketik cepat)
    const token = ++dmRenderToken;
    dmVirtual.token = token;
    dmVirtualSetup();

    const wrap = body.closest('.te-table-wrap');
    const filterKey = dmVirtualKey();
    if (dmVirtual.filterKey !== filterKey) {
        dmVirtual.filterKey = filterKey;
        if (wrap) wrap.scrollTop = 0;
    }

    dmEl('dmEmpty')?.classList.toggle('hidden', rows.length > 0);

    const compact = dmVirtualIsCompact();
    if (dmVirtual.layout !== compact) {
        // Tinggi baris layout kartu (mobile) tidak berlaku untuk tabel desktop.
        dmVirtual.layout = compact;
        dmVirtual.measured = Object.create(null);
    }
    const useVirtual = rows.length > DM_VIRTUAL_THRESHOLD && !compact;
    dmVirtual.active = useVirtual;

    if (!useVirtual) {
        if (dmVirtual.raf) {
            cancelAnimationFrame(dmVirtual.raf);
            dmVirtual.raf = 0;
        }
        body.innerHTML = '';

        // Render bertahap untuk tabel kecil: tetap responsif tanpa windowing.
        const CHUNK = 60;
        let index = 0;
        const appendChunk = () => {
            if (token !== dmRenderToken) return;
            const frag = document.createDocumentFragment();
            const end = Math.min(index + CHUNK, rows.length);
            for (; index < end; index++) frag.appendChild(dmBuildRow(rows[index], cols));
            body.appendChild(frag);
            if (index < rows.length) requestAnimationFrame(appendChunk);
        };
        appendChunk();
        dmUpdateBar();
        return;
    }

    // Jangan kosongkan tbody dulu: wrap bisa mengempis ke tinggi header dan
    // membuat perhitungan window hanya berisi satu baris. Baris lama diganti
    // sekaligus oleh dmVirtualRenderFrame.
    if (wrap && wrap.clientHeight > 80) dmVirtual.viewport = wrap.clientHeight;
    dmVirtualReset(rows, cols);
    dmVirtualRenderFrame(true);
    dmUpdateBar();
}

function dmClearOptionsCache() {
    dmOptsCache = {};
}

function dmCellOptions(kind) {
    if (dmOptsCache[kind]) return dmOptsCache[kind];

    let options = [];
    if (kind === 'targetScenes') {
        options = dmScenesSource().map(s => [String(s.id), dmSceneOptionLabel(s)]);
    } else if (kind === 'symbols') {
        options = DM_NAV_SYMBOLS;
    } else if (kind === 'icons') {
        options = (typeof TAG_ICON_OPTIONS !== 'undefined' ? TAG_ICON_OPTIONS : []).map(i => [i, i]);
    } else if (kind === 'statuses') {
        options = (typeof obsStatuses !== 'undefined' ? obsStatuses : ['Open', 'In Progress', 'Closed']).map(s => [s, s]);
    } else if (kind === 'types') {
        options = [['', '— Tanpa tipe —']].concat(
            (typeof obsTypes !== 'undefined' ? obsTypes : []).map(t => [t.name, t.name]));
    }

    dmOptsCache[kind] = options;
    return options;
}

// Tampilan sel untuk user yang boleh melihat tapi tidak boleh mengubah (visitor)
function dmReadonlyText(col, data) {
    const raw = data[col.key] ?? '';
    if (raw === '' || raw === null) return '—';
    if (col.type === 'select') {
        const hit = dmCellOptions(col.opts).find(([value]) => String(value) === String(raw));
        if (hit) return hit[1];
    }
    return String(raw);
}

function dmCell(col, item, data, tr) {
    const td = document.createElement('td');
    if (col.label) td.dataset.label = col.label;   // label kolom untuk tampilan kartu di layar sempit

    if (col.type === 'scene') {
        td.className = 'te-cell-readonly';
        td.textContent = item.scene_title || item.scene_code || ('Scene #' + item.scene_id);

    } else if (!dmCanEdit && col.type !== 'actions' && col.type !== 'photo') {
        td.className = 'te-cell-readonly';
        td.textContent = dmReadonlyText(col, data);

    } else if (col.type === 'actions') {
        td.className = 'te-cell-actions';
        const view = document.createElement('button');
        view.type = 'button'; view.className = 'te-btn-pin'; view.title = 'Lihat di viewer'; view.textContent = '👁';
        view.addEventListener('click', () => dmView(item));
        td.appendChild(view);

        if (dmCanEdit) {
            const edit = document.createElement('button');
            edit.type = 'button'; edit.className = 'te-btn-pin'; edit.title = 'Edit (form)'; edit.textContent = '✏️';
            edit.addEventListener('click', () => dmOpenEdit(item));
            td.appendChild(edit);

            if (dmMode !== 'nav') {
                const pin = document.createElement('button');
                pin.type = 'button'; pin.className = 'te-btn-pin'; pin.title = 'Pin posisi di panorama'; pin.textContent = '📍';
                pin.addEventListener('click', () => dmRowPin(item));
                td.appendChild(pin);
            }

            const del = document.createElement('button');
            del.type = 'button'; del.className = 'te-btn-del'; del.title = 'Hapus'; del.textContent = '🗑';
            del.addEventListener('click', () => dmDelete(item));
            td.appendChild(del);
        }

    } else if (col.type === 'photo') {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'te-btn-pin dm-media-btn';
        if (Number(item.media_count) > 0 || item.media) {
            btn.textContent = 'Media';
            btn.title = 'Lihat foto & video';
            btn.addEventListener('click', () => dmOpenMediaGallery(item));
        } else {
            btn.textContent = '-';
            btn.title = dmCanEdit ? 'Tidak ada media (atur lewat Edit)' : 'Tidak ada media';
            btn.disabled = true;
        }
        td.appendChild(btn);

    } else if (col.type === 'select') {
        const sel = document.createElement('select');
        sel.className = 'te-input';
        const currentValue = String(data[col.key] ?? '');
        const buildOption = (value, label) => {
            const opt = document.createElement('option');
            opt.value = value;
            opt.textContent = label;
            if (String(value) === currentValue) opt.selected = true;
            return opt;
        };

        if (col.opts === 'targetScenes') {
            // Daftar scene bisa berisi ratusan/ribuan opsi. Isi penuh hanya saat dropdown
            // benar-benar dibuka, agar tabel tidak membuat ribuan <option> per baris.
            const options = dmCellOptions('targetScenes');
            const hit = options.find(([value]) => String(value) === currentValue);
            sel.appendChild(buildOption(currentValue, hit ? hit[1] : currentValue));

            const fill = () => {
                if (sel.dataset.full === '1') return;
                sel.dataset.full = '1';
                const selected = sel.value;
                const options = dmCellOptions('targetScenes');
                const fragment = document.createDocumentFragment();
                let found = false;
                options.forEach(([value, label]) => {
                    if (String(value) === String(selected)) found = true;
                    fragment.appendChild(buildOption(value, label));
                });
                if (!found) fragment.prepend(buildOption(selected, selected));
                sel.replaceChildren(fragment);
                sel.value = selected;
            };
            sel.addEventListener('focus', fill);
            sel.addEventListener('pointerdown', fill);
            sel.addEventListener('mousedown', fill);
            sel.addEventListener('keydown', (e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') fill();
            });
        } else {
            dmCellOptions(col.opts).forEach(([value, label]) => sel.appendChild(buildOption(value, label)));
        }
        sel.dataset.dmId = String(item.id);
        sel.dataset.dmField = col.key;
        sel.addEventListener('change', () => dmStage(item, col.key, sel.value, tr));
        td.appendChild(sel);

    } else if (col.type === 'textarea') {
        const ta = document.createElement('textarea');
        ta.className = 'te-input te-input-textarea';
        ta.rows = 2;
        ta.value = data[col.key] || '';
        ta.dataset.dmId = String(item.id);
        ta.dataset.dmField = col.key;
        ta.addEventListener('input', () => dmStage(item, col.key, ta.value, tr));
        td.appendChild(ta);

    } else if (col.type === 'number') {
        const inp = document.createElement('input');
        inp.type = 'number'; inp.step = 'any';
        inp.className = 'te-input';
        inp.value = data[col.key] ?? '';
        inp.dataset.dmId = String(item.id);
        inp.dataset.dmField = col.key;
        inp.addEventListener('input', () => dmStage(item, col.key, inp.value, tr));
        td.appendChild(inp);

    } else {
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'te-input';
        inp.value = data[col.key] || '';
        inp.dataset.dmId = String(item.id);
        inp.dataset.dmField = col.key;
        inp.addEventListener('input', () => dmStage(item, col.key, inp.value, tr));
        td.appendChild(inp);
    }
    return td;
}

function dmStage(item, field, value, tr) {
    if (!dmCanEdit) return;
    const dirty = dmDirty();
    if (!dirty[item.id]) dirty[item.id] = {};
    dirty[item.id][field] = value;
    if (tr) tr.classList.add('te-row-dirty');
    dmUpdateBar();
}

function dmUpdateBar() {
    const banner = dmEl('dmUnsavedBanner');
    if (banner) banner.classList.toggle('hidden', !dmCanEdit || !Object.keys(dmDirty()).length);
    dmEl('dmBtnSaveAll')?.classList.toggle('hidden', !dmCanEdit);
    dmEl('dmBtnDiscard')?.classList.toggle('hidden', !dmCanEdit);
}

// ==========================================
// AKSI BARIS
// ==========================================

function dmSceneOf(item) {
    return dmFindScene(item.scene_id) || (typeof findSceneById === 'function' ? findSceneById(item.scene_id) : null);
}

function dmView(item) {
    // Observations: punya alur sendiri (hadapkan viewer ke marker + buka kartu detail)
    if (dmMode === 'obs' && typeof viewObservationInViewer === 'function') {
        viewObservationInViewer(item);
        return;
    }
    const scene = dmSceneOf(item);
    if (!scene || typeof showSceneInViewer !== 'function') {
        atlasToast.error('Scene item ini tidak ditemukan.');
        return;
    }
    dmEl('tabViewer')?.click();
    showSceneInViewer(scene, parseFloat(item.yaw) || 0, parseFloat(item.pitch) || 0);

    if (dmMode === 'tag') {
        setTimeout(() => {
            const tag = (typeof getAtlasTag === 'function') ? getAtlasTag(item.scene_id + '::' + item.id) : null;
            if (tag && typeof openTagPopup === 'function') openTagPopup(tag);
        }, 900);
    }
}

function dmOpenEdit(item) {
    if (dmMode === 'nav') dmOpenNavForm(item);
    else if (dmMode === 'tag') dmOpenTagForm(item);
    else dmOpenObsForm(item);
}

function dmRowPin(item) {
    const scene = dmSceneOf(item);
    if (!scene) { atlasToast.error('Data scene tidak ditemukan.'); return; }
    dmStartPick(
        scene,
        parseFloat(item.yaw) || scene.default_yaw,
        parseFloat(item.pitch) || scene.default_pitch,
        'Arahkan crosshair ke posisi item, lalu Konfirmasi.',
        (pitch, yaw) => {
            dmStage(item, 'pitch', pitch.toFixed(2));
            dmStage(item, 'yaw', yaw.toFixed(2));
            dmRenderTable();
        }
    );
}

// Pindah ke viewer + crosshair picker; kembali ke Data Manager setelah konfirmasi/batal
function dmStartPick(scene, startYaw, startPitch, instruction, onConfirm) {
    if (typeof startCustomPicker !== 'function') {
        atlasToast.warning('Modul viewer belum siap. Buka tab Viewer terlebih dahulu.');
        return;
    }
    const back = () => {
        dmEl(DM_MODES[dmMode].tabId)?.click();
        if (dmModal.form) dmShowModal(dmModal.form);
    };
    startCustomPicker(scene, startYaw, startPitch, instruction, (pitch, yaw) => {
        onConfirm(pitch, yaw);
        back();
    }, back);
}

async function dmDelete(item) {
    const name = item.label || item.title || '(tanpa nama)';
    const jenis = dmMode === 'nav' ? 'Nav link' : (dmMode === 'tag' ? 'Tag' : 'Observation');
    if (!await atlasConfirm({ title: 'Konfirmasi hapus', message: jenis + ' "' + name + '" akan dihapus permanen.' })) return;

    let req;
    if (dmMode === 'obs') {
        const fd = new FormData();
        fd.set('action', 'delete');
        fd.set('id', item.id);
        req = fetch(OBS_API, { method: 'POST', body: fd });
    } else {
        const url = dmMode === 'nav' ? 'navLinkController.php' : TAG_API;
        req = fetch(url, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: 'id=' + encodeURIComponent(item.id)
        });
    }

    req.then(r => r.json())
        .then(result => {
            if (result.status === 'success') {
                DM_MODES[dmMode].items = DM_MODES[dmMode].items.filter(x => String(x.id) !== String(item.id));
                delete dmDirty()[item.id];
                dmRenderTable();
                dmAfterMutation(item);
            }
            atlasToast.respond(result, 'Gagal menghapus.');
        })
        .catch(() => atlasToast.connectionError('menghapus data'));
}

// Segarkan viewer / daftar Config bila scene terdampak sedang tampil
function dmAfterMutation(item) {
    if (typeof vtsInvalidateCache === 'function') vtsInvalidateCache();
    const sid = item && item.scene_id;
    if (!sid) return;
    if (dmMode === 'nav' && typeof refreshNavLinks === 'function') refreshNavLinks(sid);
    if (dmMode === 'tag' && typeof refreshTags === 'function') refreshTags(sid);
    if (dmMode === 'obs') {
        if (typeof refreshViewerObservations === 'function') refreshViewerObservations();
        if (typeof loadConfigObservations === 'function' && String(sid) === String(getConfigSceneId())) {
            loadConfigObservations(sid);
        }
    }
}

// ==========================================
// SAVE ALL / DISCARD / CSV
// ==========================================

async function dmSaveAll() {
    const dirty = dmDirty();
    const updates = Object.entries(dirty).map(([id, patch]) => Object.assign({ id: parseInt(id, 10) }, patch));
    if (!updates.length) {
        atlasToast.noChange();
        return;
    }

    const payload = dmMode === 'obs' ? { action: 'bulk_update', updates } : { updates };
    const endpoint = dmMode === 'nav' ? 'navLinkController.php'
        : (dmMode === 'tag' ? TAG_API : OBS_API);

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (result.status !== 'success') {
            atlasToast.error(result.message || 'Gagal menyimpan.');
            return;
        }

        const items = DM_MODES[dmMode].items;
        (result.data || []).forEach(row => {
            const idx = items.findIndex(x => String(x.id) === String(row.id));
            if (idx >= 0) items[idx] = row;
        });

        const touched = [...new Set(updates.map(u => {
            const it = items.find(x => String(x.id) === String(u.id));
            return it ? it.scene_id : null;
        }).filter(Boolean))];
        touched.forEach(sid => dmAfterMutation({ scene_id: sid }));

        DM_MODES[dmMode].dirty = {};
        dmRenderTable();
        atlasToast.success(result.message || 'Perubahan tersimpan.');
    } catch (err) {
        console.error('Gagal simpan massal:', err);
        atlasToast.connectionError('menyimpan perubahan');
    }
}

async function dmDiscard() {
    if (!Object.keys(dmDirty()).length) { atlasToast.noChange(); return; }
    if (!await atlasConfirm({
        title: 'Buang perubahan',
        message: 'Buang semua perubahan yang belum disimpan?',
        confirmText: 'Buang perubahan',
        danger: false
    })) return;
    DM_MODES[dmMode].dirty = {};
    dmRenderTable();
    atlasToast.info('Perubahan yang belum disimpan dibuang.');
}

function dmExportCsv() {
    const specs = {
        nav: {
            head: ['Scene', 'Area', 'Target', 'Label', 'Symbol', 'Pitch', 'Yaw', 'ArrPitch', 'ArrYaw'],
            row: d => [d.scene_code || d.scene_id, d.scene_area || '',
                d.target_scene_title || d.target_scene_name || d.target_scene_id,
                d.label || '', d.symbol || '', d.pitch ?? '', d.yaw ?? '',
                d.target_pitch ?? '', d.target_yaw ?? ''],
            file: 'atlas_navlinks',
        },
        tag: {
            head: ['Scene', 'ID', 'Icon', 'Label', 'Pitch', 'Yaw', 'Description', 'EquipID',
                'Manufacturer', 'Model', 'Spec', 'Location', 'PITag', 'PIVar', 'PIUnit', 'StaleMin', 'LinkURL'],
            row: d => [d.scene_title || d.scene_id, d.id, d.icon || '', d.label || '',
                d.pitch ?? '', d.yaw ?? '', (d.description || '').replace(/\n/g, ' | '),
                d.equipment_id || '', d.manufacturer || '', d.model || '', d.spec || '',
                d.location || '', d.pi_tag || '', d.pi_var_name || '', d.pi_unit || '',
                d.pi_stale_minutes ?? '', d.link || ''],
            file: 'atlas_tags',
        },
        obs: {
            head: ['Public ID', 'Scene', 'Area', 'Status', 'Type', 'Title', 'PIC', 'Due',
                'Description', 'Photo', 'Pitch', 'Yaw'],
            row: d => [d.observation_id || '', d.scene_code || d.scene_id, d.scene_area || '',
                d.status || '', d.type || '', d.title || '', d.pic || '', d.due_date || '',
                (d.description || '').replace(/\n/g, ' | '), d.photo || '',
                d.pitch ?? '', d.yaw ?? ''],
            file: 'atlas_observations',
        },
    }[dmMode];

    const rows = [specs.head];
    dmFiltered().forEach(item => rows.push(specs.row(dmMerged(item))));

    const csv = rows.map(r => r.map(v => `"${atlasCsvCell(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${specs.file}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

// ==========================================
// MODAL
// ==========================================

const dmModal = { form: null, key: null, baseline: null, mediaSignature: '' };   // key = id item yang diedit (null = tambah baru)

function dmShowModal(formEl) {
    document.querySelectorAll('.dm-modal').forEach(m => m.classList.add('hidden'));
    dmEl('dmModalBackdrop')?.classList.remove('hidden');
    formEl.classList.remove('hidden');
    dmModal.form = formEl;
}

// Daftar id field yang benar-benar dibaca tiap modal Save. Snapshot diambil
// lewat dmEl() — bukan lewat subtree modal — supaya pembanding "ada perubahan"
// memakai elemen yang sama.
const DM_FORM_FIELDS = {
    nav: ['dmNavScene', 'dmNavTarget', 'dmNavLabel', 'dmNavSymbol', 'dmNavPitch', 'dmNavYaw', 'dmNavArrPitch', 'dmNavArrYaw'],
    tag: ['dmTagScene', 'dmTagIcon', 'dmTagLabel', 'dmTagDesc', 'dmTagLink', 'dmTagPitch', 'dmTagYaw',
        'dmTagEquipId', 'dmTagManufacturer', 'dmTagModel', 'dmTagSpec', 'dmTagLocation', 'dmTagDatasheetUrl',
        'dmTagPiTag', 'dmTagPiVarName', 'dmTagPiUnit', 'dmTagPiStale'],
    obs: ['dmObsScene', 'dmObsType', 'dmObsStatus', 'dmObsTitle', 'dmObsDesc', 'dmObsPic', 'dmObsDue', 'dmObsPitch', 'dmObsYaw']
};

function dmFieldSnapshot() {
    const state = {};
    (DM_FORM_FIELDS[dmMode] || []).forEach(id => {
        const el = dmEl(id);
        if (el) state[id] = el.value;
    });
    return state;
}

// Ambil snapshot nilai form SETELAH form terisi penuh. Dipakai aturan
// "Tidak ada perubahan untuk disimpan" saat tombol Save ditekan.
function dmCaptureBaseline() {
    dmModal.baseline = dmFieldSnapshot();
    dmModal.mediaSignature = dmMode === 'obs' ? dmObsMedia().signature() : '';
}

function dmNothingChanged() {
    if (!dmModal.key) return false;
    const base = dmModal.baseline || {};
    const now = dmFieldSnapshot();
    if (Object.keys(now).some(key => now[key] !== base[key])) return false;
    if (dmMode === 'obs' && dmObsMedia().signature() !== dmModal.mediaSignature) return false;
    return true;
}

function dmCloseModal() {
    dmEl('dmModalBackdrop')?.classList.add('hidden');
    document.querySelectorAll('.dm-modal').forEach(m => m.classList.add('hidden'));
    dmModal.form = null;
    dmModal.key = null;
}

// ==========================================
// MODAL NAV LINK
// ==========================================

function dmOpenNavForm(link) {
    if (!dmCanEdit) return;
    dmModal.key = link ? link.id : null;
    dmShowModal(dmEl('dmNavForm'));
    
    dmEl('dmNavSymbol').innerHTML = DM_NAV_SYMBOLS.map(([v, l]) =>
        `<option value="${v}">${l}</option>`).join('');

    const scenes = dmScenesSource();
    dmFillSelect(dmEl('dmNavScene'), '<option value="">Pilih scene...</option>', scenes, s => s.id, dmSceneOptionLabel);
    dmEl('dmNavScene').value = link ? link.scene_id : (dmScene || scenes[0]?.id || '');

    dmPopulateNavTargets();

    const cur = dmEl('dmNavScene').value;
    dmEl('dmNavTarget').value = link && String(link.target_scene_id) !== String(cur) ? link.target_scene_id : '';

    dmEl('dmNavLabel').value = link ? (link.label || '') : '';
    dmEl('dmNavSymbol').value = link ? (link.symbol || 'up') : 'up';
    dmEl('dmNavPitch').value = link ? (link.pitch ?? '') : '';
    dmEl('dmNavYaw').value = link ? (link.yaw ?? '') : '';
    dmEl('dmNavArrPitch').value = link ? (link.target_pitch ?? '') : '';
    dmEl('dmNavArrYaw').value = link ? (link.target_yaw ?? '') : '';
    dmEl('dmNavFormTitle').textContent = link ? 'Edit Nav Link' : 'Tambah Nav Link';
    dmCaptureBaseline();

    if (!link && cur) {
        // Alur AssetVerse: langsung buka penempatan panah untuk link baru
        dmNavPin();
    }
}

function dmPopulateNavTargets() {
    const cur = dmEl('dmNavScene').value;
    dmFillSelect(dmEl('dmNavTarget'), '<option value="">Pilih scene tujuan...</option>',
        dmScenesSource().filter(s => String(s.id) !== String(cur)), s => s.id, dmSceneOptionLabel);
}

function dmNavPin() {
    const scene = dmFindScene(dmEl('dmNavScene').value);
    if (!scene) { atlasToast.error('Scene sumber tidak ditemukan.'); return; }
    const p = dmEl('dmNavPitch').value, y = dmEl('dmNavYaw').value;
    dmStartPick(scene,
        y !== '' ? y : scene.default_yaw,
        p !== '' ? p : scene.default_pitch,
        'Geser panorama hingga crosshair mengarah ke posisi panah, lalu Konfirmasi.',
        (pitch, yaw) => {
            dmEl('dmNavPitch').value = pitch.toFixed(2);
            dmEl('dmNavYaw').value = yaw.toFixed(2);
        });
}

function dmNavPinArrival() {
    const targetId = dmEl('dmNavTarget').value;
    if (!targetId) { atlasToast.warning('Pilih Scene Tujuan terlebih dahulu.'); return; }
    const scene = dmFindScene(targetId);
    if (!scene) { atlasToast.error('Data scene tujuan tidak ditemukan.'); return; }
    const p = dmEl('dmNavArrPitch').value, y = dmEl('dmNavArrYaw').value;
    dmStartPick(scene,
        y !== '' ? y : scene.default_yaw,
        p !== '' ? p : scene.default_pitch,
        'Anda melihat scene TUJUAN. Arahkan crosshair ke arah pandang kedatangan, lalu Konfirmasi.',
        (pitch, yaw) => {
            dmEl('dmNavArrPitch').value = pitch.toFixed(2);
            dmEl('dmNavArrYaw').value = yaw.toFixed(2);
        });
}

async function dmSaveNav() {
    const sceneId = dmEl('dmNavScene').value;
    const targetId = dmEl('dmNavTarget').value;
    const pitch = dmEl('dmNavPitch').value;
    const yaw = dmEl('dmNavYaw').value;

    if (!sceneId) { atlasToast.warning('Scene sumber belum dipilih.'); return; }
    if (!targetId) { atlasToast.warning('Pilih scene tujuan terlebih dahulu.'); return; }
    if (pitch === '' || yaw === '') { atlasToast.warning('Posisi panah belum ditentukan — klik 📍 Pin Posisi di Panorama.'); return; }

    if (dmNothingChanged()) { atlasToast.noChange(); return; }

    const fd = new FormData();
    if (dmModal.key) fd.append('nav_link_id', dmModal.key);
    fd.append('scene_id', sceneId);
    fd.append('target_scene_id', targetId);
    fd.append('label', dmEl('dmNavLabel').value.trim());
    fd.append('symbol', dmEl('dmNavSymbol').value);
    fd.append('pitch', pitch);
    fd.append('yaw', yaw);
    const ap = dmEl('dmNavArrPitch').value, ay = dmEl('dmNavArrYaw').value;
    if (ap !== '') fd.append('target_pitch', ap);
    if (ay !== '') fd.append('target_yaw', ay);

    try {
        const result = await (await fetch('navLinkController.php', { method: 'POST', body: fd })).json();
        if (result.status !== 'success') { atlasToast.error(result.message || 'Gagal menyimpan.'); return; }
        dmCloseModal();
        await dmLoad('nav');
        dmAfterMutation({ scene_id: sceneId });
        atlasToast.success(result.message);
    } catch (err) {
        console.error('Gagal menyimpan nav link:', err);
        atlasToast.connectionError('menyimpan nav link');
    }
}

// ==========================================
// MODAL TAG (id field khusus dmTag* agar tidak bertabrakan dengan form tag Config)
// ==========================================

function dmOpenTagForm(tag) {
    if (!dmCanEdit) return;
    dmModal.key = tag ? tag.id : null;
    dmShowModal(dmEl('dmTagForm'));
    
    const scenes = dmScenesSource();
    dmFillSelect(dmEl('dmTagScene'), '<option value="">Pilih scene...</option>', scenes, s => s.id, dmSceneOptionLabel);
    dmEl('dmTagScene').value = tag ? tag.scene_id : (dmScene || scenes[0]?.id || '');

    const iconSel = dmEl('dmTagIcon');
    if (iconSel && !iconSel.options.length) {
        iconSel.innerHTML = (typeof TAG_ICON_OPTIONS !== 'undefined' ? TAG_ICON_OPTIONS : ['📌'])
            .map(i => `<option value="${i}">${i}</option>`).join('');
    }
    dmEl('dmTagIcon').value = tag ? (tag.icon || '📌') : '📌';
    dmEl('dmTagLabel').value = tag ? (tag.label || '') : '';
    dmEl('dmTagDesc').value = tag ? (tag.description || '') : '';
    dmEl('dmTagLink').value = tag ? (tag.link || '') : '';
    dmEl('dmTagPitch').value = tag ? (tag.pitch ?? '') : '';
    dmEl('dmTagYaw').value = tag ? (tag.yaw ?? '') : '';
    dmEl('dmTagEquipId').value = tag ? (tag.equipment_id || '') : '';
    dmEl('dmTagManufacturer').value = tag ? (tag.manufacturer || '') : '';
    dmEl('dmTagModel').value = tag ? (tag.model || '') : '';
    dmEl('dmTagSpec').value = tag ? (tag.spec || '') : '';
    dmEl('dmTagLocation').value = tag ? (tag.location || '') : '';
    dmEl('dmTagDatasheetUrl').value = tag ? (tag.datasheet_url || '') : '';
    dmEl('dmTagPiTag').value = tag ? (tag.pi_tag || '') : '';
    dmEl('dmTagPiVarName').value = tag ? (tag.pi_var_name || '') : '';
    dmEl('dmTagPiUnit').value = tag ? (tag.pi_unit || '') : '';
    dmEl('dmTagPiStale').value = tag ? (tag.pi_stale_minutes ?? '') : '';
    dmEl('dmTagFormTitle').textContent = tag ? 'Edit Tag' : 'Tambah Tag';

    if (typeof atlasUpdateTagFormPreview === 'function') atlasUpdateTagFormPreview();
    dmCaptureBaseline();

    if (!tag) dmTagPin();
}

function dmTagPin() {
    const scene = dmFindScene(dmEl('dmTagScene').value);
    if (!scene) { atlasToast.error('Scene tidak ditemukan.'); return; }
    const p = dmEl('dmTagPitch').value, y = dmEl('dmTagYaw').value;
    dmStartPick(scene,
        y !== '' ? y : scene.default_yaw,
        p !== '' ? p : scene.default_pitch,
        'Geser (drag) panorama hingga crosshair mengarah ke posisi tag, lalu Simpan.',
        (pitch, yaw) => {
            dmEl('dmTagPitch').value = pitch.toFixed(2);
            dmEl('dmTagYaw').value = yaw.toFixed(2);
        });
}

async function dmSaveTag() {
    const sceneId = dmEl('dmTagScene').value;
    const label = dmEl('dmTagLabel').value.trim();
    const pitch = dmEl('dmTagPitch').value;
    const yaw = dmEl('dmTagYaw').value;

    if (!sceneId) { atlasToast.warning('Pilih scene terlebih dahulu.'); return; }
    if (!label) { atlasToast.warning('Label tag wajib diisi.'); return; }
    if (pitch === '' || yaw === '') { atlasToast.warning('Posisi tag belum ditentukan — klik 🎯 Atur dari Viewer.'); return; }

    if (dmNothingChanged()) { atlasToast.noChange(); return; }

    const fd = new FormData();
    if (dmModal.key) fd.append('tag_id', dmModal.key);
    fd.append('scene_id', sceneId);
    fd.append('icon', dmEl('dmTagIcon').value || '📌');
    fd.append('label', label);
    fd.append('description', dmEl('dmTagDesc').value.trim());
    fd.append('link', dmEl('dmTagLink').value.trim());
    fd.append('pitch', pitch);
    fd.append('yaw', yaw);
    fd.append('equipment_id', dmEl('dmTagEquipId').value.trim());
    fd.append('manufacturer', dmEl('dmTagManufacturer').value.trim());
    fd.append('model', dmEl('dmTagModel').value.trim());
    fd.append('spec', dmEl('dmTagSpec').value.trim());
    fd.append('location', dmEl('dmTagLocation').value.trim());
    fd.append('datasheet_url', dmEl('dmTagDatasheetUrl').value.trim());
    fd.append('pi_tag', dmEl('dmTagPiTag').value.trim());
    fd.append('pi_var_name', dmEl('dmTagPiVarName').value.trim());
    fd.append('pi_unit', dmEl('dmTagPiUnit').value.trim());
    fd.append('pi_stale_minutes', dmEl('dmTagPiStale').value.trim());

    try {
        const result = await (await fetch(TAG_API, { method: 'POST', body: fd })).json();
        if (result.status !== 'success') { atlasToast.error(result.message || 'Gagal menyimpan.'); return; }
        dmCloseModal();
        await dmLoad('tag');
        dmAfterMutation({ scene_id: sceneId });
        atlasToast.success(result.message);
    } catch (err) {
        console.error('Gagal menyimpan tag:', err);
        atlasToast.connectionError('menyimpan tag');
    }
}

// ==========================================
// MODAL OBSERVATION
// ==========================================

let dmObsMediaWidget = null;
function dmObsMedia() {
    if (!dmObsMediaWidget) dmObsMediaWidget = obsCreateMediaWidget('dmObs');
    return dmObsMediaWidget;
}

async function dmOpenObsForm(o) {
    if (!dmCanEdit) return;
    dmModal.key = o ? o.id : null;
    dmShowModal(dmEl('dmObsForm'));
    
    dmFillSelect(dmEl('dmObsScene'), '<option value="">Pilih scene...</option>',
        dmScenesSource(), s => s.id, dmSceneOptionLabel);
    dmEl('dmObsScene').value = o ? o.scene_id : (dmScene || dmScenesSource()[0]?.id || '');

    dmFillSelect(dmEl('dmObsType'), '<option value="">— Tanpa tipe —</option>',
        (typeof obsTypes !== 'undefined' ? obsTypes : []), t => t.name, t => t.name);
    dmEl('dmObsType').value = o ? (o.type || '') : '';

    dmEl('dmObsStatus').innerHTML = (typeof obsStatuses !== 'undefined' ? obsStatuses : ['Open', 'In Progress', 'Closed'])
        .map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
    dmEl('dmObsStatus').value = o ? (o.status || 'Open') : 'Open';

    dmEl('dmObsTitle').value = o ? (o.title || '') : '';
    dmEl('dmObsDesc').value = o ? (o.description || '') : '';
    dmEl('dmObsPic').value = o ? (o.pic || '') : '';
    dmEl('dmObsDue').value = o ? (o.due_date || '') : '';
    dmEl('dmObsPitch').value = o ? Number(o.pitch).toFixed(2) : '';
    dmEl('dmObsYaw').value = o ? Number(o.yaw).toFixed(2) : '';
    dmEl('dmObsStatusInfo').textContent = o && o.status_changed_at
        ? 'Status terakhir diubah: ' + (typeof obsFormatDateTime === 'function' ? obsFormatDateTime(o.status_changed_at) : o.status_changed_at)
        : '';
    dmEl('dmObsFormTitle').textContent = o ? 'Edit Observation' : 'Observation Baru';

    dmObsMedia().reset([]);
    if (o) {
        o.media = await dmFetchObsMedia(o);
        if (dmModal.key !== o.id) return; // modal sudah berubah
        dmObsMedia().reset(o.media);
    }
    dmCaptureBaseline();

    if (!o) dmObsPin();
}

function dmObsPin() {
    const scene = dmFindScene(dmEl('dmObsScene').value);
    if (!scene) { atlasToast.warning('Pilih scene terlebih dahulu.'); return; }
    const p = dmEl('dmObsPitch').value, y = dmEl('dmObsYaw').value;
    dmStartPick(scene,
        y !== '' ? y : scene.default_yaw,
        p !== '' ? p : scene.default_pitch,
        'Geser (drag) panorama hingga crosshair mengarah ke titik temuan yang ingin ditandai.',
        (pitch, yaw) => {
            dmEl('dmObsPitch').value = pitch.toFixed(2);
            dmEl('dmObsYaw').value = yaw.toFixed(2);
        });
}

async function dmSaveObs() {
    const sceneId = dmEl('dmObsScene').value;
    const title = dmEl('dmObsTitle').value.trim();
    const pitch = dmEl('dmObsPitch').value;
    const yaw = dmEl('dmObsYaw').value;

    if (!sceneId) { atlasToast.warning('Pilih scene terlebih dahulu.'); return; }
    if (!title) { atlasToast.warning('Judul wajib diisi.'); return; }
    if (pitch === '' || yaw === '') { atlasToast.warning('Tentukan posisi marker dengan tombol 🎯 Atur dari Viewer.'); return; }

    if (dmNothingChanged()) { atlasToast.noChange(); return; }

    const fd = new FormData();
    fd.set('action', 'save');
    if (dmModal.key) fd.set('id', dmModal.key);
    fd.set('scene_id', sceneId);
    fd.set('title', title);
    fd.set('description', dmEl('dmObsDesc').value.trim());
    fd.set('type', dmEl('dmObsType').value);
    fd.set('status', dmEl('dmObsStatus').value);
    fd.set('pic', dmEl('dmObsPic').value.trim());
    fd.set('due_date', dmEl('dmObsDue').value);
    fd.set('pitch', pitch);
    fd.set('yaw', yaw);

    try {
        await dmObsMedia().uploadAndApply(fd);
        const response = await fetch(OBS_API, { method: 'POST', body: fd });
        let result;
        try {
            result = await response.json();
        } catch (e) {
            throw new Error('Respons server tidak valid.');
        }
        if (result.status !== 'success') { atlasToast.error(result.message || 'Gagal menyimpan.'); return; }
        dmCloseModal();
        // Respons save sudah berisi baris lengkap: patch di memori, tanpa unduh ulang 10k baris.
        if (result.data && result.data.id) {
            const items = DM_MODES.obs.items;
            const idx = items.findIndex(x => String(x.id) === String(result.data.id));
            if (idx >= 0) items[idx] = Object.assign({}, items[idx], result.data);
            else items.push(result.data);
            // Nilai dari form sudah tersimpan: buang staging lama baris ini.
            delete DM_MODES.obs.dirty[result.data.id];
            dmSortObsItems(items);
            dmRenderTable();
        } else {
            await dmLoad('obs');
        }
        dmAfterMutation({ scene_id: sceneId });
        atlasToast.success(result.message);
    } catch (err) {
        console.error('Gagal menyimpan observation:', err);
        atlasToast.error(err.message || 'Gagal menyimpan.');
    }
}

// ==========================================
// GALERI MEDIA OBSERVATION (pratinjau ala Google Drive)
// ==========================================

// Daftar media hanya ada di endpoint detail; hasil di-cache di item tabel
// agar klik berikutnya instan (cache hilang saat tabel dimuat ulang).
async function dmFetchObsMedia(item) {
    if (Array.isArray(item.media)) return item.media;
    try {
        const res = await fetch(`${OBS_API}?id=${encodeURIComponent(item.id)}`);
        const json = await res.json();
        return json.status === 'success' && json.data ? (json.data.media || []) : [];
    } catch (err) {
        return [];
    }
}

async function dmOpenMediaGallery(item) {
    if (!item) return;
    dmShowModal(dmEl('dmMediaGalleryModal'));
    dmEl('dmMediaGalleryTitle').textContent = 'Media — ' + (item.title || 'Observation');
    const grid = dmEl('dmMediaGalleryGrid');
    const empty = dmEl('dmMediaGalleryEmpty');
    grid.innerHTML = '';
    grid.classList.add('hidden');
    empty.classList.remove('hidden');
    empty.textContent = 'Memuat media…';

    const media = await dmFetchObsMedia(item);
    item.media = media;
    if (dmModal.form !== dmEl('dmMediaGalleryModal')) return; // modal sudah ditutup/berganti

    if (!media.length) {
        empty.textContent = 'Observation ini belum punya media.';
        return;
    }
    empty.classList.add('hidden');
    grid.classList.remove('hidden');
    media.forEach(m => {
        const tile = document.createElement('div');
        tile.className = 'dm-media-tile';
        const thumb = m.type === 'video'
            ? `<div class="dm-media-thumb dm-media-thumb-video"><span class="dm-media-play">▶</span></div>`
            : `<img class="dm-media-thumb" src="${escapeHtml(m.path)}" alt="" loading="lazy">`;
        tile.innerHTML = thumb +
            `<div class="dm-media-caption"><span class="dm-media-cap-icon">${m.type === 'video' ? '🎬' : '🖼️'}</span>` +
            `<span class="dm-media-cap-name">${escapeHtml(m.name || m.path)}</span></div>`;
        tile.addEventListener('click', () => openObsLightbox(m));
        grid.appendChild(tile);
    });
}

// ==========================================
// MODE & LOAD
// ==========================================

function dmSetMode(mode) {
    dmMode = mode;
    dmClearOptionsCache();
    if (dmSearchTimer !== null) {
        clearTimeout(dmSearchTimer);
        dmSearchTimer = null;
    }
    const title = dmEl('dmSectionTitle');
    if (title) title.textContent = DM_MODES[mode].iconLabel || DM_MODES[mode].label;
    dmEl('dmStatusFilter')?.classList.toggle('hidden', mode !== 'obs');
    dmEl('dmTypeFilter')?.classList.toggle('hidden', mode !== 'obs');
    dmEl('dmBtnPiSettings')?.classList.toggle('hidden', mode !== 'tag' || !dmIsAdmin);
    const btnAdd = dmEl('dmBtnAdd');
    if (btnAdd) {
        btnAdd.classList.toggle('hidden', !dmCanEdit);
        btnAdd.textContent = mode === 'nav' ? '+ Tambah Nav Link'
            : (mode === 'tag' ? '+ Tambah Tag' : '+ New Observation');
    }
    dmArea = ''; dmScene = ''; dmSearch = '';
    const search = dmEl('dmSearch');
    if (search) search.value = '';
    dmEl('dmSearchClear')?.classList.add('hidden');

    if (dmItemsLoaded(mode)) {
        dmPopulateFilters();
        dmRenderTable();
    } else {
        dmLoad(mode);
    }
}

// Tombol Pengaturan PI hanya untuk admin (panel mount-nya juga hanya dirender untuk admin)

function dmItemsLoaded(mode) {
    return !!dmLoaded[mode];
}

// Tandai cache mode tidak segar (mis. setelah perubahan dari halaman Config).
// Cache tidak dibuang bila masih ada perubahan yang belum disimpan.
function dmInvalidate(mode) {
    if (typeof vtsInvalidateCache === 'function') vtsInvalidateCache();
    dmClearOptionsCache();
    if (!mode || !dmLoaded[mode]) return;
    if (Object.keys(DM_MODES[mode].dirty || {}).length) return;
    dmLoaded[mode] = false;
}

// Scene dihapus dari Config: buang baris milik scene tersebut dari cache ketiga mode
// (nav link juga yang MENUJU scene itu, karena backend ikut menghapusnya), bersihkan
// staging untuk baris yang hilang, lalu minta muat ulang bila tidak ada staging lain.
function dmOnSceneDeleted(sceneId) {
    const id = String(sceneId);
    if (!id) return;
    dmClearOptionsCache();

    Object.keys(DM_MODES).forEach(mode => {
        const m = DM_MODES[mode];
        if (!m) return;
        m.items = (m.items || []).filter(it =>
            String(it.scene_id) !== id &&
            !(mode === 'nav' && String(it.target_scene_id) === id));
        const ids = new Set(m.items.map(it => String(it.id)));
        Object.keys(m.dirty || {}).forEach(key => {
            if (!ids.has(String(key))) delete m.dirty[key];
        });
        if (!Object.keys(m.dirty || {}).length) dmLoaded[mode] = false;
    });

    // Filter yang menunjuk scene/area yang sudah tidak ada jangan sampai menyisakan tabel kosong.
    const scenes = dmSceneList();
    if (dmScene && !scenes.some(s => String(s.id) === String(dmScene))) dmScene = '';
    if (dmArea && !scenes.some(s => s.area === dmArea)) dmArea = '';

    dmPopulateFilters();
    dmRenderTable();
}

const dmLoadRequests = {};

// Panggilan ganda untuk mode yang sama (mis. tab diklik saat edit dari viewer
// meminta mode yang sama) berbagi satu request yang sedang berjalan.
function dmLoad(mode) {
    if (dmLoadRequests[mode]) return dmLoadRequests[mode];
    const request = dmLoadNow(mode);
    dmLoadRequests[mode] = request;
    request.finally(() => {
        if (dmLoadRequests[mode] === request) delete dmLoadRequests[mode];
    });
    return request;
}

async function dmLoadNow(mode) {
    try {
        const response = await fetch(DM_MODES[mode].endpoint);
        const result = await response.json();
        if (result.status !== 'success') throw new Error(result.message || 'Respons tidak valid.');

        const rows = result.data || [];
        DM_MODES[mode].items = rows;
        DM_MODES[mode].dirty = {};
        dmLoaded[mode] = true;

        if (mode === 'obs' && result.types && result.types.length) obsTypes = result.types;
        if (mode === 'obs' && Array.isArray(result.statuses) && result.statuses.length) obsStatuses = result.statuses;
        dmClearOptionsCache();

        if (mode === dmMode) {
            dmPopulateFilters();
            dmRenderTable();

            // Edit yang tertunda karena data belum ada saat dibuka dari viewer
            if (dmPendingObsEdit !== null) {
                const target = rows.find(x => String(x.id) === String(dmPendingObsEdit));
                dmPendingObsEdit = null;
                if (target) dmOpenObsForm(target);
            }
        }
    } catch (err) {
        console.error('Gagal memuat data manager:', err);
        atlasToast.error('Gagal memuat data: ' + err.message);
    }
}

// Dipanggil observation-management.js saat "Edit" diklik dari kartu viewer
function dmEditObservation(o) {
    if (!o) return;
    dmEl(DM_MODES.obs.tabId)?.click();
    if (dmMode !== 'obs') dmSetMode('obs');
    if (dmItemsLoaded('obs')) {
        dmOpenObsForm(DM_MODES.obs.items.find(x => String(x.id) === String(o.id)) || o);
    } else {
        dmPendingObsEdit = o.id;
        dmLoad('obs');
    }
}

// ==========================================
// WIRING
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    const panel = dmEl('panelDataManager');
    // Guard memakai data-visible (bukan class hidden): panel selalu diawali class hidden
    // karena Viewer adalah tab default, sehingga cek hidden akan salah menolak user yang berhak.
    if (!panel || panel.dataset.visible !== '1') return;

    dmCanEdit = panel.dataset.canEdit === '1';
    dmIsAdmin = panel.dataset.admin === '1';
    if (!dmCanEdit) dmMode = 'obs';

    // Modal: tutup
    dmEl('dmModalBackdrop')?.addEventListener('click', (e) => {
        if (e.target === dmEl('dmModalBackdrop') || e.target.closest('[data-dmclose]')) dmCloseModal();
    });
    // Modal: simpan (delegasi per form)
    document.querySelectorAll('.dm-modal [data-dmsave]').forEach(btn => {
        btn.addEventListener('click', () => {
            const kind = btn.closest('.dm-modal').dataset.dmform;
            if (kind === 'nav') dmSaveNav();
            else if (kind === 'tag') dmSaveTag();
            else if (kind === 'obs') dmSaveObs();
        });
    });

    // Tab navbar menentukan bagian mana yang ditampilkan (panel Data Manager dipakai bersama).
    // Data baru dimuat saat tab pertama kali dibuka, bukan saat halaman dimuat.
    let dmUiReady = false;
    Object.keys(DM_MODES).forEach(mode => {
        dmEl(DM_MODES[mode].tabId)?.addEventListener('click', () => {
            if (!dmUiReady) {
                dmUiReady = true;
                dmSetMode(mode);            // sekaligus memuat data mode ini
            } else if (dmMode !== mode) {
                dmSetMode(mode);            // dmSetMode sudah memuat bila belum ada data
            } else if (!dmItemsLoaded(mode)) {
                dmLoad(mode);
            }
        });
    });

    // Filter & pencarian
    dmEl('dmAreaFilter')?.addEventListener('change', (e) => {
        dmArea = e.target.value;
        dmScene = '';
        dmPopulateFilters();
        dmRenderTable();
    });
    dmEl('dmSceneFilter')?.addEventListener('change', (e) => { dmScene = e.target.value; dmRenderTable(); });
    dmEl('dmStatusFilter')?.addEventListener('change', (e) => { dmStatus = e.target.value; dmRenderTable(); });
    dmEl('dmTypeFilter')?.addEventListener('change', (e) => { dmType = e.target.value; dmRenderTable(); });
    dmEl('dmSearch')?.addEventListener('input', (e) => {
        dmSearch = e.target.value.trim().toLowerCase();
        dmEl('dmSearchClear')?.classList.toggle('hidden', !e.target.value);
        if (dmSearchTimer !== null) clearTimeout(dmSearchTimer);
        dmSearchTimer = setTimeout(() => {
            dmSearchTimer = null;
            dmRenderTable();
        }, 160);
    });
    dmEl('dmSearchClear')?.addEventListener('click', () => {
        if (dmSearchTimer !== null) {
            clearTimeout(dmSearchTimer);
            dmSearchTimer = null;
        }
        const s = dmEl('dmSearch');
        if (s) s.value = '';
        dmSearch = '';
        dmEl('dmSearchClear')?.classList.add('hidden');
        dmRenderTable();
    });

    // Toolbar
    dmEl('dmBtnSaveAll')?.addEventListener('click', dmSaveAll);
    dmEl('dmBtnDiscard')?.addEventListener('click', dmDiscard);
    dmEl('dmBtnCsv')?.addEventListener('click', dmExportCsv);
    dmEl('dmBtnAdd')?.addEventListener('click', () => {
        if (dmMode === 'nav') dmOpenNavForm(null);
        else if (dmMode === 'tag') dmOpenTagForm(null);
        else dmOpenObsForm(null);
    });

    // Tombol pin / reset pada modal nav link
    dmEl('dmNavBtnPin')?.addEventListener('click', dmNavPin);
    dmEl('dmNavBtnPinArrival')?.addEventListener('click', dmNavPinArrival);
    dmEl('dmNavBtnResetArrival')?.addEventListener('click', () => {
        dmEl('dmNavArrPitch').value = '';
        dmEl('dmNavArrYaw').value = '';
    });
    dmEl('dmNavScene')?.addEventListener('change', () => { dmPopulateNavTargets(); });
    dmEl('dmTagBtnPin')?.addEventListener('click', dmTagPin);
    dmEl('dmObsBtnPin')?.addEventListener('click', dmObsPin);

    // Pengaturan PI Historian dalam modal (mode Tag)
    dmEl('dmBtnPiSettings')?.addEventListener('click', () => {
        dmShowModal(dmEl('dmPiModal'));
        if (typeof piMountSettingsPanels === 'function') piMountSettingsPanels();
        if (typeof piLoadSettings === 'function') piLoadSettings();
    });

    // Mode awal diterapkan saat tab Data Manager pertama kali dibuka (lihat wiring tab).
});
