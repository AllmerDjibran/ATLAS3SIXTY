// ==========================================
// JEMBATAN KE BACKEND PHP
// Menggantikan fake-server prototipe (js/fake-server/router.js + clock.js):
//   - AtlasClock  : jam nyata (aplikasi tidak punya waktu simulasi)
//   - AtlasSession: sesi PHP yang disuntik index.php sebagai window.ATLAS_SESSION
//   - atlasApi    : fetch + token CSRF (header X-CSRF-Token), JSON/form/berkas
//   - atlasFileUrl: URL berkas unggahan lewat serveUpload.php; "idb:" tidak dipakai lagi
//   - AtlasStore  : sisa API prototipe yang masih dipanggil (tanpa penyimpanan lokal)
//   - atlasIcon   : alias nama ikon prototipe ke js/frontend/icons.js
// ==========================================

// ---------- CSRF untuk semua fetch non-GET (termasuk unggahan & laporan) ----------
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
      if (!headers.has('X-CSRF-Token')) headers.set('X-CSRF-Token', token);
      init = { ...init, headers };
    }
    return nativeFetch(input, init);
  };
})();

// ---------- jam ----------
const AtlasClock = (() => ({
  now: () => new Date(),
  set() { /* aplikasi tidak memakai waktu simulasi */ },
}))();

// ---------- sesi ----------
const AtlasSession = (() => {
  const raw = window.ATLAS_SESSION || null;
  const session = raw && raw.id ? raw : null;
  return {
    current: () => session,
    lastActivity: () => null,
    logout() { location.href = 'auth.php?logout=true&csrf=' + encodeURIComponent((document.querySelector('meta[name="csrf-token"]') || {}).content || ''); },
    login() { return null; },
    end() {},
    touch() {},
    idleMinutes: () => 0,
    remainingSeconds: () => null,
  };
})();

// ---------- API ----------
// Cache GET singkat: satu halaman memanggil 2–8 endpoint, jadi berpindah
// halaman meminta data yang sama berkali-kali dalam semenit dan menghabiskan
// kuota throttle server (10 permintaan/menit per pengguna per endpoint+aksi).
// Balasan GET yang sukses disimpan 15 detik; setiap request tulis mengosongkan
// cache agar perubahan langsung terlihat. auth.php dan piController.php tidak
// pernah di-cache (sesi harus segar, data PI harus selalu baru).
const ATLAS_API_CACHE_MS = 15000;
const atlasApiCache = new Map();
const atlasApiInFlight = new Map();
let atlasApiCooldownUntil = 0;
let atlasApiGeneration = 0;
function atlasApiCacheable(target) {
  return !/\/(auth|picontroller)\.php$/i.test(target.pathname);
}
function atlasApiCacheGet(key) {
  const hit = atlasApiCache.get(key);
  if (!hit) return null;
  if (hit.expires <= Date.now()) { atlasApiCache.delete(key); return null; }
  return hit.data;
}
// Waktu tunggu dari header Retry-After (429). Selama waktu itu semua request
// data ditahan agar tombol Try again tidak mengirim request dan tidak
// menghabiskan kuota bucket yang baru pulih; PI dan auth tetap jalan karena
// tidak dibatasi limiter global. Nilai waktu diambil dari server, bukan dari
// hitungan klien.
function atlasApiCooldownRemaining() {
  const left = Math.ceil((atlasApiCooldownUntil - Date.now()) / 1000);
  return left > 0 ? left : 0;
}
function atlasApiRateMessage(seconds) {
  return 'Too many request. Please wait for ' + seconds + (seconds === 1 ? ' second' : ' seconds');
}
function atlasApiRateError(seconds) {
  atlasRateStartTicker();
  return { status: 'error', code: 'E-104', message: atlasApiRateMessage(seconds), retryAfter: seconds };
}
// Teks galat di layar ikut berjalan mundur tiap detik sampai waktu tunggu habis,
// lalu berubah menjadi ajakan menekan Try again.
const ATLAS_RATE_WAIT_TEXT = /Too many request\. Please wait for (\d+) seconds?/;
const ATLAS_RATE_DONE_TEXT = 'Too many request. Please press try again.';
let atlasRateTicker = null;
function atlasRateCountdownTick() {
  if (typeof document === 'undefined' || !document.body || typeof document.createTreeWalker !== 'function') return false;
  const remaining = atlasApiCooldownRemaining();
  const walker = document.createTreeWalker(document.body, 4);
  const text = remaining > 0 ? atlasApiRateMessage(remaining) : ATLAS_RATE_DONE_TEXT;
  let changed = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.nodeValue;
    if (!value || value.indexOf('Too many request. Please wait for ') === -1) continue;
    const next = value.replace(ATLAS_RATE_WAIT_TEXT, text);
    if (next !== value) { node.nodeValue = next; changed = true; }
  }
  return changed;
}
function atlasRateStartTicker() {
  if (atlasRateTicker !== null || typeof setInterval !== 'function') return;
  if (typeof document === 'undefined' || !document.body) return;
  atlasRateTicker = setInterval(() => {
    const changed = atlasRateCountdownTick();
    if (!changed && atlasApiCooldownRemaining() <= 0) {
      clearInterval(atlasRateTicker);
      atlasRateTicker = null;
    }
  }, 250);
}
function atlasApiClone(data) {
  try { return typeof structuredClone === 'function' ? structuredClone(data) : JSON.parse(JSON.stringify(data)); }
  catch (e) { return data; }
}
async function atlasApi(url, { method = 'GET', params = {}, form = null, json = null, files = null } = {}) {
  let target;
  try {
    target = new URL(String(url), document.baseURI);
  } catch (e) {
    return { status: 'error', code: 'E-009', message: 'Invalid endpoint address.' };
  }
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null) target.searchParams.set(key, String(value));
  });

  const verb = String(method || 'GET').toUpperCase();
  const isRead = verb === 'GET' || verb === 'HEAD';
  const cacheKey = verb + ' ' + target.href;
  const cacheable = isRead && atlasApiCacheable(target);
  if (!isRead && verb !== 'OPTIONS') { atlasApiCache.clear(); atlasApiGeneration++; }
  if (cacheable) {
    const hit = atlasApiCacheGet(cacheKey);
    if (hit) return atlasApiClone(hit);
  }
  if (atlasApiCacheable(target)) {
    const remaining = atlasApiCooldownRemaining();
    if (remaining > 0) return atlasApiRateError(remaining);
  }
  if (cacheable && atlasApiInFlight.has(cacheKey)) {
    return atlasApiClone(await atlasApiInFlight.get(cacheKey));
  }
  const generation = atlasApiGeneration;
  const init = { method: verb, headers: {} };
  // Array dikirim sebagai key berulang "nama[]" agar PHP membaca $_POST['nama']
  // sebagai list (mis. media_paths[] pada simpan observation).
  const appendForm = (body, key, value) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) {
      value.forEach((item) => appendForm(body, key + '[]', item));
      return;
    }
    body.append(key, value);
  };
  if (files) {
    const body = new FormData();
    Object.entries(form || {}).forEach(([key, value]) => appendForm(body, key, value));
    Object.entries(files).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      (Array.isArray(value) ? value : [value]).forEach((item) => body.append(key, item));
    });
    init.body = body;
  } else if (json !== null && json !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(json);
  } else if (form) {
    const body = new URLSearchParams();
    Object.entries(form).forEach(([key, value]) => appendForm(body, key, value));
    init.headers['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
    init.body = body.toString();
  }

  const request = (async () => {
    try {
      const res = await fetch(target, init);
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : {}; } catch (e) { data = null; }
      if (res.status === 429) {
        const header = res.headers && typeof res.headers.get === 'function' ? res.headers.get('Retry-After') : '';
        const bodyWait = data && typeof data === 'object' ? Number(data.retry_after) : NaN;
        const wait = Math.max(1, parseInt(header, 10) || bodyWait || 60);
        atlasApiCooldownUntil = Math.max(atlasApiCooldownUntil, Date.now() + wait * 1000);
        return atlasApiRateError(wait);
      }
      if (!data || typeof data !== 'object') {
        const message = res.status === 403
          ? 'Form session expired. Reload the page and try again.'
          : `Invalid server response (HTTP ${res.status}).`;
        return { status: 'error', code: res.status === 403 ? 'E-003' : 'E-002', message };
      }
      if (data.status === undefined) data.status = res.ok ? 'success' : 'error';
      if (cacheable && res.ok && data.status !== 'error' && generation === atlasApiGeneration) {
        atlasApiCache.set(cacheKey, { data: atlasApiClone(data), expires: Date.now() + ATLAS_API_CACHE_MS });
      }
      return data;
    } catch (e) {
      return { status: 'error', code: 'E-001', message: 'Could not connect to the server. Check your connection and try again.' };
    }
  })();
  if (cacheable) {
    atlasApiInFlight.set(cacheKey, request);
    request.finally(() => { if (atlasApiInFlight.get(cacheKey) === request) atlasApiInFlight.delete(cacheKey); });
  }
  const data = await request;
  return cacheable ? atlasApiClone(data) : data;
}

// ---------- waktu ----------
// Kolom waktu SQLite disimpan dalam UTC (gmdate / CURRENT_TIMESTAMP). String tanpa
// zona dianggap UTC lalu dikembalikan sebagai "YYYY-MM-DD HH:MM" waktu lokal.
function atlasUtcLocal(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  let iso = raw;
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(raw)) {
    iso = raw.replace(' ', 'T');
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(iso)) iso += ':00';
    iso += 'Z';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return raw;
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
// Waktu UTC server -> nilai <input type="datetime-local"> jam lokal ('YYYY-MM-DDTHH:MM'); '' bila kosong/tak valid.
function atlasUtcToLocalInput(value) {
  const local = atlasUtcLocal(value);
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(local) ? local.replace(' ', 'T') : '';
}
// Kebalikannya: nilai datetime-local (jam lokal) -> 'YYYY-MM-DD HH:MM:SS' UTC; '' bila kosong atau tanggal tidak ada (mis. 30 Februari).
function atlasLocalInputToUtc(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(value || '').trim());
  if (!m) return '';
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => Number(x || 0));
  const t = new Date(y, mo - 1, d, h, mi, s);
  if (t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== d || t.getHours() !== h || t.getMinutes() !== mi) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:${p(t.getUTCSeconds())}`;
}

// ---------- berkas ----------
// Berkas unggahan diminta lewat serveUpload.php, bukan /uploads/..., karena Nginx
// tanpa aturan rewrite tidak meneruskan /uploads/ ke PHP.
function atlasMediaUrl(path) {
  return String(path || '').replace(/^\/?uploads\/(.+)$/, (_, file) => 'serveUpload.php?f=' + encodeURIComponent(file));
}

async function atlasFileUrl(path) {
  const p = String(path || '').trim();
  if (!p || /^idb:/i.test(p)) return '';
  if (/^https?:\/\//i.test(p) || /^blob:/i.test(p) || /^data:image\//i.test(p)) return p;
  // Nilai dari database hanya boleh berupa jalur relatif. Skema lain
  // (javascript:, data:text/html, protocol-relative //host) ditolak.
  if (/^[a-z][a-z0-9+.-]*:/i.test(p) || p.startsWith('//') || p.startsWith('\\\\')) return '';
  return atlasMediaUrl(p);
}

// Sisa API penyimpanan prototipe: aplikasi memakai server, bukan IndexedDB.
const AtlasStore = {
  persistent: true,
  async open() { return true; },
  async deleteBlob() { return true; },
  async getBlob() { return null; },
  async putBlob(key) { return key; },
  async reset() {},
};

// ---------- ikon ----------
// Halaman prototipe memakai nama ikon sendiri; dipetakan ke set outline aplikasi.
const ATLAS_ICON_ALIAS = {
  ringkasan: 'dashboard', viewer: 'viewer', temuan: 'observations', tag: 'tags', tautan: 'links',
  scene: 'scene', laporan: 'reports', prosedur: 'procedures', pengguna: 'users', log: 'activity', pengaturan: 'settings',
  cari: 'search', tema: 'moon', menu: 'menu', tutup: 'x', ulang: 'refresh', minus: 'minus',
  kiri: 'chevron-left', kanan: 'chevron-right', layar: 'expand', unduh: 'download', plus: 'plus',
  simpan: 'save', unggah: 'upload', hapus: 'trash', kalender: 'calendar', jam: 'clock',
  tautanEksternal: 'external', info: 'info', peringatan: 'alert', centang: 'check',
  panahBawah: 'chevron-down', panahKanan: 'chevron-right', panahKiri: 'chevron-right',
  penggunaTunggal: 'user', kunci: 'lock', mata: 'eye', mataTutup: 'eye-off',
};
function atlasIcon(name, size = 16, className = '') {
  const mapped = ATLAS_ICON_ALIAS[name] || name;
  const d = (window.ATLAS_ICON_PATHS || {})[mapped];
  if (!d) return '';
  return `<svg class="icon${className ? ' ' + className : ''}" width="${size}" height="${size}"`
    + ' viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"'
    + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
}

// Dipakai tombol mata pada formulir login PHP dan Pengaturan akun (data-toggle-pwd).
function atlasTogglePwd(btn) {
  const input = btn && btn.previousElementSibling;
  if (!input) return;
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  btn.innerHTML = atlasIcon(show ? 'eye-off' : 'eye', 15);
  btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
}

// CSP memblokir onclick inline: tombol mata (data-toggle-pwd) ditangani lewat delegasi
// di sini (tab layar Masuk kini tautan biasa). Dijaga agar berkas tetap bisa dimuat di Node (uji unit).
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('click', (e) => {
    const pwd = e.target.closest && e.target.closest('[data-toggle-pwd]');
    if (pwd) atlasTogglePwd(pwd);
  });
}

// ---------- pemuat library berat & modul halaman (on-demand) ----------
// Versi file ikut disuntik index.php (ATLAS_ASSET_V) supaya cache 30 hari tidak
// menyajikan skrip lama. Promise di-cache agar halaman yang dibuka berulang
// tidak memuat skrip yang sama dua kali.
const AtlasAssets = (() => {
  const versions = window.ATLAS_ASSET_V || {};
  const defs = {
    pannellum: ['lib/pannellum.js'],
    leaflet: ['lib/leaflet.js'],
    pdf: ['lib/jspdf.umd.min.js'],
  };
  // Urutan daftar ini menentukan urutan eksekusi modul (dependensi mis. viewer
  // sebelum editor), meskipun unduhannya berjalan paralel.
  const pageDefs = {
    viewer: ['js/atlas/map.js', 'js/atlas/horizon.js', 'js/atlas/pano-cache.js', 'js/atlas/entity-forms.js', 'js/atlas/viewer-edit.js'],
    scene: ['js/atlas/map.js', 'js/atlas/horizon.js', 'js/atlas/entity-forms.js', 'js/atlas/exif.js', 'js/atlas/viewer-edit.js', 'js/atlas/scene-page.js'],
    tag: ['js/atlas/entity-forms.js', 'js/atlas/tags-page.js'],
    tautan: ['js/atlas/horizon.js', 'js/atlas/links-page.js'],
    laporan: ['js/atlas/reports-page.js'],
    prosedur: ['js/atlas/horizon.js', 'js/atlas/entity-forms.js', 'js/atlas/viewer-edit.js', 'js/atlas/procedure-score.js', 'js/atlas/procedure-run.js', 'js/atlas/procedures-page.js'],
    pengguna: ['js/atlas/users-page.js'],
    akun: ['js/atlas/account-page.js'],
    log: ['js/atlas/activity-log-page.js'],
    pengaturan: ['js/atlas/settings-page.js'],
  };
  const cache = {};
  const loading = {};
  const load = (src) => {
    if (loading[src]) return loading[src];
    loading[src] = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src + (versions[src] ? '?v=' + versions[src] : '');
      // Unduh paralel, tetapi eksekusi tetap urut sesuai penyisipan agar
      // dependensi antar modul (mis. Viewer sebelum editor) tidak berubah.
      el.async = false;
      el.onload = () => resolve(src);
      el.onerror = () => { delete loading[src]; reject(new Error('Could not load ' + src)); };
      document.head.appendChild(el);
    });
    return loading[src];
  };
  const ensure = (key) => {
    if (cache[key]) return cache[key];
    const files = defs[key];
    if (!files) return Promise.reject(new Error('Unknown asset: ' + key));
    cache[key] = Promise.all(files.map(load)).then(() => true)
      .catch((e) => { delete cache[key]; throw e; });
    return cache[key];
  };
  // Pustaka berat yang pasti dipakai rute: unduhannya dimulai bersama modul halaman, bukan setelah
  // render() berjalan. Tidak ditunggu di sini (halaman tetap menunggunya lewat atlasEnsureLib, termasuk
  // galatnya), dan disisipkan sesudah modul halaman sehingga urutan eksekusi modul tidak berubah.
  const pageLibs = { viewer: ['pannellum', 'leaflet'] };
  const ensurePage = (route) => {
    if (cache['page:' + route]) return cache['page:' + route];
    const files = pageDefs[route];
    if (!files) return Promise.resolve(false);
    cache['page:' + route] = Promise.all(files.map(load)).then(() => true)
      .catch((e) => { delete cache['page:' + route]; throw e; });
    (pageLibs[route] || []).forEach((key) => { ensure(key).catch(() => {}); });
    return cache['page:' + route];
  };
  return { ensure, ensurePage };
})();

Object.assign(window, { AtlasClock, AtlasSession, atlasApi, atlasFileUrl, atlasMediaUrl, AtlasStore, atlasIcon, atlasTogglePwd, atlasUtcLocal, atlasUtcToLocalInput, atlasLocalInputToUtc, atlasEnsureLib: AtlasAssets.ensure, atlasEnsurePage: AtlasAssets.ensurePage });
