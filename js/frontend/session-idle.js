// ==========================================
// SESSION PRESENCE & CONCURRENCY GUARD
// Tidak ada lagi idle timeout: user tidak pernah ditendang karena diam.
// - Aktivitas user (throttle 30 dtk) -> perbarui last_seen untuk Dashboard
// - Polling tiap 10 dtk -> sesi berakhir hanya bila akun login di tempat lain
//   atau dihapus admin, lalu redirect ke login dengan pesan
// Depends on: navbar.php (element .app-navbar dirender hanya saat login)
// ==========================================

const PV_SESSION_ACTIVITY_THROTTLE = 30_000;
const PV_SESSION_POLL_MS = 10_000;

document.addEventListener('DOMContentLoaded', () => {
    const navbar = document.querySelector('.app-navbar');
    if (!navbar) return; // tidak login -> tidak ada yang perlu dijaga

    let lastActivityPing = Date.now();

    const pingActivity = () => {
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
    const poll = async () => {
        // Tab tersembunyi tidak perlu menanyakan sesi; request juga tidak ditumpuk.
        if (document.hidden || pollInFlight) return;
        pollInFlight = true;
        try {
            let res;
            try {
                res = await fetch('auth.php?action=session_check', { cache: 'no-store' });
            } catch (e) {
                return; // server tak terjangkau; coba lagi pada tick berikutnya
            }
            if (!res.ok) return;

            const data = await res.json();
            if (!data.valid) {
                window.location.href = 'index.php';
            }
        } finally {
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
