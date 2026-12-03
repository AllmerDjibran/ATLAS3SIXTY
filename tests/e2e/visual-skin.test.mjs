// Uji e2e kulit visual: kartu membulat tanpa garis, tab segmented, aksen petrol.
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

function channels(css) {
  const m = css.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error('bukan warna rgb: ' + css);
  const [r, g, b] = m[1].split(',').map((v) => parseFloat(v));
  return [r, g, b];
}

function luminance(css) {
  const [r, g, b] = channels(css).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Rasio kontras WCAG dua warna rgb(...) / rgba(...).
function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)];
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

// ---------- Task 1: kartu ----------

const CARDS = [
  ['laporan', '.rp-left'],
  ['laporan', '.rp-side'],
  ['temuan', '.page-head'],
  ['temuan', '.page-table'],
  ['pengaturan', '.settings-row'],
  ['scene', '.scene-editor > nav'],
  ['pengguna', '.users-side'],
];

for (const [route, selector] of CARDS) {
  test(`kartu ${selector} membulat tanpa garis (terang)`, async () => {
    await go(route, selector);
    const cs = await styleOf(selector, ['borderTopWidth', 'borderTopLeftRadius', 'boxShadow']);
    assert.equal(cs.borderTopWidth, '0px');
    assert.equal(cs.borderTopLeftRadius, '12px');
    assert.ok(cs.boxShadow.includes('rgba(18, 40, 63, 0.06) 0px 4px 16px'), 'boxShadow=' + cs.boxShadow);
  });

  test(`kartu ${selector} bertepi samar (gelap)`, async () => {
    await go(route, selector);
    await setTheme('dark');
    const cs = await styleOf(selector, ['boxShadow']);
    assert.ok(cs.boxShadow.startsWith('rgb(48, 51, 54) 0px 0px 0px 1px'), 'boxShadow=' + cs.boxShadow);
    await setTheme('light');
  });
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

// ---------- Task 2: tab segmented ----------

test('tab segmented: wadah abu membulat, selebar isi', async () => {
  await go('laporan', '.tabs');
  const cs = await styleOf('.tabs', ['display', 'borderBottomWidth', 'backgroundColor']);
  assert.equal(cs.display, 'inline-flex');
  assert.equal(cs.borderBottomWidth, '0px');
  assert.equal(cs.backgroundColor, 'rgb(230, 232, 234)'); // --active terang
  const w = await page.eval(() => ({
    tabs: document.querySelector('.tabs').getBoundingClientRect().width,
    sheet: document.getElementById('appSheet').getBoundingClientRect().width,
  }));
  assert.ok(w.tabs < w.sheet / 2, `wadah tab tidak boleh direntang: ${w.tabs} vs ${w.sheet}`);
});

test('tab aktif berupa tombol putih tanpa garis bawah', async () => {
  await go('laporan', '.tabs');
  const on = await styleOf('.tabs [aria-selected="true"]', ['backgroundColor']);
  assert.equal(on.backgroundColor, 'rgb(255, 255, 255)');
  const after = await styleOf('.tabs [aria-selected="true"]', ['content'], '::after');
  assert.ok(['none', 'normal'].includes(after.content), 'content ::after=' + after.content);
});

test('tab tidak aktif transparan', async () => {
  await go('laporan', '.tabs');
  const off = await styleOf('.tabs [aria-selected="false"]', ['backgroundColor']);
  assert.equal(off.backgroundColor, 'rgba(0, 0, 0, 0)');
});

test('tab di Observations dan layar Sign in ikut segmented', async () => {
  await go('temuan', '.tabs');
  assert.equal((await styleOf('.tabs', ['display'])).display, 'inline-flex');
  await fresh(page, server, { as: null, route: null });
  await page.waitFor(() => !!document.querySelector('.tabs'));
  await setTheme('light'); // layar masuk mengikuti tema sistem setelah reload
  // Di kartu Sign in wadah adalah item flex (display terhitung 'flex'), jadi cek trek abunya, bukan display.
  const login = await styleOf('.tabs', ['backgroundColor', 'borderBottomWidth']);
  assert.equal(login.backgroundColor, 'rgb(230, 232, 234)');
  assert.equal(login.borderBottomWidth, '0px');
  await fresh(page, server, { as: 'admin', route: 'ringkasan' });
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

const PETROL = 'rgb(14, 111, 122)';       // --accent terang
const PETROL_DARK = 'rgb(77, 182, 193)';  // --accent gelap
const PALE = 'rgb(226, 241, 242)';        // --accent-pale terang
const INK = 'rgb(11, 90, 99)';            // --accent-ink terang
const PRIMARY = '.btn.primary:not([disabled])';

test('tombol utama petrol (terang)', async () => {
  await go('laporan', PRIMARY);
  const cs = await styleOf(PRIMARY, ['backgroundColor', 'color']);
  assert.equal(cs.backgroundColor, PETROL);
  assert.equal(cs.color, 'rgb(255, 255, 255)');
});

test('tombol utama petrol (gelap)', async () => {
  await go('laporan', PRIMARY);
  await setTheme('dark');
  const cs = await styleOf(PRIMARY, ['backgroundColor', 'color']);
  assert.equal(cs.backgroundColor, PETROL_DARK);
  assert.equal(cs.color, 'rgb(10, 29, 32)');
});

test('menu aktif sidebar ber-aksen', async () => {
  await go('laporan', '.nav a[aria-current="page"]');
  const cs = await styleOf('.nav a[aria-current="page"]', ['backgroundColor', 'color']);
  assert.equal(cs.backgroundColor, PALE);
  assert.equal(cs.color, INK);
});

test('tab aktif ber-aksen', async () => {
  await go('laporan', '.tabs');
  const cs = await styleOf('.tabs [aria-selected="true"]', ['color']);
  assert.equal(cs.color, INK);
});

test('template terpilih ber-aksen', async () => {
  await go('laporan', '.tpl-list button[aria-pressed="true"]');
  const cs = await styleOf('.tpl-list button[aria-pressed="true"]', ['backgroundColor']);
  assert.equal(cs.backgroundColor, PALE);
});

test('input fokus bertepi aksen', async () => {
  await go('laporan', '.rp-side .input');
  await page.eval(() => document.querySelector('.rp-side .input').focus());
  assert.equal(await settledStyle('.rp-side .input', 'borderTopColor', PETROL), PETROL);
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
  assert.equal(cs.outlineColor, PETROL);
  assert.equal(cs.outlineStyle, 'solid');
});

for (const theme of ['light', 'dark']) {
  test(`kontras elemen beraksen ≥ 4.5:1 (${theme})`, async () => {
    await go('laporan', PRIMARY);
    await setTheme(theme);
    const btn = await styleOf(PRIMARY, ['backgroundColor', 'color']);
    const nav = await styleOf('.nav a[aria-current="page"]', ['backgroundColor', 'color']);
    const tab = await styleOf('.tabs [aria-selected="true"]', ['backgroundColor', 'color']);
    assert.ok(contrast(btn.color, btn.backgroundColor) >= 4.5, `tombol ${contrast(btn.color, btn.backgroundColor).toFixed(2)}`);
    assert.ok(contrast(nav.color, nav.backgroundColor) >= 4.5, `menu ${contrast(nav.color, nav.backgroundColor).toFixed(2)}`);
    assert.ok(contrast(tab.color, tab.backgroundColor) >= 4.5, `tab ${contrast(tab.color, tab.backgroundColor).toFixed(2)}`);
  });
}

// ---------- Task 4: kartu KPI Dashboard (terlewat dari daftar awal rencana) ----------

test('kartu KPI Dashboard membulat, tanpa garis, tetap bergaris warna di atas', async () => {
  await go('ringkasan', '.kpi');
  const cs = await styleOf('.kpi', ['borderTopWidth', 'borderTopLeftRadius', 'boxShadow']);
  assert.equal(cs.borderTopWidth, '0px');
  assert.equal(cs.borderTopLeftRadius, '12px');
  assert.ok(cs.boxShadow.includes('rgba(18, 40, 63, 0.06) 0px 4px 16px'), 'boxShadow=' + cs.boxShadow);
  assert.ok(/inset/.test(cs.boxShadow), 'garis warna atas (inset) harus tetap ada: ' + cs.boxShadow);
  await setTheme('dark');
  const dark = await styleOf('.kpi', ['boxShadow']);
  assert.ok(dark.boxShadow.includes('rgb(48, 51, 54) 0px 0px 0px 1px'), 'boxShadow gelap=' + dark.boxShadow);
  await setTheme('light');
});

test('panel di dalam kartu tidak menumpuk bayangan (Account settings)', async () => {
  await go('akun', '.account-main .panel');
  const outer = await styleOf('.account-main', ['boxShadow']);
  const inner = await styleOf('.account-main .panel', ['boxShadow']);
  assert.notEqual(outer.boxShadow, 'none', 'kartu luar tetap bersayang');
  assert.equal(inner.boxShadow, 'none');
});

// ---------- Putaran perbaikan setelah review akhir ----------

// Bayangan kartu terpotong oleh leluhur ber-overflow bila kartu menempel di tepi kotak gulirnya
// (garis tepi lama berada di dalam kotak sehingga tidak pernah terpotong). Beri ruang >= 3px di kiri, kanan, atas.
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
  for (const selector of ['.page-head .filter input', '.page-head select.select']) {
    await page.eval((s) => document.querySelector(s).focus(), selector);
    assert.equal(await settledStyle(selector, 'borderTopColor', PETROL), PETROL, selector);
  }
});

test('fokus kolom isian tetap punya outline (mode kontras tinggi)', async () => {
  await go('laporan', '.rp-side .input');
  await page.eval(() => document.querySelector('.rp-side .input').focus());
  const cs = await styleOf('.rp-side .input', ['outlineStyle', 'outlineWidth']);
  assert.equal(cs.outlineStyle, 'solid');
  assert.equal(cs.outlineWidth, '2px');
});

test('tab: segmented selebar isi di 768px, selebar layar di 390px', async () => {
  try {
    await setWidth(768);
    await go('laporan', '.tabs');
    assert.equal((await styleOf('.tabs', ['display'])).display, 'inline-flex');
    await setWidth(390);
    await go('laporan', '.tabs');
    assert.equal((await styleOf('.tabs', ['display'])).display, 'flex');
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
