// Helper e2e: halaman prototipe dengan data contoh yang bersih dan (opsional) sudah login.
import { startServer, PROTO_URL } from './server.mjs';
import { openPage } from './browser.mjs';

export const ACCOUNTS = {
  admin: ['admin', 'Admin-Atlas-2026'],
  contributor: ['insp.statik01', 'Kontributor-2026'],
  visitor: ['opr.cdu03', 'Pengunjung-2026'],
  pending: ['magang.tk01', 'Pengunjung-2026'],
};

export async function setup() {
  const server = await startServer();
  const page = await openPage(server.baseUrl + PROTO_URL);
  await page.waitFor(() => window.AtlasShell && AtlasShell.ready);
  return { server, page, url: server.baseUrl + PROTO_URL };
}

// Mengembalikan data contoh dan keluar, memuat ulang halaman, lalu (bila diminta) mematok jam,
// login, dan membuka rute. Jam dipatok setelah muat ulang karena AtlasClock hidup per halaman.
export async function fresh(page, { as = null, route = 'ringkasan', clock = null } = {}) {
  await page.eval(async () => {
    try { sessionStorage.clear(); localStorage.removeItem('atlas-theme'); } catch (e) {}
    await AtlasStore.reset(ATLAS_SEED);
    location.hash = '#masuk';
  });
  await page.reload();
  await page.waitFor(() => window.AtlasShell && AtlasShell.ready && document.querySelector('#loginF'));
  if (clock) await page.eval((c) => AtlasClock.set(c), clock);
  if (as) {
    const [u, p] = ACCOUNTS[as];
    await page.eval(async (u, p, r) => {
      const res = await atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: u, inputPass: p } });
      if (res.status !== 'success') throw new Error(res.message);
      location.hash = '#' + (res.user.status === 'approved' ? r : 'menunggu');
    }, u, p, route);
    await page.waitFor((r) => {
      const sheet = document.getElementById('sheet');
      return (sheet && sheet.dataset.route === r) || (location.hash === '#menunggu' && document.querySelector('.wait-card'));
    }, {}, route);
  }
  page.__toastSeq = await page.eval(() => window.__atlasToastSeq || 0);
  page.clearErrors();
}

// Teks toast terbaru yang muncul setelah pemanggilan toastText sebelumnya di halaman ini.
export async function toastText(page, { timeout = 10000 } = {}) {
  const last = page.__toastSeq || 0;
  const r = await page.waitFor((last) => {
    const all = [...document.querySelectorAll('.atlas-toast')].filter((t) => Number(t.dataset.seq) > last);
    const t = all[all.length - 1];
    return t && { seq: Number(t.dataset.seq), text: t.querySelector('.atlas-toast-msg').textContent };
  }, { timeout }, last);
  page.__toastSeq = r.seq;
  return r.text;
}
