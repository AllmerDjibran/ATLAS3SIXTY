// ==========================================
// SESSION IDLE TIMEOUT & CONCURRENCY GUARD
// Port dari prototype lama (app.js:16-316), kini berbasis PHP session.
// - Aktivitas user (throttle 30 dtk) -> perpanjang last_activity di server
// - Polling tiap 10 dtk -> countdown peringatan 2 menit terakhir di navbar
// - Sesi mati (idle / ditendang login lain) -> redirect ke login + pesan
// Depends on: navbar.php (element #navIdleTimer dirender hanya saat login)
// ==========================================

const PV_IDLE_WARN_SECONDS = 120; // tampilkan hitung mundur di 2 menit terakhir
const PV_IDLE_ACTIVITY_THROTTLE = 30_000;
const PV_IDLE_POLL_MS = 10_000;

document.addEventListener('DOMContentLoaded', () => {
    const timerEl = document.getElementById('navIdleTimer');
    if (!timerEl) return; // tidak login -> tidak ada yang perlu dijaga

    let lastActivityPing = Date.now();

    const pingActivity = () => {
        const now = Date.now();
        if (now - lastActivityPing < PV_IDLE_ACTIVITY_THROTTLE) return;
        lastActivityPing = now;
        const fd = new FormData();
        fd.set('action_type', 'session_activity');
        fetch('auth.php', { method: 'POST', body: fd }).catch(() => {});
    };

    ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll', 'click'].forEach(evt => {
        document.addEventListener(evt, pingActivity, { passive: true });
    });

    const fmt = (secs) => {
        const m = Math.floor(secs / 60);
        const s = Math.floor(secs % 60);
        return `⏱ ${m}:${String(s).padStart(2, '0')}`;
    };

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
                return;
            }

            if (data.remainingSeconds !== undefined && data.remainingSeconds < PV_IDLE_WARN_SECONDS) {
                timerEl.textContent = fmt(data.remainingSeconds);
                timerEl.classList.remove('hidden');
            } else {
                timerEl.classList.add('hidden');
            }
        } finally {
            pollInFlight = false;
        }
    };

    const schedulePoll = () => {
        setTimeout(async () => {
            await poll();
            schedulePoll();
        }, PV_IDLE_POLL_MS);
    };
    schedulePoll();
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) poll();
    });

    // Pengaturan menit idle timeout (tab Users, khusus admin)
    const btnApplyIdle = document.getElementById('btnApplyIdleMinutes');
    if (btnApplyIdle) {
        const inp = document.getElementById('idleMinutesInput');
        // Nilai yang sedang tersimpan di server (dibawa dari render awal PHP)
        let idleSavedMinutes = parseInt(inp?.value, 10);
        btnApplyIdle.addEventListener('click', async () => {
            const val = parseInt(inp?.value, 10);
            if (isNaN(val) || val < 1) {
                atlasToast.warning('Masukkan jumlah menit yang positif.');
                return;
            }
            if (val === idleSavedMinutes) {
                atlasToast.noChange();
                return;
            }
            const fd = new FormData();
            fd.set('action_type', 'set_idle_minutes');
            fd.set('idle_minutes', val);
            try {
                const res = await fetch('auth.php', { method: 'POST', body: fd });
                const data = await res.json();
                atlasToast.respond(data, 'Gagal memperbarui pengaturan idle.');
                if (data.status === 'success') idleSavedMinutes = val;
            } catch (e) {
                atlasToast.connectionError('memperbarui pengaturan idle');
            }
        });
    }
});
