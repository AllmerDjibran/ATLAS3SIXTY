// ==========================================
// PENCARIAN TAG & OBSERVATION REALTIME DI VIEWER
// Dependensi: utils.js (escapeHtml), pannellum-viewer.js (viewer, scenesData),
//             nav-link-management.js (findSceneById, showSceneInViewer),
//             tag-management.js (openTagPopup), observation-management.js (viewObservationInViewer)
// Backend: tagController.php?all=1, observationController.php (GET semua)
// ==========================================

const VTS_CACHE_TTL_MS = 30000;
let vtsTags = null;
let vtsObservations = null;
let vtsFetchedAt = 0;

function vtsEl(id) { return document.getElementById(id); }

function vtsInvalidateCache() {
    vtsFetchedAt = 0;
}

async function vtsEnsureData() {
    if (vtsTags && vtsObservations && (Date.now() - vtsFetchedAt) < VTS_CACHE_TTL_MS) return;

    const [tagRes, obsRes] = await Promise.all([
        fetch('tagController.php?all=1').then(r => r.json()),
        fetch('observationController.php').then(r => r.json())
    ]);
    vtsTags = (tagRes.status === 'success' ? tagRes.data : []) || [];
    vtsObservations = (obsRes.status === 'success' ? obsRes.data : []) || [];
    vtsFetchedAt = Date.now();
}

function vtsMatchTags(q) {
    const out = [];
    for (const tag of vtsTags) {
        const haystack = [tag.label, tag.description, tag.equipment_id, tag.manufacturer,
                          tag.model, tag.location, tag.scene_title]
            .filter(Boolean).join(' ').toLowerCase();
        if (haystack.includes(q)) out.push(tag);
    }
    return out;
}

function vtsMatchObservations(q) {
    const out = [];
    for (const o of vtsObservations) {
        const haystack = [o.title, o.description, o.type_name, o.type, o.pic, o.scene_title]
            .filter(Boolean).join(' ').toLowerCase();
        if (haystack.includes(q)) out.push(o);
    }
    return out;
}

function vtsCloseResults() {
    const results = vtsEl('tagSearchResults');
    if (results) { results.classList.add('hidden'); results.innerHTML = ''; }
}

function vtsGoToTag(tag) {
    const scene = typeof findSceneById === 'function' ? findSceneById(tag.scene_id) : null;
    if (!scene) return;

    const tabViewer = vtsEl('tabViewer');
    if (tabViewer) tabViewer.click();

    const go = () => {
        if (viewer && Number.isFinite(parseFloat(tag.yaw))) viewer.setYaw(parseFloat(tag.yaw), true);
        if (viewer && Number.isFinite(parseFloat(tag.pitch))) viewer.setPitch(parseFloat(tag.pitch), true);
        const live = window._atlasTagRegistry[tag.scene_id + '::' + tag.id] || tag;
        setTimeout(() => openTagPopup(live), 300);
    };

    if (typeof viewerSceneId !== 'undefined' && String(viewerSceneId) === String(tag.scene_id) && viewer) {
        go();
    } else if (typeof showSceneInViewer === 'function') {
        showSceneInViewer(scene, tag.yaw, tag.pitch);
        setTimeout(go, 400);
    }
}

function vtsRenderResults(query) {
    const results = vtsEl('tagSearchResults');
    const clearBtn = vtsEl('tagSearchClear');
    if (!results) return;

    const q = query.trim().toLowerCase();
    clearBtn.classList.toggle('hidden', !q);
    if (!q) { vtsCloseResults(); return; }

    const tagHits = vtsMatchTags(q);
    const obsHits = vtsMatchObservations(q);
    const matches = [
        ...tagHits.map(t => ({ kind: 'tag', item: t })),
        ...obsHits.map(o => ({ kind: 'obs', item: o }))
    ];

    results.innerHTML = '';
    if (!matches.length) {
        results.innerHTML = '<div class="search-no-result">Tidak ada hasil.</div>';
        results.classList.remove('hidden');
        return;
    }

    matches.slice(0, 40).forEach(({ kind, item }) => {
        const el = document.createElement('div');
        el.className = 'search-result-item';

        if (kind === 'tag') {
            el.innerHTML =
                `<span class="search-result-icon">${escapeHtml(item.icon || '📌')}</span>` +
                `<span class="search-result-body">` +
                    `<span class="search-result-label">${escapeHtml(item.label || '(tanpa label)')}</span>` +
                    `<span class="search-result-scene">📍 ${escapeHtml(item.scene_title || item.scene_code || '')}</span>` +
                `</span>` +
                `<span class="search-result-arrow">→</span>`;
            el.addEventListener('click', () => {
                const input = vtsEl('tagSearchInput');
                input.value = ''; clearBtn.classList.add('hidden'); vtsCloseResults();
                vtsGoToTag(item);
            });
        } else {
            el.innerHTML =
                `<span class="search-result-icon">🔍</span>` +
                `<span class="search-result-body">` +
                    `<span class="search-result-label">${escapeHtml(item.title || '(tanpa judul)')}</span>` +
                    `<span class="search-result-scene">📍 ${escapeHtml(item.scene_title || '')} · ${escapeHtml(item.type_name || item.type || '')} · ${escapeHtml(item.status || '')}</span>` +
                `</span>` +
                `<span class="search-result-arrow">→</span>`;
            el.addEventListener('click', () => {
                const input = vtsEl('tagSearchInput');
                input.value = ''; clearBtn.classList.add('hidden'); vtsCloseResults();
                viewObservationInViewer(item);
            });
        }
        results.appendChild(el);
    });

    if (matches.length > 40) {
        const more = document.createElement('div');
        more.className = 'search-more';
        more.textContent = `+ ${matches.length - 40} hasil lain — persempit pencarian`;
        results.appendChild(more);
    }
    results.classList.remove('hidden');
}

document.addEventListener('DOMContentLoaded', () => {
    const input = vtsEl('tagSearchInput');
    if (!input) return;
    const clearBtn = vtsEl('tagSearchClear');

    let debounceId = null;
    input.addEventListener('input', () => {
        clearTimeout(debounceId);
        debounceId = setTimeout(() => {
            const q = input.value.trim().toLowerCase();
            if (!q) { vtsCloseResults(); return; }
            vtsEnsureData()
                .then(() => vtsRenderResults(input.value))
                .catch(err => console.error('Pencarian gagal:', err));
        }, 250);
    });

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { input.value = ''; clearBtn.classList.add('hidden'); vtsCloseResults(); }
    });

    clearBtn.addEventListener('click', () => {
        input.value = ''; clearBtn.classList.add('hidden'); vtsCloseResults(); input.focus();
    });

    document.addEventListener('click', (e) => {
        if (!vtsEl('tagSearchBar')?.contains(e.target)) vtsCloseResults();
    });

    // Muat ulang data saat tab Viewer dibuka agar hasil selalu segar
    const tabViewer = vtsEl('tabViewer');
    if (tabViewer) tabViewer.addEventListener('click', vtsInvalidateCache);
});
