// Tes revisi klien 17.4.0: panah arah tautan, nama di tabel Scene, dropdown yang bisa diketik,
// ikon di dropdown, dan field Found pada observation.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh } from './lib/app.mjs';

let server, page;
before(async () => { ({ server, page } = await setup()); });
beforeEach(async () => { await page.goto('about:blank'); await fresh(page, server, { as: 'admin' }); });
after(async () => { await page?.close(); await server?.stop(); });

async function route(name) {
  await page.eval((r) => { AtlasShell.go(r); }, name);
  await page.waitFor((r) => document.querySelector('#appSheet')?.dataset.route === r, { timeout: 20000 }, name);
}
async function viewer() { await route('viewer'); await page.waitFor(() => AtlasViewer.loaded, { timeout: 20000 }); }
const errors = () => page.consoleErrors().filter((e) => !/favicon\.ico/.test(e));

test('REV-2: panah tautan di Viewer mengikuti arah yang diisi', async () => {
  // Ubah arah tautan demo pertama lewat controller nyata, lalu buka scene asalnya di Viewer.
  const link = await page.eval(async () => {
    const r = await atlasApi('navLinkController.php?all=1');
    const l = r.data[0];
    const s = await atlasApi('navLinkController.php', { method: 'POST', form: {
      nav_link_id: String(l.id), scene_id: String(l.scene_id), target_scene_id: String(l.target_scene_id), label: l.label || '',
      symbol: 'up-left', pitch: String(l.pitch), yaw: String(l.yaw),
      target_pitch: l.target_pitch === null ? '' : String(l.target_pitch), target_yaw: l.target_yaw === null ? '' : String(l.target_yaw),
    } });
    if (s.status !== 'success') throw new Error(s.message);
    await AtlasShell.dataChanged();
    AtlasViewer.queue({ sceneId: l.scene_id });
    return { id: l.id, label: l.label || ('To ' + l.target_scene_name) };
  });
  await viewer();
  // Model hotspot: lingkaran berisi panah navigasi yang diputar sesuai arah, label di bawahnya.
  const hot = (id) => page.eval((i) => {
    const wrap = document.querySelector(`#panoView .hs[data-kind="link"][data-id="${i}"]`);
    const b = wrap && wrap.querySelector('.hot');
    const svg = b && b.querySelector('svg');
    const lab = b && b.querySelector('.go-label');
    if (!b || !svg || !lab) return null;
    const m = new DOMMatrix(getComputedStyle(svg).transform === 'none' ? undefined : getComputedStyle(svg).transform);
    const deg = ((Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI) % 360) + 360) % 360;
    const br = b.getBoundingClientRect(), lr = lab.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    return {
      deg, aria: b.getAttribute('aria-label'), text: lab.textContent,
      round: Math.abs(br.width - br.height) < 1 && getComputedStyle(b).borderTopLeftRadius === '50%',
      below: lr.top >= br.bottom, centered: Math.abs((lr.left + lr.right) / 2 - (br.left + br.right) / 2) < 1,
      anchor: Math.abs(wr.width - br.width) < 1 && Math.abs(wr.height - br.height) < 1,
    };
  }, id);
  const show = async (symbol) => {
    await page.eval((a) => { AtlasViewer.state.links.find((l) => l.id === a.i).symbol = a.s; AtlasViewer.refreshHotspots(); }, { i: link.id, s: symbol });
    await page.waitFor((i) => !!document.querySelector(`#panoView .hs[data-kind="link"][data-id="${i}"] .hot`), { timeout: 15000 }, link.id);
    return hot(link.id);
  };
  await page.waitFor((i) => !!document.querySelector(`#panoView .hs[data-kind="link"][data-id="${i}"] .hot`), { timeout: 15000 }, link.id);
  const r = await hot(link.id);
  assert.ok(r, 'hotspot tautan berisi panah dan label');
  assert.equal(r.deg, 315);
  assert.equal(r.aria, `${link.label}, Forward left`);
  assert.equal(r.text, link.label);
  assert.ok(r.round, 'tombolnya lingkaran');
  assert.ok(r.below && r.centered, 'label di bawah tengah lingkaran');
  assert.ok(r.anchor, 'titik hotspot = pusat lingkaran, label tidak menggeser');

  const want = { up: 0, 'up-right': 45, right: 90, 'down-right': 135, down: 180, 'down-left': 225, left: 270 };
  for (const [s, deg] of Object.entries(want)) assert.equal((await show(s)).deg, deg, s);

  // Arah yang tidak dikenal jatuh ke panah maju.
  const u = await show('sideways');
  assert.equal(u.deg, 0);
  assert.equal(u.aria, `${link.label}, Forward`);
  assert.deepEqual(errors(), []);
});

test('REV-5: nama di tabel Scene membuka Viewer', async () => {
  // Scene demo yang punya tag, observation, dan tautan keluar.
  const ids = await page.eval(async () => {
    const [t, o, l] = await Promise.all([atlasApi('tagController.php?all=1'), atlasApi('observationController.php'), atlasApi('navLinkController.php?all=1')]);
    const scene = t.data.map((x) => x.scene_id).find((id) => o.data.some((x) => x.scene_id === id) && l.data.some((x) => x.scene_id === id));
    const link = l.data.find((x) => x.scene_id === scene);
    return { scene, link: { id: link.id, yaw: Number(link.yaw) } };
  });
  assert.ok(ids.scene, 'data demo harus punya scene dengan tag, observation, dan tautan');
  await route('scene');
  await page.waitFor((id) => !!document.querySelector(`.scene-list [data-pick="${id}"]`), { timeout: 15000 }, ids.scene);
  await page.eval((id) => document.querySelector(`.scene-list [data-pick="${id}"]`).click(), ids.scene);
  await page.waitFor(() => !!document.querySelector('[data-se-open^="tag:"]'), { timeout: 15000 });

  // Tag: Viewer terbuka di scene ini dengan tag itu terpilih.
  const tagId = await page.eval(() => document.querySelector('[data-se-open^="tag:"]').dataset.seOpen.split(':')[1]);
  await page.click('[data-se-open^="tag:"]');
  await page.waitFor(() => document.querySelector('#appSheet')?.dataset.route === 'viewer' && AtlasViewer.loaded, { timeout: 20000 });
  await page.waitFor((id) => !!document.querySelector(`[data-sel="tag-${id}"]`), { timeout: 15000 }, tagId);
  assert.equal(await page.eval(() => AtlasViewer.state.scene.id), ids.scene);

  // Tautan: Viewer terbuka di scene asal tautan, menghadap panahnya.
  await route('scene');
  await page.waitFor((id) => !!document.querySelector(`[data-se-open="link:${id}"]`), { timeout: 15000 }, ids.link.id);
  await page.click(`[data-se-open="link:${ids.link.id}"]`);
  await page.waitFor(() => document.querySelector('#appSheet')?.dataset.route === 'viewer' && AtlasViewer.loaded, { timeout: 20000 });
  await page.waitFor((y) => { const c = AtlasViewer.current(); return c.yaw !== null && Math.abs(((c.yaw - y + 540) % 360) - 180) < 2; }, { timeout: 15000 }, ids.link.yaw);
  assert.equal(await page.eval(() => AtlasViewer.state.scene.id), ids.scene);

  // Form yang belum disimpan tetap ada setelah pindah ke Viewer dan kembali.
  await route('scene');
  await page.waitFor(() => !!document.querySelector('[data-se-edit^="obs:"]'), { timeout: 15000 });
  await page.click('[data-se-edit^="obs:"]');
  await page.waitFor(() => !!document.querySelector('#obsForm #of-title'), { timeout: 15000 });
  await page.type('#of-title', 'Draf REV-5');
  await page.click('[data-se-open^="tag:"]');
  await page.waitFor(() => document.querySelector('#appSheet')?.dataset.route === 'viewer' && AtlasViewer.loaded, { timeout: 20000 });
  await route('scene');
  await page.waitFor(() => !!document.querySelector('#obsForm #of-title'), { timeout: 15000 });
  assert.equal(await page.eval(() => document.querySelector('#of-title').value), 'Draf REV-5');
  assert.deepEqual(errors(), []);
});

const inViewer = (sceneId) => page.waitFor((id) => document.querySelector('#appSheet')?.dataset.route === 'viewer' && AtlasViewer.loaded && AtlasViewer.state.scene?.id === id, { timeout: 20000 }, sceneId);

test('REV-7: View in Viewer di Observations berupa tombol dan membuka temuannya', async () => {
  await route('temuan');
  await page.waitFor(() => !!document.querySelector('#detViewer'));
  const look = () => page.eval(() => {
    const a = document.querySelector('#detViewer'), cs = getComputedStyle(a), r = a.getBoundingClientRect(), cell = a.closest('.cell').getBoundingClientRect(), name = a.previousElementSibling.getBoundingClientRect();
    return { btn: a.classList.contains('btn'), border: cs.borderTopWidth, underline: cs.textDecorationLine, tall: r.height >= 28, icon: !!a.querySelector('svg'), inside: r.left >= cell.left && r.right <= cell.right + 0.5, apart: r.left - name.right >= 8 || r.top - name.bottom >= 4 };
  });
  const want = { btn: true, border: '1px', underline: 'none', tall: true, icon: true, inside: true, apart: true };
  assert.deepEqual(await look(), want);
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    assert.deepEqual(await look(), want, 'ponsel');
  } finally { await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); }

  const o = await page.eval(async () => {
    const id = Number(document.querySelector('#obsTable tr[aria-current="true"]').dataset.sel);
    return { id, scene: (await atlasApi('observationController.php')).data.find((x) => x.id === id).scene_id };
  });
  await page.click('#detViewer');
  await inViewer(o.scene);
  await page.waitFor((id) => !!document.querySelector(`[data-sel="obs-${id}"]`), { timeout: 15000 }, o.id);
  assert.deepEqual(errors(), []);
});

test('REV-8: kode scene di Scene links membuka scene itu di Viewer', async () => {
  const open = async () => { await route('tautan'); await page.waitFor(() => !!document.querySelector('#linkTable tr[aria-current="true"]')); };
  const current = () => page.eval(() => Number(document.querySelector('#linkTable tr[aria-current="true"]').dataset.sel));
  await open();
  const first = await current();
  const [a, b] = await page.eval(() => [...document.querySelectorAll('#linkTable tr[data-sel]:not([aria-current="true"])')].slice(0, 2).map((tr) => Number(tr.dataset.sel)));

  // Mouse pada kode scene baris yang tidak terpilih.
  await page.click(`#linkTable tr[data-sel="${a}"] .plate`);
  await inViewer(a);

  // Keyboard: Enter pada kode scene membuka Viewer, bukan hanya memilih barisnya.
  await open();
  await page.eval((id) => document.querySelector(`#linkTable tr[data-sel="${id}"] .plate`).focus(), b);
  await page.key('Enter', 'Enter', 13);
  await inViewer(b);

  // Bagian lain dari baris tetap memilih baris, dengan mouse maupun Enter.
  await open();
  await page.click(`#linkTable tr[data-sel="${a}"] td:nth-child(2)`);
  assert.equal(await current(), a);
  await page.eval((id) => document.querySelector(`#linkTable tr[data-sel="${id}"]`).focus(), first);
  await page.key('Enter', 'Enter', 13);
  assert.equal(await current(), first);
  assert.equal(await page.eval(() => location.hash), '#tautan');

  // Panel detail: scene ini, tujuan (keluar), dan asal (masuk). Tautan tanpa pasangan balik, supaya kodenya
  // hanya ada di satu tabel dan klik tidak jatuh ke tabel yang lain.
  const link = await page.eval(async () => (await atlasApi('navLinkController.php?all=1')).data
    .find((l, _, all) => !all.some((m) => m.scene_id === l.target_scene_id && m.target_scene_id === l.scene_id)));
  const detail = async (sel, sceneId) => {
    await open();
    await page.eval((id) => document.querySelector(`#linkTable tr[data-sel="${id}"] td:nth-child(2)`).click(), sel);
    await page.click(`.links-split .detail .plate[data-open-scene="${sceneId}"]`);
    await inViewer(sceneId);
  };
  await detail(link.scene_id, link.scene_id);
  await detail(link.scene_id, link.target_scene_id);
  await detail(link.target_scene_id, link.scene_id);
  assert.deepEqual(errors(), []);
});

// ---------- dropdown yang bisa diketik (js/atlas/combo.js) ----------
const ci = (sel) => `${sel} + .combo .combo-input`;
const comboItems = (sel) => page.eval((s) => [...document.querySelectorAll(`${s} + .combo [role="option"]`)].map((li) => li.textContent.replace(/\s+/g, ' ').trim()), sel);
// Teks yang tampil: nilai input, atau placeholder bila opsi terpilih bernilai kosong ("All scenes").
const comboText = (sel) => page.eval((s) => { const i = document.querySelector(`${s} + .combo .combo-input`); return i.value || i.placeholder; }, sel);
async function typeInto(sel, text) {
  await page.eval((s) => { const i = document.querySelector(s); i.focus(); i.value = ''; }, ci(sel));
  await page.send('Input.insertText', { text });
}
async function pickScene() {
  await route('scene');
  await page.waitFor(() => !!document.querySelector('.scene-list [data-pick]'), { timeout: 15000 });
  await page.eval(() => document.querySelector('.scene-list [data-pick]').click());
  await page.waitFor(() => !!document.querySelector('#seLinkNew'), { timeout: 15000 });
}

test('REV-1: dropdown bisa diketik, Enter memilih, change terkirim', async () => {
  const scenes = await page.eval(async () => (await atlasApi('getScenes.php?fields=list')).data.map((s) => ({ id: s.id, code: s.scene_id, title: s.title || '' })));
  const target = scenes[1];
  await route('tautan');
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#linkScene'));
  await page.eval(() => { window.__chg = 0; document.querySelector('#linkScene').addEventListener('change', () => { window.__chg++; }); });
  await typeInto('#linkScene', target.code);
  await page.waitFor(() => document.querySelectorAll('#linkScene + .combo [role="option"]').length > 0, { timeout: 5000 });
  const items = await comboItems('#linkScene');
  assert.ok(items.every((t) => t.toLowerCase().includes(target.code.toLowerCase())), JSON.stringify(items));
  const want = `${target.code} ${target.title}`.trim();
  const at = items.indexOf(want);
  assert.ok(at >= 0, `opsi ${want} ada di daftar`);
  for (let i = 0; i < at; i++) await page.key('ArrowDown', 'ArrowDown', 40);
  await page.key('Enter', 'Enter', 13);
  assert.equal(await page.eval(() => document.querySelector('#linkScene').value), String(target.id));
  assert.equal(await page.eval(() => window.__chg), 1);
  assert.equal(await comboText('#linkScene'), want);

  // Kode + kata pertama judul (satu spasi) tetap ketemu.
  const word = target.title.split(/\s+/)[0] || '';
  await typeInto('#linkScene', `${target.code} ${word}`);
  await page.waitFor(() => document.querySelectorAll('#linkScene + .combo [role="option"]').length > 0, { timeout: 5000 });
  assert.ok((await comboItems('#linkScene')).includes(want));
  // Daftar penuh tanpa batas: semua opsi tampil.
  await page.key('Escape', 'Escape', 27);
  await page.click('#linkScene + .combo .combo-btn');
  await page.waitFor(() => document.querySelector('#linkScene + .combo .combo-input').getAttribute('aria-expanded') === 'true', { timeout: 5000 });
  assert.equal((await comboItems('#linkScene')).length, await page.eval(() => document.querySelector('#linkScene').options.length));
  assert.deepEqual(errors(), []);
});

test('REV-1: Esc dan blur tidak menerima teks bebas', async () => {
  await route('tautan');
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#linkScene'));
  const picked = await page.eval(() => {
    const s = document.querySelector('#linkScene');
    s.dispatchEvent(new Event('atlas-combo-open'));
    const o = s.options[1]; s.value = o.value;
    return { value: o.value, text: o.text };
  });
  assert.equal(await comboText('#linkScene'), picked.text);
  await typeInto('#linkScene', 'zzzz-tidak-ada');
  await page.waitFor(() => /No matches/.test(document.querySelector('#linkScene + .combo .combo-menu')?.textContent || ''), { timeout: 5000 });
  await page.key('Escape', 'Escape', 27);
  assert.equal(await comboText('#linkScene'), picked.text);
  assert.equal(await page.eval(() => document.querySelector('#linkScene + .combo .combo-input').getAttribute('aria-expanded')), 'false');
  await typeInto('#linkScene', 'zzz');
  await page.eval(() => document.querySelector('#linkQ').focus());
  assert.equal(await comboText('#linkScene'), picked.text);
  assert.equal(await page.eval(() => document.querySelector('#linkScene').value), picked.value);
  assert.deepEqual(errors(), []);
});

test('REV-1: fokus, grup, dan Esc', async () => {
  // Form baru: fokus ada di input combo, tetapi daftar belum terbuka.
  await pickScene();
  await page.eval(() => document.querySelector('#seLinkNew').click());
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#lf-target'));
  await page.waitFor((s) => document.activeElement === document.querySelector(s), { timeout: 5000 }, ci('#lf-target'));
  assert.equal(await page.eval((s) => document.querySelector(s).getAttribute('aria-expanded'), ci('#lf-target')), 'false');

  // Viewer: mengetik nama area menampilkan judul grupnya dan semua scene di area itu.
  await viewer();
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#scenePick'));
  const area = await page.eval(() => { const a = AtlasViewer.state.scenes.find((s) => s.area)?.area; return { name: a, n: AtlasViewer.state.scenes.filter((s) => s.area === a).length }; });
  await typeInto('#scenePick', area.name);
  await page.waitFor(() => document.querySelectorAll('#scenePick + .combo [role="option"]').length > 0, { timeout: 5000 });
  const groups = await page.eval(() => [...document.querySelectorAll('#scenePick + .combo .combo-group')].map((g) => g.textContent.trim()));
  assert.ok(groups.includes(area.name), JSON.stringify(groups));
  assert.ok((await comboItems('#scenePick')).length >= area.n);
  await page.key('Escape', 'Escape', 27);

  // Mode tempatkan di Viewer: Esc pertama hanya menutup daftar, Esc kedua membatalkan mode.
  await page.eval(() => AtlasViewerEdit.start('tag'));
  assert.equal(await page.eval(() => document.getElementById('pano').classList.contains('placing')), true);
  await page.click(ci('#scenePick'));
  await page.waitFor((s) => document.querySelector(s).getAttribute('aria-expanded') === 'true', { timeout: 5000 }, ci('#scenePick'));
  await page.key('Escape', 'Escape', 27);
  assert.equal(await page.eval((s) => document.querySelector(s).getAttribute('aria-expanded'), ci('#scenePick')), 'false');
  assert.equal(await page.eval(() => document.getElementById('pano').classList.contains('placing')), true);
  await page.key('Escape', 'Escape', 27);
  assert.equal(await page.eval(() => document.getElementById('pano').classList.contains('placing')), false);
  assert.deepEqual(errors(), []);
});

test('REV-1: perubahan dari kode ikut tampil', async () => {
  await route('tautan');
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#linkScene'));
  const text = await page.eval(() => {
    const s = document.querySelector('#linkScene');
    s.dispatchEvent(new Event('atlas-combo-open'));
    s.value = s.options[2].value;
    return s.options[2].text;
  });
  assert.equal(await comboText('#linkScene'), text);
  await page.eval(() => { document.querySelector('#linkScene').innerHTML = '<option value="a">Alpha</option>'; });
  await page.waitFor(() => document.querySelector('#linkScene + .combo .combo-input').value === 'Alpha', { timeout: 5000 });
  await page.eval(() => { document.querySelector('#linkScene').disabled = true; });
  await page.waitFor(() => document.querySelector('#linkScene + .combo .combo-input').disabled === true, { timeout: 5000 });

  // Observations: ganti Area membangun ulang daftar Scene, teksnya kembali ke "All scenes".
  await route('temuan');
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#obsScene'));
  await page.eval(() => { const a = document.querySelector('#obsArea'); a.value = a.options[1].value; a.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#obsScene'));
  assert.equal(await comboText('#obsScene'), 'All scenes');
  assert.deepEqual(errors(), []);
});

test('REV-1: dropdown tidak menandai form berubah', async () => {
  await pickScene();
  await page.eval(() => document.querySelector('#seTagNew').click());
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#tf-icon'));
  const before = await page.eval(() => { const f = document.querySelector('#tagForm'); window.__inputs = 0; f.addEventListener('input', () => { window.__inputs++; }); return JSON.stringify(atlasSnapshot(f)); });
  await typeInto('#tf-icon', 'abc');
  await page.key('Escape', 'Escape', 27);
  assert.equal(await page.eval(() => JSON.stringify(atlasSnapshot(document.querySelector('#tagForm')))), before);
  assert.equal(await page.eval(() => window.__inputs), 0);
  assert.deepEqual(errors(), []);
});

test('REV-1: menu dropdown tetap di layar 375 px', async () => {
  await page.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 800, deviceScaleFactor: 1, mobile: false });
  try {
    await pickScene();
    await page.eval(() => document.querySelector('#seLinkNew').click());
    await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#lf-target'));
    await page.eval((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), ci('#lf-target'));
    await page.click(ci('#lf-target'));
    await page.waitFor((s) => document.querySelector(s).getAttribute('aria-expanded') === 'true', { timeout: 5000 }, ci('#lf-target'));
    const r = await page.eval(() => {
      const m = document.querySelector('#lf-target + .combo .combo-menu').getBoundingClientRect();
      const sheet = document.querySelector('#appSheet');
      return { left: m.left, right: m.right, over: sheet.scrollWidth - sheet.clientWidth };
    });
    assert.ok(r.left >= 0 && r.right <= 375, JSON.stringify(r));
    assert.ok(r.over <= 0, JSON.stringify(r));
    for (const name of ['tag', 'tautan', 'temuan']) {
      await route(name);
      await page.waitFor(() => !!document.querySelector('.toolbar .combo'), { timeout: 15000 });
      const t = await page.eval(() => {
        const sheet = document.querySelector('#appSheet');
        return { over: sheet.scrollWidth - sheet.clientWidth, rights: [...document.querySelectorAll('.toolbar .combo')].map((c) => Math.round(c.getBoundingClientRect().right)) };
      });
      assert.ok(t.over <= 0 && t.rights.every((x) => x <= 375), `${name}: ${JSON.stringify(t)}`);
    }
  } finally {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  }
  assert.deepEqual(errors(), []);
});

test('REV-1: filter History tidak bertumpuk di 375, 800, dan 1280 px', async () => {
  // Filter History baru tampil bila riwayat punya entri.
  const r = await page.eval(() => atlasApi('reportController.php', { method: 'POST', json: { action: 'log', entry: { action: 'print', reportTitle: 'REV-1 riwayat', recipients: [], fileName: '' } } }));
  assert.equal(r.status, 'success', JSON.stringify(r));
  try {
    for (const width of [375, 800, 1280]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await route('laporan');
      await page.waitFor(() => !!document.querySelector('[data-rtab="riwayat"]'), { timeout: 15000 });
      await page.eval(() => document.querySelector('[data-rtab="riwayat"]').click());
      await page.waitFor(() => document.querySelectorAll('.rp-log .log-filters .combo').length === 4, { timeout: 15000 });
      // Kotak ketik harus tetap di dalam kotak dropdown-nya; dulu menonjol dan menutupi filter sebelahnya.
      const bad = await page.eval(() => [...document.querySelectorAll('.rp-log .log-filters .combo')].map((c) => {
        const a = c.getBoundingClientRect(), b = c.querySelector('.combo-input').getBoundingClientRect();
        return { id: c.previousElementSibling.id, combo: [Math.round(a.left), Math.round(a.right)], input: [Math.round(b.left), Math.round(b.right)] };
      }).filter((x) => x.input[0] < x.combo[0] - 1 || x.input[1] > x.combo[1] + 1));
      assert.deepEqual(bad, [], `${width}px`);
    }
  } finally {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  }
  assert.deepEqual(errors(), []);
});

test('REV-1: field Icon tag yang diubah bergaris sama dengan field lain yang diubah', async () => {
  await route('tag');
  await page.waitFor(() => !!document.querySelector('#tagTable [data-more]'), { timeout: 15000 });
  await page.eval(() => document.querySelector('#tagTable [data-more]').click());
  await page.waitFor(() => !!document.querySelector('.tag-more:not([hidden]) [id^="mi-"] + .combo .combo-input'), { timeout: 15000 });
  const look = await page.eval(() => {
    const more = document.querySelector('.tag-more:not([hidden])');
    const label = more.querySelector('input[id^="ml-"]'), icon = more.querySelector('select[id^="mi-"]');
    label.value += ' REV'; label.dispatchEvent(new Event('input', { bubbles: true }));
    icon.value = [...icon.options].find((o) => o.value !== icon.value).value; icon.dispatchEvent(new Event('change', { bubbles: true }));
    const css = (el) => { const s = getComputedStyle(el); return { border: s.borderTopColor, bg: s.backgroundColor }; };
    return { staged: label.classList.contains('changed') && icon.classList.contains('changed'), label: css(label), icon: css(icon.nextElementSibling.querySelector('.combo-input')) };
  });
  try {
    assert.equal(look.staged, true);
    assert.deepEqual(look.icon, look.label);
  } finally {
    await page.eval(() => document.querySelector('#stageDiscard').click());
  }
  assert.deepEqual(errors(), []);
});

const icoPath = (sel) => page.eval((s) => { const p = document.querySelector(`${s} + .combo .combo-ico path`); return p ? p.getAttribute('d') : null; }, sel);

test('REV-3: dropdown ikon menampilkan gambar ikon', async () => {
  // Dropdown ikon lama sudah dihapus; tinggal satu komponen (combo.js).
  assert.deepEqual(await page.eval(() => [typeof window.atlasIconSelectHtml, typeof window.atlasWireIconSelects, typeof window.atlasSyncIconSelects]), ['undefined', 'undefined', 'undefined']);

  // Tag baru: ikon terpilih tampil di dalam kotak, dan setiap opsi di menu punya gambar.
  await pickScene();
  await page.eval(() => document.querySelector('#seTagNew').click());
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#tf-icon'));
  assert.equal(await icoPath('#tf-icon'), await page.eval(() => ATLAS_ICON_PATHS[atlasTagIcon(document.querySelector('#tf-icon').value).icon]));
  await page.click(ci('#tf-icon'));
  await page.waitFor((s) => document.querySelector(s).getAttribute('aria-expanded') === 'true', { timeout: 5000 }, ci('#tf-icon'));
  assert.deepEqual(await page.eval(() => {
    const lis = [...document.querySelectorAll('#tf-icon + .combo [role="option"]')];
    return { n: lis.length, withIcon: lis.filter((li) => li.querySelector('svg')).length };
  }), await page.eval(() => { const n = document.querySelector('#tf-icon').options.length; return { n, withIcon: n }; }));
  await page.key('Escape', 'Escape', 27);

  // Type observation dan Arrow direction.
  await page.eval(() => document.querySelector('#seObsNew').click());
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#of-type'));
  assert.equal(await icoPath('#of-type'), await page.eval(() => ATLAS_ICON_PATHS[ATLAS_OBS_TYPE_ICON[document.querySelector('#of-type').value]]));
  await page.eval(() => document.querySelector('#seLinkNew').click());
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#lf-symbol'));
  assert.equal(await icoPath('#lf-symbol'), await page.eval(() => ATLAS_ICON_PATHS['arrow-' + document.querySelector('#lf-symbol').value]));

  // Filter Type di Observations: "All types" tanpa ikon, tipe lain dengan ikon; kembali ke "All types" tanpa ikon.
  await route('temuan');
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#obsType'));
  assert.equal(await icoPath('#obsType'), null);
  const v = await page.eval(() => { const s = document.querySelector('#obsType'); const val = s.options[1].value; s.value = val; s.dispatchEvent(new Event('change', { bubbles: true })); return val; });
  await page.waitFor((val) => document.querySelector('#obsType')?.value === val && !!document.querySelector('#obsType + .combo .combo-ico path'), { timeout: 15000 }, v);
  assert.equal(await icoPath('#obsType'), await page.eval((val) => ATLAS_ICON_PATHS[ATLAS_OBS_TYPE_ICON[val]], v));
  await page.eval(() => { const s = document.querySelector('#obsType'); s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitFor(() => document.querySelector('#obsType')?.value === '' && !document.querySelector('#obsType + .combo .combo-ico path'), { timeout: 15000 });
  assert.deepEqual(errors(), []);
});

test('REV-3: ikon jenis temuan di dropdown tetap berwarna per jenis', async () => {
  await route('temuan');
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#obsType'));
  await page.eval(() => { const s = document.querySelector('#obsType'); s.value = s.options[1].value; });
  await page.click(ci('#obsType'));
  await page.waitFor((s) => document.querySelector(s).getAttribute('aria-expanded') === 'true', { timeout: 5000 }, ci('#obsType'));
  const c = await page.eval(() => {
    const s = document.querySelector('#obsType'), icon = ATLAS_OBS_TYPE_ICON[s.value];
    // Warna acuan: ikon jenis yang sama seperti di tabel/detail (.obs-type[data-obs-icon] di style.css).
    const ref = document.createElement('span');
    ref.className = 'obs-type'; ref.dataset.obsIcon = icon; ref.innerHTML = atlasIcon(icon, 14);
    document.body.append(ref);
    const want = getComputedStyle(ref.querySelector('svg')).color;
    ref.remove();
    const color = (el) => (el ? getComputedStyle(el).color : null);
    return { want, input: color(s.nextElementSibling.querySelector('.combo-ico svg')), menu: color(s.nextElementSibling.querySelector('[role="option"][aria-selected="true"] svg')) };
  });
  await page.key('Escape', 'Escape', 27);
  await page.eval(() => { document.querySelector('#obsType').value = ''; });
  assert.deepEqual({ input: c.input, menu: c.menu }, { input: c.want, menu: c.want });
  assert.deepEqual(errors(), []);
});

test('REV-4: Found bolak-balik tetap jam yang sama', async () => {
  const o = await page.eval(async () => { const x = (await atlasApi('observationController.php')).data[0]; return { id: x.id, scene_id: x.scene_id }; });
  const openScene = async () => {
    await route('scene');
    await page.waitFor((id) => !!document.querySelector(`.scene-list [data-pick="${id}"]`), { timeout: 15000 }, o.scene_id);
    await page.eval((id) => document.querySelector(`.scene-list [data-pick="${id}"]`).click(), o.scene_id);
    await page.waitFor((id) => !!document.querySelector(`[data-se-edit="obs:${id}"]`), { timeout: 15000 }, o.id);
  };
  const editObs = async () => {
    await page.eval((id) => document.querySelector(`[data-se-edit="obs:${id}"]`).click(), o.id);
    await page.waitFor(() => !!document.querySelector('#obsForm #of-found'), { timeout: 15000 });
  };
  const setFound = (v) => page.eval((x) => { const f = document.querySelector('#of-found'); f.value = x; f.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const foundOf = (id) => page.eval(async (x) => (await (await fetch(`observationController.php?id=${x}`)).json()).data.found_at, id);

  // 1-3. Jam lokal disimpan sebagai UTC, dan tampil lagi sebagai jam lokal yang sama.
  await openScene();
  await editObs();
  await setFound('2026-12-28T23:30');
  await page.eval(() => document.querySelector('#obsForm').requestSubmit());
  await page.waitFor(() => !document.querySelector('#obsForm'), { timeout: 15000 });
  const want = await page.eval(() => atlasLocalInputToUtc('2026-12-28T23:30'));
  assert.match(want, /^2026-12-2[89] \d{2}:30:00$/);
  assert.equal(await foundOf(o.id), want);
  await editObs();
  assert.equal(await page.eval(() => document.querySelector('#of-found').value), '2026-12-28T23:30');

  // 5. Besok (melewati atribut max lewat kode) ditolak server; nilainya tidak berubah.
  await page.eval(() => {
    const t = new Date(AtlasClock.now().getTime() + 86400000), p = (n) => String(n).padStart(2, '0');
    const f = document.querySelector('#of-found');
    f.value = `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}:${p(t.getMinutes())}`;
    f.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#obsForm').requestSubmit();
  });
  await page.waitFor(() => { const e = document.querySelector('#obsForm .err'); return !!e && !e.hidden && e.textContent.includes('The found date cannot be in the future.'); }, { timeout: 15000 });
  assert.equal(await foundOf(o.id), want);
  await page.eval(() => document.querySelector('#obsForm [data-form-cancel]').click());

  // 4. Detail Observations: Found tampil sebelum Recorded, dalam jam lokal.
  await page.eval((id) => AtlasObservations.focus(id), o.id);
  await route('temuan');
  await page.waitFor(() => [...document.querySelectorAll('dt')].some((d) => d.textContent === 'Recorded'), { timeout: 15000 });
  const det = await page.eval(() => {
    const dts = [...document.querySelectorAll('dt')];
    const found = dts.find((d) => d.textContent === 'Found');
    return { order: dts.map((d) => d.textContent), text: found ? found.nextElementSibling.textContent : null };
  });
  assert.ok(det.order.indexOf('Found') >= 0 && det.order.indexOf('Found') < det.order.indexOf('Recorded'), JSON.stringify(det.order));
  assert.equal(det.text, await page.eval((w) => atlasFmt.dateTime(atlasUtcLocal(w)), want));

  // 6. Form baru: Found berisi sekarang (jam lokal), dengan batas max.
  await openScene();
  await page.eval(() => document.querySelector('#seObsNew').click());
  await page.waitFor(() => !!document.querySelector('#obsForm #of-found'), { timeout: 15000 });
  const fresh = await page.eval(() => { const f = document.querySelector('#of-found'); return { diff: Math.abs(new Date(f.value).getTime() - AtlasClock.now().getTime()), max: f.getAttribute('max') }; });
  assert.ok(fresh.diff <= 65000, JSON.stringify(fresh));
  assert.match(fresh.max || '', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

  // 7. Simpan baru tanpa menyentuh Found: server memakai waktu input.
  const made = await page.eval(async (sid) => {
    const form = document.querySelector('#obsForm');
    form.querySelector('#of-title').value = 'REV-4 tanpa Found';
    return AtlasEntityForms.saveObs(form, null, sid, { pitch: 1, yaw: 2 }, []);
  }, o.scene_id);
  assert.equal(made.status, 'success', JSON.stringify(made));
  assert.equal(made.data.found_at, made.data.created_at);

  // 8. Edit hanya PIC: Found (lengkap dengan detik) tidak ikut berubah.
  const kept = await page.eval(async (x) => {
    const form = document.createElement('form');
    form.innerHTML = AtlasEntityForms.obsFields(x);
    document.body.append(form);
    form.querySelector('#of-pic').value = 'Tim REV-4';
    const r = await AtlasEntityForms.saveObs(form, x, x.scene_id, { pitch: x.pitch, yaw: x.yaw }, []);
    form.remove();
    await atlasApi('observationController.php', { method: 'POST', form: { action: 'delete', id: String(x.id) } });
    return r;
  }, made.data);
  assert.equal(kept.status, 'success', JSON.stringify(kept));
  assert.deepEqual({ pic: kept.data.pic, found_at: kept.data.found_at }, { pic: 'Tim REV-4', found_at: made.data.found_at });
  assert.deepEqual(errors().filter((e) => !/status of 422/.test(e)), []);
});
test('REV-4: Found menampilkan tanggal dan jam di layar 375 px', async () => {
  // Kolom setengah lebar memotong jam pada datetime-local; field Found memakai lebar penuh form.
  await page.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 800, deviceScaleFactor: 1, mobile: false });
  try {
    const o = await page.eval(async () => { const x = (await atlasApi('observationController.php')).data[0]; return { id: x.id, scene_id: x.scene_id }; });
    await route('scene');
    await page.waitFor((id) => !!document.querySelector(`.scene-list [data-pick="${id}"]`), { timeout: 15000 }, o.scene_id);
    await page.eval((id) => document.querySelector(`.scene-list [data-pick="${id}"]`).click(), o.scene_id);
    await page.waitFor((id) => !!document.querySelector(`[data-se-edit="obs:${id}"]`), { timeout: 15000 }, o.id);
    await page.eval((id) => document.querySelector(`[data-se-edit="obs:${id}"]`).click(), o.id);
    await page.waitFor(() => !!document.querySelector('#obsForm #of-found'), { timeout: 15000 });
    const w = await page.eval(() => ({ found: document.querySelector('#of-found').getBoundingClientRect().width, title: document.querySelector('#of-title').getBoundingClientRect().width }));
    assert.ok(Math.abs(w.found - w.title) < 1, JSON.stringify(w));
    assert.deepEqual(errors(), []);
  } finally {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  }
});
// ---------- temuan review akhir (combo.js, CSV) ----------
test('REV-1: Tab memilih opsi yang disorot, blur hanya menerima teks yang sama persis', async () => {
  await pickScene();
  await page.eval(() => document.querySelector('#seTagNew').click());
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#tf-icon'));
  await page.eval(() => { window.__chg = 0; document.querySelector('#tf-icon').addEventListener('change', () => { window.__chg++; }); });
  const valueOf = (text) => page.eval((t) => [...document.querySelector('#tf-icon').options].find((o) => o.text === t).value, text);

  // Ketik sebagian lalu Tab: opsi yang disorot dipilih (seperti type-ahead <select> asli).
  await typeInto('#tf-icon', 'sta');
  await page.waitFor(() => document.querySelectorAll('#tf-icon + .combo [role="option"]').length > 0, { timeout: 5000 });
  const first = (await comboItems('#tf-icon'))[0];
  await page.key('Tab', 'Tab', 9);
  assert.equal(await page.eval(() => document.querySelector('#tf-icon').value), await valueOf(first));
  assert.equal(await page.eval(() => window.__chg), 1);

  // Blur dengan teks yang sama persis (beda huruf besar-kecil) diterima.
  await typeInto('#tf-icon', 'building');
  await page.eval(() => document.activeElement.blur());
  assert.equal(await page.eval(() => document.querySelector('#tf-icon').value), await valueOf('Building'));
  assert.equal(await comboText('#tf-icon'), 'Building');

  // Blur dengan potongan teks tidak diterima: pilihan tetap, teks kembali.
  await typeInto('#tf-icon', 'tre');
  await page.eval(() => document.activeElement.blur());
  assert.equal(await page.eval(() => document.querySelector('#tf-icon').value), await valueOf('Building'));
  assert.equal(await comboText('#tf-icon'), 'Building');
  assert.equal(await page.eval(() => window.__chg), 2);
  assert.deepEqual(errors(), []);
});

test('REV-1: Enter pada daftar panjang memakai hasil ketikan terakhir', async () => {
  await route('temuan');
  await page.eval(() => {
    const s = document.createElement('select');
    s.id = 'revBig';
    s.innerHTML = '<option value="">Choose</option>' + Array.from({ length: 930 }, (_, i) => `<option value="${i}">Item ${String(i).padStart(4, '0')}</option>`).join('');
    document.querySelector('#appSheet').prepend(s);
  });
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 5000 }, ci('#revBig'));
  await typeInto('#revBig', 'Item 09');
  await new Promise((r) => setTimeout(r, 300));
  // Ketikan berikutnya dan Enter datang sebelum jeda saring 100 ms habis.
  await page.send('Input.insertText', { text: '12' });
  await page.key('Enter', 'Enter', 13);
  assert.equal(await page.eval(() => document.querySelector('#revBig').value), '912');
  assert.deepEqual(errors(), []);
});

test('REV-1: Enter pada dropdown tertutup membuka daftar, tidak menyimpan form', async () => {
  await pickScene();
  await page.waitFor(() => !!document.querySelector('[data-se-edit^="obs:"]'), { timeout: 15000 });
  await page.click('[data-se-edit^="obs:"]');
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#of-type'));
  await page.eval(() => { window.__sub = 0; document.addEventListener('submit', (e) => { window.__sub++; e.preventDefault(); e.stopPropagation(); }, true); });
  await page.eval((s) => document.querySelector(s).focus(), ci('#of-type'));
  assert.equal(await page.eval((s) => document.querySelector(s).getAttribute('aria-expanded'), ci('#of-type')), 'false');
  await page.key('Enter', 'Enter', 13);
  assert.equal(await page.eval(() => window.__sub), 0);
  assert.equal(await page.eval((s) => document.querySelector(s).getAttribute('aria-expanded'), ci('#of-type')), 'true');
  assert.deepEqual(errors(), []);
});

test('REV-1: field wajib tetap terbaca wajib di combo', async () => {
  await pickScene();
  await page.eval(() => document.querySelector('#seLinkNew').click());
  await page.waitFor((s) => !!document.querySelector(s), { timeout: 15000 }, ci('#lf-target'));
  assert.equal(await page.eval((s) => document.querySelector(s).getAttribute('aria-required'), ci('#lf-target')), 'true');
  assert.deepEqual(errors(), []);
});

test('REV-4: CSV menulis Found dan Recorded dalam jam lokal', async () => {
  await route('temuan');
  await page.waitFor(() => !!document.querySelector('#obsCsv'), { timeout: 15000 });
  const rows = await page.eval(async () => {
    window.__csv = null;
    window.atlasDownload = (name, body) => { window.__csv = String(body); };
    document.querySelector('#obsCsv').click();
    // Parser CSV kecil: sel berkutip boleh berisi koma, kutip ganda, dan baris baru.
    const s = window.__csv.replace(/^\uFEFF/, ''), lines = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\r' && s[i + 1] === '\n') { row.push(cell); lines.push(row); row = []; cell = ''; i++; }
      else cell += ch;
    }
    row.push(cell); lines.push(row);
    const head = lines[0], all = (await atlasApi('observationController.php')).data;
    return lines.slice(1).map((c) => {
      const o = all.find((x) => x.observation_id === c[head.indexOf('Observation ID')]);
      return { found: c[head.indexOf('Found at')], recorded: c[head.indexOf('Recorded at')], wantFound: atlasUtcLocal(o.found_at), wantRecorded: atlasUtcLocal(o.created_at) };
    });
  });
  assert.ok(rows.length > 0);
  for (const r of rows) assert.deepEqual([r.found, r.recorded], [r.wantFound, r.wantRecorded]);
  assert.deepEqual(errors(), []);
});
