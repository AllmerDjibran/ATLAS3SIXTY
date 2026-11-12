// Helper e2e aplikasi: server terisolasi, database contoh yang bisa direset,
// dan login lewat form Masuk sungguhan (bukan API langsung).
import { copyFileSync, rmSync } from 'node:fs';
import { startServer } from './server.mjs';
import { openPage } from './browser.mjs';

export const ACCOUNTS = {
  admin: ['admin', 'Admin-Atlas-2026'],
  contributor: ['insp.statik01', 'Kontributor-2026'],
  visitor: ['opr.cdu03', 'Pengunjung-2026'],
  pending: ['magang.tk01', 'Pengunjung-2026'],
  rejected: ['tamu.vendor', 'Pengunjung-2026'],
};

export async function setup({ width = 1440, height = 900 } = {}) {
  const server = await startServer();
  const page = await openPage(server.baseUrl + '/index.php', { width, height, tileUrl: server.tileUrl });
  return { server, page, url: server.baseUrl + '/index.php' };
}

// Kembalikan database ke templat hasil seed; sama dengan AtlasStore.reset di prototipe.
// Windows kadang masih mengunci file sesaat setelah request terakhir, jadi penghapusan diulang.
export function resetDb(server) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const file = server.dbPath + suffix;
    for (let attempt = 0; attempt < 20; attempt++) {
      try { rmSync(file, { force: true }); break; }
      catch (e) { if (attempt === 19) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150); }
    }
  }
  copyFileSync(server.templateDb, server.dbPath);
}

// Reset data + sesi, muat ulang halaman, lalu (bila diminta) login dan buka rute.
export async function fresh(page, server, { as = null, route = 'ringkasan' } = {}) {
  resetDb(server);
  await page.clearCookies();
  await page.goto(server.baseUrl + '/index.php');
  await page.waitFor(() => !!document.getElementById('loginForm'));

  let approved = false;
  if (as) {
    const [user, pass] = ACCOUNTS[as];
    await page.type('#inputUser', user);
    await page.type('#inputPass', pass);
    await page.eval(() => document.getElementById('loginForm').requestSubmit());
    const session = await page.waitFor((name) => {
      const s = window.ATLAS_SESSION;
      return s && s.id && s.username === name ? s : null;
    }, { timeout: 15000 }, user);
    approved = session.status === 'approved';
  }

  // Akun ditinjau tidak mendapat bingkai; tunggu halaman tunggunya selesai dirender.
  if (as && !approved) {
    await page.waitFor(() => !!document.querySelector('.wait-card'), { timeout: 15000 });
  }

  if (route && approved) {
    await page.eval((r) => { location.hash = '#' + r; }, route);
    await page.waitFor((r) => {
      const sheet = document.getElementById('appSheet');
      return sheet && sheet.dataset.route === r;
    }, { timeout: 15000 }, route);
  }
  page.clearErrors();
  return { approved };
}
