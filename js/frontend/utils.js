// ==========================================
// UTILS
// ==========================================
function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

// Sel CSV yang diawali = + - @ atau TAB/CR dibuka oleh Excel/Sheets sebagai
// rumus, bukan teks. Angka murni dibiarkan agar pitch/yaw tetap numerik.
function atlasCsvCell(value) {
    const text = String(value ?? '');
    if (/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(text)) return text;
    return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

// Timestamp dari basis data berupa UTC naive ("YYYY-MM-DD HH:MM:SS") tanpa
// penanda zona. Bila string semacam itu langsung dikirim ke Date, browser
// menafsirkannya sebagai waktu lokal, jadi penanda UTC ditambahkan lebih dulu.
function atlasParseDate(value) {
    const text = String(value || '').trim();
    if (!text) return null;
    const iso = text.replace(' ', 'T');
    const d = new Date(/(?:[Zz]|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : iso + 'Z');
    return isNaN(d) ? null : d;
}

function atlasLocalDateTime(value, style) {
    const d = atlasParseDate(value);
    if (!d) return String(value || '');
    return d.toLocaleString('id-ID', style || { dateStyle: 'medium', timeStyle: 'short' });
}

// URL aman untuk href: hanya http(s):// atau path relatif. Skema lain
// (javascript:, data:, vbscript:, dst.) dan karakter kontrol ditolak -> ''.
// Aturan sama dengan tagSafeUrl() di tagController.php.
function atlasSafeUrl(url) {
    const value = String(url || '').trim();
    if (!value || /[\x00-\x1F\x7F]/.test(value)) return '';
    if (/^https?:\/\//i.test(value)) return value;
    const head = value.split(/[/?#]/)[0];
    return head.includes(':') ? '' : value;
}

// ==========================================
// DAFTAR SCENE BERSAMA
// Viewer, Config, Observations, dan Reports membutuhkan getScenes.php yang sama.
// Panggilan yang berjalan bersamaan (mis. saat halaman dimuat) berbagi satu
// request, sehingga server single-worker tidak mengerjakan query yang sama
// berkali-kali. Hasilnya adalah body JSON apa adanya (status + data) agar
// setiap pemanggil tetap memakai penanganan error/pesannya masing-masing.
// Hasil sukses juga di-cache sebentar agar berpindah tab tidak memicu request
// berulang. force = true memaksa request baru (mis. setelah scene disimpan/dihapus).
// ==========================================
const ATLAS_SCENES_TTL_MS = 30000;
let atlasScenesRequest = null;
let atlasScenesCache = null; // { result, at }

function atlasLoadScenes(force = false) {
    if (force) atlasScenesCache = null;

    if (!force && atlasScenesCache && (Date.now() - atlasScenesCache.at) < ATLAS_SCENES_TTL_MS) {
        return Promise.resolve(atlasScenesCache.result);
    }
    if (atlasScenesRequest && !force) return atlasScenesRequest;

    const request = fetch('getScenes.php')
        .then(response => response.json())
        .then(result => {
            if (result && result.status === 'success') {
                atlasScenesCache = { result, at: Date.now() };
            }
            return result;
        })
        .finally(() => {
            if (atlasScenesRequest === request) atlasScenesRequest = null;
        });

    atlasScenesRequest = request;
    return request;
}

// ==========================================
// CSRF: setiap request yang mengubah data (selain GET/HEAD) ke server sendiri
// otomatis membawa header X-CSRF-Token dari <meta name="csrf-token"> (head.php).
// ==========================================
(() => {
    const meta = document.querySelector('meta[name="csrf-token"]');
    const token = meta ? meta.content : '';
    if (!token || !window.fetch) return;

    const nativeFetch = window.fetch.bind(window);
    window.fetch = (input, init = {}) => {
        const isRequest = input instanceof Request;
        const method = String(init.method || (isRequest ? input.method : 'GET')).toUpperCase();
        const url = new URL(isRequest ? input.url : String(input), location.href);
        if (method !== 'GET' && method !== 'HEAD' && url.origin === location.origin) {
            const headers = new Headers(init.headers || (isRequest ? input.headers : undefined));
            headers.set('X-CSRF-Token', token);
            init = { ...init, headers };
        }
        return nativeFetch(input, init);
    };
})();

// ==========================================
// LEAFLET: ikon marker bawaan
// leaflet.css menunjuk ke lib/images/marker-icon.png yang tidak ikut terpasang,
// jadi dipakai pin SVG inline (warna mengikuti palet ATLAS) tanpa jalur gambar
// otomatis dari Leaflet.
// ==========================================
const atlasPinSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="26" height="40" viewBox="0 0 26 40">' +
    '<path d="M13 .8C6.3.8.8 6.3.8 13c0 9.2 12.2 26.2 12.2 26.2S25.2 22.2 25.2 13C25.2 6.3 19.7.8 13 .8z" fill="#1d6fb8" stroke="#12283f" stroke-width="1.4"/>' +
    '<circle cx="13" cy="12.8" r="4.8" fill="#fff"/></svg>'
);
const atlasMarkerIcon = (window.L && L.icon) ? L.icon({
    iconUrl: atlasPinSvg,
    iconSize: [26, 40],
    iconAnchor: [13, 39],
    popupAnchor: [0, -34]
}) : null;
// versi kecil untuk minimap Viewer
const atlasMiniMarkerIcon = (window.L && L.icon) ? L.icon({
    iconUrl: atlasPinSvg,
    iconSize: [15, 23],
    iconAnchor: [8, 22],
    popupAnchor: [0, -20]
}) : null;

// ==========================================
// NOTIFIKASI UNIVERSAL (toast kanan-atas)
// Success/info hilang sendiri (4,5 dtk); error/warning menetap sampai ditutup.
// Aturan pesan tulis data:
//   tidak ada perubahan -> "Tidak ada perubahan untuk disimpan" (info, tanpa fetch)
//   update              -> "{Entitas} berhasil diperbarui"
//   create              -> "{Entitas} berhasil ditambahkan"
//   delete              -> "{Entitas} berhasil dihapus"
// Teks final datang dari field `message` backend, jadi satu sumber kebenaran.
// ==========================================
const atlasToast = (() => {
    const ICON = { success: '✔', error: '✕', warning: '⚠', info: 'ℹ' };
    const AUTO_MS = { success: 4500, info: 4500, warning: 0, error: 0 };
    const MAX_VISIBLE = 5;

    function container() {
        let wrap = document.getElementById('atlasToastContainer');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'atlasToastContainer';
            wrap.setAttribute('aria-live', 'polite');
            document.body.appendChild(wrap);
        }
        return wrap;
    }

    function dismiss(el) {
        if (!el || el.classList.contains('atlas-toast-out')) return;
        el.classList.add('atlas-toast-out');
        setTimeout(() => el.remove(), 240);
    }

    function clear() {
        container().querySelectorAll('.atlas-toast').forEach(dismiss);
    }

    function show(type, message, opts = {}) {
        const text = String(message == null ? '' : message).trim();
        if (!text) return null;

        const wrap = container();
        // dismiss() baru melepas elemen setelah animasi 240 ms, jadi jangan
        // memutar while pada children.length: elemen pertama tidak hilang
        // seketika dan loop tidak pernah selesai. Tutup toast aktif tertua
        // sebanyak kelebihan, dengan snapshot supaya aman.
        const active = Array.from(wrap.children)
            .filter(el => !el.classList.contains('atlas-toast-out'));
        for (let i = 0; i <= active.length - MAX_VISIBLE; i++) dismiss(active[i]);

        const el = document.createElement('div');
        el.className = 'atlas-toast atlas-toast-' + type;
        el.setAttribute('role', (type === 'error' || type === 'warning') ? 'alert' : 'status');

        const icon = document.createElement('span');
        icon.className = 'atlas-toast-icon';
        icon.textContent = ICON[type] || ICON.info;

        const body = document.createElement('span');
        body.className = 'atlas-toast-text';
        body.textContent = text;

        el.append(icon, body);

        const ttl = Number.isFinite(opts.duration) ? opts.duration : AUTO_MS[type];
        if (type === 'error' || type === 'warning') {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'atlas-toast-close';
            btn.title = 'Tutup';
            btn.textContent = '✕';
            btn.addEventListener('click', () => dismiss(el));
            el.appendChild(btn);
        }

        wrap.appendChild(el);
        el.addEventListener('click', () => dismiss(el));
        if (ttl > 0) setTimeout(() => dismiss(el), ttl);
        return el;
    }

    // Seragamkan hasil fetch: status success -> toast sukses, selain itu toast error.
    function respond(result, fallback) {
        const ok = !!(result && result.status === 'success');
        return show(ok ? 'success' : 'error', (result && result.message) || fallback);
    }

    function connectionError(action) {
        return show('error', 'Terjadi kesalahan koneksi saat ' + action + '.');
    }

    return {
        show, dismiss, clear, respond, connectionError,
        success: (m, o) => show('success', m, o),
        error: (m, o) => show('error', m, o),
        warning: (m, o) => show('warning', m, o),
        info: (m, o) => show('info', m, o),
        noChange: () => show('info', 'Tidak ada perubahan untuk disimpan'),
        updated: (entitas) => show('success', entitas + ' berhasil diperbarui.'),
        created: (entitas) => show('success', entitas + ' berhasil ditambahkan.'),
        deleted: (entitas) => show('success', entitas + ' berhasil dihapus.')
    };
})();

// ==========================================
// KONFIRMASI UNIVERSAL (modal, pengganti window.confirm)
// atlasConfirm({ message, title, confirmText, cancelText, danger }) -> Promise<boolean>
// ==========================================
const atlasConfirm = (() => {
    let overlay = null;
    let settle = null;

    function build() {
        const el = document.createElement('div');
        el.className = 'atlas-confirm-backdrop hidden';
        el.innerHTML =
            '<div class="atlas-confirm" role="dialog" aria-modal="true" aria-labelledby="atlasConfirmTitle">' +
            '  <h3 class="atlas-confirm-title" id="atlasConfirmTitle"></h3>' +
            '  <p class="atlas-confirm-message"></p>' +
            '  <div class="atlas-confirm-actions">' +
            '    <button type="button" class="btnSecondary" data-act="cancel"></button>' +
            '    <button type="button" class="btnDanger" data-act="ok"></button>' +
            '  </div>' +
            '</div>';
        document.body.appendChild(el);

        el.addEventListener('click', (ev) => {
            if (ev.target === el) finish(false);
        });
        el.querySelectorAll('[data-act]').forEach(btn => {
            btn.addEventListener('click', () => finish(btn.dataset.act === 'ok'));
        });
        return el;
    }

    function finish(result) {
        if (!overlay) return;
        overlay.classList.add('hidden');
        const done = settle;
        settle = null;
        if (done) done(result);
    }

    document.addEventListener('keydown', (ev) => {
        if (!overlay || overlay.classList.contains('hidden')) return;
        if (ev.key === 'Escape') { ev.stopPropagation(); finish(false); }
        if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
    });

    return function atlasConfirm(options = {}) {
        if (!overlay) overlay = build();
        finish(false);   // tutup konfirmasi yang masih terbuka

        const danger = options.danger !== false;
        overlay.querySelector('.atlas-confirm-title').textContent = options.title || (danger ? 'Konfirmasi hapus' : 'Konfirmasi');
        overlay.querySelector('.atlas-confirm-message').textContent = options.message || 'Lanjutkan?';
        const okBtn = overlay.querySelector('[data-act="ok"]');
        okBtn.textContent = options.confirmText || (danger ? 'Hapus' : 'Ya, lanjutkan');
        okBtn.className = danger ? 'btnDanger' : 'btnPrimary';
        overlay.querySelector('[data-act="cancel"]').textContent = options.cancelText || 'Batal';
        overlay.querySelector('.atlas-confirm').classList.toggle('atlas-confirm-danger', danger);

        overlay.classList.remove('hidden');
        okBtn.focus();

        return new Promise(resolve => { settle = resolve; });
    };
})();

// ==========================================
// INPUT MODAL UNIVERSAL (pengganti window.prompt)
// atlasPrompt({ title, message, label, placeholder, value, inputType, confirmText, cancelText })
//   -> Promise<string|null>, null berarti dibatalkan
// window.prompt bisa diblokir permanen oleh browser ("prevent additional dialogs")
// dan mengembalikan null tanpa jejak, jadi dialog input dibuat di dalam aplikasi.
// ==========================================
const atlasPrompt = (() => {
    let overlay = null;
    let settle = null;

    function finish(value) {
        if (!overlay) return;
        overlay.classList.add('hidden');
        const done = settle;
        settle = null;
        if (done) done(value);
    }

    function build() {
        const el = document.createElement('div');
        el.className = 'atlas-confirm-backdrop hidden';
        el.innerHTML =
            '<div class="atlas-confirm" role="dialog" aria-modal="true" aria-labelledby="atlasPromptTitle">' +
            '  <h3 class="atlas-confirm-title" id="atlasPromptTitle"></h3>' +
            '  <p class="atlas-confirm-message"></p>' +
            '  <label class="atlas-prompt-field"><span></span>' +
            '    <input type="text" autocomplete="off" spellcheck="false">' +
            '  </label>' +
            '  <div class="atlas-confirm-actions">' +
            '    <button type="button" class="btnSecondary" data-act="cancel"></button>' +
            '    <button type="button" class="btnPrimary" data-act="ok"></button>' +
            '  </div>' +
            '</div>';
        document.body.appendChild(el);

        const input = el.querySelector('input');
        el.addEventListener('click', (ev) => { if (ev.target === el) finish(null); });
        el.querySelectorAll('[data-act]').forEach(btn =>
            btn.addEventListener('click', () => finish(btn.dataset.act === 'ok' ? input.value : null)));
        input.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') { ev.preventDefault(); finish(input.value); }
            if (ev.key === 'Escape') { ev.preventDefault(); finish(null); }
        });
        return el;
    }

    return function atlasPrompt(options = {}) {
        if (!overlay) overlay = build();
        finish(null);

        overlay.querySelector('.atlas-confirm-title').textContent = options.title || 'Masukkan nilai';
        const message = overlay.querySelector('.atlas-confirm-message');
        message.textContent = options.message || '';
        message.classList.toggle('hidden', !message.textContent);
        overlay.querySelector('.atlas-prompt-field span').textContent = options.label || '';

        const input = overlay.querySelector('input');
        input.type = options.inputType || 'text';
        input.placeholder = options.placeholder || '';
        input.value = options.value || '';

        overlay.querySelector('[data-act="ok"]').textContent = options.confirmText || 'Simpan';
        overlay.querySelector('[data-act="cancel"]').textContent = options.cancelText || 'Batal';

        overlay.classList.remove('hidden');
        input.focus();
        input.select();

        return new Promise(resolve => { settle = resolve; });
    };
})();

// ==========================================
// DETEKSI PERUBAHAN FORM (aturan "tidak ada perubahan")
// Snapshot nilai kontrol form saat form terisi, lalu bandingkan saat Save.
// ==========================================
function atlasSnapshot(root) {
    const state = {};
    if (!root) return state;
    root.querySelectorAll('input, select, textarea').forEach(el => {
        if (el.disabled || !el.name && !el.id) return;
        const key = el.id || el.name;
        if (el.type === 'file') {
            state[key] = el.dataset.prevFile || '';
        } else if (el.type === 'checkbox') {
            state[key] = el.checked ? '1' : '0';
        } else if (el.type === 'radio') {
            if (!el.checked) return;
            state[el.name] = el.value;
        } else {
            state[key] = el.value;
        }
    });
    return state;
}

function atlasIsDirty(root, baseline) {
    const now = atlasSnapshot(root);
    return Object.keys(now).some(key => now[key] !== (baseline || {})[key]);
}

// ==========================================
// SCROLL-RESTORE FORM CONFIG
// Dipanggil sebelum "Atur dari Viewer" pindah ke tab Viewer; saat kembali
// ke Config (klik tabConfig, otomatis atau manual) halaman digulir ke form
// yang sedang terbuka, bukan ke atas halaman.
// ==========================================
const atlasConfigReturn = {
    targetId: null,
    remember(id) {
        this.targetId = id;
    },
    consume() {
        const id = this.targetId;
        this.targetId = null;
        if (!id) return;
        setTimeout(() => {
            const el = document.getElementById(id);
            if (el && el.offsetParent !== null) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }, 80);
    }
};

(function bindAtlasConfigReturn() {
    const attach = () => {
        const tabConfig = document.getElementById('tabConfig');
        if (tabConfig) tabConfig.addEventListener('click', () => atlasConfigReturn.consume());
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', attach);
    } else {
        attach();
    }
})();

/* Tema Terang / Gelap "ruang kendali" — pilihan disimpan di localStorage */
(function bindAtlasTheme() {
    const apply = (theme) => {
        document.documentElement.dataset.theme = theme;
        const btn = document.getElementById('btnThemeToggle');
        if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
    };
    const init = () => {
        let saved = 'light';
        try { saved = localStorage.getItem('atlas-theme') || 'light'; } catch (e) {}
        apply(saved);
        const btn = document.getElementById('btnThemeToggle');
        if (btn) btn.addEventListener('click', () => {
            const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
            apply(next);
            try { localStorage.setItem('atlas-theme', next); } catch (e) {}
        });
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
