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
