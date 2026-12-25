// ==========================================
// ROUTER API PALSU + SESI
// Semua layar memanggil atlasApi(url, opts) dengan URL controller PHP sungguhan.
// Di prototipe panggilan diteruskan ke handler di js/fake-server/*.js yang meniru kontrak
// controller itu. Saat porting, atlasApi diganti fetch() ke URL yang sama (lihat PORTING.md).
// ==========================================

// Galat validasi yang pesannya memang untuk pengguna (setara `throw new Exception` di PHP).
class FsError extends Error {}
function fsFail(message) { throw new FsError(message); }

// Waktu dalam format kolom SQLite: "YYYY-MM-DD HH:MM:SS" (waktu lokal laptop).
function fsNow() {
  const d = AtlasClock.now();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function fsSetting(key, fallback = '') {
  const row = AtlasStore.table('settings').get(key);
  return row ? row.value : fallback;
}
function fsSetSetting(key, value) {
  const t = AtlasStore.table('settings');
  if (t.get(key)) t.update(key, { value: String(value) }); else t.insert({ key, value: String(value) });
}

// Guard peran, sama dengan helper di controller PHP (read = approved, write = admin/contributor, settings = admin).
function fsApproved(s) { return !!s && s.status === 'approved'; }
function fsCanWrite(s) { return fsApproved(s) && (s.role === 'admin' || s.role === 'contributor'); }
function fsIsAdmin(s) { return fsApproved(s) && s.role === 'admin'; }

// ---------- sesi (pengganti $_SESSION) ----------
const AtlasSession = (() => {
  const KEY = 'atlas-session';
  let memory = null;
  let endReason = null;
  function read() {
    try { const raw = window.sessionStorage && sessionStorage.getItem(KEY); if (raw) return JSON.parse(raw); } catch (e) { /* tanpa sessionStorage: pakai memori */ }
    return memory;
  }
  function write(v) {
    memory = v;
    try { if (window.sessionStorage) { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } } catch (e) { /* abaikan */ }
  }
  return {
    // Peran dan status dibaca ulang dari tabel users pada setiap pemanggilan (seperti sessionBootstrap.php).
    current() {
      const s = read(); if (!s) return null;
      const u = AtlasStore.table('users').get(s.userId);
      if (!u) return null;
      return { id: u.id, username: u.username, role: u.role, status: u.status };
    },
    login(username) {
      const u = AtlasStore.table('users').find((x) => x.username === username);
      if (!u) return null;
      write({ userId: u.id, lastActivity: AtlasClock.now().getTime() });
      return this.current();
    },
    logout() { write(null); },
    // Mengakhiri sesi dengan alasan (idle) yang dibaca sekali oleh session_check.
    end(reason) { write(null); endReason = reason; },
    takeEndReason() { const r = endReason; endReason = null; return r; },
    touch() { const s = read(); if (s) write({ ...s, lastActivity: AtlasClock.now().getTime() }); },
    lastActivity() { const s = read(); return s ? s.lastActivity : null; },
    idleMinutes() { return parseInt(fsSetting('idle_minutes', '15'), 10) || 15; },
    // Detik tersisa sebelum keluar otomatis; null bila tidak login.
    remainingSeconds() {
      const last = this.lastActivity(); if (last === null) return null;
      return Math.round((last + this.idleMinutes() * 60000 - AtlasClock.now().getTime()) / 1000);
    },
  };
})();

// ---------- router ----------
const AtlasFakeServer = (() => {
  const handlers = {};
  return {
    register(path, handler) { handlers[path] = handler; },
    handler(path) { return handlers[path]; },
  };
})();

async function atlasApi(url, { method = 'GET', params = {}, form = null, json = null, files = null } = {}) {
  const [rawPath, qs = ''] = String(url).split('?');
  const path = rawPath.replace(/^\.?\//, '');
  const query = Object.fromEntries(new URLSearchParams(qs));
  Object.assign(query, params);
  const handler = AtlasFakeServer.handler(path);
  if (!handler) return { status: 'error', message: 'Endpoint tidak dikenal.' };
  // Sesi yang sudah melewati batas idle berakhir sebelum request diproses.
  if (AtlasSession.lastActivity() !== null && AtlasSession.remainingSeconds() <= 0) AtlasSession.end('idle');
  const req = { method: method.toUpperCase(), query, form: form || {}, json, files: files || {}, session: AtlasSession.current() };
  try {
    const res = await handler(req);
    return structuredClone(res);
  } catch (e) {
    if (e instanceof FsError) return { status: 'error', message: e.message };
    if (e && e.name === 'QuotaExceededError') return { status: 'error', message: 'Penyimpanan browser penuh. Hapus scene atau lampiran yang tidak dipakai, lalu coba lagi.' };
    console.error('[fake-server]', path, e);
    return { status: 'error', message: 'Terjadi kesalahan pada server.' };
  }
}

Object.assign(window, { FsError, fsFail, fsNow, fsSetting, fsSetSetting, fsApproved, fsCanWrite, fsIsAdmin, AtlasSession, AtlasFakeServer, atlasApi });
