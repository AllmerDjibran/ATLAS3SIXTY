// ==========================================
// DASHBOARD (KPI + chart, layout mengikuti AssetVerse dashboardWrap)
// Tanpa library chart: bar = div flexbox, ring = SVG stroke-dasharray.
// Backend: dashboardController.php (GET, user approved; blok user hanya utk admin)
// ==========================================

let dashLoaded = false;
let dashLoading = false;
let dashLoadedAt = 0;
const DASH_TTL_MS = 20000; // pindah tab bolak-balik tidak perlu query agregat ulang

function dashEl(id) { return document.getElementById(id); }

function dashKpiCard(icon, label, value, sub, accent) {
    return `<div class="dash-kpi"${accent ? ` style="--kpi-accent:${accent}"` : ''}>
        <div class="dash-kpi-icon">${icon}</div>
        <div class="dash-kpi-value">${value}</div>
        <div class="dash-kpi-label">${label}</div>
        ${sub ? `<div class="dash-kpi-sub">${sub}</div>` : ''}
    </div>`;
}

function dashBarChart(title, items) {
    const max = items.length ? Math.max(...items.map(i => i.value), 1) : 1;
    const rows = items.map(i => `
        <div class="dash-bar-row">
            <span class="dash-bar-label" title="${escapeHtml(i.name)}">${escapeHtml(i.name)}</span>
            <span class="dash-bar-track"><span class="dash-bar-fill" style="width:${(i.value / max * 100).toFixed(1)}%"></span></span>
            <span class="dash-bar-value">${i.value}</span>
        </div>`).join('');
    return `${title ? `<h5 class="dash-card-title">${title}</h5>` : ''}${rows || '<div class="dash-empty">Belum ada data.</div>'}`;
}

function dashRingChart(title, items, colorMap) {
    const total = items.reduce((s, i) => s + i.value, 0);
    if (!total) {
        return `<div class="dash-empty">Belum ada data.</div>`;
    }
    const R = 54, C = 2 * Math.PI * R;
    let offset = 0;
    const segments = items.filter(i => i.value > 0).map(i => {
        const len = (i.value / total) * C;
        const color = (colorMap && colorMap[i.name]) || 'var(--brand)';
        const seg = `<circle cx="64" cy="64" r="${R}" fill="none" stroke="${color}" stroke-width="16"
            stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}"
            stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 64 64)"/>`;
        offset += len;
        return seg;
    }).join('');
    const legend = items.map(i => `
        <div class="dash-legend-row">
            <span class="dash-legend-dot" style="background:${(colorMap && colorMap[i.name]) || 'var(--brand)'}"></span>
            <span class="dash-legend-name">${escapeHtml(i.name)}</span>
            <span class="dash-legend-value">${i.value} (${Math.round(i.value / total * 100)}%)</span>
        </div>`).join('');
    return `${title ? `<h5 class="dash-card-title">${title}</h5>` : ''}
        <div class="dash-ring-wrap">
            <svg viewBox="0 0 128 128" class="dash-ring">
                <circle cx="64" cy="64" r="${R}" fill="none" stroke="var(--border)" stroke-width="16"/>
                ${segments}
                <text x="64" y="70" text-anchor="middle" class="dash-ring-total">${total}</text>
            </svg>
            <div class="dash-legend">${legend}</div>
        </div>`;
}

const DASH_ACTIVITY_ICONS = { status: '🔁', obs: '👁️', tag: '📌', rp: '📊' };

function dashActivityFeed(title, list) {
    const rows = list.map(a => {
        const icon = DASH_ACTIVITY_ICONS[a.kind] || '•';
        const when = a.time ? atlasLocalDateTime(a.time) : '';
        return `<div class="dash-activity-item">
            <span class="dash-act-icon">${icon}</span>
            <span class="dash-act-info">
                <span class="dash-act-title">${escapeHtml(a.text)}</span>
                <span class="dash-act-meta">${when}</span>
            </span>
        </div>`;
    }).join('');
    return `<div class="dash-activity-list">${rows || '<div class="dash-empty">Belum ada aktivitas.</div>'}</div>`;
}

function dashRenderKpis(k) {
    const cards = [
        dashKpiCard('🌐', 'Pano Scenes', k.scenes, `${k.scenesWithGps} with GPS · ${k.areas} area`, 'var(--brand-deep)'),
        dashKpiCard('📌', 'Info Tags', k.tags, `di ${k.tagScenes} scene`, 'var(--brand)'),
        dashKpiCard('👁️', 'Observations', k.observations, `${k.openObs} open, ${k.overdueObs} overdue`, 'var(--danger)'),
        dashKpiCard('🟢', 'Active Users', k.activeUsers ?? '—', `aktif dalam ${k.idleMinutes} menit terakhir`, 'var(--success)'),
        dashKpiCard('📄', 'Saved Documents', k.savedDocuments ?? '—', 'di library Reports', 'var(--brand-hover)'),
    ];
    if (k.scenarios !== null && k.scenarios !== undefined) {
        cards.push(dashKpiCard('🧭', 'Scenarios', k.scenarios, `${k.simRuns ?? 0} total runs`, 'var(--amber)'));
        const hasRuns = (k.simRuns ?? 0) > 0;
        const failedRuns = hasRuns ? k.simRuns - (k.passedRuns ?? 0) : 0;
        const scoreColor = (k.avgSimScore ?? 0) >= 80 ? 'var(--success)' : 'var(--danger)';
        cards.push(dashKpiCard('📐', 'Avg Sim Score',
            hasRuns ? `<span style="color:${scoreColor}">${k.avgSimScore}%</span>` : '—',
            hasRuns ? `${k.passedRuns ?? 0} passed · ${failedRuns} failed` : 'Belum ada run',
            (k.avgSimScore ?? 0) >= 80 ? 'var(--success)' : 'var(--danger)'));
    }
    if (k.rpTemplates !== null && k.rpTemplates !== undefined) {
        cards.push(dashKpiCard('📊', 'Report Items', k.rpTemplates + (k.rpSnippets ?? 0),
            `${k.rpTemplates} templates · ${k.rpSnippets ?? 0} snippets`, 'var(--info)'));
    }
    dashEl('dashKpiRow').innerHTML = cards.join('');
}

function dashRender(stats, canViewUsers) {
    const k = stats.kpis;
    dashRenderKpis(k);
    dashEl('dashCardObsByStatus').innerHTML = dashRingChart('', stats.obsByStatus, {
        'Open': 'var(--danger)', 'In Progress': 'var(--amber)', 'Closed': 'var(--success)'
    });
    dashEl('dashCardTagsPerScene').innerHTML = dashBarChart('', stats.tagsPerScene);

    const usersWrap = dashEl('dashCardUsersWrap');
    if (canViewUsers && stats.usersByRole.length) {
        usersWrap.classList.remove('hidden');
        dashEl('dashCardUsersByRole').innerHTML = dashRingChart('', stats.usersByRole, {
            'Admin': 'var(--brand-deep)', 'Contributor': 'var(--brand)', 'Visitor': 'var(--ink-faint)', 'Pending': 'var(--amber)'
        });
    } else {
        usersWrap.classList.add('hidden');
    }

    const simWrap = dashEl('dashCardSimWrap');
    if (k.scenarios !== null && k.scenarios !== undefined) {
        simWrap.classList.remove('hidden');
        const totalRuns = k.simRuns ?? 0;
        const passed = k.passedRuns ?? 0;
        const failed = totalRuns - passed;
        const passRate = totalRuns ? Math.round(passed / totalRuns * 100) : 0;
        dashEl('dashCardSimPerf').innerHTML = `
            <div class="dash-mini-stats">
                <div class="dash-mini-stat"><span>${k.scenarios}</span>Scenarios</div>
                <div class="dash-mini-stat"><span>${totalRuns}</span>Total Runs</div>
                <div class="dash-mini-stat"><span style="color:${(k.avgSimScore ?? 0) >= 80 ? 'var(--success)' : 'var(--danger)'}">${totalRuns ? k.avgSimScore + '%' : '—'}</span>Avg Score</div>
                <div class="dash-mini-stat"><span style="color:var(--success)">${passRate}%</span>Pass Rate</div>
            </div>
            ${stats.simRunsPerScenario.length
                ? `<div class="dash-section-sub">Runs per Scenario</div>` + dashBarChart('', stats.simRunsPerScenario)
                : '<div class="dash-empty">Belum ada simulation run.</div>'}
            ${totalRuns ? dashRingChart('', [
                { name: 'Passed', value: passed },
                { name: 'Failed', value: failed }
            ], { 'Passed': 'var(--success)', 'Failed': 'var(--danger)' }) : ''}`;
    } else {
        simWrap.classList.add('hidden');
    }

    dashEl('dashCardDocs').innerHTML = `
        <div class="dash-mini-stats">
            <div class="dash-mini-stat"><span>${k.savedDocuments ?? 0}</span>Files</div>
            <div class="dash-mini-stat"><span>${stats.savedDocsFolders.length}</span>Folders</div>
        </div>
        ${stats.savedDocsFolders.length
            ? `<div class="dash-section-sub">Per Folder</div>` + dashBarChart('', stats.savedDocsFolders)
            : '<div class="dash-empty">Belum ada dokumen tersimpan.</div>'}`;

    dashEl('dashCardActivity').innerHTML = dashActivityFeed('', stats.activity);
}

async function dashLoad(force = false) {
    if (dashLoading) return;
    if (!force && dashLoaded && (Date.now() - dashLoadedAt) < DASH_TTL_MS) return;
    dashLoading = true;
    try {
        const res = await fetch('dashboardController.php');
        const data = await res.json();
        if (data.status !== 'success') throw new Error(data.message || 'HTTP ' + res.status);
        dashRender(data.stats, data.canViewUsers);
        const updated = atlasParseDate(data.generatedAt);
        dashEl('dashUpdatedAt').textContent = 'Diperbarui ' + (updated ? updated.toLocaleTimeString() : data.generatedAt);
        dashLoaded = true;
        dashLoadedAt = Date.now();
    } catch (e) {
        atlasToast.error('Gagal memuat dashboard: ' + e.message);
    } finally {
        dashLoading = false;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const panel = dashEl('panelDashboard');
    if (!panel) return;

    dashEl('btnDashRefresh')?.addEventListener('click', () => dashLoad(true));

    const tab = dashEl('tabDashboard');
    if (tab) tab.addEventListener('click', () => dashLoad());
});
