// ==========================================
// JAM PROTOTIPE
// Semua "sekarang" di fake server dan layar dibaca dari sini, supaya uji bisa memajukan waktu
// (tenggat, idle, batas waktu simulasi). AtlasClock.set(null) kembali ke jam nyata.
// ==========================================
const AtlasClock = (() => {
  let fixed = null;     // waktu tetap (ms) saat set() dipanggil
  let setAt = null;     // jam nyata saat set() dipanggil, supaya waktu tetap terus berjalan
  return {
    now() {
      if (fixed === null) return new Date();
      return new Date(fixed + (Date.now() - setAt));
    },
    set(iso) {
      if (iso === null || iso === undefined) { fixed = null; setAt = null; return; }
      fixed = new Date(iso).getTime();
      setAt = Date.now();
    },
  };
})();
window.AtlasClock = AtlasClock;
