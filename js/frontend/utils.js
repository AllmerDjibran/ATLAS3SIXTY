// ==========================================
// UTILS
// ==========================================
function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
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
