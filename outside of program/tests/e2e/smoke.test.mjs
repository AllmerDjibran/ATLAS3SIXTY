// Uji asap Fase 1: halaman Masuk tampil, login admin lewat form, lalu #ringkasan terbuka.
// Berjalan pada salinan aplikasi dengan database contoh sendiri (bukan port 8000).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh } from './lib/app.mjs';

let server, page;

before(async () => {
  ({ server, page } = await setup());
});

after(async () => {
  await page?.close();
  await server?.stop();
});

// Chrome kerap meminta /favicon.ico walau tidak ditautkan; itu bukan error aplikasi.
const appErrors = () => page.consoleErrors().filter((e) => !/favicon\.ico/.test(e));

test('halaman Masuk tampil tanpa error', async () => {
  await fresh(page, server, { as: null, route: null });
  const visible = await page.eval(() => {
    const form = document.getElementById('loginForm');
    if (!form) return false;
    const box = form.getBoundingClientRect();
    const style = getComputedStyle(form);
    return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  });
  assert.equal(visible, true);
  assert.deepEqual(appErrors(), []);
});

test('login admin membuka #ringkasan', async () => {
  const { approved } = await fresh(page, server, { as: 'admin', route: 'ringkasan' });
  assert.equal(approved, true, 'akun admin harus berstatus approved');
  const state = await page.eval(() => ({
    user: window.ATLAS_SESSION.username,
    route: document.getElementById('appSheet').dataset.route,
  }));
  assert.equal(state.user, 'admin');
  assert.equal(state.route, 'ringkasan');
  assert.deepEqual(appErrors(), []);
});

test('bingkai aplikasi berbahasa Inggris', async () => {
  await fresh(page, server, { as: 'admin', route: 'ringkasan' });
  const shell = await page.eval(() => ({
    lang: document.documentElement.lang,
    nav: [...document.querySelectorAll('.shell-nav a[data-route] span:not(.count)')].map((s) => s.textContent.trim()),
    groups: [...document.querySelectorAll('.shell-nav .nav-group')].map((g) => g.textContent.trim()),
    menu: [...document.querySelectorAll('#meMenu [role="menuitem"]')].map((a) => a.textContent.replace(/\s+/g, ' ').trim()),
    role: document.querySelector('.me-role')?.textContent.trim(),
  }));
  assert.equal(shell.lang, 'en');
  assert.deepEqual(shell.nav, ['Dashboard', '360° Viewer', 'Observations', 'Equipment tags', 'Scene links', 'Scenes',
    'Reports', 'Procedures', 'Users', 'Activity log', 'Settings']);
  assert.deepEqual(shell.groups, ['Field data', 'Reporting', 'Admin']);
  assert.deepEqual(shell.menu, ['Account settings', 'Help DOCX', 'Sign out']);
  assert.equal(shell.role, 'Admin');
});
