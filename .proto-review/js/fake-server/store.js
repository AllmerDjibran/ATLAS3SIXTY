// ==========================================
// PENYIMPANAN PROTOTIPE (pengganti SQLite + folder uploads)
// Tabel disimpan di memori dan disalin utuh ke IndexedDB setiap flush(); file (panorama,
// lampiran, datasheet, PDF) disimpan sebagai Blob dengan path "idb:<uuid>".
// Saat porting ke PHP, file ini tidak dipakai lagi: data ada di database/database.db.
// ==========================================
const AtlasStore = (() => {
  const DB_NAME = 'atlas-prototype';
  let tables = {};          // nama -> array baris
  let seqs = {};            // nama -> id terakhir
  let idb = null;           // IDBDatabase atau null (memori)
  const memBlobs = new Map();
  let txBlobs = null;       // path blob yang dibuat di dalam transaction() berjalan
  const clone = (v) => (v === undefined ? v : structuredClone(v));
  // Tabel yang primary key-nya bukan id (sama dengan skema SQLite): settings.key, user_presence.username.
  const KEYED = { settings: 'key', user_presence: 'username', pi_webids: 'path' };
  const pk = (name) => KEYED[name] || 'id';

  function load(snapshot) {
    tables = {}; seqs = {};
    Object.entries(clone(snapshot || {})).forEach(([name, rows]) => {
      if (!Array.isArray(rows)) return;
      tables[name] = rows;
      seqs[name] = rows.reduce((m, r) => (typeof r.id === 'number' && r.id > m ? r.id : m), 0);
    });
  }
  const rowsOf = (name) => (tables[name] = tables[name] || []);
  const sameId = (a, b) => String(a) === String(b);
  const byKey = (name, id) => (r) => sameId(r[pk(name)], id);

  function idbRequest(req) {
    return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
  }
  function idbOpen() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('tables'); req.result.createObjectStore('blobs'); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  function tx(storeName, mode) { return idb.transaction(storeName, mode).objectStore(storeName); }
  function quota(message) { return new DOMException(message || 'Penyimpanan browser penuh.', 'QuotaExceededError'); }

  const api = {
    persistent: false,

    async open({ backend = 'idb', seed = {} } = {}) {
      idb = null; api.persistent = false; memBlobs.clear();
      if (backend === 'idb' && typeof indexedDB !== 'undefined') {
        try {
          idb = await idbOpen();
          api.persistent = true;
          const snap = await idbRequest(tx('tables', 'readonly').get('snapshot'));
          if (snap) { load(snap); return; }
        } catch (e) {
          idb = null; api.persistent = false;
        }
      }
      load(seed);
      await api.flush();
    },

    table(name) {
      return {
        all: () => clone(rowsOf(name)),
        get: (id) => clone(rowsOf(name).find(byKey(name, id)) || null),
        find: (fn) => clone(rowsOf(name).find(fn) || null),
        filter: (fn) => clone(rowsOf(name).filter(fn)),
        insert(row) {
          const r = clone(row);
          if (KEYED[name]) { rowsOf(name).push(r); return clone(r); }
          if (r.id === undefined || r.id === null || r.id === '') r.id = (seqs[name] = (seqs[name] || 0) + 1);
          else if (typeof r.id === 'number' && r.id > (seqs[name] || 0)) seqs[name] = r.id;
          rowsOf(name).push(r);
          return clone(r);
        },
        update(id, patch) {
          const r = rowsOf(name).find(byKey(name, id));
          if (!r) return null;
          Object.assign(r, clone(patch), { [pk(name)]: r[pk(name)] });
          return clone(r);
        },
        remove(id) {
          const rows = rowsOf(name); const i = rows.findIndex(byKey(name, id));
          if (i === -1) return false;
          rows.splice(i, 1); return true;
        },
        removeWhere(fn) {
          const rows = rowsOf(name); const before = rows.length;
          tables[name] = rows.filter((r) => !fn(r));
          return before - tables[name].length;
        },
      };
    },

    async flush() {
      if (window.__atlasFailNextFlush) { window.__atlasFailNextFlush = false; throw quota(); }
      if (!idb) return;
      try {
        await idbRequest(tx('tables', 'readwrite').put(clone(tables), 'snapshot'));
      } catch (e) {
        if (e && e.name === 'QuotaExceededError') throw quota();
        throw e;
      }
    },

    // ext opsional ('jpg', 'mp4', ...) ikut di path, supaya pemeriksaan jenis berdasarkan ekstensi tetap jalan seperti di PHP.
    async putBlob(blob, ext) {
      if (window.__atlasFailNextBlobPut) { window.__atlasFailNextBlobPut = false; throw quota(); }
      const path = 'idb:' + crypto.randomUUID() + (ext ? '.' + String(ext).toLowerCase().replace(/[^a-z0-9]/g, '') : '');
      window.__atlasLastPutBlob = path;
      if (txBlobs) txBlobs.push(path);
      if (!idb) { memBlobs.set(path, blob); return path; }
      try {
        await idbRequest(tx('blobs', 'readwrite').put(blob, path));
      } catch (e) {
        if (e && e.name === 'QuotaExceededError') throw quota();
        throw e;
      }
      return path;
    },

    async getBlob(path) {
      if (!path || !String(path).startsWith('idb:')) return null;
      if (!idb) return memBlobs.get(path) || null;
      return (await idbRequest(tx('blobs', 'readonly').get(path))) || null;
    },

    async deleteBlob(path) {
      if (!path || !String(path).startsWith('idb:')) return;
      fileUrlCache.delete(path);
      if (!idb) { memBlobs.delete(path); return; }
      await idbRequest(tx('blobs', 'readwrite').delete(path));
    },

    // Menjalankan fn lalu flush; bila apa pun gagal, tabel dikembalikan dan blob yang dibuat di dalamnya dihapus
    // (setara transaksi PDO beginTransaction/rollBack di controller PHP).
    async transaction(fn) {
      const snapTables = clone(tables), snapSeqs = clone(seqs);
      const outer = txBlobs; txBlobs = [];
      try {
        const result = await fn();
        await api.flush();
        return result;
      } catch (e) {
        tables = snapTables; seqs = snapSeqs;
        for (const p of txBlobs) { try { await api.deleteBlob(p); } catch (_) { /* abaikan */ } }
        throw e;
      } finally {
        txBlobs = outer;
      }
    },

    async reset(seed) {
      memBlobs.clear();
      fileUrlCache.clear();
      if (idb) await idbRequest(tx('blobs', 'readwrite').clear());
      load(seed);
      await api.flush();
    },
  };

  const fileUrlCache = new Map();
  api._fileUrlCache = fileUrlCache;
  return api;
})();
window.AtlasStore = AtlasStore;

// Mengubah path dari database menjadi URL yang bisa dipakai <img>, Pannellum, atau tautan unduh.
// Prototipe: "idb:..." -> object URL; "prototype/..." -> berkas bawaan prototipe; path lain relatif ke root repo -> "../path".
// Saat porting: cukup kembalikan path apa adanya.
async function atlasFileUrl(path) {
  if (!path) return '';
  const p = String(path);
  if (p.startsWith('idb:')) {
    const cache = AtlasStore._fileUrlCache;
    if (cache.has(p)) return cache.get(p);
    const blob = await AtlasStore.getBlob(p);
    if (!blob) return '';
    const url = URL.createObjectURL(blob);
    cache.set(p, url);
    return url;
  }
  if (/^(https?:|blob:|data:|\/|\.\.\/)/.test(p)) return p;
  // Berkas bawaan prototipe (data contoh) relatif ke index.html, apa pun nama folder prototipenya.
  if (p.startsWith('prototype/')) return p.slice(10);
  return '../' + p;
}
window.atlasFileUrl = atlasFileUrl;
