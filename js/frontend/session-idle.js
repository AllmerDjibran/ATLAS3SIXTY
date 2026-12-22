// ==========================================
// SESSION PRESENCE, CONCURRENCY GUARD & KONEKSI
// Tidak ada idle timeout: user tidak pernah ditendang karena diam.
// - Aktivitas user (throttle 30 dtk) -> perbarui last_seen untuk Dashboard
// - Polling tiap 10 dtk -> sesi berakhir bila akun login di tempat lain
//   atau dihapus admin, lalu redirect ke login dengan pesan
// - Koneksi terputus (perangkat offline atau server tak terjangkau) -> sesi
//   diakhiri dan pengguna harus masuk lagi. Logout server dijalankan begitu
//   koneksi kembali; penanda di localStorage memaksa logout pada kunjungan
//   berikutnya bila tab ditutup saat masih offline.
// - Timeout sesaat karena server sibuk (mis. unggah/PI/email) tidak langsung
//   mengakhiri sesi; perlu beberapa polling gagal berturut-turut.
// Depends on: index.php (window.ATLAS_SESSION.id > 0 untuk sesi login)
// ==========================================

const PV_SESSION_ACTIVITY_THROTTLE = 30_000;
const PV_SESSION_POLL_MS = 10_000;
const PV_SESSION_POLL_TIMEOUT_MS = 8_000;
const PV_SESSION_RETRY_MS = 5_000;
const PV_RELOGIN_KEY = 'atlas.relogin';

document.addEventListener('DOMContentLoaded', () => {
    if (!(Number(window.ATLAS_SESSION?.id) > 0)) return;

    let lastActivityPing = Date.now();
    let ended = false;
    let leaving = false;
    let retryTimer = 0;

    const csrf = () => (document.querySelector('meta[name="csrf-token"]') || {}).content || '';
    const logoutUrl = () => 'auth.php?logout=true&reason=offline&csrf=' + encodeURIComponent(csrf());

    const showGate = () => {
        if (document.getElementById('pvOfflineGate')) return;
        const gate = document.createElement('div');
        gate.id = 'pvOfflineGate';
        gate.setAttribute('role', 'alertdialog');
        gate.setAttribute('aria-modal', 'true');
        gate.style.cssText = 'position:fixed;inset:0;z-index:10000;display:grid;place-items:center;background:var(--scrim-4);padding:24px';
        gate.innerHTML = `<div style="max-width:420px;background:var(--surface);color:var(--ink);border:1px solid var(--border-strong);border-radius:var(--radius-lg);padding:28px 28px 24px">
            <p style="margin:0;font-size:18px;line-height:24px;font-weight:600">Connection lost</p>
            <p style="margin:10px 0 0;font-size:13px;line-height:19px">Your session ended because the connection was lost. Reconnect this device to the network, then sign in again.</p>
            <p id="pvOfflineHint" style="margin:12px 0 0;font-size:12px;line-height:17px;color:var(--ink-soft)">Waiting for connection…</p>
        </div>`;
        document.body.appendChild(gate);
        document.body.style.overflow = 'hidden';
    };

    // Menuju logout server; bila server belum terjangkau, coba lagi berkala.
    const goLogin = async () => {
        if (leaving) return;
        clearTimeout(retryTimer);
        const hint = document.getElementById('pvOfflineHint');
        if (hint) hint.textContent = navigator.onLine ? 'Connection restored. Redirecting to sign in…' : 'Waiting for connection…';
        if (!navigator.onLine) return; // lanjut saat event online
        try {
            await fetch('auth.php?action=session_check', { cache: 'no-store' });
            leaving = true;
            window.location.replace(logoutUrl());
        } catch (e) {
            retryTimer = setTimeout(goLogin, PV_SESSION_RETRY_MS);
        }
    };

    const endForConnection = () => {
        if (ended) return;
        ended = true;
        try { localStorage.setItem(PV_RELOGIN_KEY, 'offline'); } catch (e) {}
        showGate();
        goLogin();
    };

    window.addEventListener('offline', endForConnection);
    window.addEventListener('online', () => { if (ended) goLogin(); });

    const pingActivity = () => {
        if (ended) return;
        const now = Date.now();
        if (now - lastActivityPing < PV_SESSION_ACTIVITY_THROTTLE) return;
        lastActivityPing = now;
        const fd = new FormData();
        fd.set('action_type', 'session_activity');
        fetch('auth.php', { method: 'POST', body: fd }).catch(() => {});
    };

    ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll', 'click'].forEach(evt => {
        document.addEventListener(evt, pingActivity, { passive: true });
    });

    let pollInFlight = false;
    let pollFailures = 0;
    const poll = async () => {
        // Tab tersembunyi tidak perlu menanyakan sesi; request juga tidak ditumpuk.
        if (ended || document.hidden || pollInFlight) return;
        pollInFlight = true;
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), PV_SESSION_POLL_TIMEOUT_MS) : 0;
        try {
            let res;
            try {
                res = await fetch('auth.php?action=session_check', { cache: 'no-store', signal: controller ? controller.signal : undefined });
            } catch (e) {
                // Satu timeout bukan bukti koneksi putus: request berat di tab lain
                // bisa membuat server lambat menjawab. Akhiri sesi hanya bila
                // perangkat benar-benar offline atau beberapa polling gagal.
                if (!navigator.onLine) {
                    endForConnection();
                    return;
                }
                pollFailures += 1;
                if (pollFailures >= 3) endForConnection();
                return;
            }
            if (!res.ok) return; // server menjawab tetapi bermasalah: bukan bukti sesi berakhir

            const data = await res.json().catch(() => null);
            if (!data) return;
            pollFailures = 0;
            if (!data.valid) {
                ended = true;
                window.location.href = 'index.php';
            }
        } finally {
            clearTimeout(timer);
            pollInFlight = false;
        }
    };

    const schedulePoll = () => {
        setTimeout(async () => {
            await poll();
            schedulePoll();
        }, PV_SESSION_POLL_MS);
    };
    schedulePoll();
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) poll();
    });
});
