// ==========================================
// REPORTS (port modul reporting AssetVerse)
// Snippet/template/group disimpan per-item via reportController.php; widget dirender
// dari data live (scenesData + observations + tags); PDF via html2canvas + jsPDF;
// dokumen library tersimpan di server data/reports.
// Depends on: utils.js (escapeHtml, atlasToast, atlasConfirm, atlasSnapshot), pannellum-viewer.js (scenesData)
// ==========================================

const RP_API = 'reportController.php';
const RP_PRESET_COLORS = ['#12283f', '#1d6fb8', '#b9791f', '#b83a3a', '#2f7d5b', '#5b8db8', '#6a5acd', '#ec4899'];
const RP_TYPE_LABELS = { obs_list: 'Obs List', obs_stats: 'Obs Stats', tag_summary: 'Tag Summary', text_note: 'Text Note' };
const RP_FULL_TYPE_LABELS = { obs_list: 'Observation List', obs_stats: 'Observation Stats', tag_summary: 'Tag Summary', text_note: 'Text Note' };
const RP_OBS_TYPES_FALLBACK = ['Asset Integrity Issue', 'Scaffolding', 'Access Control', 'Safety Hazard',
    'Environmental', 'Corrosion', 'Leak / Spill', 'Equipment Damage', 'Housekeeping', 'Work Permit', 'Other'];

let rpActiveTab = 'Snippets';
let rpIsAdminUser = false;
let rpUser = 'Unknown';
let rpSnippets = [], rpTemplates = [], rpGroups = [];
let rpScenes = [], rpObs = [], rpObsTypes = [], rpTags = [];
let rpEditingGroupId = null;
let rpActivating = false;
let rpGroupBaseline = null;

function rpEl(id) { return document.getElementById(id); }
function rpEsc(v) { return escapeHtml(String(v == null ? '' : v)); }

// Snapshot seluruh kontrol form — termasuk pemilih warna (button) dan checklist
// scene yang tidak punya name/id sehingga tidak ikut atlasSnapshot bawaan.
function rpFormSnapshot(root) {
    const snap = atlasSnapshot(root);
    snap.__color = root.querySelector('.rp-color-btn.rp-color-selected')?.dataset.color || '';
    root.querySelectorAll('.rp-scene-checklist input').forEach((el, i) => {
        snap['chk_' + (el.value || i)] = el.checked ? '1' : '0';
    });
    return snap;
}
function rpFormDirty(root, baseline) {
    return JSON.stringify(rpFormSnapshot(root)) !== JSON.stringify(baseline || {});
}

// Status ATLAS: 'Open' | 'In Progress' | 'Closed' — seed lama memakai 'open'/'inprogress'
function rpStatusKey(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
function rpNormStatus(s) {
    const map = { open: 'Open', inprogress: 'In Progress', closed: 'Closed' };
    return map[rpStatusKey(s)] || String(s || '');
}
let rpSceneTitleRef = null;
let rpSceneTitleMap = new Map();
function rpSceneTitle(id) {
    if (rpSceneTitleRef !== rpScenes) {
        rpSceneTitleRef = rpScenes;
        rpSceneTitleMap = new Map((rpScenes || []).map(s => [String(s.id), s.title || s.scene_id]));
    }
    return rpSceneTitleMap.get(String(id)) || String(id);
}
function rpChip(obs) {
    const k = rpStatusKey(obs.status) || 'open';
    return `<span class="rp-chip rp-chip-${k}">${rpEsc(rpNormStatus(obs.status))}</span>`;
}

// ---------- Server I/O ----------
async function rpGet(what) {
    const res = await fetch(`${RP_API}?what=${what}&_=${Date.now()}`);
    const j = await res.json();
    if (j.status !== 'success') throw new Error(j.message || ('HTTP ' + res.status));
    return j.data;
}
// Aksi tulis:embalikan seluruh body respons (status + message dari backend)
// supaya pemakainya bisa meneruskan result.message ke atlasToast.
async function rpPost(body) {
    const res = await fetch(RP_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let j = null;
    try { j = await res.json(); } catch (e) { /* respons non-JSON */ }
    return j || { status: 'error', message: 'Permintaan gagal (HTTP ' + res.status + ').' };
}
function rpPersist(kind, obj) { rpDataCache = null; return rpPost({ action: 'upsert_' + kind, payload: obj }); }
function rpRemove(kind, id) { rpDataCache = null; return rpPost({ action: 'delete_' + kind, payload: { id } }); }
function rpPut(arr, obj) { const i = arr.findIndex(x => x.id === obj.id); if (i >= 0) arr[i] = obj; else arr.push(obj); }
function rpDrop(arr, id) { const i = arr.findIndex(x => x.id === id); if (i >= 0) arr.splice(i, 1); }
function rpLogAction(action, reportTitle, recipients, fileName) {
    rpPost({ action: 'log', entry: { action, reportTitle, recipients: recipients || [], fileName: fileName || '' } }).catch(() => {});
}

const RP_DATA_TTL_MS = 30000;
let rpDataCache = null; // { at, obsRes, tagRes, sn, tpl, grp }

async function rpActivate() {
    if (rpActivating) return;
    rpActivating = true;
    try {
        rpScenes = (typeof scenesData !== 'undefined' && scenesData.length)
            ? scenesData
            : (await atlasLoadScenes().catch(() => ({}))).data || [];

        // Berpindah sub-tab Reports tidak perlu mengunduh ulang seluruh data.
        let data = rpDataCache;
        if (!data || (Date.now() - data.at) >= RP_DATA_TTL_MS) {
            const [obsRes, tagRes, sn, tpl, grp] = await Promise.all([
                fetch('observationController.php').then(r => r.json()).catch(() => ({})),
                fetch('tagController.php?all=1').then(r => r.json()).catch(() => ({})),
                rpGet('snippets'), rpGet('templates'), rpGet('groups')
            ]);
            data = { at: Date.now(), obsRes, tagRes, sn, tpl, grp };
            rpDataCache = data;
        }

        rpObs = Array.isArray(data.obsRes.data) ? data.obsRes.data : [];
        rpObsTypes = Array.isArray(data.obsRes.types) ? data.obsRes.types.map(t => t.name) : [];
        rpTags = Array.isArray(data.tagRes.data) ? data.tagRes.data : [];
        rpSnippets = data.sn.map(s => ({ ...s, filterStatus: s.filterStatus ? rpNormStatus(s.filterStatus) : '' }));
        rpTemplates = data.tpl;
        rpGroups = data.grp;
    } catch (err) {
        console.error('Gagal memuat data Reports:', err);
    }
    rpActivating = false;
    rpSwitchTab(rpActiveTab);
}

// ---------- Tab switching ----------
function rpSwitchTab(tab) {
    rpActiveTab = tab;
    document.querySelectorAll('.rpTab').forEach(b => b.classList.toggle('rpTabActive', b.dataset.tab === tab));
    document.querySelectorAll('.rp-tab-panel').forEach(p => p.classList.add('hidden'));
    rpEl('rpTab' + tab)?.classList.remove('hidden');

    const btnAdd = rpEl('rpBtnAdd');
    const btnPreview = rpEl('rpBtnPreview');
    const btnEmailCfg = rpEl('rpBtnEmailCfg');
    btnAdd.classList.add('hidden');
    btnPreview.classList.add('hidden');
    btnEmailCfg.classList.add('hidden');

    if (tab === 'Snippets') {
        if (rpIsAdminUser) { btnAdd.textContent = '+ Add Snippet'; btnAdd.classList.remove('hidden'); }
        btnPreview.classList.remove('hidden');
    } else if (tab === 'Templates') {
        if (rpIsAdminUser) { btnAdd.textContent = '+ Add Template'; btnAdd.classList.remove('hidden'); }
        btnPreview.classList.remove('hidden');
    } else if (tab === 'Groups') {
        if (rpIsAdminUser) { btnAdd.textContent = '+ Add Group'; btnAdd.classList.remove('hidden'); btnEmailCfg.classList.remove('hidden'); }
    } else if (tab === 'Docs') {
        if (rpIsAdminUser) { btnAdd.textContent = '⬆ Upload'; btnAdd.classList.remove('hidden'); }
    }

    const dz = rpEl('rpDocDropZone');
    if (dz) dz.classList.toggle('hidden', tab !== 'Docs' || !rpIsAdminUser);

    if (tab === 'Snippets') rpRenderSnippets();
    else if (tab === 'Templates') rpRenderTemplates();
    else if (tab === 'Groups') rpRenderGroups();
    else if (tab === 'Docs') rpLoadDocs();
    else if (tab === 'History') rpRenderHistory();

    rpApplyToolbarSearch();
}

// ---------- Pencarian kontekstual tab aktif ----------
const rpSearchTargets = { Snippets: 'rpSnippetsGrid', Templates: 'rpTemplatesGrid', Groups: 'rpGroupsGrid', History: 'rpHistoryList' };
function rpApplyToolbarSearch() {
    const input = rpEl('rpSearch');
    if (!input) return;
    rpEl('rpSearchWrap')?.classList.toggle('hidden', rpActiveTab === 'Docs');
    if (rpActiveTab === 'Docs') return;
    const grid = rpEl(rpSearchTargets[rpActiveTab]);
    if (!grid) return;
    const q = input.value.trim().toLowerCase();
    const items = rpActiveTab === 'History'
        ? grid.querySelectorAll('tbody tr')
        : grid.children;
    for (const el of items) {
        const match = !q || (el.textContent || '').toLowerCase().includes(q);
        el.classList.toggle('rp-search-hide', !match);
    }
}

// ---------- Widget renderers (layar) ----------
function rpObsRows(snip, useStatusFilter) {
    const rows = [];
    for (const obs of rpObs) {
        if (snip.filterScene && String(snip.filterScene) !== String(obs.scene_id)) continue;
        if (useStatusFilter && snip.filterStatus && rpNormStatus(obs.status) !== snip.filterStatus) continue;
        if (useStatusFilter && snip.filterType && obs.type !== snip.filterType) continue;
        rows.push({ sceneTitle: rpSceneTitle(obs.scene_id), obs });
    }
    return rows;
}

function rpWidgetStatsTable(rows, numbered) {
    if (!rows.length) return '';
    const idxCol = numbered ? '<th>#</th>' : '';
    const dueCol = numbered ? 'Due Date' : 'Due';
    return `
        <div class="rp-snippet-table-wrap" style="margin-top:10px">
          <table class="rp-obs-table">
            <thead><tr>${idxCol}<th>Scene</th><th>Title</th><th>Type</th><th>Status</th><th>${dueCol}</th><th>Assigned</th></tr></thead>
            <tbody>${rows.map(({ sceneTitle, obs }, i) => `<tr>
              ${numbered ? `<td>${i + 1}</td>` : ''}
              <td class="rp-tc-scene">${rpEsc(sceneTitle)}</td>
              <td class="rp-tc-title">${rpEsc(obs.title || '—')}</td>
              <td class="rp-tc-type">${rpEsc(obs.type || '—')}</td>
              <td>${rpChip(obs)}</td>
              <td class="rp-tc-due">${rpEsc(obs.due_date || '—')}</td>
              <td class="rp-tc-type">${rpEsc(obs.pic || '—')}</td>
            </tr>`).join('')}</tbody>
          </table>
        </div>
        <div class="${numbered ? 'rp-widget-note' : 'rp-widget-footer'}">${rows.length} record(s)</div>`;
}

// Kartu statistik satu baris — dipakai layar, preview, email, print, dan capture PDF.
// Tabel + lebar tetap agar keempat kartu tidak wrap dan teks tetap ter-render html2canvas.
function rpObsStatCardsHTML(total, open, ip, closed) {
    const cards = [
        [total, '#f5f8fb', '#12283f', 'Total'],
        [open, '#fbe9e9', '#b83a3a', 'Open'],
        [ip, '#fbf0dc', '#b9791f', 'In Progress'],
        [closed, '#e4f3ec', '#2f7d5b', 'Closed']
    ];
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;table-layout:fixed">
      <tr>${cards.map(([n, bg, clr, label], i) => `<td width="25%" style="width:25%;padding:0 ${i < 3 ? '8px' : '0'} 0 0;vertical-align:top">
        <div style="background:${bg};border-radius:8px;padding:12px 6px;text-align:center;box-sizing:border-box;min-height:70px">
          <div style="font-size:26px;font-weight:700;line-height:1.05;color:${clr}">${n}</div>
          <div style="font-size:11px;color:#6b7280;margin-top:2px">${label}</div>
        </div>
      </td>`).join('')}</tr>
    </table>`;
}

function rpRenderWidget(snip) {
    switch (snip.widgetType) {
        case 'obs_stats': {
            const all = rpObsRows(snip, false);
            let o = 0, ip = 0, c = 0;
            all.forEach(({ obs }) => {
                const k = rpStatusKey(obs.status);
                if (k === 'open') o++; else if (k === 'inprogress') ip++; else if (k === 'closed') c++;
            });
            const sceneLabel = snip.filterScene ? rpEsc(rpSceneTitle(snip.filterScene)) : 'All Scenes';
            return `<div class="rp-obs-stats-widget">
                ${rpObsStatCardsHTML(all.length, o, ip, c)}
                <div class="rp-widget-footer">📍 ${sceneLabel}</div>
                ${rpWidgetStatsTable(all, false)}
              </div>`;
        }
        case 'obs_list': {
            const rows = rpObsRows(snip, true);
            if (!rows.length) return '<div class="rp-widget-empty">No observations match the filters.</div>';
            return `<div class="rp-snippet-table-wrap"><table class="rp-obs-table">
                <thead><tr><th>Scene</th><th>Title</th><th>Type</th><th>Status</th><th>Due</th><th>Assigned</th></tr></thead>
                <tbody>${rows.map(({ sceneTitle, obs }) => `<tr>
                  <td class="rp-tc-scene">${rpEsc(sceneTitle)}</td>
                  <td class="rp-tc-title">${rpEsc(obs.title || '—')}</td>
                  <td class="rp-tc-type">${rpEsc(obs.type || '—')}</td>
                  <td>${rpChip(obs)}</td>
                  <td class="rp-tc-due">${rpEsc(obs.due_date || '—')}</td>
                  <td class="rp-tc-type">${rpEsc(obs.pic || '—')}</td>
                </tr>`).join('')}</tbody>
              </table></div><div class="rp-widget-footer">${rows.length} record(s)</div>`;
        }
        case 'tag_summary': {
            const rows = rpScenes
                .filter(s => !snip.filterScene || String(s.id) === String(snip.filterScene))
                .map(s => ({
                    title: s.title || '—',
                    tags: rpTags.filter(t => String(t.scene_id) === String(s.id)).length,
                    obs: rpObs.filter(o => String(o.scene_id) === String(s.id)).length
                }));
            if (!rows.length) return '<div class="rp-widget-empty">No scenes available.</div>';
            return `<table class="rp-obs-table">
                <thead><tr><th>Scene</th><th>Tags</th><th>Obs</th></tr></thead>
                <tbody>${rows.map(r => `<tr>
                  <td class="rp-tc-scene">${rpEsc(r.title)}</td>
                  <td class="rp-tc-num">${r.tags}</td>
                  <td class="rp-tc-num">${r.obs}</td>
                </tr>`).join('')}</tbody>
              </table>`;
        }
        case 'text_note':
            return `<div class="rp-text-note">${rpEsc(snip.textBody || '').replace(/\n/g, '<br>')}</div>`;
        default:
            return '<div class="rp-widget-empty">Unknown widget type.</div>';
    }
}

// ---------- Snippets ----------
function rpRenderSnippets() {
    const grid = rpEl('rpSnippetsGrid');
    const empty = rpEl('rpSnippetsEmpty');
    grid.innerHTML = '';
    if (!rpSnippets.length) { empty.classList.remove('hidden'); return; }
    empty.classList.add('hidden');

    rpSnippets.forEach(snip => {
        const typeLabel = RP_TYPE_LABELS[snip.widgetType] || snip.widgetType;
        const card = document.createElement('div');
        card.className = 'rp-snippet-card';
        card.style.setProperty('--snip-color', snip.color || '#12283f');
        card.innerHTML = `
            <div class="rp-snippet-header">
              <span class="rp-snippet-title">${rpEsc(snip.title)}</span>
              <span class="rp-snippet-type-badge">${rpEsc(typeLabel)}</span>
              ${rpIsAdminUser ? '<button type="button" class="rp-snip-edit" title="Edit">✏️</button><button type="button" class="rp-snip-del" title="Delete">🗑</button>' : ''}
            </div>
            <div class="rp-snippet-body">${rpRenderWidget(snip)}</div>`;
        if (rpIsAdminUser) {
            card.querySelector('.rp-snip-edit').addEventListener('click', () => rpOpenSnippetModal(snip));
            card.querySelector('.rp-snip-del').addEventListener('click', async () => {
                if (!(await atlasConfirm({ message: `Snippet "${snip.title}" akan dihapus. Lanjutkan?` }))) return;
                try {
                    const result = await rpRemove('snippet', snip.id);
                    if (result.status === 'success') { rpDrop(rpSnippets, snip.id); rpRenderSnippets(); }
                    atlasToast.respond(result, 'Snippet gagal dihapus.');
                } catch (e) { atlasToast.connectionError('menghapus snippet'); }
            });
        }
        grid.appendChild(card);
    });
}

function rpColorBtns(selected) {
    return RP_PRESET_COLORS.map(c =>
        `<button type="button" class="rp-color-btn${c === selected ? ' rp-color-selected' : ''}" data-color="${c}" style="background:${c}"></button>`
    ).join('');
}
function rpPickColor(scope, fallback) {
    return scope.querySelector('.rp-color-btn.rp-color-selected')?.dataset.color || fallback;
}
function rpWireColorPicker(scope) {
    scope.querySelectorAll('.rp-color-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            scope.querySelectorAll('.rp-color-btn').forEach(b => b.classList.remove('rp-color-selected'));
            btn.classList.add('rp-color-selected');
        });
    });
}

function rpOpenSnippetModal(existing = null) {
    const sceneOpts = ['<option value="">All Scenes</option>',
        ...rpScenes.map(s =>
            `<option value="${rpEsc(s.id)}"${existing && String(existing.filterScene) === String(s.id) ? ' selected' : ''}>${rpEsc(s.title || s.scene_id)}</option>`)
    ].join('');
    const typeOpts = [
        ['obs_stats', '📊 Observation Stats'], ['obs_list', '📋 Observation List'],
        ['tag_summary', '📌 Tag Summary'], ['text_note', '📝 Text Note']
    ].map(([v, l]) => `<option value="${v}"${existing?.widgetType === v ? ' selected' : ''}>${l}</option>`).join('');
    const statusOpts = [['', 'Any Status'], ['Open', '🔴 Open'], ['In Progress', '🟡 In Progress'], ['Closed', '🟢 Closed']]
        .map(([v, l]) => `<option value="${v}"${(existing?.filterStatus || '') === v ? ' selected' : ''}>${l}</option>`).join('');
    const types = rpObsTypes.length ? rpObsTypes : RP_OBS_TYPES_FALLBACK;
    const typeFilterOpts = ['', ...types]
        .map(t => `<option value="${rpEsc(t)}"${(existing?.filterType || '') === t ? ' selected' : ''}>${t || 'Any Type'}</option>`).join('');

    const overlay = document.createElement('div');
    overlay.className = 'rp-modal-overlay';
    overlay.innerHTML = `
        <div class="rp-modal">
          <div class="rp-modal-header">
            <span>${existing ? '✏️ Edit Snippet' : '+ Add Snippet'}</span>
            <button type="button" class="rp-modal-close">✕</button>
          </div>
          <div class="rp-modal-body">
            <div class="rp-form-row">
              <div class="rp-field"><label>Title</label>
                <input type="text" id="rpSnipTitle" value="${rpEsc(existing?.title || '')}" placeholder="Widget title" /></div>
              <div class="rp-field"><label>Widget Type</label><select id="rpSnipType">${typeOpts}</select></div>
            </div>
            <div class="rp-form-row">
              <div class="rp-field"><label>Scene / Area</label><select id="rpSnipScene">${sceneOpts}</select></div>
              <div class="rp-field" id="rpSnipStatusField"><label>Status Filter</label><select id="rpSnipStatus">${statusOpts}</select></div>
              <div class="rp-field" id="rpSnipTypeFilterField"><label>Type Filter</label><select id="rpSnipTypeFilter">${typeFilterOpts}</select></div>
            </div>
            <div class="rp-field" id="rpSnipTextField">
              <label>Note Content</label>
              <textarea id="rpSnipText" rows="4">${rpEsc(existing?.textBody || '')}</textarea>
            </div>
            <div class="rp-field"><label>Accent Color</label>
              <div class="rp-color-picker" id="rpSnipColorPicker">${rpColorBtns(existing?.color || RP_PRESET_COLORS[0])}</div>
            </div>
          </div>
          <div class="rp-modal-footer">
            <button type="button" class="rp-btn-primary" id="rpSnipSave">Save Snippet</button>
            <button type="button" class="rp-btn-secondary" id="rpSnipCancel">Cancel</button>
          </div>
        </div>`;
    rpEl('rpModalMount').appendChild(overlay);

    const typeEl = overlay.querySelector('#rpSnipType');
    function updateFields() {
        const t = typeEl.value;
        overlay.querySelector('#rpSnipStatusField').style.display = (t === 'obs_list' || t === 'obs_stats') ? '' : 'none';
        overlay.querySelector('#rpSnipTypeFilterField').style.display = t === 'obs_list' ? '' : 'none';
        overlay.querySelector('#rpSnipTextField').style.display = t === 'text_note' ? '' : 'none';
    }
    typeEl.addEventListener('change', updateFields);
    updateFields();
    rpWireColorPicker(overlay.querySelector('#rpSnipColorPicker'));

    const close = () => overlay.remove();
    overlay.querySelector('.rp-modal-close').addEventListener('click', close);
    overlay.querySelector('#rpSnipCancel').addEventListener('click', close);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

    // id stabil selama modal terbuka + snapshot kondisi awal form (deteksi no-change)
    const snipId = existing?.id || ('snip_' + Date.now());
    const baseline = rpFormSnapshot(overlay);

    overlay.querySelector('#rpSnipSave').addEventListener('click', async () => {
        const title = overlay.querySelector('#rpSnipTitle').value.trim();
        if (!title) { atlasToast.warning('Judul wajib diisi.'); return; }
        if (existing && !rpFormDirty(overlay, baseline)) { atlasToast.noChange(); return; }
        const snip = {
            id: snipId,
            title,
            widgetType: overlay.querySelector('#rpSnipType').value,
            filterScene: overlay.querySelector('#rpSnipScene').value,
            filterStatus: overlay.querySelector('#rpSnipStatus').value,
            filterType: overlay.querySelector('#rpSnipTypeFilter').value,
            textBody: overlay.querySelector('#rpSnipText').value,
            color: rpPickColor(overlay, RP_PRESET_COLORS[0])
        };
        try {
            const result = await rpPersist('snippet', snip);
            if (result.status === 'success') { rpPut(rpSnippets, snip); close(); rpRenderSnippets(); }
            atlasToast.respond(result, 'Snippet gagal disimpan.');
        } catch (e) { atlasToast.connectionError('menyimpan snippet'); }
    });
}

// ---------- Templates ----------
function rpRenderTemplates() {
    const grid = rpEl('rpTemplatesGrid');
    const empty = rpEl('rpTemplatesEmpty');
    grid.innerHTML = '';
    if (!rpTemplates.length) { empty.classList.remove('hidden'); return; }
    empty.classList.add('hidden');

    rpTemplates.forEach(tpl => {
        const tplSnips = rpSnippets.filter(s => (tpl.snippetIds || []).includes(s.id));
        const card = document.createElement('div');
        card.className = 'rp-group-card';
        card.style.setProperty('--grp-color', tpl.color || '#1d6fb8');
        const snipChips = tplSnips.map(s => `<span class="rp-scene-chip">${rpEsc(s.title)}</span>`).join('')
            || '<span class="rp-none">No snippets assigned</span>';
        card.innerHTML = `
            <div class="rp-group-header">
              <span class="rp-group-name">📋 ${rpEsc(tpl.name)}</span>
              ${rpIsAdminUser ? `<div class="rp-group-actions">
                <button type="button" class="rp-tpl-edit" title="Edit template">✏️</button>
                <button type="button" class="rp-tpl-del" title="Delete template">🗑</button>
              </div>` : ''}
            </div>
            ${tpl.description ? `<div class="rp-group-desc">${rpEsc(tpl.description)}</div>` : ''}
            <div class="rp-tpl-snip-list">${snipChips}</div>
            <div class="rp-tpl-card-footer">
              <span class="rp-gs-chip rp-gs-tag">📌 ${tplSnips.length} snippet${tplSnips.length !== 1 ? 's' : ''}</span>
              <button type="button" class="rp-btn-primary rp-tpl-generate">📄 Generate Report</button>
            </div>`;
        if (rpIsAdminUser) {
            card.querySelector('.rp-tpl-edit').addEventListener('click', () => rpOpenTemplateModal(tpl));
            card.querySelector('.rp-tpl-del').addEventListener('click', async () => {
                if (!(await atlasConfirm({ message: `Template "${tpl.name}" akan dihapus. Lanjutkan?` }))) return;
                try {
                    const result = await rpRemove('template', tpl.id);
                    if (result.status === 'success') { rpDrop(rpTemplates, tpl.id); rpRenderTemplates(); }
                    atlasToast.respond(result, 'Template gagal dihapus.');
                } catch (e) { atlasToast.connectionError('menghapus template'); }
            });
        }
        card.querySelector('.rp-tpl-generate').addEventListener('click', () => rpOpenTemplateReportModal(tpl));
        grid.appendChild(card);
    });
}

function rpOpenTemplateModal(existing = null) {
    const snippetChecks = rpSnippets.length
        ? rpSnippets.map(s => `<label class="rp-scene-check-item">
            <input type="checkbox" value="${rpEsc(s.id)}" ${(existing?.snippetIds || []).includes(s.id) ? 'checked' : ''} />
            ${rpEsc(s.title)} <span class="rp-check-type">[${rpEsc(s.widgetType)}]</span>
          </label>`).join('')
        : '<span class="rp-none">No snippets yet. Create snippets first.</span>';

    const overlay = document.createElement('div');
    overlay.className = 'rp-modal-overlay';
    overlay.innerHTML = `
        <div class="rp-modal">
          <div class="rp-modal-header">
            <span>${existing ? '✏️ Edit Template' : '📋 New Report Template'}</span>
            <button type="button" class="rp-modal-close">✕</button>
          </div>
          <div class="rp-modal-body">
            <div class="rp-form-row">
              <div class="rp-field"><label>Template Name</label>
                <input type="text" id="rpTplName" value="${rpEsc(existing?.name || '')}" placeholder="e.g. Weekly Safety Report" /></div>
              <div class="rp-field"><label>Description</label>
                <input type="text" id="rpTplDesc" value="${rpEsc(existing?.description || '')}" placeholder="Optional" /></div>
            </div>
            <div class="rp-field"><label>Accent Color</label>
              <div class="rp-color-picker" id="rpTplColorPicker">${rpColorBtns(existing?.color || RP_PRESET_COLORS[1])}</div>
            </div>
            <div class="rp-field"><label>Snippets to include</label>
              <div class="rp-scene-checklist" id="rpTplSnipList">${snippetChecks}</div>
            </div>
            <div class="rp-hint">💡 Tip: Click “Generate Report” on a template card to open it directly in the Preview &amp; Send dialog.</div>
          </div>
          <div class="rp-modal-footer">
            <button type="button" class="rp-btn-primary" id="rpTplSave">Save Template</button>
            <button type="button" class="rp-btn-secondary" id="rpTplCancel">Cancel</button>
          </div>
        </div>`;
    rpEl('rpModalMount').appendChild(overlay);
    rpWireColorPicker(overlay.querySelector('#rpTplColorPicker'));

    const close = () => overlay.remove();
    overlay.querySelector('.rp-modal-close').addEventListener('click', close);
    overlay.querySelector('#rpTplCancel').addEventListener('click', close);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

    // id stabil selama modal terbuka + snapshot kondisi awal form (deteksi no-change)
    const tplId = existing?.id || ('tpl_' + Date.now());
    const baseline = rpFormSnapshot(overlay);

    overlay.querySelector('#rpTplSave').addEventListener('click', async () => {
        const name = overlay.querySelector('#rpTplName').value.trim();
        if (!name) { atlasToast.warning('Nama template wajib diisi.'); return; }
        if (existing && !rpFormDirty(overlay, baseline)) { atlasToast.noChange(); return; }
        const tpl = {
            id: tplId,
            name,
            description: overlay.querySelector('#rpTplDesc').value.trim(),
            color: rpPickColor(overlay, RP_PRESET_COLORS[1]),
            snippetIds: Array.from(overlay.querySelectorAll('#rpTplSnipList input:checked')).map(i => i.value)
        };
        try {
            const result = await rpPersist('template', tpl);
            if (result.status === 'success') { rpPut(rpTemplates, tpl); close(); rpRenderTemplates(); }
            atlasToast.respond(result, 'Template gagal disimpan.');
        } catch (e) { atlasToast.connectionError('menyimpan template'); }
    });
}

// ---------- Grup ----------
function rpRenderGroups() {
    const grid = rpEl('rpGroupsGrid');
    const empty = rpEl('rpGroupsEmpty');
    rpEl('rpGroupForm').classList.add('hidden');
    rpEditingGroupId = null;
    grid.innerHTML = '';
    if (!rpGroups.length) { empty.classList.remove('hidden'); return; }
    empty.classList.add('hidden');

    rpGroups.forEach(grp => {
        let tagTotal = 0, obsOpen = 0, obsIp = 0, obsClosed = 0;
        (grp.sceneIds || []).forEach(sid => {
            tagTotal += rpTags.filter(t => String(t.scene_id) === String(sid)).length;
            rpObs.filter(o => String(o.scene_id) === String(sid)).forEach(o => {
                const k = rpStatusKey(o.status);
                if (k === 'open') obsOpen++; else if (k === 'inprogress') obsIp++; else if (k === 'closed') obsClosed++;
            });
        });
        const sceneChips = (grp.sceneIds || []).map(sid =>
            `<span class="rp-scene-chip">${rpEsc(rpSceneTitle(sid))}</span>`).join('')
            || '<span class="rp-none">No scenes assigned</span>';

        const card = document.createElement('div');
        card.className = 'rp-group-card';
        card.style.setProperty('--grp-color', grp.color || '#1d6fb8');
        card.innerHTML = `
            <div class="rp-group-header">
              <span class="rp-group-name">${rpEsc(grp.name)}</span>
              ${rpIsAdminUser ? `<div class="rp-group-actions">
                <button type="button" class="rp-grp-edit" title="Edit">✏️</button>
                <button type="button" class="rp-grp-del" title="Delete">🗑</button>
              </div>` : ''}
            </div>
            ${grp.description ? `<div class="rp-group-desc">${rpEsc(grp.description)}</div>` : ''}
            <div class="rp-group-scenes">${sceneChips}</div>
            <div class="rp-group-stats">
              <span class="rp-gs-chip rp-gs-tag">📌 ${tagTotal} tags</span>
              <span class="rp-gs-chip rp-gs-open">🔴 ${obsOpen} open</span>
              <span class="rp-gs-chip rp-gs-ip">🟡 ${obsIp} in prog</span>
              <span class="rp-gs-chip rp-gs-closed">🟢 ${obsClosed} closed</span>
            </div>`;
        if (rpIsAdminUser) {
            card.querySelector('.rp-grp-edit').addEventListener('click', () => rpOpenGroupForm(grp));
            card.querySelector('.rp-grp-del').addEventListener('click', async () => {
                if (!(await atlasConfirm({ message: `Grup laporan "${grp.name}" akan dihapus. Lanjutkan?` }))) return;
                try {
                    const result = await rpRemove('group', grp.id);
                    if (result.status === 'success') { rpDrop(rpGroups, grp.id); rpRenderGroups(); }
                    atlasToast.respond(result, 'Grup laporan gagal dihapus.');
                } catch (e) { atlasToast.connectionError('menghapus grup laporan'); }
            });
        }
        grid.appendChild(card);
    });
}

function rpOpenGroupForm(existing = null) {
    rpEditingGroupId = existing?.id || null;
    const form = rpEl('rpGroupForm');
    rpEl('rpGroupFormTitle').textContent = existing ? '✏️ Edit Group' : '+ Add Group';
    rpEl('rpGrpName').value = existing?.name || '';
    rpEl('rpGrpDesc').value = existing?.description || '';
    rpEl('rpGrpEmails').value = (existing?.emails || []).join(', ');

    const cp = rpEl('rpGrpColorPicker');
    cp.innerHTML = rpColorBtns(existing?.color || RP_PRESET_COLORS[0]);
    rpWireColorPicker(cp);

    const scl = rpEl('rpGrpSceneList');
    scl.innerHTML = rpScenes.length
        ? rpScenes.map(s => `<label class="rp-scene-check-item">
            <input type="checkbox" value="${rpEsc(s.id)}" ${existing && (existing.sceneIds || []).some(x => String(x) === String(s.id)) ? 'checked' : ''} />
            ${rpEsc(s.title || s.scene_id)}
          </label>`).join('')
        : '<span class="rp-none">No scenes available.</span>';

    form.classList.remove('hidden');
    // Snapshot kondisi awal form (edit group) → dipakai deteksi no-change saat Save
    rpGroupBaseline = rpFormSnapshot(form);
    form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---------- Documents ----------
const RP_DOCS_TTL_MS = 15000;
let rpDocsCache = null; // { files, at }

async function rpLoadDocs(force = false) {
    const list = rpEl('rpDocList');
    const empty = rpEl('rpDocEmpty');
    list.innerHTML = '<div class="rp-doc-loading">Loading documents…</div>';
    empty.classList.add('hidden');
    let files;
    try {
        if (!force && rpDocsCache && (Date.now() - rpDocsCache.at) < RP_DOCS_TTL_MS) {
            files = rpDocsCache.files;
        } else {
            files = await rpGet('docs');
            rpDocsCache = { files, at: Date.now() };
        }
    } catch (e) {
        list.innerHTML = `<div class="rp-widget-empty" style="padding:32px">Failed to load documents: ${rpEsc(e.message)}</div>`;
        return;
    }
    list.innerHTML = '';
    if (!files.length) { empty.classList.remove('hidden'); return; }

    const searchWrap = document.createElement('div');
    searchWrap.className = 'rp-doc-search-wrap';
    searchWrap.innerHTML = '<input id="rpDocSearch" class="rp-doc-search" type="text" placeholder="🔍  Search documents…" />';
    list.appendChild(searchWrap);

    const contentWrap = document.createElement('div');
    contentWrap.id = 'rpDocContent';
    list.appendChild(contentWrap);

    function deriveFolderFromFilename(name) {
        let base = name.replace(/\.[^.]+$/, '');
        base = base.replace(/_\d{4}-\d{2}-\d{2}$/, '');
        base = base.replace(/_\d{2}_\d{2}_\d{4}$/, '');
        base = base.replace(/_+/g, ' ').trim();
        return base || null;
    }

    const folderMap = {};
    const rootFiles = [];
    files.forEach(f => {
        const folder = f.folder || deriveFolderFromFilename(f.name) || '';
        if (folder) (folderMap[folder] = folderMap[folder] || []).push(f);
        else rootFiles.push(f);
    });

    function fileCard(f) {
        const ext = f.name.split('.').pop().toLowerCase();
        const icon = { pdf: '📄', csv: '📊', xlsx: '📗', docx: '📘', txt: '📃', html: '🌐' }[ext] || '📎';
        const size = f.size > 1048576 ? (f.size / 1048576).toFixed(1) + ' MB' : Math.round(f.size / 1024) + ' KB';
        const date = new Date(f.mtime * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
        const href = `${RP_API}?action=download&name=${encodeURIComponent(f.name)}` +
            (f.folder ? `&folder=${encodeURIComponent(f.folder)}` : '');
        const card = document.createElement('div');
        card.className = 'rp-doc-card';
        card.innerHTML = `
            <div class="rp-doc-icon">${icon}</div>
            <div class="rp-doc-info">
              <div class="rp-doc-name" title="${rpEsc(f.name)}">${rpEsc(f.name)}</div>
              <div class="rp-doc-meta">${size} · ${rpEsc(date)}</div>
            </div>
            <div class="rp-doc-actions">
              <a class="rp-btn-secondary" href="${href}" download="${rpEsc(f.name)}">⬇ Download</a>
              ${rpIsAdminUser ? '<button type="button" class="rp-btn-danger rp-doc-del">🗑</button>' : ''}
            </div>`;
        if (rpIsAdminUser) {
            card.querySelector('.rp-doc-del').addEventListener('click', async () => {
                if (!(await atlasConfirm({ message: `Dokumen "${f.name}" akan dihapus. Lanjutkan?` }))) return;
                try {
                    const result = await rpPost({ action: 'delete_doc', name: f.name, folder: f.folder || '' });
                    if (result.status === 'success') rpLoadDocs(true);
                    atlasToast.respond(result, 'Dokumen gagal dihapus.');
                } catch (e) { atlasToast.connectionError('menghapus dokumen'); }
            });
        }
        return card;
    }

    function folderSection(displayName, icon, folderFiles, q) {
        const visible = folderFiles.filter(f =>
            !q || (f.folder || '').toLowerCase().includes(q) || f.name.toLowerCase().includes(q));
        if (!visible.length) return null;
        const section = document.createElement('div');
        section.className = 'rp-doc-folder';
        const header = document.createElement('div');
        header.className = 'rp-doc-folder-header';
        header.innerHTML = `
            <span class="rp-doc-folder-chevron">▼</span>
            <span class="rp-doc-folder-icon">${icon}</span>
            <span class="rp-doc-folder-name">${rpEsc(displayName)}</span>
            <span class="rp-doc-folder-count">${visible.length} file${visible.length !== 1 ? 's' : ''}</span>`;
        const body = document.createElement('div');
        body.className = 'rp-doc-folder-body';
        const grid = document.createElement('div');
        grid.className = 'rp-doc-grid';
        visible.forEach(f => grid.appendChild(fileCard(f)));
        body.appendChild(grid);
        header.addEventListener('click', () => {
            const collapsed = section.classList.toggle('rp-doc-folder-collapsed');
            header.querySelector('.rp-doc-folder-chevron').textContent = collapsed ? '▶' : '▼';
        });
        section.appendChild(header);
        section.appendChild(body);
        return section;
    }

    function renderContent(query) {
        contentWrap.innerHTML = '';
        const q = (query || '').trim().toLowerCase();
        Object.keys(folderMap).sort((a, b) => a.localeCompare(b)).forEach(folder => {
            const s = folderSection(folder.replace(/_/g, ' '), '📁', folderMap[folder], q);
            if (s) contentWrap.appendChild(s);
        });
        const rootVisible = rootFiles.filter(f => !q || f.name.toLowerCase().includes(q));
        if (rootVisible.length) {
            const s = folderSection('Uncategorised', '📂', rootFiles, q);
            if (s) contentWrap.appendChild(s);
        }
        if (!contentWrap.children.length) {
            contentWrap.innerHTML = '<div class="rp-widget-empty" style="padding:24px">No documents match your search.</div>';
        }
    }

    renderContent('');
    rpEl('rpDocSearch').addEventListener('input', e => renderContent(e.target.value));
}

async function rpUploadDocs(files, folder = '') {
    for (const file of files) {
        const fd = new FormData();
        fd.append('action', 'upload_doc');
        fd.append('folder', folder);
        fd.append('file', file);
        try {
            const res = await fetch(RP_API, { method: 'POST', body: fd });
            let j = null;
            try { j = await res.json(); } catch (e) { /* respons non-JSON */ }
            atlasToast.respond(j, `Dokumen "${file.name}" gagal diunggah.`);
        } catch (e) {
            atlasToast.connectionError('mengunggah dokumen');
        }
    }
    rpLoadDocs(true);
}

// ---------- Dokumen laporan: SATU template untuk print/Save PDF, isi email, dan PDF Library ----------
// Semua gaya ditulis inline agar hasil identik di tiga jalur keluaran: dialog print browser,
// capture html2canvas/jsPDF, dan klien email (yang mengabaikan <style> maupun position:fixed).
const RP_DOC_FONT = "font-family:'Segoe UI',Arial,Helvetica,sans-serif";
const RP_DOC_WIDTH = '190mm';   // lebar area A4 dengan margin sisi 10mm

// Sumber tunggal semua keluaran: print, email, dan PDF dibuat dari doc yang sama
function rpBuildReportDoc(snips, title, generatedBy, groupFilter, accent, templateId) {
    return {
        snips,
        title: title || 'Report',
        generatedBy: generatedBy || 'Unknown',
        groupId: groupFilter || '',
        templateId: templateId || null,
        groupName: groupFilter ? (rpGroups.find(g => g.id === groupFilter)?.name || groupFilter) : 'All Areas',
        acc: accent || '#12283f',
        now: new Date().toLocaleString(undefined, { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    };
}

// Blok judul + meta, lalu satu kartu per snippet
function rpReportDocBody(doc) {
    const head = `<div style="margin-bottom:18px;padding-bottom:12px;border-bottom:2px solid ${doc.acc}">
      <div style="font-size:20px;font-weight:700;color:${doc.acc};margin-bottom:4px">${rpEsc(doc.title)}</div>
      <div style="font-size:11px;color:#6b7280">Area: <strong>${rpEsc(doc.groupName)}</strong> &nbsp;·&nbsp; By: <strong>${rpEsc(doc.generatedBy)}</strong> &nbsp;·&nbsp; ${rpEsc(doc.now)}</div>
    </div>`;
    if (!doc.snips.length) {
        return head + '<div style="border:1px solid #d7e2ec;border-radius:7px;padding:16px;font-size:12px;color:#6b7280">No snippets selected for this report.</div>';
    }
    return head + doc.snips.map(snip => `
        <div style="margin-bottom:18px;border:1px solid #d7e2ec;border-radius:7px;overflow:hidden;page-break-inside:avoid">
          <div style="background:${rpEsc(snip.color || doc.acc)};color:#ffffff;padding:7px 12px">
            <strong style="font-size:13px">${rpEsc(snip.title)}</strong>
            <span style="font-size:10px;opacity:.75;margin-left:8px">[${rpEsc(RP_FULL_TYPE_LABELS[snip.widgetType] || snip.widgetType)}]</span>
          </div>
          <div style="padding:10px 12px">${rpRenderWidgetDoc(snip)}</div>
        </div>`).join('');
}

// Dokumen untuk preview & dialog print: bar judul/footer memakai <thead>/<tfoot> tabel
// agar otomatis berulang di setiap halaman cetak tanpa menutupi isi (tanpa position:fixed).
function rpBuildReportHTML(doc) {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${rpEsc(doc.title)}</title>
<style>
  @page{size:A4;margin:0}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  html,body{height:100%;margin:0;padding:0;background:#ffffff;color:#17293c;${RP_DOC_FONT};font-size:12px;line-height:1.5}
  .rp-sheet{width:100%;height:100%;border-collapse:collapse}
  .rp-sheet>thead>tr>td,.rp-sheet>tfoot>tr>td{padding:0}
  .rp-bar{background:${doc.acc};color:#ffffff;height:14mm;padding:0 10mm;display:flex;align-items:center;justify-content:space-between;gap:12px;box-sizing:border-box}
  .rp-bar .tb-title{font-size:13pt;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rp-bar .tb-right{font-size:9pt;color:#cfe0f0;white-space:nowrap}
  .rp-body{padding:3mm 10mm 6mm;vertical-align:top}
  .rp-doc{width:${RP_DOC_WIDTH};margin:0 auto}
  .rp-foot{border-top:1px solid #d7e2ec;color:#75879c;font-size:8pt;padding:3mm 10mm 5mm;display:flex;justify-content:space-between;gap:12px;box-sizing:border-box}
</style>
</head><body>
<table class="rp-sheet" role="presentation">
  <thead><tr><td>
    <div class="rp-bar">
      <span class="tb-title">${rpEsc(doc.title)}</span>
      <span class="tb-right">ATLAS 3SIXTY | Reporting</span>
    </div>
  </td></tr></thead>
  <tfoot><tr><td>
    <div class="rp-foot">
      <span>Generated ${rpEsc(doc.now)} &nbsp;·&nbsp; By: ${rpEsc(doc.generatedBy)}</span>
      <span>Powered by ATLAS 3SIXTY</span>
    </div>
  </td></tr></tfoot>
  <tbody><tr><td class="rp-body">
    <div class="rp-doc">${rpReportDocBody(doc)}</div>
  </td></tr></tbody>
</table>
</body></html>`;
}

// Badan email: bar judul & footer menjadi blok statis, plus tombol unduh PDF
function rpBuildEmailHTML(doc, downloadUrl, expiresLabel, pdfName) {
    const bar = `<div style="background:${doc.acc};color:#ffffff;padding:11px 16px">
      <span style="font-size:15px;font-weight:700">${rpEsc(doc.title)}</span>
      <span style="float:right;font-size:11px;color:#cfe0f0">ATLAS 3SIXTY | Reporting</span>
      <div style="clear:both"></div>
    </div>`;
    const cta = downloadUrl ? `<div style="padding:14px 16px;background:#f5f8fb;border-bottom:1px solid #e5edf5">
        <a href="${rpEsc(downloadUrl)}" style="display:inline-block;background:#185c99;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:10px 18px;border-radius:6px">⬇ Download PDF</a>
        <div style="font-size:11px;color:#6b7280;margin-top:10px">Dokumen juga terlampir pada email ini (${rpEsc(pdfName || 'PDF')}). Tautan berlaku sampai ${rpEsc(expiresLabel || '30 hari ke depan')}.</div>
        <div style="font-size:11px;color:#6b7280;margin-top:4px">Jika tombol tidak berfungsi, salin tautan ini: <a href="${rpEsc(downloadUrl)}" style="color:#185c99">${rpEsc(downloadUrl)}</a></div>
      </div>` : '';
    const ftr = `<div style="border-top:1px solid #d7e2ec;padding:10px 16px;color:#75879c;font-size:11px">
      <span>Generated ${rpEsc(doc.now)} &nbsp;·&nbsp; By: ${rpEsc(doc.generatedBy)}</span>
      <span style="float:right">Powered by ATLAS 3SIXTY</span>
      <div style="clear:both"></div>
    </div>`;
    return `<div style="background:#eef3f8;padding:16px;${RP_DOC_FONT}">
  <div style="max-width:794px;margin:0 auto;background:#ffffff;color:#17293c;font-size:12px;line-height:1.5;border:1px solid #d7e2ec;border-radius:6px;overflow:hidden">
    ${bar}
    ${cta}
    <div style="padding:16px">${rpReportDocBody(doc)}</div>
    ${ftr}
  </div>
</div>`;
}

// Satu-satunya renderer isi widget — inline style, dipakai print, email, dan capture PDF
function rpRenderWidgetDoc(snip) {
    const th = 'padding:6px 8px;background:#e2eef9;color:#374151;text-align:left;border-bottom:2px solid #a9c8e8;font-size:11px;font-weight:600';
    const td = 'padding:5px 8px;border-bottom:1px solid #e5edf5;font-size:11px;vertical-align:top';
    const sBg = { open: '#fbe9e9', inprogress: '#fbf0dc', closed: '#e4f3ec' };
    const sClr = { open: '#b83a3a', inprogress: '#b9791f', closed: '#2f7d5b' };
    function chipPdf(obs) {
        const k = rpStatusKey(obs.status) || 'open';
        return `<span style="display:inline-block;padding:2px 7px;border-radius:10px;font-size:10px;font-weight:700;background:${sBg[k] || '#f5f8fb'};color:${sClr[k] || '#374151'}">${rpEsc(rpNormStatus(obs.status))}</span>`;
    }
    function obsTable(rows) {
        return `<table style="width:100%;border-collapse:collapse">
            <thead><tr>
              <th style="${th}">#</th><th style="${th}">Scene</th><th style="${th}">Title</th>
              <th style="${th}">Type</th><th style="${th}">Status</th><th style="${th}">Due</th><th style="${th}">Assigned</th>
            </tr></thead>
            <tbody>${rows.map(({ sceneTitle, obs }, i) => `<tr>
              <td style="${td}">${i + 1}</td>
              <td style="${td}">${rpEsc(sceneTitle)}</td>
              <td style="${td}">${rpEsc(obs.title || '—')}</td>
              <td style="${td}">${rpEsc(obs.type || '—')}</td>
              <td style="${td}">${chipPdf(obs)}</td>
              <td style="${td}">${rpEsc(obs.due_date || '—')}</td>
              <td style="${td}">${rpEsc(obs.pic || '—')}</td>
            </tr>`).join('')}</tbody>
          </table><div style="font-size:11px;color:#6b7280;margin-top:4px">${rows.length} record(s)</div>`;
    }
    switch (snip.widgetType) {
        case 'obs_stats': {
            const rows = rpObsRows(snip, false);
            let o = 0, ip = 0, c = 0;
            rows.forEach(({ obs }) => {
                const k = rpStatusKey(obs.status);
                if (k === 'open') o++; else if (k === 'inprogress') ip++; else if (k === 'closed') c++;
            });
            // Kartu statistik memakai tabel satu baris yang sama dengan layar/email/PDF
            return `${rpObsStatCardsHTML(rows.length, o, ip, c)}${rows.length ? '<div style="margin-top:10px">' + obsTable(rows) + '</div>' : ''}`;
        }
        case 'obs_list': {
            const rows = rpObsRows(snip, true);
            if (!rows.length) return '<em style="color:#75879c;font-size:11px">No observations match the filters.</em>';
            return obsTable(rows);
        }
        case 'tag_summary': {
            const rows = rpScenes
                .filter(s => !snip.filterScene || String(s.id) === String(snip.filterScene))
                .map(s => ({ title: s.title || '—', tags: rpTags.filter(t => String(t.scene_id) === String(s.id)).length, obs: rpObs.filter(o => String(o.scene_id) === String(s.id)).length }));
            if (!rows.length) return '<em style="color:#75879c;font-size:11px">No scenes.</em>';
            return `<table style="width:100%;border-collapse:collapse">
                <thead><tr>
                  <th style="${th}">Scene</th>
                  <th style="${th};text-align:center">Info Tags</th>
                  <th style="${th};text-align:center">Observations</th>
                </tr></thead>
                <tbody>${rows.map(r => `<tr>
                  <td style="${td}">${rpEsc(r.title)}</td>
                  <td style="${td};text-align:center">${r.tags}</td>
                  <td style="${td};text-align:center">${r.obs}</td>
                </tr>`).join('')}</tbody>
              </table>`;
        }
        case 'text_note':
            return `<div style="background:#f5f8fb;padding:10px 12px;border-radius:6px;font-size:12px;line-height:1.6">${rpEsc(snip.textBody || '').replace(/\n/g, '<br>')}</div>`;
        default:
            return '<em style="color:#75879c">Unknown type.</em>';
    }
}

// ---------- Preview iframe (iframe baru per modal, tidak ada elemen bersama) ----------
function rpShowPreview(slotId, html) {
    const slot = rpEl(slotId);
    slot.innerHTML = '';
    const frame = document.createElement('iframe');
    frame.className = 'rp-preview-iframe';
    frame.setAttribute('title', 'Report preview');
    frame.setAttribute('sandbox', '');
    frame.srcdoc = html;
    slot.appendChild(frame);
    return frame;
}

function rpFilterSnips(snips, grpId) {
    if (!grpId) return snips;
    const grp = rpGroups.find(g => g.id === grpId);
    if (!grp) return snips;
    return snips.filter(s => !s.filterScene || (grp.sceneIds || []).some(x => String(x) === String(s.filterScene)));
}

// Membuka PDF yang sama dengan unduhan di tab baru; pengguna mencetak lewat
// tombol Print pada penampil PDF agar hasilnya tidak bergantung render HTML.
async function rpOpenReportPDF(doc, statusEl) {
    // Tab dibuka saat klik (masih user gesture) supaya tidak diblokir popup.
    let win = null;
    try { win = window.open('', '_blank'); } catch (e) { win = null; }
    try {
        const { pdf, filename } = await rpRenderReportPDF(doc, statusEl);
        if (!win) {
            pdf.save(filename);
            atlasToast.success('PDF disimpan. Buka file tersebut lalu cetak dari penampil PDF (Paper A4, Actual size, Margins None).');
            return;
        }
        win.location.href = pdf.output('bloburl');
        if (statusEl) statusEl.textContent = '';
        atlasToast.success('PDF dibuka di tab baru. Gunakan tombol Print pada penampil PDF (Paper A4, Actual size, Margins None) agar hasilnya sama persis dengan unduhan.');
    } catch (e) {
        if (win) { try { win.close(); } catch (_) { /* abaikan */ } }
        throw e;
    }
}

async function rpSendEmail(currentHTML, title, emails, statusEl, afterSent, attachment) {
    if (statusEl) statusEl.textContent = 'Mengirim email…';
    try {
        const body = { action: 'send_email', to: emails, subject: title, html: currentHTML };
        if (attachment) body.attachment = attachment;
        const result = await rpPost(body);
        if (statusEl) statusEl.textContent = '';
        atlasToast.respond(result, 'Email gagal dikirim.');
        if (result.status === 'success') {
            // Riwayat email dicatat backend (action send_email) — jangan catat lagi di sini agar tidak dobel
            if (afterSent) afterSent();
        }
    } catch (e) {
        if (statusEl) statusEl.textContent = '';
        atlasToast.connectionError('mengirim email');
    }
}

// Kirim email dengan PDF dokumen yang sama: lampiran otomatis + tautan unduh di badan email
async function rpSendReportEmail(doc, emails, statusEl, withAttachment, afterSent) {
    let attachment = null;
    let downloadUrl = '';
    let expiresLabel = '';
    let pdfName = '';

    if (withAttachment) {
        try {
            const staged = await rpStageReportPDF(doc, statusEl);
            attachment = { name: staged.name, folder: staged.folder, display_name: staged.display_name };
            downloadUrl = staged.download_url || '';
            pdfName = staged.display_name || '';
            expiresLabel = staged.expires ? new Date(staged.expires).toLocaleString() : '';
        } catch (e) {
            if (statusEl) statusEl.textContent = '';
            atlasToast.warning('Lampiran PDF gagal disiapkan (' + e.message + ') — email tetap dikirim tanpa lampiran.');
        }
    }

    const html = rpBuildEmailHTML(doc, downloadUrl, expiresLabel, pdfName);
    await rpSendEmail(html, doc.title, emails, statusEl, afterSent, attachment);
}

function rpWireEmailRow(emailBtnId, rowId, btnsId, toId, doSendId, cancelId, getDoc, statusId, attachId, downloadId) {
    rpEl(emailBtnId).addEventListener('click', () => {
        const row = rpEl(rowId);
        row.style.display = row.style.display === 'none' ? 'flex' : 'none';
        const btns = rpEl(btnsId);
        btns.innerHTML = '';
        rpGroups.filter(g => (g.emails || []).length).forEach(g => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'rp-btn-secondary rp-email-group-btn';
            b.textContent = `📋 ${g.name} (${g.emails.length})`;
            b.addEventListener('click', () => {
                const cur = rpEl(toId).value.trim();
                const extra = g.emails.join(', ');
                rpEl(toId).value = cur ? cur + ', ' + extra : extra;
            });
            btns.appendChild(b);
        });
    });
    rpEl(cancelId).addEventListener('click', () => { rpEl(rowId).style.display = 'none'; });
    rpEl(doSendId).addEventListener('click', async () => {
        const to = rpEl(toId).value.trim().split(',').map(e => e.trim()).filter(Boolean);
        if (!to.length) { atlasToast.warning('Isi minimal satu alamat email penerima.'); return; }
        await rpSendReportEmail(getDoc(), to, rpEl(statusId), rpEl(attachId).checked, () => { rpEl(rowId).style.display = 'none'; });
    });
    rpEl(downloadId)?.addEventListener('click', async () => {
        const doc = getDoc();
        try {
            const fname = await rpDownloadReportPDF(doc, rpEl(statusId));
            atlasToast.success('PDF laporan berhasil diunduh.');
            rpLogAction('print', doc.title, [], fname);
        } catch (e) { /* toast sudah menampilkan penyebabnya */ }
    });
}

// ---------- PDF generation ----------
async function rpLoadPdfLibs() {
    if (window.html2canvas && window.jspdf) return;
    await new Promise((resolve, reject) => {
        let loaded = 0;
        const done = () => { if (++loaded === 2) resolve(); };
        ['lib/html2canvas.min.js', 'lib/jspdf.umd.min.js'].forEach(src => {
            if ((src.includes('html2canvas') && window.html2canvas) ||
                (src.includes('jspdf') && window.jspdf)) { done(); return; }
            const s = document.createElement('script');
            s.src = src; s.onload = done;
            s.onerror = () => reject(new Error('Failed to load ' + src));
            document.head.appendChild(s);
        });
    });
}

async function rpPostForm(fd) {
    let j = null;
    try {
        const res = await fetch(RP_API, { method: 'POST', body: fd });
        try { j = await res.json(); } catch (e) { /* respons non-JSON */ }
    } catch (e) { /* koneksi */ }
    return j || { status: 'error', message: 'Koneksi ke server laporan gagal.' };
}

// Nama file & folder tujuan dokumen (dipakai unduhan, Library, dan lampiran email)
function rpReportFileNames(doc, templateId) {
    const dateStr = new Date().toISOString().slice(0, 10);
    const safeGrp = doc.groupName !== 'All Areas' ? doc.groupName.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 20) + '_' : '';
    const safeTtl = doc.title.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 40);
    let folderName = '';
    if (templateId) {
        const tpl = rpTemplates.find(t => t.id === templateId);
        if (tpl) folderName = tpl.name.replace(/[^a-zA-Z0-9 \-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    }
    if (!folderName && doc.title) {
        folderName = doc.title.replace(/[^a-zA-Z0-9 \-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    }
    return { filename: safeGrp + safeTtl + '_' + dateStr + '.pdf', folderName };
}

// Warna aksen laporan (#rrggbb) -> komponen RGB untuk jsPDF
function rpAccentRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return [18, 40, 63];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Render dokumen yang sama menjadi PDF A4: konten via html2canvas, header/footer digambar vector
async function rpRenderReportPDF(doc, statusEl) {
    if (statusEl) statusEl.textContent = 'Membuat PDF…';
    try {
        await rpLoadPdfLibs();
    } catch (e) {
        if (statusEl) statusEl.textContent = '';
        atlasToast.error('Gagal memuat pustaka PDF: ' + e.message);
        e.toastShown = true;
        throw e;
    }

    // Lebar 718px = 190mm @96dpi, sama dengan .rp-doc pada halaman print
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;left:-9999px;top:0;width:718px;box-sizing:border-box;background:#ffffff;padding:16px 0 22px;'
        + RP_DOC_FONT + ';font-size:12px;color:#17293c;line-height:1.5';
    wrap.innerHTML = rpReportDocBody(doc);

    document.body.appendChild(wrap);
    await new Promise(r => setTimeout(r, 200));

    try {
        const canvas = await html2canvas(wrap, { scale: 1.5, backgroundColor: '#ffffff', useCORS: false, logging: false });

        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const W = pdf.internal.pageSize.getWidth();
        const H = pdf.internal.pageSize.getHeight();

        const HDR_H = 14;
        const FTR_Y = H - 7;
        const MARGIN_X = 10;
        const CONTENT_TOP = HDR_H + 3;
        const CONTENT_H = FTR_Y - CONTENT_TOP - 5;

        const pageW = W - MARGIN_X * 2;
        const scale = canvas.width / pageW;
        const totalH = canvas.height / scale;

        let yPos = 0;
        while (yPos < totalH) {
            if (yPos > 0) pdf.addPage();
            const srcY = yPos * scale;
            const srcH = Math.min(CONTENT_H * scale, canvas.height - srcY);
            const tmp = document.createElement('canvas');
            tmp.width = canvas.width;
            tmp.height = Math.ceil(srcH);
            tmp.getContext('2d').drawImage(canvas, 0, srcY, canvas.width, srcH, 0, 0, canvas.width, srcH);
            pdf.addImage(tmp.toDataURL('image/jpeg', 0.9), 'JPEG', MARGIN_X, CONTENT_TOP, pageW, srcH / scale);
            yPos += CONTENT_H;
        }

        const pageCount = pdf.getNumberOfPages();
        const [ar, ag, ab] = rpAccentRgb(doc.acc);
        for (let p = 1; p <= pageCount; p++) {
            pdf.setPage(p);
            pdf.setFillColor(ar, ag, ab);
            pdf.rect(0, 0, W, HDR_H, 'F');
            pdf.setFontSize(13); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(255, 255, 255);
            pdf.text(doc.title, MARGIN_X, 9.5);
            pdf.setFontSize(9); pdf.setFont('helvetica', 'normal');
            pdf.text('ATLAS 3SIXTY | Reporting', W - MARGIN_X, 9.5, { align: 'right' });

            pdf.setFontSize(8); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(123, 139, 150);
            pdf.text(`Page ${p} of ${pageCount}  |  Generated ${doc.now}`, W / 2, FTR_Y, { align: 'center' });
            pdf.text('Powered by ATLAS 3SIXTY', W - MARGIN_X, FTR_Y, { align: 'right' });
        }

        return { pdf, ...rpReportFileNames(doc, doc.templateId) };
    } catch (e) {
        if (statusEl) statusEl.textContent = '';
        if (!e.toastShown) atlasToast.error('PDF gagal dibuat: ' + e.message);
        throw e;
    } finally {
        wrap.remove();
    }
}

// Unduh PDF ke perangkat pengguna — tanpa menyimpan apa pun di server
async function rpDownloadReportPDF(doc, statusEl) {
    const { pdf, filename } = await rpRenderReportPDF(doc, statusEl);
    pdf.save(filename);
    if (statusEl) statusEl.textContent = '';
    return filename;
}

// Simpan PDF ke Document Library (endpoint upload_doc — hanya admin)
async function rpSavePDFToLibrary(doc, statusEl) {
    const { pdf, filename, folderName } = await rpRenderReportPDF(doc, statusEl);
    if (statusEl) statusEl.textContent = 'Menyimpan ke Document Library…';
    const fd = new FormData();
    fd.append('action', 'upload_doc');
    fd.append('folder', folderName);
    fd.append('file', pdf.output('blob'), filename);
    const j = await rpPostForm(fd);
    if (statusEl) statusEl.textContent = '';
    atlasToast.respond(j, 'PDF gagal disimpan ke Document Library.');
    if (j.status !== 'success') return null;
    return j.data.name;
}

// Simpan PDF di server khusus untuk lampiran email → {name, folder, display_name, download_url, expires}
async function rpStageReportPDF(doc, statusEl) {
    const { pdf, filename, folderName } = await rpRenderReportPDF(doc, statusEl);
    if (statusEl) statusEl.textContent = 'Menyiapkan lampiran PDF…';
    const fd = new FormData();
    fd.append('action', 'save_report_pdf');
    fd.append('folder', folderName);
    fd.append('display_name', filename);
    fd.append('file', pdf.output('blob'), filename);
    const j = await rpPostForm(fd);
    if (j.status !== 'success') {
        const err = new Error(j.message || 'Lampiran PDF gagal disiapkan.');
        err.toastShown = true;
        atlasToast.error(err.message);
        throw err;
    }
    return j.data;
}

// ---------- Preview & Send modal (global) ----------
function rpOpenPreviewModal() {
    const groupOpts = ['<option value="">All Areas (no group filter)</option>',
        ...rpGroups.map(g => `<option value="${rpEsc(g.id)}">${rpEsc(g.name)}</option>`)].join('');
    const templateOpts = ['<option value="">All Snippets (no template)</option>',
        ...rpTemplates.map(t => `<option value="${rpEsc(t.id)}">${rpEsc(t.name)}</option>`)].join('');

    const overlay = document.createElement('div');
    overlay.className = 'rp-modal-overlay rp-preview-overlay';
    overlay.innerHTML = `
        <div class="rp-modal rp-preview-modal">
          <div class="rp-modal-header">
            <span>👁 Preview &amp; Send Report</span>
            <button type="button" class="rp-modal-close">✕</button>
          </div>
          <div class="rp-modal-body">
            <div class="rp-form-row">
              <div class="rp-field"><label>Report Title</label>
                <input type="text" id="rpPrevTitle" value="Inspection Report – ${rpEsc(new Date().toLocaleDateString())}" /></div>
              <div class="rp-field"><label>Report Template</label><select id="rpPrevTemplate">${templateOpts}</select></div>
              <div class="rp-field"><label>Filter by Group / Area</label><select id="rpPrevGroup">${groupOpts}</select></div>
            </div>
            <div class="rp-action-row">
              <button type="button" class="rp-btn-primary" id="rpPrevGenerate">🔄 Generate Preview</button>
              <button type="button" class="rp-btn-secondary" id="rpPrevPrint">🖨 Print / Save PDF</button>
              <button type="button" class="rp-btn-secondary" id="rpPrevSaveLib">💾 Save as PDF to Library</button>
              <button type="button" class="rp-btn-success" id="rpPrevSendEmail">📧 Send Email</button>
            </div>
            <div id="rpPrevEmailRow" style="display:none">
              <label>Send to (email addresses):</label>
              <div class="rp-email-group-btns" id="rpPrevGroupBtns"></div>
              <input type="text" id="rpPrevEmailTo" placeholder="or type comma-separated emails" />
              <div class="rp-email-options">
                <label class="rp-check-label"><input type="checkbox" id="rpPrevAttach" checked /> 📎 Lampirkan PDF + tautan unduh di email</label>
                <button type="button" class="rp-btn-secondary" id="rpPrevDownload">⬇ Download PDF</button>
              </div>
              <div class="rp-action-row">
                <button type="button" class="rp-btn-primary" id="rpPrevDoSend">📤 Send Now</button>
                <button type="button" class="rp-btn-secondary" id="rpPrevCancelSend">Cancel</button>
              </div>
            </div>
            <div id="rpPrevStatus" class="rp-status-line"></div>
            <div id="rpPrevFrame" class="rp-preview-frame"></div>
          </div>
        </div>`;
    rpEl('rpModalMount').appendChild(overlay);

    const close = () => overlay.remove();
    overlay.querySelector('.rp-modal-close').addEventListener('click', close);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

    // makeDoc() membaca input saat tombol ditekan, jadi aksi selalu memakai
    // judul/template/group terkini — bukan snapshot saat preview pertama dibuat.
    function makeDoc() {
        const title = rpEl('rpPrevTitle').value.trim() || 'Report';
        const tplId = rpEl('rpPrevTemplate').value;
        const grpId = rpEl('rpPrevGroup').value;
        let snips = rpSnippets.slice();
        if (tplId) {
            const tpl = rpTemplates.find(t => t.id === tplId);
            if (tpl) snips = snips.filter(s => (tpl.snippetIds || []).includes(s.id));
        }
        snips = rpFilterSnips(snips, grpId);
        return rpBuildReportDoc(snips, title, rpUser, grpId,
            rpTemplates.find(t => t.id === tplId)?.color, tplId || null);
    }

    function buildAndPreview() {
        const doc = makeDoc();
        rpShowPreview('rpPrevFrame', rpBuildReportHTML(doc));
        const tplId = rpEl('rpPrevTemplate').value;
        const tplLabel = tplId ? (rpTemplates.find(t => t.id === tplId)?.name || '') : '';
        const hint = tplLabel ? ` (template: ${tplLabel})` : '';
        rpEl('rpPrevStatus').textContent = `Preview showing ${doc.snips.length} snippet(s)${hint}.`;
    }

    rpEl('rpPrevGenerate').addEventListener('click', buildAndPreview);
    ['rpPrevTitle', 'rpPrevTemplate', 'rpPrevGroup'].forEach(id => rpEl(id).addEventListener('change', buildAndPreview));
    buildAndPreview();

    rpEl('rpPrevPrint').addEventListener('click', async () => {
        try { await rpOpenReportPDF(makeDoc(), rpEl('rpPrevStatus')); } catch (e) { /* toast sudah ditampilkan */ }
    });

    rpEl('rpPrevSaveLib').addEventListener('click', async () => {
        const doc = makeDoc();
        const fname = await rpSavePDFToLibrary(doc, rpEl('rpPrevStatus'));
        if (fname) rpLogAction('save', doc.title, [], fname);
    });

    rpWireEmailRow('rpPrevSendEmail', 'rpPrevEmailRow', 'rpPrevGroupBtns', 'rpPrevEmailTo',
        'rpPrevDoSend', 'rpPrevCancelSend', makeDoc, 'rpPrevStatus', 'rpPrevAttach', 'rpPrevDownload');
}

// ---------- Template-specific report modal ----------
function rpOpenTemplateReportModal(tpl) {
    const tplSnips = rpSnippets.filter(s => (tpl.snippetIds || []).includes(s.id));
    const groupOpts = ['<option value="">All Areas</option>',
        ...rpGroups.map(g => `<option value="${rpEsc(g.id)}">${rpEsc(g.name)}</option>`)].join('');
    const accentColor = tpl.color || '#1d6fb8';

    const overlay = document.createElement('div');
    overlay.className = 'rp-modal-overlay rp-preview-overlay';
    overlay.innerHTML = `
        <div class="rp-modal rp-preview-modal">
          <div class="rp-modal-header" style="border-left:5px solid ${rpEsc(accentColor)}">
            <span>📋 ${rpEsc(tpl.name)}</span>
            <button type="button" class="rp-modal-close">✕</button>
          </div>
          <div class="rp-modal-body">
            <div class="rp-tpl-report-meta">
              <div class="rp-field" style="flex:1"><label>Report Title</label>
                <input type="text" id="rpTplRepTitle" value="${rpEsc(tpl.name)} – ${rpEsc(new Date().toLocaleDateString())}" /></div>
              <div class="rp-field"><label>Filter by Area / Group</label><select id="rpTplRepGroup">${groupOpts}</select></div>
            </div>
            <div class="rp-tpl-snip-summary">
              <span class="rp-summary-label">Snippets in this template:</span>
              <div class="rp-tpl-snip-list">${tplSnips.length
                  ? tplSnips.map(s => `<span class="rp-scene-chip">${rpEsc(s.title)}</span>`).join('')
                  : '<span class="rp-none">No snippets assigned to this template.</span>'}</div>
            </div>
            <div class="rp-action-row">
              <button type="button" class="rp-btn-primary" id="rpTplRepGenerate">🔄 Generate Preview</button>
              <button type="button" class="rp-btn-secondary" id="rpTplRepPrint">🖨 Print / Save PDF</button>
              <button type="button" class="rp-btn-secondary" id="rpTplRepSaveLib">💾 Save to Library</button>
              <button type="button" class="rp-btn-success" id="rpTplRepEmail">📧 Send Email</button>
            </div>
            <div id="rpTplRepEmailRow" style="display:none">
              <label>Send to (email addresses):</label>
              <div class="rp-email-group-btns" id="rpTplRepGroupBtns"></div>
              <input type="text" id="rpTplRepEmailTo" placeholder="or type comma-separated emails" />
              <div class="rp-email-options">
                <label class="rp-check-label"><input type="checkbox" id="rpTplRepAttach" checked /> 📎 Lampirkan PDF + tautan unduh di email</label>
                <button type="button" class="rp-btn-secondary" id="rpTplRepDownload">⬇ Download PDF</button>
              </div>
              <div class="rp-action-row">
                <button type="button" class="rp-btn-primary" id="rpTplRepDoSend">📤 Send Now</button>
                <button type="button" class="rp-btn-secondary" id="rpTplRepCancelSend">Cancel</button>
              </div>
            </div>
            <div id="rpTplRepStatus" class="rp-status-line"></div>
            <div id="rpTplRepFrame" class="rp-preview-frame"></div>
          </div>
        </div>`;
    rpEl('rpModalMount').appendChild(overlay);

    const close = () => overlay.remove();
    overlay.querySelector('.rp-modal-close').addEventListener('click', close);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

    function makeDoc() {
        const title = rpEl('rpTplRepTitle').value.trim() || tpl.name;
        const grpId = rpEl('rpTplRepGroup').value;
        return rpBuildReportDoc(rpFilterSnips(tplSnips.slice(), grpId), title, rpUser, grpId, tpl.color, tpl.id);
    }

    function buildPreview() {
        const doc = makeDoc();
        rpShowPreview('rpTplRepFrame', rpBuildReportHTML(doc));
        rpEl('rpTplRepStatus').textContent = `Preview: ${doc.snips.length} snippet(s) · Template: ${tpl.name}`;
    }

    rpEl('rpTplRepGenerate').addEventListener('click', buildPreview);
    ['rpTplRepTitle', 'rpTplRepGroup'].forEach(id => rpEl(id).addEventListener('change', buildPreview));
    buildPreview();

    rpEl('rpTplRepPrint').addEventListener('click', async () => {
        try { await rpOpenReportPDF(makeDoc(), rpEl('rpTplRepStatus')); } catch (e) { /* toast sudah ditampilkan */ }
    });

    rpEl('rpTplRepSaveLib').addEventListener('click', async () => {
        const doc = makeDoc();
        const fname = await rpSavePDFToLibrary(doc, rpEl('rpTplRepStatus'));
        if (fname) rpLogAction('save', doc.title, [], fname);
    });

    rpWireEmailRow('rpTplRepEmail', 'rpTplRepEmailRow', 'rpTplRepGroupBtns', 'rpTplRepEmailTo',
        'rpTplRepDoSend', 'rpTplRepCancelSend', makeDoc, 'rpTplRepStatus', 'rpTplRepAttach', 'rpTplRepDownload');
}

// ---------- Email config modal ----------
async function rpOpenEmailConfigModal() {
    if (!rpIsAdminUser) { atlasToast.warning('Hanya admin yang dapat membuka pengaturan email.'); return; }
    let cfg = {};
    try { cfg = await rpGet('email_config'); } catch (e) { /* pakai default */ }

    const overlay = document.createElement('div');
    overlay.className = 'rp-modal-overlay';
    overlay.innerHTML = `
        <div class="rp-modal rp-modal-narrow">
          <div class="rp-modal-header">
            <span>⚙ SMTP Email Settings</span>
            <button type="button" class="rp-modal-close">✕</button>
          </div>
          <div class="rp-modal-body">
            <p class="rp-hint">Configure SMTP to enable sending reports by email. Credentials are stored server-side only.
            <em>Gmail: Host <code>smtp.gmail.com</code>, Port <code>587</code> (STARTTLS), Password = App Password 16 karakter (bukan password akun). Klik Save Settings sebelum Test Connection.</em></p>
            <div class="rp-form-row">
              <div class="rp-field"><label>SMTP Host</label><input type="text" id="cfgHost" value="${rpEsc(cfg.smtp_host || '')}" placeholder="smtp.gmail.com" /></div>
              <div class="rp-field rp-field-port"><label>Port</label><input type="number" id="cfgPort" value="${cfg.smtp_port || 587}" /></div>
            </div>
            <div class="rp-form-row">
              <div class="rp-field"><label>Username / Email</label><input type="text" id="cfgUser" value="${rpEsc(cfg.smtp_user || '')}" /></div>
              <div class="rp-field"><label>Password</label><input type="password" id="cfgPass" value="" placeholder="${cfg.hasPassword ? 'existing password saved — leave blank to keep' : 'leave blank to keep existing'}" /></div>
            </div>
            <div class="rp-form-row">
              <div class="rp-field"><label>From Address</label><input type="text" id="cfgFrom" value="${rpEsc(cfg.smtp_from || '')}" placeholder="optional, defaults to username" /></div>
              <div class="rp-field rp-field-tls"><label class="rp-check-label"><input type="checkbox" id="cfgTls" ${cfg.use_tls !== false ? 'checked' : ''} /> Use STARTTLS</label></div>
            </div>
            <div class="rp-form-row">
              <div class="rp-field"><label>Public Base URL (untuk tautan unduh di email)</label>
                <input type="text" id="cfgBase" value="${rpEsc(cfg.public_base || '')}" placeholder="kosong = ikut alamat yang dibuka sekarang" /></div>
            </div>
            <p class="rp-hint">Isi dengan alamat aplikasi yang bisa dijangkau penerima email, mis. <code>https://atlas.pertamina.local</code>.
              Bila kosong, tautan memakai host dari request saat kirim (di server lokal link hanya berlaku di jaringan yang sama).</p>
            <div id="cfgStatus" class="rp-status-line"></div>
          </div>
          <div class="rp-modal-footer">
            <button type="button" class="rp-btn-primary" id="cfgSave">Save Settings</button>
            <button type="button" class="rp-btn-secondary" id="cfgTest">Test Connection</button>
            <button type="button" class="rp-btn-secondary" id="cfgCancel">Cancel</button>
          </div>
        </div>`;
    rpEl('rpModalMount').appendChild(overlay);

    const close = () => overlay.remove();
    overlay.querySelector('.rp-modal-close').addEventListener('click', close);
    overlay.querySelector('#cfgCancel').addEventListener('click', close);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

    function getCfg() {
        return {
            smtp_host: rpEl('cfgHost').value.trim(),
            smtp_port: parseInt(rpEl('cfgPort').value) || 587,
            smtp_user: rpEl('cfgUser').value.trim(),
            smtp_password: rpEl('cfgPass').value,
            smtp_from: rpEl('cfgFrom').value.trim(),
            public_base: rpEl('cfgBase').value.trim(),
            use_tls: rpEl('cfgTls').checked
        };
    }

    rpEl('cfgSave').addEventListener('click', async () => {
        const st = rpEl('cfgStatus');
        st.textContent = 'Menyimpan…';
        try {
            const result = await rpPost({ action: 'save_email_config', config: getCfg() });
            st.textContent = '';
            atlasToast.respond(result, 'Konfigurasi email gagal disimpan.');
        } catch (e) {
            st.textContent = '';
            atlasToast.connectionError('menyimpan konfigurasi email');
        }
    });

    rpEl('cfgTest').addEventListener('click', async () => {
        const to = await atlasPrompt({
            title: 'Kirim email uji',
            message: 'Pesan uji SMTP akan dikirim ke alamat berikut.',
            label: 'Alamat email tujuan',
            inputType: 'email',
            value: rpEl('cfgUser').value.trim(),
            confirmText: 'Kirim'
        });
        if (!to || !to.trim()) return;
        rpSendEmail('<p>ATLAS 3SIXTY SMTP test — mail() berjalan.</p>', 'ATLAS SMTP Test', [to.trim()], rpEl('cfgStatus'));
    });
}

// ---------- History ----------
async function rpRenderHistory() {
    const list = rpEl('rpHistoryList');
    const empty = rpEl('rpHistoryEmpty');
    list.innerHTML = '<div class="rp-doc-loading">Loading history…</div>';
    empty.classList.add('hidden');
    let log;
    try {
        log = await rpGet('log');
    } catch (e) {
        list.innerHTML = `<div class="rp-widget-empty" style="padding:32px">Failed to load history: ${rpEsc(e.message)}</div>`;
        return;
    }
    list.innerHTML = '';
    if (!log.length) { empty.classList.remove('hidden'); return; }
    const table = document.createElement('table');
    table.className = 'rp-history-table';
    table.innerHTML = '<thead><tr><th>Date / Time</th><th>User</th><th>Action</th><th>Report Title</th><th>Recipients / File</th></tr></thead>';
    const tbody = document.createElement('tbody');
    log.forEach(e => {
        const dt = new Date(e.timestamp).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const icon = { save: '💾', email: '📧', print: '🖨' }[e.action] || '📋';
        const dest = e.action === 'email'
            ? [(e.recipients || ''), (e.file_name || 'Lampiran: tidak ada')].filter(x => x).join(' · ')
            : (e.file_name || '—');
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="rp-hist-time">${rpEsc(dt)}</td>
            <td>${rpEsc(e.user || '—')}</td>
            <td>${icon} ${rpEsc(e.action)}</td>
            <td>${rpEsc(e.report_title || '—')}</td>
            <td class="rp-hist-dest">${rpEsc(dest)}</td>`;
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    list.appendChild(table);
}

// ---------- Wiring ----------
document.addEventListener('DOMContentLoaded', () => {
    const panel = rpEl('panelReports');
    if (!panel) return;
    rpIsAdminUser = panel.dataset.admin === '1';
    rpUser = panel.dataset.user || 'Unknown';

    document.querySelectorAll('.rpTab').forEach(btn =>
        btn.addEventListener('click', () => rpSwitchTab(btn.dataset.tab)));

    rpEl('rpSearch')?.addEventListener('input', rpApplyToolbarSearch);
    Object.values(rpSearchTargets).forEach(id => {
        const el = rpEl(id);
        if (el) new MutationObserver(rpApplyToolbarSearch).observe(el, { childList: true });
    });

    rpEl('rpBtnAdd')?.addEventListener('click', () => {
        if (rpActiveTab === 'Snippets') rpOpenSnippetModal();
        else if (rpActiveTab === 'Templates') rpOpenTemplateModal();
        else if (rpActiveTab === 'Groups') rpOpenGroupForm();
        else if (rpActiveTab === 'Docs') rpEl('rpDocDropInput').click();
    });
    rpEl('rpBtnPreview')?.addEventListener('click', () => rpOpenPreviewModal());
    rpEl('rpBtnEmailCfg')?.addEventListener('click', () => rpOpenEmailConfigModal());

    rpEl('rpBtnSaveGroup')?.addEventListener('click', async () => {
        const name = rpEl('rpGrpName').value.trim();
        if (!name) { atlasToast.warning('Nama grup wajib diisi.'); return; }
        if (rpEditingGroupId && !rpFormDirty(rpEl('rpGroupForm'), rpGroupBaseline)) { atlasToast.noChange(); return; }
        const grp = {
            id: rpEditingGroupId || ('grp_' + Date.now()),
            name,
            description: rpEl('rpGrpDesc').value.trim(),
            color: rpPickColor(rpEl('rpGrpColorPicker'), RP_PRESET_COLORS[0]),
            sceneIds: Array.from(document.querySelectorAll('#rpGrpSceneList input:checked')).map(i => i.value),
            emails: rpEl('rpGrpEmails').value.trim().split(',').map(e => e.trim()).filter(Boolean)
        };
        try {
            const result = await rpPersist('group', grp);
            if (result.status === 'success') {
                rpPut(rpGroups, grp);
                rpRenderGroups();
                rpGroupBaseline = null;
            }
            atlasToast.respond(result, 'Grup laporan gagal disimpan.');
        } catch (e) { atlasToast.connectionError('menyimpan grup laporan'); }
    });
    rpEl('rpBtnCancelGroup')?.addEventListener('click', () => {
        rpEl('rpGroupForm').classList.add('hidden');
        rpEditingGroupId = null;
        rpGroupBaseline = null;
    });

    const dz = rpEl('rpDocDropZone');
    const dzi = rpEl('rpDocDropZoneInput');
    dz?.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('rp-doc-drag'); });
    dz?.addEventListener('dragleave', () => dz.classList.remove('rp-doc-drag'));
    dz?.addEventListener('drop', e => {
        e.preventDefault(); dz.classList.remove('rp-doc-drag');
        const files = Array.from(e.dataTransfer.files);
        if (files.length) rpUploadDocs(files);
    });
    dzi?.addEventListener('change', e => {
        if (e.target.files.length) rpUploadDocs(Array.from(e.target.files));
        e.target.value = '';
    });
    rpEl('rpDocDropInput')?.addEventListener('change', e => {
        if (e.target.files.length) rpUploadDocs(Array.from(e.target.files));
        e.target.value = '';
    });

    // Muat data setiap kali tab Reports dibuka
    rpEl('tabReports')?.addEventListener('click', rpActivate);
});
