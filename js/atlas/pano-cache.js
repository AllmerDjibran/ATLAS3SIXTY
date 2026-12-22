// ==========================================
// CACHE PANORAMA (dipindahkan dari js/frontend/pannellum-viewer.js): satu kali unduh per panorama,
// disimpan di memori + IndexedDB. Status unduh memakai progress bar; muat dari cache memakai spinner.
// Dipakai js/atlas/viewer.js sebelum Pannellum dibuat.
// ==========================================
(() => {
  const MEM_LIMIT = 6;
  const BYTES_LIMIT = 128 * 1024 * 1024; // panorama 50 MB jangan menahan 6 blob sekaligus
  const DB_NAME = 'atlas-panorama-cache';
  const STORE = 'panoramas';
  const DB_LIMIT = 20;

  const memory = new Map();   // url absolut -> { url: object URL, size } (paling baru di akhir)
  const pending = new Map();  // url absolut -> Promise object URL (dedupe)
  let memoryBytes = 0;
  let activeKey = null;       // panorama yang sedang tampil: URL-nya tidak boleh dicabut
  let dbPromise = null;

  function keyOf(path) {
    try {
      const url = new URL(path, document.baseURI);
      return (url.protocol === 'http:' || url.protocol === 'https:') ? url.href : '';
    } catch (e) { return ''; }
  }

  function db() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('IndexedDB is not available')); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(STORE)) {
          const store = d.createObjectStore(STORE, { keyPath: 'url' });
          store.createIndex('savedAt', 'savedAt');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB could not be opened'));
    });
    return dbPromise;
  }
  function dbGet(key) {
    return db().then((d) => new Promise((resolve, reject) => {
      const req = d.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    }));
  }
  function dbPut(key, blob) {
    return db().then((d) => new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ url: key, blob, savedAt: Date.now() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    }));
  }
  // Buang entri tertua bila cache melebihi batas agar disk pengguna tidak penuh.
  function dbPrune(protectKey) {
    return db().then((d) => new Promise((resolve) => {
      const tx = d.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const countReq = store.count();
      countReq.onsuccess = () => {
        let extra = countReq.result - DB_LIMIT;
        if (extra <= 0) return;
        const cursorReq = store.index('savedAt').openCursor();
        cursorReq.onsuccess = (ev) => {
          const cursor = ev.target.result;
          if (!cursor || extra <= 0) return;
          if (cursor.value.url !== protectKey) { cursor.delete(); extra--; }
          cursor.continue();
        };
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    })).catch(() => false);
  }
  function trimMemory(protectKey) {
    while (memory.size > MEM_LIMIT || memoryBytes > BYTES_LIMIT) {
      let victimKey = null;
      for (const key of memory.keys()) {
        // Panorama yang sedang tampil dan yang baru masuk tidak boleh dicabut.
        if (key !== protectKey && key !== activeKey) { victimKey = key; break; }
      }
      if (!victimKey) break;
      const victim = memory.get(victimKey);
      memory.delete(victimKey);
      memoryBytes -= victim.size || 0;
      URL.revokeObjectURL(victim.url);
    }
  }

  // ---------- status pemuatan (markup #panoStatus ada di viewer) ----------
  function statusEl() { return document.getElementById('panoStatus'); }
  function show(mode) {
    const el = statusEl();
    if (!el) return;
    el.classList.remove('hidden', 'is-download', 'is-load', 'is-indeterminate');
    el.classList.add(mode === 'download' ? 'is-download' : 'is-load');
    const text = el.querySelector('.pano-status-text');
    if (text) text.textContent = mode === 'download' ? 'Downloading panorama…' : 'Loading panorama…';
    const fill = el.querySelector('.pano-status-fill');
    if (fill) fill.style.setProperty('--pano-progress', '0');
    const detail = el.querySelector('.pano-status-detail');
    if (detail) detail.textContent = '';
  }
  function progress(key, loaded, total) {
    if (key !== activeKey) return; // progres panorama lama diabaikan
    const el = statusEl();
    if (!el || el.classList.contains('hidden') || !el.classList.contains('is-download')) return;
    const fill = el.querySelector('.pano-status-fill');
    const detail = el.querySelector('.pano-status-detail');
    if (!total) { el.classList.add('is-indeterminate'); return; }
    el.classList.remove('is-indeterminate');
    const percent = Math.min(100, Math.round((loaded / total) * 100));
    if (fill) fill.style.setProperty('--pano-progress', String(percent / 100));
    if (detail) detail.textContent = `${percent}% of ${formatBytes(total)}`;
  }
  function hide() { statusEl()?.classList.add('hidden'); }
  function formatBytes(bytes) {
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
    if (bytes >= 1024) return Math.round(bytes / 1024) + ' KB';
    return bytes + ' B';
  }

  // Unduh lewat XHR agar onprogress bisa memberi persentase tanpa menyalin chunk manual.
  function fetchBlob(url, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'blob';
      xhr.onprogress = (e) => {
        if (e.lengthComputable) onProgress(e.loaded, e.total);
        else onProgress(e.loaded, 0);
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response);
        else reject(new Error('HTTP ' + xhr.status));
      };
      xhr.onerror = () => reject(new Error('Network failed'));
      xhr.send();
    });
  }

  // Kembalikan URL (biasanya object URL) yang siap dipakai Pannellum.
  function cachedUrl(path) {
    const key = keyOf(path);
    if (!key) return Promise.resolve(path);

    const memHit = memory.get(key);
    if (memHit) {
      memory.delete(key);
      memory.set(key, memHit);
      return Promise.resolve(memHit.url);
    }
    if (pending.has(key)) return pending.get(key);

    const task = (async () => {
      let blob = null;
      try {
        const rec = await dbGet(key);
        if (rec && rec.blob) blob = rec.blob;
      } catch (e) { /* IndexedDB tidak tersedia: lanjut ke jaringan */ }

      if (!blob) {
        if (key === activeKey) show('download');
        blob = await fetchBlob(key, (loaded, total) => progress(key, loaded, total));
        dbPut(key, blob).then(() => dbPrune(key)).catch(() => { /* cache persisten opsional */ });
      }
      // Unduhan selesai (atau cache hit): sisa waktu adalah decode Pannellum.
      if (key === activeKey) show('load');

      const objectUrl = URL.createObjectURL(blob);
      const prev = memory.get(key);
      if (prev) { memoryBytes -= prev.size || 0; URL.revokeObjectURL(prev.url); memory.delete(key); }
      memory.set(key, { url: objectUrl, size: blob.size });
      memoryBytes += blob.size;
      trimMemory(key);
      return objectUrl;
    })().catch((err) => {
      console.warn('Panorama cache skipped:', err);
      if (key === activeKey) show('load');
      return path;
    }).finally(() => { pending.delete(key); });

    pending.set(key, task);
    return task;
  }

  window.AtlasPanoCache = {
    setActive(path) { activeKey = keyOf(path) || null; },
    url: cachedUrl,
    show, hide,
  };
})();
