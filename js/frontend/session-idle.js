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

    const poll = async () => {
        let res;
        try {
            res = await fetch('auth.php?action=session_check', { cache: 'no-store' });
        } catch (e) {
            return; // server tak terjangkau; coba lagi pada tick berikutnya
        }
        if (!res.ok) return;

        const data = await res.json();

        if (!data.valid) {
            window.location.href = 'index.php?logout_reason=' + encodeURIComponent(data.reason || 'idle');
            return;
        }

        if (data.remainingSeconds !== undefined && data.remainingSeconds < PV_IDLE_WARN_SECONDS) {
            timerEl.textContent = fmt(data.remainingSeconds);
            timerEl.classList.remove('hidden');
        } else {
            timerEl.classList.add('hidden');
        }
    };

    setInterval(poll, PV_IDLE_POLL_MS);

    // Pengaturan menit idle timeout (tab Users, khusus admin)
    const btnApplyIdle = document.getElementById('btnApplyIdleMinutes');
    if (btnApplyIdle) {
        btnApplyIdle.addEventListener('click', async () => {
            const inp = document.getElementById('idleMinutesInput');
            const msg = document.getElementById('idleTimeoutMsg');
            const val = parseInt(inp?.value, 10);
            if (isNaN(val) || val < 1) {
                if (msg) { msg.textContent = '⚠ Masukkan jumlah menit yang positif.'; msg.className = 'idle-msg error'; msg.classList.remove('hidden'); }
                return;
            }
            const fd = new FormData();
            fd.set('action_type', 'set_idle_minutes');
            fd.set('idle_minutes', val);
            try {
                const res = await fetch('auth.php', { method: 'POST', body: fd });
                const data = await res.json();
                if (msg) {
                    msg.textContent = data.status === 'success' ? '✔ ' + data.message : '⚠ ' + data.message;
                    msg.className = 'idle-msg ' + (data.status === 'success' ? 'ok' : 'error');
                    msg.classList.remove('hidden');
                    if (data.status === 'success') setTimeout(() => msg.classList.add('hidden'), 3000);
                }
            } catch (e) {
                if (msg) { msg.textContent = '⚠ Gagal menghubungi server.'; msg.className = 'idle-msg error'; msg.classList.remove('hidden'); }
            }
        });
    }
});
