// Uji e2e kulit visual Furrow v2: region bernada (tanpa garis tepi dan bayangan), tab bergaris bawah, aksen tangerine.
// Memeriksa gaya terhitung (getComputedStyle) di browser sungguhan, terang dan gelap.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh } from './lib/app.mjs';

let server, page;

before(async () => {
  ({ server, page } = await setup());
  await fresh(page, server, { as: 'admin', route: 'ringkasan' });
});

after(async () => {
  await page?.close();
  await server?.stop();
});

// ---------- pembantu ----------

async function styleOf(selector, props, pseudo = null) {
  const out = await page.eval((s, p, ps) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const cs = getComputedStyle(el, ps);
    return Object.fromEntries(p.map((k) => [k, cs[k]]));
  }, selector, props, pseudo);
  if (!out) throw new Error('Elemen tidak ditemukan: ' + selector);
  return out;
}

async function setTheme(theme) {
  await page.eval((t) => { document.documentElement.dataset.theme = t; }, theme);
  // Tombol dan menu punya transisi warna 120ms; tunggu selesai sebelum membaca gaya terhitung.
  await new Promise((resolve) => setTimeout(resolve, 300));
}

async function setWidth(width) {
  await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
}

// Warna terhitung kini bisa berupa oklch()/oklab() (token Furrow), jadi kanal sRGB dibaca lewat canvas
// di browser: warna dilukis di atas latar 'over' (default putih) lalu pikselnya dibaca.
async function channels(css, over = '#fff') {
  return page.eval((c, o) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = o; ctx.fillRect(0, 0, 1, 1);
    ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b];
  }, css, over);
}

// Nilai token CSS dari :root (tema aktif), untuk dibandingkan lewat channels().
async function tokenOf(name) {
  return page.eval((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
}

async function sameColor(a, b, over = '#fff') {
  return JSON.stringify(await channels(a, over)) === JSON.stringify(await channels(b, over));
}

function luminanceOf([r, g, b]) {
  const [x, y, z] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}

// Rasio kontras WCAG dua warna CSS apa pun; latar transparan dilukis di atas 'over'.
async function contrast(a, b, over = '#fff') {
  const bg = await channels(b, over);
  const fg = await channels(a, `rgb(${bg.join(',')})`);
  const [x, y] = [luminanceOf(fg), luminanceOf(bg)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// Tunggu sampai gaya terhitung mencapai nilai akhir (transisi warna tepi pada input/select).
async function settledStyle(selector, prop, value) {
  await page.waitFor((s, p, v) => getComputedStyle(document.querySelector(s))[p] === v, { timeout: 2000 }, selector, prop, value)
    .catch(() => {});
  return (await styleOf(selector, [prop]))[prop];
}

// Buka rute dan tunggu selector tersedia; tema selalu mulai dari terang.
async function go(route, selector) {
  await setTheme('light');
  await page.eval((r) => { location.hash = '#' + r; }, route);
  await page.waitFor((r) => {
    const sheet = document.getElementById('appSheet');
    return sheet && sheet.dataset.route === r;
  }, { timeout: 15000 }, route);
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, selector);
}

// ---------- Task 1: region bernada ----------
// Furrow v2: daftar, tabel, dan panel adalah region bernada (--surface, radius kartu) tanpa garis tepi dan tanpa
// bayangan. Hanya panel konteks yang melayang (diuji di bagian bayangan di bawah).

const REGIONS = [
  ['laporan', '.rp-left'],
  ['laporan', '.rp-side'],
  ['temuan', '.page-table'],
  ['pengaturan', '.settings-row'],
  ['pengguna', '.users-side'],
];

for (const [route, selector] of REGIONS) {
  test(`region ${selector} membulat, tanpa garis dan bayangan, berlatar --surface (terang)`, async () => {
    await go(route, selector);
    const cs = await styleOf(selector, ['borderTopWidth', 'borderTopLeftRadius', 'boxShadow', 'backgroundColor']);
    assert.equal(cs.borderTopWidth, '0px');
    assert.equal(cs.borderTopLeftRadius, '10px');
    assert.equal(cs.boxShadow, 'none');
    assert.ok(await sameColor(cs.backgroundColor, await tokenOf('--surface')), 'backgroundColor=' + cs.backgroundColor);
  });

  test(`region ${selector} tetap terbedakan dari kertas tanpa garis (gelap)`, async () => {
    await go(route, selector);
    await setTheme('dark');
    const cs = await styleOf(selector, ['borderTopWidth', 'boxShadow', 'backgroundColor']);
    const paper = (await styleOf('#appSheet', ['backgroundColor'])).backgroundColor;
    assert.equal(cs.borderTopWidth, '0px');
    assert.equal(cs.boxShadow, 'none');
    assert.ok(await sameColor(cs.backgroundColor, await tokenOf('--surface')), 'backgroundColor=' + cs.backgroundColor);
    assert.equal(await sameColor(cs.backgroundColor, paper), false, 'region harus berbeda nada dari kertas');
    await setTheme('light');
  });
}

// Kepala halaman Observations dan kolom daftar Scene bukan kartu: langsung di atas kertas.
const PLAIN = [
  ['temuan', '.page-head'],
  ['scene', '.scene-editor > nav'],
];

for (const [route, selector] of PLAIN) {
  for (const theme of ['light', 'dark']) {
    test(`${selector} langsung di kertas: tanpa latar, garis, dan bayangan (${theme === 'light' ? 'terang' : 'gelap'})`, async () => {
      await go(route, selector);
      await setTheme(theme);
      const cs = await styleOf(selector, ['borderTopWidth', 'boxShadow', 'backgroundColor']);
      assert.equal(cs.borderTopWidth, '0px');
      assert.equal(cs.boxShadow, 'none');
      assert.equal(cs.backgroundColor, 'rgba(0, 0, 0, 0)');
      await setTheme('light');
    });
  }
}

test('panorama tetap siku', async () => {
  await go('viewer', '.pano');
  const cs = await styleOf('.pano', ['borderTopLeftRadius']);
  assert.equal(cs.borderTopLeftRadius, '0px');
});

test('tombol .btn membulat 6px', async () => {
  await go('laporan', '#appSheet .btn');
  const cs = await styleOf('#appSheet .btn', ['borderTopLeftRadius']);
  assert.equal(cs.borderTopLeftRadius, '6px');
});

// ---------- Task 2: tab bergaris bawah ----------

test('tab bergaris bawah: wadah tanpa latar dengan garis dasar 1px', async () => {
  await go('laporan', '.tabs');
  const cs = await styleOf('.tabs', ['display', 'borderBottomWidth', 'backgroundColor']);
  assert.equal(cs.display, 'flex');
  assert.equal(cs.borderBottomWidth, '1px');
  assert.equal(cs.backgroundColor, 'rgba(0, 0, 0, 0)');
});

test('tab aktif: garis bawah tangerine 2px, latar transparan, tanpa pseudo-elemen', async () => {
  await go('laporan', '.tabs');
  const on = await styleOf('.tabs [aria-selected="true"]', ['backgroundColor', 'borderBottomWidth', 'borderBottomColor', 'fontWeight']);
  assert.equal(on.backgroundColor, 'rgba(0, 0, 0, 0)');
  assert.equal(on.borderBottomWidth, '2px');
  assert.ok(await sameColor(on.borderBottomColor, await tokenOf('--amber')), 'borderBottomColor=' + on.borderBottomColor);
  assert.equal(on.fontWeight, '500');
  const after = await styleOf('.tabs [aria-selected="true"]', ['content'], '::after');
  assert.ok(['none', 'normal'].includes(after.content), 'content ::after=' + after.content);
  const off = await styleOf('.tabs [aria-selected="false"]', ['borderBottomColor']);
  assert.equal(off.borderBottomColor, 'rgba(0, 0, 0, 0)', 'tab tidak aktif tanpa garis');
});

test('tab tidak aktif transparan', async () => {
  await go('laporan', '.tabs');
  const off = await styleOf('.tabs [aria-selected="false"]', ['backgroundColor']);
  assert.equal(off.backgroundColor, 'rgba(0, 0, 0, 0)');
});

test('tab di Observations dan layar Sign in memakai gaya garis bawah yang sama', async () => {
  await go('temuan', '.tabs');
  const obs = await styleOf('.tabs', ['borderBottomWidth', 'backgroundColor']);
  assert.equal(obs.borderBottomWidth, '1px');
  assert.equal(obs.backgroundColor, 'rgba(0, 0, 0, 0)');
  try {
    await fresh(page, server, { as: null, route: null });
    await page.waitFor(() => !!document.querySelector('.tabs'));
    await setTheme('light'); // layar masuk mengikuti tema sistem setelah reload
    const login = await styleOf('.tabs', ['backgroundColor', 'borderBottomWidth']);
    assert.equal(login.backgroundColor, 'rgba(0, 0, 0, 0)');
    assert.equal(login.borderBottomWidth, '1px');
    const on = await styleOf('.tabs [aria-current="page"]', ['borderBottomWidth', 'borderBottomColor']);
    assert.equal(on.borderBottomWidth, '2px');
    assert.ok(await sameColor(on.borderBottomColor, await tokenOf('--amber')), 'borderBottomColor=' + on.borderBottomColor);
  } finally {
    // Tes berikutnya butuh sesi admin, termasuk saat asersi di atas gagal.
    await fresh(page, server, { as: 'admin', route: 'ringkasan' });
  }
});

test('tab muat di layar 390px tanpa meluber', async () => {
  try {
    await setWidth(390);
    await go('laporan', '.tabs');
    const m = await page.eval(() => ({
      right: document.querySelector('.tabs').getBoundingClientRect().right,
      inner: window.innerWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    assert.ok(m.right <= m.inner, `tab keluar layar: ${m.right} > ${m.inner}`);
    assert.ok(m.scroll <= m.inner, `halaman meluber: ${m.scroll} > ${m.inner}`);
  } finally {
    await setWidth(1440);
  }
});

// ---------- Task 3: aksen petrol ----------

// Furrow: tombol utama = isian tangerine (--amber) bertinta gelap; fokus/garis tangerine = --amber-line.
const PETROL = 'oklch(0.7 0.19 40)';        // --amber terang (isian tombol utama)
const PETROL_DARK = 'oklch(0.72 0.175 45)'; // --amber gelap
const PALE = 'oklch(0.92 0.05 50)';         // --amber-tint terang (dulu warna template terpilih, CA-10)
const INK = 'oklch(0.18 0.006 60)';         // --ink terang (teks di atas isian tangerine, tab aktif)
const FOCUS = 'oklch(0.52 0.17 40)';        // --amber-line terang (tepi dan cincin fokus)
const PRIMARY = '.btn.primary:not([disabled])';

test('tombol utama petrol (terang)', async () => {
  await go('laporan', PRIMARY);
  const cs = await styleOf(PRIMARY, ['backgroundColor', 'color']);
  assert.equal(cs.backgroundColor, PETROL);
  assert.equal(cs.color, INK);
});

test('tombol utama petrol (gelap)', async () => {
  await go('laporan', PRIMARY);
  await setTheme('dark');
  const cs = await styleOf(PRIMARY, ['backgroundColor', 'color']);
  assert.equal(cs.backgroundColor, PETROL_DARK);
  assert.equal(cs.color, 'oklch(0.16 0.006 60)');
});

// Menu aktif tanpa garis aksen di tepi (ciri desain AI): isian tinta tipis, teks tinta tebal 500.
test('menu aktif sidebar: isian tinta tipis tanpa garis aksen', async () => {
  await go('laporan', '.nav a[aria-current="page"]');
  const on = await styleOf('.nav a[aria-current="page"]', ['backgroundColor', 'color', 'fontWeight', 'boxShadow', 'borderLeftWidth']);
  const off = await styleOf('.nav a:not([aria-current])', ['backgroundColor']);
  assert.equal(on.color, INK);
  assert.equal(on.fontWeight, '500');
  assert.equal(on.boxShadow, 'none', 'tanpa garis inset');
  assert.equal(on.borderLeftWidth, '0px', 'tanpa garis tepi kiri');
  const side = (await styleOf('.side', ['backgroundColor'])).backgroundColor;
  assert.equal(await sameColor(on.backgroundColor, off.backgroundColor, side), false, 'menu aktif harus berisian');
});

test('tab aktif ber-aksen', async () => {
  await go('laporan', '.tabs');
  const cs = await styleOf('.tabs [aria-selected="true"]', ['color']);
  assert.equal(cs.color, INK);
});

// CA-10: pilihan (template, baris tabel) memakai isian tinta yang sama dengan menu aktif, bukan tangerine.
test('template terpilih memakai isian tinta menu aktif, bukan tangerine', async () => {
  await go('laporan', '.tpl-list button[aria-pressed="true"]');
  const cs = await styleOf('.tpl-list button[aria-pressed="true"]', ['backgroundColor', 'boxShadow']);
  const nav = await styleOf('.nav a[aria-current="page"]', ['backgroundColor']);
  assert.equal(cs.backgroundColor, nav.backgroundColor);
  assert.notEqual(cs.backgroundColor, PALE);
  assert.equal(cs.boxShadow, 'none');
});

test('baris tabel terpilih memakai isian tinta menu aktif, bukan tangerine', async () => {
  await go('temuan', '#obsTable tr[aria-current="true"]');
  // Tautan menu baru saja menjadi aktif; tunggu transisi latar 120 ms selesai sebelum dibandingkan.
  await page.eval(() => Promise.all(document.querySelector('.nav a[aria-current="page"]').getAnimations().map((a) => a.finished)));
  const td = await styleOf('#obsTable tr[aria-current="true"] td', ['backgroundColor']);
  const nav = await styleOf('.nav a[aria-current="page"]', ['backgroundColor']);
  assert.equal(td.backgroundColor, nav.backgroundColor);
});

test('input fokus bertepi aksen', async () => {
  await go('laporan', '.rp-side .input');
  await page.eval(() => document.querySelector('.rp-side .input').focus());
  assert.equal(await settledStyle('.rp-side .input', 'borderTopColor', FOCUS), FOCUS);
});

test('cincin fokus keyboard ber-aksen pada tab', async () => {
  await go('laporan', '.tabs');
  await page.eval(() => document.activeElement && document.activeElement.blur());
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.key('Tab', 'Tab', 9);
    reached = await page.eval(() => !!document.activeElement && document.activeElement.matches('.tabs [role="tab"]'));
  }
  assert.ok(reached, 'fokus keyboard tidak mencapai tab dalam 40 Tab');
  const cs = await styleOf('.tabs [role="tab"]:focus', ['outlineColor', 'outlineStyle']);
  assert.equal(cs.outlineColor, FOCUS);
  assert.equal(cs.outlineStyle, 'solid');
});

for (const theme of ['light', 'dark']) {
  test(`kontras elemen beraksen ≥ 4.5:1 (${theme})`, async () => {
    await go('laporan', PRIMARY);
    await setTheme(theme);
    const btn = await styleOf(PRIMARY, ['backgroundColor', 'color']);
    const nav = await styleOf('.nav a[aria-current="page"]', ['backgroundColor', 'color']);
    const tab = await styleOf('.tabs [aria-selected="true"]', ['backgroundColor', 'color']);
    // Latar transparan (tab aktif) dilukis di atas permukaan lembar tema yang sedang dipakai.
    const sheet = (await styleOf('.rp-side', ['backgroundColor'])).backgroundColor;
    const [cb, cn, ct] = [await contrast(btn.color, btn.backgroundColor), await contrast(nav.color, nav.backgroundColor, sheet), await contrast(tab.color, tab.backgroundColor, sheet)];
    assert.ok(cb >= 4.5, `tombol ${cb.toFixed(2)}`);
    assert.ok(cn >= 4.5, `menu ${cn.toFixed(2)}`);
    assert.ok(ct >= 4.5, `tab ${ct.toFixed(2)}`);
  });
}

// ---------- Task 4: kartu metrik Dashboard ----------

test('kartu metrik Dashboard: region bernada tanpa garis warna di atas, dengan meter', async () => {
  await go('ringkasan', '.kpi');
  const cs = await styleOf('.kpi', ['borderTopWidth', 'borderTopLeftRadius', 'boxShadow', 'backgroundColor']);
  assert.equal(cs.borderTopWidth, '0px');
  assert.equal(cs.borderTopLeftRadius, '10px');
  assert.equal(cs.boxShadow, 'none', 'tanpa bayangan dan tanpa garis inset: ' + cs.boxShadow);
  assert.ok(await sameColor(cs.backgroundColor, await tokenOf('--surface')), 'backgroundColor=' + cs.backgroundColor);
  assert.equal(await page.eval(() => document.querySelectorAll('.kpi .meter').length > 0), true, 'kartu metrik memuat meter');
  await setTheme('dark');
  assert.equal((await styleOf('.kpi', ['boxShadow'])).boxShadow, 'none');
  await setTheme('light');
});

test('kartu metrik Dashboard: keempat kartu berubah warna saat disorot', async () => {
  await go('ringkasan', '.kpi');
  for (const theme of ['light', 'dark']) {
    await setTheme(theme);
    for (const i of [1, 2, 3, 4]) {
      const card = `.kpi:nth-child(${i})`;
      const [x, y] = await page.eval((c) => { const b = document.querySelector(c).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, card);
      await page.mouse('mouseMoved', x, y, 'none', 0);
      await new Promise((resolve) => setTimeout(resolve, 300));
      assert.ok(await sameColor((await styleOf(card, ['backgroundColor'])).backgroundColor, await tokenOf('--surface-alt')), `kartu ${i}, tema ${theme}`);
    }
  }
  await page.mouse('mouseMoved', 2, 2, 'none', 0);
  await setTheme('light');
});

test('kartu metrik Dashboard di ponsel: jarak isi keempat kartu sama dan tanpa garis atas', async () => {
  await go('ringkasan', '.kpi');
  try {
    await setWidth(390);
    const cards = await page.eval(() => [...document.querySelectorAll('.kpi')].map((c) => {
      const cs = getComputedStyle(c);
      return { left: cs.paddingLeft, right: cs.paddingRight, border: cs.borderTopWidth, fits: c.scrollWidth <= c.clientWidth };
    }));
    assert.equal(cards.length, 4);
    for (const c of cards) assert.deepEqual(c, { left: cards[1].right, right: cards[1].right, border: '0px', fits: true });
  } finally { await setWidth(1440); }
});

test('tidak ada kartu di dalam kartu (Account settings)', async () => {
  await go('akun', '.account-main .panel');
  const outer = await styleOf('.account-main', ['boxShadow', 'backgroundColor']);
  const inner = await styleOf('.account-main .panel', ['boxShadow', 'borderTopWidth', 'backgroundColor']);
  assert.equal(outer.boxShadow, 'none');
  assert.equal(inner.boxShadow, 'none');
  assert.equal(inner.borderTopWidth, '0px');
  assert.ok(await sameColor(inner.backgroundColor, outer.backgroundColor), 'panel dalam senada dengan region luar, bukan kotak kedua');
});

// ---------- Putaran perbaikan setelah review akhir ----------

// Bayangan kartu terpotong oleh leluhur ber-overflow bila kartu menempel di tepi kotak gulirnya
// (garis tepi lama berada di dalam kotak sehingga tidak pernah terpotong). Beri ruang >= 3px di kiri, kanan, atas.
// Furrow v2: region bernada tidak berbayangan, jadi tidak ada yang bisa terpotong; yang diuji hanya elemen
// yang benar-benar berbayangan (panel konteks melayang).
async function clippingGaps(selector) {
  return page.eval((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const er = el.getBoundingClientRect();
    const worst = { left: Infinity, right: Infinity, top: Infinity, by: '' };
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      const ar = a.getBoundingClientRect();
      const padLeft = ar.left + a.clientLeft, padTop = ar.top + a.clientTop;
      const clipX = cs.overflowX !== 'visible', clipY = cs.overflowY !== 'visible';
      const label = a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') + (a.className && typeof a.className === 'string' ? '.' + a.className.trim().split(/\s+/).join('.') : '');
      if (clipX) {
        const left = er.left - padLeft, right = padLeft + a.clientWidth - er.right;
        if (left < worst.left) { worst.left = left; worst.by = label; }
        if (right < worst.right) { worst.right = right; worst.by = label; }
      }
      if (clipY) {
        const top = er.top - padTop;
        if (top < worst.top) { worst.top = top; worst.by = label; }
      }
    }
    return worst;
  }, selector);
}

const CLIP_CASES = [
  ['laporan', '.rp-left'], ['laporan', '.rp-side'],
  ['temuan', '.page-head'], ['temuan', '.page-table'], ['temuan', '#obsDetailWrap > .detail'],
  ['tautan', '.links-split > .detail'],
  ['pengaturan', '.settings-row'], ['pengguna', '.users-side'],
  ['scene', '.scene-editor > nav'], ['scene', '#sceneForm'], ['scene', '.se-sec'],
  ['ringkasan', '.kpi'], ['akun', '.account-main'],
];

for (const width of [1440, 768]) {
  for (const [route, selector] of CLIP_CASES) {
    test(`bayangan kartu ${selector} tidak terpotong leluhur (${width}px)`, async () => {
      try {
        await setWidth(width);
        await go(route, selector);
        if ((await styleOf(selector, ['boxShadow'])).boxShadow === 'none') return; // region bernada: tanpa bayangan
        const gaps = await clippingGaps(selector);
        for (const side of ['left', 'right', 'top']) {
          assert.ok(gaps[side] >= 3, `${selector}: sisi ${side} hanya ${gaps[side]}px dari kotak gulir ${gaps.by}`);
        }
      } finally {
        await setWidth(1440);
      }
    });
  }
}

test('fokus kolom cari dan select memakai aksen, bukan biru lama', async () => {
  await go('temuan', '.page-head .filter input');
  for (const selector of ['.page-head .filter input', '.page-head .combo-input.select']) {
    await page.eval((s) => document.querySelector(s).focus(), selector);
    assert.equal(await settledStyle(selector, 'borderTopColor', FOCUS), FOCUS, selector);
  }
});

test('fokus kolom isian tetap punya outline (mode kontras tinggi)', async () => {
  await go('laporan', '.rp-side .input');
  await page.eval(() => document.querySelector('.rp-side .input').focus());
  const cs = await styleOf('.rp-side .input', ['outlineStyle', 'outlineWidth']);
  assert.equal(cs.outlineStyle, 'solid');
  assert.equal(cs.outlineWidth, '2px');
});

// AU-07: tab yang tidak muat membungkus ke baris berikutnya (tidak ada gulir tersembunyi yang memotong tab terakhir).
test('tab: membungkus di 768px dan 390px, semua tab terlihat, tanpa meluberkan halaman', async () => {
  try {
    for (const width of [768, 390]) {
      await setWidth(width);
      await go('laporan', '.tabs');
      const cs = await styleOf('.tabs', ['flexWrap', 'overflowX']);
      assert.equal(cs.flexWrap, 'wrap', `${width}px`);
      assert.equal(cs.overflowX, 'visible', `${width}px`);
      const m = await page.eval(() => {
        const box = document.querySelector('.tabs');
        const r = box.getBoundingClientRect();
        const cut = [...box.querySelectorAll('[role="tab"]')].filter((b) => { const q = b.getBoundingClientRect(); return q.left < r.left - 0.5 || q.right > r.right + 0.5; }).map((b) => b.textContent.trim());
        return { right: r.right, inner: window.innerWidth, scroll: document.documentElement.scrollWidth, boxScroll: box.scrollWidth - box.clientWidth, cut };
      });
      assert.ok(m.right <= m.inner && m.scroll <= m.inner, `${width}px: ${JSON.stringify(m)}`);
      assert.ok(m.boxScroll <= 0, `${width}px: wadah tab bergulir ${m.boxScroll}px`);
      assert.deepEqual(m.cut, [], `${width}px: tab terpotong`);
    }
  } finally {
    await setWidth(1440);
  }
});

test('cincin fokus tab berada di dalam tombol (tidak terpotong gulir)', async () => {
  await go('laporan', '.tabs');
  await page.eval(() => document.activeElement && document.activeElement.blur());
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.key('Tab', 'Tab', 9);
    reached = await page.eval(() => !!document.activeElement && document.activeElement.matches('.tabs [role="tab"]'));
  }
  assert.ok(reached, 'fokus keyboard tidak mencapai tab dalam 40 Tab');
  assert.equal((await styleOf('.tabs [role="tab"]:focus', ['outlineOffset'])).outlineOffset, '-2px');
});
