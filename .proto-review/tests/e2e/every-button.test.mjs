// Setiap kontrol yang terlihat di setiap rute (sebagai admin) diaktifkan sekali, dan harus mengubah sesuatu:
// hash, DOM #root, tema, dialog, lightbox, unduhan, cetak, toast bukan galat, atau (untuk checkbox/select)
// nilainya sendiri. Kontrol yang identik kecuali angka id (mis. "Hapus" di tiap baris) diuji sekali per jenis.
// Dialog konfirmasi dibatalkan setelah terbuka; sesudah tiap kontrol rute dibuka ulang dalam keadaan bersih.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh, ACCOUNTS } from '../lib/app.mjs';

let ctx, page;
before(async () => { ctx = await setup(); page = ctx.page; });
after(async () => { await page?.close(); await ctx?.server.stop(); });

const ROUTES = ['ringkasan', 'viewer', 'temuan', 'tag', 'tautan', 'scene', 'laporan', 'prosedur', 'pengguna', 'pengaturan'];

// Dipasang di halaman setelah setiap muat ulang: penanda unduhan/cetak dan pencari kontrol.
function install() {
  if (window.__eb) return;
  window.__ebDownloads = 0; window.__ebPrinted = 0;
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) { window.__ebDownloads++; return; } return click.call(this); };
  const SEL = 'button, a[href], select, input[type=checkbox]';
  const visible = (el) => {
    if (el.disabled || el.closest('.atlas-dialog-backdrop, #atlasToastContainer, [hidden]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && (el.offsetParent !== null || getComputedStyle(el).position === 'fixed');
  };
  const key = (el) => {
    const data = [...el.attributes].map((a) => a.name).filter((n) => n.startsWith('data-') && n !== 'data-seq').sort().join(',');
    const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').replace(/\d+/g, '#').slice(0, 40);
    const href = el.tagName === 'A' ? (el.getAttribute('href').startsWith('#') ? el.getAttribute('href') : 'luar') : '';
    if (el.classList.contains('hot')) return `HOT|${[...el.classList].join('.')}`;
    return [el.tagName, (el.id || '').replace(/\d+/g, '#'), el.type === 'checkbox' ? 'cb' : '', href, data, text].join('|');
  };
  window.__eb = {
    list() { const seen = new Set(), out = []; for (const el of document.querySelectorAll(SEL)) { if (!visible(el)) continue; const k = key(el); if (!seen.has(k)) { seen.add(k); out.push(k); } } return out; },
    find(k) { return [...document.querySelectorAll(SEL)].find((el) => visible(el) && key(el) === k) || null; },
    snap() {
      const lb = document.querySelector('.atlas-lightbox');
      const bd = document.querySelector('.atlas-dialog-backdrop');
      return { hash: location.hash, root: document.getElementById('root')?.innerHTML || '', theme: document.documentElement.dataset.theme || '', dialog: !!(bd && !bd.hidden),
        lightbox: !!(lb && !lb.hidden), full: !!document.fullscreenElement, toast: window.__atlasToastSeq || 0, dl: window.__ebDownloads, printed: window.__ebPrinted };
    },
    stubPrint() { document.querySelectorAll('iframe').forEach((f) => { try { f.contentWindow.print = () => { window.__ebPrinted++; }; } catch (e) { /* lintas origin */ } }); },
    // Mengaktifkan kontrol; kembali dengan keterangan bila kontrol itu sendiri berubah (checkbox/select).
    activate(k) {
      const el = this.find(k); if (!el) return { missing: true };
      this.stubPrint();
      if (el.tagName === 'SELECT') {
        const opt = [...el.options].find((o) => !o.disabled && o.value !== el.value);
        if (!opt) return { self: false, note: 'select tanpa pilihan lain' };
        el.value = opt.value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
        return { self: el.value === opt.value };
      }
      if (el.tagName === 'A' && el.target === '_blank') return { self: !!el.href, note: 'tautan tab baru: ' + (el.href ? 'punya alamat' : 'tanpa alamat') };
      if (el.type === 'checkbox') { const before = el.checked; el.click(); return { self: el.checked !== before }; }
      // Penanda "sedang di sini": tautan ke rute yang terbuka, tab atau pilihan yang sudah aktif.
      if (el.getAttribute('aria-current') === 'page' || (el.tagName === 'A' && el.getAttribute('href') === location.hash)
        || el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-pressed') === 'true') return { self: true, note: 'sudah aktif' };
      el.click();
      return { self: false };
    },
  };
}

async function ensureRoute(route) {
  await page.eval(() => {
    const bd = document.querySelector('.atlas-dialog-backdrop'); if (bd && !bd.hidden) bd.querySelector('[data-dialog-cancel]').click();
    const lb = document.querySelector('.atlas-lightbox'); if (lb && !lb.hidden) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  });
  // Tunggu proses yang masih berjalan dari kontrol sebelumnya (mis. membuat PDF) selesai.
  await page.waitFor(() => !(document.querySelector('#rpStatus')?.textContent), { timeout: 30000 });
  if (!(await page.eval(() => !!AtlasSession.current()))) {
    const [u, p] = ACCOUNTS.admin;
    await page.eval(async (u, p) => { await atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: u, inputPass: p } }); }, u, p);
  }
  // Keluar lalu masuk lagi ke rute: halaman dirender ulang dari awal. Penjaga simulasi yang bertanya disetujui.
  const other = route === 'ringkasan' ? 'temuan' : 'ringkasan';
  for (const r of [other, route]) {
    await page.eval((r) => { location.hash = '#' + r; }, r);
    await page.waitFor((r) => {
      const bd = document.querySelector('.atlas-dialog-backdrop');
      if (bd && !bd.hidden) bd.querySelector('[data-dialog-ok]').click();
      return document.getElementById('sheet')?.dataset.route === r;
    }, { timeout: 20000 }, r);
  }
  if (route === 'viewer') await page.waitFor(() => window.AtlasViewer && AtlasViewer.loaded, { timeout: 20000 });
  await page.eval(() => document.getElementById('sheet').scrollTo(0, 0));
}

test('everyVisibleControlChangesSomething', async () => {
  const failures = [], tested = [];
  for (const route of ROUTES) {
    await fresh(page, { as: 'admin', route });
    await page.eval(install);
    await ensureRoute(route);
    const keys = await page.eval(() => __eb.list());
    for (const k of keys) {
      await ensureRoute(route);
      const before = await page.eval(() => __eb.snap());
      let res = await page.eval((k) => __eb.activate(k), k);
      // Kontrol hilang karena state dari kontrol sebelumnya (mis. editor yang sengaja dipertahankan): muat ulang rute lalu coba lagi.
      if (res.missing) {
        await fresh(page, { as: 'admin', route });
        await page.eval(install);
        await ensureRoute(route);
        res = await page.eval((k) => __eb.activate(k), k);
      }
      if (res.missing) { failures.push(`${route}: ${k} (tidak ditemukan setelah render ulang)`); continue; }
      let effect = res.self ? res.note || 'nilai kontrol berubah' : null;
      const end = Date.now() + 2500;
      while (!effect && Date.now() < end) {
        const now = await page.eval(() => __eb.snap());
        const toast = await page.eval((seq) => { const t = [...document.querySelectorAll('.atlas-toast')].filter((x) => Number(x.dataset.seq) > seq).pop(); return t ? { error: t.classList.contains('error'), text: t.textContent.trim() } : null; }, before.toast);
        if (toast && toast.error) { effect = null; failures.push(`${route}: ${k} -> toast galat "${toast.text}"`); break; }
        if (now.hash !== before.hash) effect = 'hash ' + now.hash;
        else if (now.dialog && !before.dialog) effect = 'dialog';
        else if (now.lightbox && !before.lightbox) effect = 'lightbox';
        else if (now.full !== before.full) effect = 'layar penuh';
        else if (now.dl > before.dl) effect = 'unduhan';
        else if (now.printed > before.printed) effect = 'cetak';
        else if (toast) effect = 'toast';
        else if (now.theme !== before.theme) effect = 'tema';
        else if (now.root !== before.root) effect = 'DOM';
        if (!effect) await new Promise((r) => setTimeout(r, 150));
      }
      tested.push(`${route}: ${k} -> ${effect || res.note || 'TIDAK ADA'}`);
      if (!effect && !failures.some((f) => f.startsWith(`${route}: ${k} ->`))) failures.push(`${route}: ${k}${res.note ? ' (' + res.note + ')' : ''}`);
    }
  }
  console.log(`${tested.length} kontrol diuji`);
  if (failures.length) console.log('Kontrol tanpa efek:\n' + failures.join('\n'));
  assert.deepEqual(failures, []);
  assert.deepEqual(page.consoleErrors(), []);
});
