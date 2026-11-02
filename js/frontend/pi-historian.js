// ==========================================
// PI HISTORIAN (AVEVA PI Web API via proxy php)
// Menyediakan: nilai live per PI tag (cache + polling),
// section "Live Process Value" & "Equipment Details" di popup tag,
// badge nilai live di hotspot tag, dan panel pengaturan (admin).
// Backend: piController.php
// ==========================================

window._atlasPiCache = {};     // { piTagPath: {value, timestamp, uom, status, error} }
window._atlasPiPollInterval = 60;
window._atlasPiStaleMinutes = 5;

let _atlasPiTimer = null;
let _atlasPiCurrentPaths = [];

// ==========================================
// FORMAT NILAI
// ==========================================

function atlasFormatPiValue(cached, unitOverride) {
    if (!cached) return { text: '—', cls: 'pi-val-unknown' };
    if (cached.status === 'Not Configured') {
        return { text: 'PI belum dikonfigurasi', cls: 'pi-val-nocfg' };
    }
    if (cached.error || cached.status === 'Error') {
        return { text: '⚠ ' + (cached.error || 'Error'), cls: 'pi-val-error' };
    }
    const val = cached.value;
    if (val === null || val === undefined) return { text: '—', cls: 'pi-val-unknown' };
    if (typeof val === 'object' && val.Name) {
        // Digital state, mis. { Name: "Shutdown", Value: 248 }
        return { text: val.Name, cls: 'pi-val-digital' };
    }
    const num = typeof val === 'number' ? val : parseFloat(val);
    const display = isNaN(num) ? String(val) : num.toLocaleString(undefined, { maximumFractionDigits: 4 });
    const uom = unitOverride || cached.uom || '';
    return { text: display + (uom ? ' ' + uom : ''), cls: 'pi-val-good' };
}

function atlasTimestampAgo(ts) {
    if (!ts) return '';
    try {
        const diff = Date.now() - new Date(ts).getTime();
        if (diff < 0) return 'baru saja';
        if (diff < 60000) return Math.floor(diff / 1000) + 'd yang lalu';
        if (diff < 3600000) return Math.floor(diff / 60000) + 'm yang lalu';
        return Math.floor(diff / 3600000) + 'j yang lalu';
    } catch (e) { return ''; }
}

// Ambang stale: override per tag (pi_stale_minutes), fallback default pengaturan PI.
function atlasPiStaleMinutes(tag) {
    const own = parseInt(tag && tag.pi_stale_minutes, 10);
    if (Number.isFinite(own) && own > 0) return own;
    const fallback = parseInt(window._atlasPiStaleMinutes, 10);
    return Number.isFinite(fallback) && fallback > 0 ? fallback : 5;
}

// Stale = timestamp terakhir tidak maju melewati ambang. Nilai yang sama dengan
// polling sebelumnya TIDAK dianggap stale: tag exception-based memang jarang
// menghasilkan timestamp baru saat nilainya stabil.
function atlasPiIsStale(cached, tag) {
    if (!cached || !cached.timestamp) return false;
    if (cached.status === 'Not Configured' || cached.error || cached.status === 'Error') return false;
    const ts = Date.parse(cached.timestamp);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts > atlasPiStaleMinutes(tag) * 60000;
}

function atlasPiTimeLabel(cached, stale) {
    const ago = cached ? atlasTimestampAgo(cached.timestamp) : '';
    if (stale) return '⚠ Tidak update' + (ago ? ' sejak ' + ago : '');
    return ago ? 'Updated ' + ago : '—';
}

// ==========================================
// PENGAMBILAN NILAI (batch via proxy server)
// ==========================================

async function atlasPiFetchValues(paths) {
    const unique = [...new Set((paths || []).filter(Boolean))];
    if (!unique.length) return [];

    const response = await fetch('piController.php?action=batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths: unique })
    });
    const result = await response.json();
    if (result.status !== 'success') {
        throw new Error(result.message || 'Gagal mengambil nilai PI');
    }
    (result.data || []).forEach(r => { window._atlasPiCache[r.piTag] = r; });
    return result.data || [];
}

// Ambil satu nilai lalu panggil cb(cachedResult) — dipakai pratinjau form tag
function atlasRefreshSingleValue(piTag, cb) {
    atlasPiFetchValues([piTag])
        .then(rows => cb && cb(rows.find(r => r.piTag === piTag) || null))
        .catch(err => {
            window._atlasPiCache[piTag] = { piTag, value: null, timestamp: null, uom: '', status: 'Error', error: err.message };
            cb && cb(window._atlasPiCache[piTag]);
        });
}

// ==========================================
// POLLING PER SCENE
// ==========================================

function atlasPiApplyResults() {
    atlasUpdateOpenPopupPi();
    atlasUpdateHotspotPiBadges();
    atlasUpdateTagFormPreview();
}

function atlasPiStopPolling() {
    if (_atlasPiTimer !== null) {
        clearInterval(_atlasPiTimer);
        _atlasPiTimer = null;
    }
    _atlasPiCurrentPaths = [];
}

/**
 * Mulai polling nilai PI untuk tag-tag pada scene yang tampil di viewer.
 * @param {Array} tags - daftar tag (objek) milik scene; yang punya pi_tag ikut di-poll.
 */
function atlasPiStartPollingForScene(tags) {
    atlasPiStopPolling();
    _atlasPiCurrentPaths = [...new Set((tags || []).map(t => t.pi_tag).filter(Boolean))];
    if (!_atlasPiCurrentPaths.length) return;

    // Render ulang juga saat polling gagal, agar label umur/stale tetap akurat
    // meskipun PI tidak bisa dihubungi.
    const poll = () => {
        if (document.hidden) return;
        return atlasPiFetchValues(_atlasPiCurrentPaths)
            .then(() => atlasPiApplyResults())
            .catch(err => {
                console.warn('Polling PI gagal:', err);
                atlasPiApplyResults();
            });
    };
    poll();

    const intervalSec = Math.max(5, window._atlasPiPollInterval || 60);
    _atlasPiTimer = setInterval(poll, intervalSec * 1000);
}

// ==========================================
// INJEKSI SECTION DI POPUP TAG (dipanggil tag-management.js)
// ==========================================

function atlasInjectEquipmentSection(tag) {
    const inner = document.getElementById('tagPopupInner');
    if (!inner) return;

    const old = inner.querySelector('.equip-section');
    if (old) old.remove();

    const rows = [];
    if (tag.equipment_id) rows.push(['🏷 Tag Number', tag.equipment_id]);
    if (tag.manufacturer) rows.push(['🏭 Manufacturer', tag.manufacturer]);
    if (tag.model) rows.push(['⚙ Model', tag.model]);
    if (tag.spec) rows.push(['📋 Spec', tag.spec]);
    if (tag.location) rows.push(['📍 Location', tag.location]);
    if (tag.install_date) rows.push(['📅 Installed', tag.install_date]);

    const datasheetUrl = atlasSafeUrl(tag.datasheet_url);
    const hasDatasheet = !!datasheetUrl;
    if (!rows.length && !hasDatasheet) return;

    const section = document.createElement('div');
    section.className = 'equip-section';
    section.innerHTML = `
        <div class="equip-section-header">🔧 Equipment Details</div>
        ${rows.length ? `<table class="equip-table">${rows.map(r =>
            `<tr><td>${r[0]}</td><td>${escapeHtml(String(r[1]))}</td></tr>`).join('')}</table>` : ''}
        ${hasDatasheet ? `<a href="${escapeHtml(datasheetUrl)}" target="_blank" rel="noopener" class="equip-datasheet-btn">📄 Buka Datasheet</a>` : ''}
    `;

    // Urutan popup: deskripsi -> equipment -> PI -> link
    const linkEl = document.getElementById('tagPopupLink');
    (linkEl ? linkEl.parentNode : inner).insertBefore(section, linkEl || null);
}

function atlasInjectPiSection(tag) {
    const inner = document.getElementById('tagPopupInner');
    if (!inner) return;

    const old = inner.querySelector('.pi-section');
    if (old) old.remove();

    if (!tag.pi_tag) return;

    const cached = window._atlasPiCache[tag.pi_tag];
    const fmt = atlasFormatPiValue(cached, tag.pi_unit || null);
    const stale = atlasPiIsStale(cached, tag);

    const section = document.createElement('div');
    section.className = 'pi-section';
    section.innerHTML = `
        <div class="pi-section-header">
            <span class="pi-icon">📊</span>
            <span class="pi-label">Live Process Value</span>
        </div>
        ${tag.pi_var_name ? `<div class="pi-descriptor">${escapeHtml(tag.pi_var_name)}</div>` : ''}
        <div class="pi-value-row">
            <span class="pi-value ${fmt.cls}${stale ? ' pi-val-stale' : ''}" id="piPopupValue">${escapeHtml(fmt.text)}</span>
            ${stale ? '<span class="pi-stale-badge" title="Tidak ada update melebihi batas stale">STALE</span>' : ''}
        </div>
        <div class="pi-tag-path" title="${escapeHtml(tag.pi_tag)}">${escapeHtml(tag.pi_tag)}</div>
        <div class="pi-timestamp${stale ? ' is-stale' : ''}" id="piPopupTimestamp">${escapeHtml(atlasPiTimeLabel(cached, stale))}</div>
    `;

    const linkEl = document.getElementById('tagPopupLink');
    (linkEl ? linkEl.parentNode : inner).insertBefore(section, linkEl || null);
}

// ==========================================
// LIVE UPDATE (dipanggil setiap polling selesai)
// ==========================================

function atlasUpdateOpenPopupPi() {
    if (typeof window._atlasOpenTagKey === 'undefined' || !window._atlasOpenTagKey) return;
    const tag = (typeof getAtlasTag === 'function') ? getAtlasTag(window._atlasOpenTagKey) : null;
    if (!tag || !tag.pi_tag) return;

    const valEl = document.getElementById('piPopupValue');
    const tsEl = document.getElementById('piPopupTimestamp');
    if (!valEl) return;

    const cached = window._atlasPiCache[tag.pi_tag];
    const fmt = atlasFormatPiValue(cached, tag.pi_unit || null);
    const stale = atlasPiIsStale(cached, tag);

    valEl.textContent = fmt.text;
    valEl.className = `pi-value ${fmt.cls}${stale ? ' pi-val-stale' : ''}`;
    if (tsEl) {
        tsEl.textContent = atlasPiTimeLabel(cached, stale);
        tsEl.classList.toggle('is-stale', stale);
    }

    const row = valEl.parentNode;
    let badge = row ? row.querySelector('.pi-stale-badge') : null;
    if (stale && row && !badge) {
        badge = document.createElement('span');
        badge.className = 'pi-stale-badge';
        badge.title = 'Tidak ada update melebihi batas stale';
        badge.textContent = 'STALE';
        row.appendChild(badge);
    } else if (!stale && badge) {
        badge.remove();
    }
}

// Badge nilai live pada hotspot tag (dipanggil oleh tag-management saat render pill)
function atlasUpdateHotspotPiBadges() {
    document.querySelectorAll('.atlas-tag-hotspot').forEach(el => {
        const key = el.getAttribute('data-tag-key');
        if (!key || typeof getAtlasTag !== 'function') return;
        const tag = getAtlasTag(key);
        if (!tag || !tag.pi_tag) return;

        const cached = window._atlasPiCache[tag.pi_tag];
        if (!cached) return;

        const fmt = atlasFormatPiValue(cached, tag.pi_unit || null);
        const stale = atlasPiIsStale(cached, tag);
        let badge = el.querySelector('.hs-pi-badge');
        if (!badge) {
            badge = document.createElement('span');
            badge.className = 'hs-pi-badge';
            el.appendChild(badge);
        }
        badge.textContent = fmt.cls === 'pi-val-nocfg' ? 'PI ?'
            : (fmt.cls === 'pi-val-error' ? '⚠ PI' : (stale ? '⚠ ' + fmt.text : fmt.text));
        badge.className = `hs-pi-badge ${fmt.cls}${stale ? ' pi-val-stale' : ''}`;
        badge.title = stale ? 'Tidak ada update dari PI melebihi batas stale' : '';
    });
}

// ==========================================
// PENGATURAN PI (multi-mount: modal Data Manager & kartu Config, admin)
// Markup disuntik ke .pi-settings-mount / .pi-settings-card oleh piMountSettingsPanels()
// ==========================================

const PI_PASS_PLACEHOLDER = '••••••••';

function piSettingsMarkup() {
    return `
        <div class="hint">Kredensial disimpan di server dan dipakai untuk proxy nilai live tag.</div>
        <div class="pi-settings-grid">
            <div class="nl-field nl-field-wide">
                <label>PI Web API Base URL</label>
                <input type="url" class="pi-base-url" placeholder="https://server/piwebapi">
            </div>
            <div class="nl-field">
                <label>Username</label>
                <input type="text" class="pi-username" autocomplete="off" placeholder="domain\\user">
            </div>
            <div class="nl-field">
                <label>Password</label>
                <input type="password" class="pi-password" autocomplete="new-password" placeholder="Password">
            </div>
            <div class="nl-field">
                <label>Interval Polling (detik)</label>
                <input type="number" class="pi-poll-interval" min="5" max="3600" step="1" value="60">
            </div>
            <div class="nl-field">
                <label>Batas Stale Default (menit)</label>
                <input type="number" class="pi-stale-minutes" min="1" max="10080" step="1" value="5">
            </div>
            <div class="nl-field">
                <label class="obs-check"><input type="checkbox" class="pi-insecure-tls"> Abaikan verifikasi TLS (self-signed)</label>
            </div>
        </div>
        <div class="pi-settings-actions">
            <button type="button" class="obs-save pi-btn-save">💾 Simpan</button>
            <button type="button" class="btn-sm pi-btn-test">🔌 Uji Koneksi</button>
        </div>`;
}

// Nilai settings yang sedang tersimpan (baseline aturan "tidak ada perubahan").
let piBaseline = null;

// Baca nilai form pengaturan dari satu mount (semua mount sinkron setelah render)
function piReadSettingsValues(mount) {
    if (!mount) return null;
    const get = (sel) => mount.querySelector(sel);
    return {
        baseUrl: get('.pi-base-url')?.value.trim() || '',
        username: get('.pi-username')?.value.trim() || '',
        // selama tidak diketik ulang, isinya tetap placeholder -> dianggap tidak berubah
        password: get('.pi-password')?.value || '',
        pollInterval: get('.pi-poll-interval')?.value || '60',
        staleMinutes: get('.pi-stale-minutes')?.value || '5',
        insecureTls: !!get('.pi-insecure-tls')?.checked
    };
}

function piRenderSettings(data) {
    if (!data) return;
    window._atlasPiPollInterval = data.pollInterval || 60;
    window._atlasPiStaleMinutes = data.staleMinutes || 5;
    document.querySelectorAll('.pi-settings-mount').forEach(mount => {
        const baseUrl = mount.querySelector('.pi-base-url');
        if (!baseUrl) return;
        baseUrl.value = data.baseUrl || '';
        mount.querySelector('.pi-username').value = data.username || '';
        const pass = mount.querySelector('.pi-password');
        pass.value = data.hasPassword ? PI_PASS_PLACEHOLDER : '';
        pass.placeholder = data.hasPassword ? '(tersimpan – ketik untuk mengganti)' : 'Password';
        mount.querySelector('.pi-poll-interval').value = data.pollInterval || 60;
        mount.querySelector('.pi-stale-minutes').value = data.staleMinutes || 5;
        mount.querySelector('.pi-insecure-tls').checked = !!data.insecureTls;
    });
    // Semua mount berisi nilai yang sama; ambil baseline dari mount pertama.
    piBaseline = piReadSettingsValues(document.querySelector('.pi-settings-mount'));
}

async function piLoadSettings() {
    try {
        const response = await fetch('piController.php?action=settings');
        const result = await response.json();
        if (result.status === 'success') piRenderSettings(result.data);
    } catch (e) {
        console.warn('Gagal memuat pengaturan PI:', e);
    }
}

function piSaveSettings(e) {
    const mount = (e && e.target.closest) ? e.target.closest('.pi-settings-mount') : document.querySelector('.pi-settings-mount');
    if (!mount || !mount.querySelector('.pi-base-url')) return;

    // Aturan "tidak ada perubahan": bandingkan dengan nilai hasil load terakhir
    const current = piReadSettingsValues(mount);
    if (piBaseline && current && JSON.stringify(current) === JSON.stringify(piBaseline)) {
        atlasToast.noChange();
        return;
    }

    const formData = new FormData();
    formData.append('action', 'settings');
    formData.append('base_url', current.baseUrl);
    formData.append('username', current.username);
    formData.append('password', current.password);
    formData.append('poll_interval', current.pollInterval);
    formData.append('stale_minutes', current.staleMinutes);
    if (current.insecureTls) formData.append('insecure_tls', '1');

    fetch('piController.php', { method: 'POST', body: formData })
        .then(r => r.json())
        .then(result => {
            atlasToast.respond(result, 'Gagal menyimpan pengaturan PI.');
            if (result.status === 'success') {
                window._atlasPiCache = {};
                piLoadSettings(); // menyinkronkan semua mount + refresh baseline
            }
        })
        .catch(() => atlasToast.connectionError('menyimpan pengaturan PI'));
}

function piTestConnection() {
    document.querySelectorAll('.pi-btn-test').forEach(b => b.disabled = true);

    fetch('piController.php?action=test')
        .then(r => r.json())
        .then(result => {
            atlasToast.respond(result, 'Uji koneksi selesai.');
        })
        .catch(() => atlasToast.error('Koneksi gagal (masalah jaringan/server).'))
        .finally(() => document.querySelectorAll('.pi-btn-test').forEach(b => b.disabled = false));
}

// Suntik markup ke semua mount dan pasang listener (sekali per mount)
function piMountSettingsPanels() {
    document.querySelectorAll('.pi-settings-mount').forEach(mount => {
        if (mount.dataset.piMounted === '1') return;
        mount.dataset.piMounted = '1';
        if (!mount.querySelector('.pi-base-url')) mount.insertAdjacentHTML('beforeend', piSettingsMarkup());
        mount.querySelector('.pi-btn-save')?.addEventListener('click', piSaveSettings);
        mount.querySelector('.pi-btn-test')?.addEventListener('click', piTestConnection);
    });
}

// ==========================================
// PRATINJAU NILAI PI PADA FORM TAG
// Form tag hadir di lebih dari satu mount (Config & modal Tag Editor), jadi
// elemennya tidak boleh memakai id yang sama. Satu mount ditandai dengan
// atribut data-pi-* di dalam <section> yang sama.
// ==========================================

function piTagPreviews() {
    return [...document.querySelectorAll('[data-pi-tag-input]')].map(input => {
        const scope = input.closest('section') || document;
        const wrap = scope.querySelector('[data-pi-preview]');
        return wrap ? {
            input,
            wrap,
            value: wrap.querySelector('[data-pi-preview-value]'),
            button: wrap.querySelector('[data-pi-refresh]'),
            staleInput: scope.querySelector('[data-pi-stale-input]'),
        } : null;
    }).filter(Boolean);
}

function atlasUpdateTagFormPreview() {
    piTagPreviews().forEach(({ input, wrap, value, staleInput }) => {
        const piTag = input.value.trim();
        wrap.classList.toggle('hidden', !piTag);
        if (!piTag || !value) return;
        const cached = window._atlasPiCache[piTag];
        const stale = cached && atlasPiIsStale(cached, { pi_stale_minutes: staleInput ? staleInput.value : '' });
        value.textContent = cached ? atlasFormatPiValue(cached).text + (stale ? ' · stale' : '') : '—';
        value.classList.toggle('pi-val-stale', !!stale);
    });
}

function piMountTagPreviews() {
    piTagPreviews().forEach(({ input, value, button, staleInput }) => {
        if (input.dataset.piPreviewBound === '1') return;
        input.dataset.piPreviewBound = '1';
        input.addEventListener('input', atlasUpdateTagFormPreview);
        if (staleInput && staleInput.dataset.piStaleBound !== '1') {
            staleInput.dataset.piStaleBound = '1';
            staleInput.addEventListener('input', atlasUpdateTagFormPreview);
        }
        button?.addEventListener('click', () => {
            const piTag = input.value.trim();
            if (!piTag) { atlasToast.warning('Isi PI Tag Path terlebih dahulu.'); return; }
            if (value) value.textContent = 'memuat…';
            atlasRefreshSingleValue(piTag, atlasUpdateTagFormPreview);
        });
    });
    atlasUpdateTagFormPreview();
}

// ==========================================
// WIRING
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    // Halaman login tidak punya navbar; akun pending punya tab tapi disembunyikan.
    // Keduanya tidak boleh memanggil endpoint PI yang butuh akun approved (akan 403).
    const tabDashboard = document.getElementById('tabDashboard');
    if (!tabDashboard || tabDashboard.classList.contains('hidden')) return;

    piMountSettingsPanels();
    piMountTagPreviews();
    piLoadSettings();
});
