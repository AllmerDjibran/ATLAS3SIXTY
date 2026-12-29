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

test('BUG-01: halaman tamu tidak reload atau kehilangan isian setelah interval pemeriksaan sesi', async () => {
  await page.goto('about:blank');
  await fresh(page, server);
  await page.type('#inputUser', 'Draf nama pengguna');
  await page.eval(() => { window.guestMarker = 'tetap'; });
  await page.eval(() => new Promise((resolve) => setTimeout(resolve, 11500)));
  assert.equal(await page.eval(() => window.guestMarker), 'tetap');
  assert.equal(await page.eval(() => document.querySelector('#inputUser').value), 'Draf nama pengguna');
});

test('BUG-04: respons Scene terlambat tidak menimpa rute aktif', async () => {
  await page.eval(() => {
    const original = window.atlasApi;
    window.atlasApi = async (...args) => {
      const result = await original(...args);
      if (args[0] === 'getScenes.php' && !window.releaseScene) await new Promise((resolve) => { window.releaseScene = resolve; });
      return result;
    };
    AtlasShell.go('scene');
  });
  await page.waitFor(() => !!window.releaseScene);
  await route('pengguna');
  await page.eval(() => window.releaseScene());
  await page.eval(() => new Promise((resolve) => setTimeout(resolve, 100)));
  assert.equal(await page.eval(() => !!document.querySelector('#userQ') && !document.querySelector('#sceneForm')), true);
  assert.deepEqual(errors(), []);
});

test('BUG-03: data scene terbaru menang saat respons tidak berurutan', async () => {
  await viewer();
  const ids = await page.eval(() => AtlasViewer.state.scenes.slice(0, 3).map((s) => s.id));
  await page.eval((id) => {
    const original = window.atlasApi;
    window.atlasApi = async (...args) => {
      const result = await original(...args);
      if (args[0] === `tagController.php?scene_id=${id}`) await new Promise((resolve) => { window.releaseTags = resolve; });
      return result;
    };
    window.firstOpen = AtlasViewer.open(id);
  }, ids[1]);
  await page.waitFor(() => !!window.releaseTags);
  assert.equal(await page.eval((id) => AtlasViewer.open(id), ids[2]), true);
  assert.equal(await page.eval(() => window.firstOpen), false, 'superseded open must settle');
  await page.eval(() => window.releaseTags());
  await page.eval(() => new Promise((resolve) => setTimeout(resolve, 100)));
  const state = await page.eval(() => ({ id: AtlasViewer.state.scene.id, ids: [...AtlasViewer.state.tags, ...AtlasViewer.state.obs, ...AtlasViewer.state.links].map((x) => x.scene_id) }));
  assert.equal(state.id, ids[2]);
  assert.ok(state.ids.every((id) => id === ids[2]));
  assert.deepEqual(errors(), []);
});

test('BUG-02: editor tag dan mode pindah ditutup saat scene berganti', async () => {
  await viewer();
  const tag = await page.eval(() => AtlasViewer.state.tags[0]);
  assert.ok(tag);
  await page.eval(() => AtlasViewer.select('tag', AtlasViewer.state.tags[0].id));
  await page.click('#selEdit');
  assert.equal(await page.eval(() => !!document.querySelector('#tagForm')), true);
  await page.eval(() => AtlasViewer.open(AtlasViewer.state.scenes[1].id));
  assert.equal(await page.eval(() => !!document.querySelector('#tagForm')), false);
  const saved = await page.eval((id) => atlasApi('tagController.php?all=1').then((r) => r.data.find((t) => t.id === id)), tag.id);
  assert.equal(saved.scene_id, tag.scene_id);
  await page.eval((id) => AtlasViewer.open(id), tag.scene_id);
  await page.eval(() => AtlasViewerEdit.start('tag', AtlasViewer.state.tags[0]));
  await page.eval(() => AtlasViewer.open(AtlasViewer.state.scenes[1].id));
  assert.equal(await page.eval(() => document.querySelector('#pano').classList.contains('placing')), false);
  assert.deepEqual(errors(), []);
});

test('BUG-18: satu klik horizon hanya memanggil lookAt sekali', async () => {
  await viewer();
  await page.eval(async () => { await AtlasViewer.open(AtlasViewer.state.scenes[1].id); await AtlasViewer.open(AtlasViewer.state.scenes[2].id); });
  const calls = await page.eval(() => {
    const original = AtlasViewer.lookAt;
    let count = 0;
    AtlasViewer.lookAt = () => { count++; };
    const el = document.querySelector('#horizon'), r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent('click', { clientX: r.left + r.width / 2, bubbles: true }));
    AtlasViewer.lookAt = original;
    return count;
  });
  assert.equal(calls, 1);
});

test('BUG-19/20: PI terlambat aman dan picker batal saat keluar Viewer', async () => {
  await viewer();
  await page.eval(() => {
    const original = window.atlasApi;
    window.atlasApi = async (...args) => {
      if (args[0] === 'piController.php?action=batch') {
        await new Promise((resolve) => { window.releasePi = resolve; });
        return { status: 'success', data: [] };
      }
      return original(...args);
    };
    AtlasViewer.reload();
    window.pickResult = 'pending';
    AtlasViewerEdit.requestPick(AtlasViewer.state.scene.id, 'titik uji', 'scene').then((p) => { window.pickResult = p; });
  });
  await page.waitFor(() => !!window.releasePi);
  await route('temuan');
  await page.eval(() => window.releasePi());
  await page.waitFor(() => window.pickResult !== 'pending');
  assert.equal(await page.eval(() => window.pickResult), null);
  assert.deepEqual(errors(), []);
});

test('BUG-14/23: draft dan foto pengganti bertahan di Viewer lalu URL lama dilepas', async () => {
  await route('scene');
  await page.type('#sf-title', 'Judul draf dipertahankan');
  await page.eval(async () => {
    const original = URL.revokeObjectURL;
    window.revoked = [];
    URL.revokeObjectURL = (url) => { window.revoked.push(url); original.call(URL, url); };
    const c = document.createElement('canvas'); c.width = 800; c.height = 400;
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg'));
    const files = new DataTransfer(); files.items.add(new File([blob], 'replacement.jpg', { type: 'image/jpeg' }));
    const input = document.querySelector('#sf-file'); input.files = files.files; input.dispatchEvent(new Event('change'));
  });
  await page.waitFor(() => document.querySelector('#sfPreviewImg')?.src.startsWith('blob:'));
  const old = await page.eval(() => document.querySelector('#sfPreviewImg').src);
  await page.click('#sfFromViewer');
  await page.waitFor(() => AtlasViewer.loaded, { timeout: 20000 });
  await page.eval(() => AtlasViewer.pannellum.lookAt(0, 37, 100, false));
  await page.click('#setDefaultView');
  await page.waitFor(() => Math.abs(AtlasViewer.state.scene.default_yaw - 37) < 1);
  await route('scene');
  assert.equal(await page.eval(() => document.querySelector('#sf-title').value), 'Judul draf dipertahankan');
  assert.ok(await page.eval(() => document.querySelector('#sfPreviewImg').src.startsWith('blob:')));
  assert.ok(Math.abs(Number(await page.eval(() => document.querySelector('#sf-yaw').value)) - 37) < 1);
  assert.ok((await page.eval(() => window.revoked)).includes(old));
  await page.click('#sceneCancel');
  await page.waitFor(() => document.querySelector('#sf-title')?.value !== 'Judul draf dipertahankan');
  assert.deepEqual(errors(), []);
});

test('BUG-22: EXIF segera menampilkan status, dedupe, dan pesan HTTP yang tepat', async () => {
  await route('scene');
  await page.eval(() => {
    const original = window.fetch;
    window.exifRequests = [];
    window.fetch = async (url, opts) => {
      if (opts?.headers?.Range) {
        window.exifRequests.push(opts.headers.Range);
        await new Promise((resolve) => { window.releaseExif = resolve; });
        return new Response('', { status: 404 });
      }
      return original(url, opts);
    };
    document.querySelector('#sfReadExif').click();
    document.querySelector('#sfReadExif').click();
  });
  await page.waitFor(() => !!window.releaseExif);
  assert.match(await page.eval(() => document.querySelector('#sfExifHint').textContent), /Reading EXIF/);
  assert.deepEqual(await page.eval(() => window.exifRequests), ['bytes=0-131071']);
  await page.eval(() => window.releaseExif());
  await page.waitFor(() => /HTTP 404/.test(document.querySelector('#sfExifHint').textContent));
  assert.equal(await page.eval(() => document.querySelector('#sfReadExif').disabled), false);
});

test('BUG-15: refresh rute yang sama menghormati batal dan persetujuan leave guard', async () => {
  await viewer();
  await page.eval(() => {
    window.beforeSheet = document.querySelector('#appSheet');
    AtlasShell.setLeaveGuard(() => 'Simulasi belum disimpan');
    window.confirmCount = 0;
    atlasDialog.open = async () => { window.confirmCount++; return false; };
    AtlasShell.refresh();
  });
  await page.waitFor(() => window.confirmCount === 1);
  assert.equal(await page.eval(() => window.beforeSheet === document.querySelector('#appSheet')), true);
  await page.eval(async () => { atlasDialog.open = async () => true; await AtlasShell.refresh(); });
  assert.equal(await page.eval(() => window.beforeSheet === document.querySelector('#appSheet')), false);
});

test('BUG-16: pencarian global kedua pada Temuan memperbarui detail', async () => {
  const observations = await page.eval(() => atlasApi('observationController.php').then((r) => r.data.slice(0, 2)));
  for (const o of observations) {
    await page.type('#shellSearchInput', o.observation_id);
    await page.eval(() => document.querySelector('#shellSearch').requestSubmit());
    await page.waitFor((title) => document.querySelector('#h-det')?.textContent === title, {}, o.title);
    assert.equal(await page.eval(() => document.querySelector('#shellSearchInput').value), '');
  }
});

test('BUG-21: kegagalan daftar Scene terlihat sebagai error dengan retry', async () => {
  await page.eval(() => {
    const original = window.atlasApi;
    window.atlasApi = (...args) => args[0] === 'getScenes.php' ? Promise.resolve({ status: 'error', message: 'Server uji tidak tersedia' }) : original(...args);
  });
  await route('scene');
  assert.match(await page.eval(() => document.querySelector('#appSheet').textContent), /Server uji tidak tersedia/);
  assert.equal(await page.eval(() => !!document.querySelector('#sceneForm')), false);
  assert.equal(await page.eval(() => !!document.querySelector('[data-retry]')), true);
});

test('BUG-17: pencarian lokal mempertahankan input, caret, dan draf tanpa memuat ulang API', async () => {
  for (const [name, selector] of [['pengguna', '#userQ'], ['tag', '#tagQ'], ['temuan', '#obsQ']]) {
    await route(name);
    if (name === 'pengguna') {
      await page.click('#userAdd');
      await page.waitFor(() => !!document.querySelector('#userForm'));
      await page.type('#uf-name', 'Draf akun');
    }
    if (name === 'tag') await page.type('[data-edit][data-k="description"]', 'Draf tag');
    const result = await page.eval((selector) => {
      const input = document.querySelector(selector), sheet = document.querySelector('#appSheet');
      const original = window.atlasApi;
      let lists = 0;
      window.atlasApi = (...args) => { if (['getAccounts.php?format=json', 'getScenes.php', 'tagController.php?all=1', 'observationController.php'].includes(args[0])) lists++; return original(...args); };
      input.focus();
      input.value = 'zzx'; input.setSelectionRange(1, 1); input.dispatchEvent(new Event('input'));
      const same = input === document.querySelector(selector) && sheet === document.querySelector('#appSheet') && document.activeElement === input && input.selectionStart === 1;
      input.value = ''; input.dispatchEvent(new Event('input'));
      window.atlasApi = original;
      return { same, lists };
    }, selector);
    assert.deepEqual(result, { same: true, lists: 0 }, name);
    if (name === 'pengguna') assert.equal(await page.eval(() => document.querySelector('#uf-name').value), 'Draf akun');
    if (name === 'tag') assert.equal(await page.eval(() => document.querySelector('[data-edit][data-k="description"]').value), 'Draf tag');
  }
  await page.waitFor(() => !!document.querySelector('#h-det'));
  assert.deepEqual(errors(), []);
});

test('Tautan: pemilihan dan pencarian mempertahankan tabel tanpa memuat daftar ulang', async () => {
  await route('tautan');
  const result = await page.eval(() => {
    const selectors = ['#appSheet', '.page-head', '#linkQ', '#linkArea', '.links-table', '#linkTable'];
    const refs = selectors.map((s) => document.querySelector(s));
    const rows = [...document.querySelectorAll('#linkTable [data-sel]')];
    const original = window.atlasApi, calls = [];
    window.atlasApi = (...args) => { calls.push(args[0]); return original(...args); };
    const table = document.querySelector('.links-table');
    table.scrollTop = 100;
    const top = table.scrollTop;
    rows[1].click(); rows[2].click(); rows[1].click();
    const sameRows = rows.every((row, i) => row === document.querySelectorAll('#linkTable [data-sel]')[i]);
    const selected = rows[1].getAttribute('aria-current');
    const scroll = table.scrollTop === top;
    const input = document.querySelector('#linkQ');
    input.focus(); input.value = 'zzx'; input.setSelectionRange(1, 1); input.dispatchEvent(new Event('input'));
    const focus = document.activeElement === input && input.selectionStart === 1;
    const empty = !document.querySelector('#linkNoMatch').hidden;
    input.value = ''; input.dispatchEvent(new Event('input'));
    window.atlasApi = original;
    return { same: selectors.every((s, i) => refs[i] === document.querySelector(s)), sameRows, selected, scroll, focus, empty, calls };
  });
  assert.deepEqual(result, { same: true, sameRows: true, selected: 'true', scroll: true, focus: true, empty: true, calls: [] });
  assert.deepEqual(errors(), []);
});

test('Tautan: gagal hapus mempertahankan detail dan berhasil hapus memperbarui data setempat', async () => {
  await route('tautan');
  await page.eval(() => {
    [...document.querySelectorAll('#linkTable [data-sel]')].find((row) => Number(row.querySelectorAll('td')[1].textContent) > 0).click();
    window.linkRefs = ['#appSheet', '.page-head', '#linkQ', '.links-table', '#linkTable', '.links-split .detail'].map((s) => document.querySelector(s));
    window.linkToDelete = document.querySelector('[data-del-link]').dataset.delLink;
    window.linkOriginalApi = window.atlasApi;
    window.linkCalls = [];
    window.linkFail = true;
    atlasDialog.open = async () => true;
    window.atlasApi = (...args) => {
      window.linkCalls.push(args[0]);
      if (args[0] === 'navLinkController.php' && args[1]?.method === 'DELETE' && window.linkFail) return Promise.resolve({ status: 'error', code: 'E-006', message: 'Penghapusan uji gagal' });
      return window.linkOriginalApi(...args);
    };
    document.querySelector('[data-del-link]').click();
  });
  await page.waitFor(() => document.body.textContent.includes('Penghapusan uji gagal'));
  assert.equal(await page.eval(() => !!document.querySelector(`[data-del-link="${window.linkToDelete}"]`)), true);
  await page.eval(() => { window.linkFail = false; document.querySelector(`[data-del-link="${window.linkToDelete}"]`).click(); });
  await page.waitFor(() => !document.querySelector(`[data-del-link="${window.linkToDelete}"]`));
  assert.equal(await page.eval(() => ['#appSheet', '.page-head', '#linkQ', '.links-table', '#linkTable', '.links-split .detail'].every((s, i) => document.querySelector(s) === window.linkRefs[i])), true);
  assert.deepEqual(await page.eval(() => window.linkCalls.filter((url) => ['navLinkController.php?all=1', 'tagController.php?all=1', 'observationController.php'].includes(url))), []);
  assert.deepEqual(errors(), []);
});

test('PERF-TAUTAN: daftar panjang dirender bertahap tanpa listener per baris, dan ganti pilihan hanya menyentuh dua baris', async () => {
  // Data demo diperbanyak di browser (database tidak disentuh): 12 scene demo + 400 scene sintetis yang berantai.
  // Dulu 930 baris + 930 opsi dirender dalam satu innerHTML, setiap klik baris membangun ulang seluruh halaman,
  // dan setiap baris punya onclick + onkeydown sendiri: halaman terasa macet di data nyata.
  const EXTRA = 400;
  await page.eval((extraCount) => {
    const original = window.atlasApi;
    window.atlasApi = async (url, ...rest) => {
      const r = await original(url, ...rest);
      if (r.status !== 'success') return r;
      if (url === 'getScenes.php') {
        const base = r.data[0];
        const extra = Array.from({ length: extraCount }, (_, i) => ({ ...base, id: 900000 + i, scene_id: `syn_${i}`, title: `Synthetic ${i}` }));
        return { ...r, data: [...r.data, ...extra] };
      }
      if (url === 'navLinkController.php?all=1') {
        const extra = Array.from({ length: extraCount - 1 }, (_, i) => ({ id: 900000 + i, scene_id: 900000 + i, target_scene_id: 900001 + i, label: `to ${i + 1}`, yaw: 10, scene_code: `syn_${i}`, target_scene_name: `syn_${i + 1}` }));
        return { ...r, data: [...r.data, ...extra] };
      }
      return r;
    };
    // Jumlah baris pada render pertama tabel (sebelum potongan berikutnya ditambahkan).
    window.linkFirstRows = null;
    const mo = new MutationObserver(() => {
      const tbody = document.querySelector('#linkTable tbody');
      if (tbody && window.linkFirstRows === null) { window.linkFirstRows = tbody.rows.length; mo.disconnect(); }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }, EXTRA);
  await route('tautan');
  const total = await page.eval(() => Number(/of (\d+) scenes/.exec(document.querySelector('#linkCount').textContent)[1]));
  assert.ok(total > 400, `jumlah scene ${total}`);
  await page.waitFor((n) => document.querySelectorAll('#linkTable tbody tr').length === n, { timeout: 20000 }, total);
  const first = await page.eval(() => window.linkFirstRows);
  assert.ok(first > 0 && first < total, `render pertama ${first} dari ${total} baris`);
  // Urutan baris tetap urutan id, dan hitungan "N of M" sesuai data.
  const list = await page.eval(() => {
    const ids = [...document.querySelectorAll('#linkTable tbody tr')].map((tr) => Number(tr.dataset.sel));
    return { sorted: ids.every((id, i) => i === 0 || ids[i - 1] < id), count: document.querySelector('#linkCount').textContent };
  });
  assert.deepEqual(list, { sorted: true, count: `${total} of ${total} scenes` });

  // Tidak ada listener per baris (klik/Enter lewat delegasi pada tabel).
  const { result: rowRef } = await page.send('Runtime.evaluate', { expression: 'document.querySelector("#linkTable tbody tr:last-child")' });
  const { listeners } = await page.send('DOMDebugger.getEventListeners', { objectId: rowRef.objectId });
  assert.deepEqual(listeners.map((l) => l.type), [], 'baris tidak punya listener sendiri');
  assert.equal(await page.eval(() => [...document.querySelectorAll('#linkTable tbody tr')].every((tr) => tr.onclick === null && tr.onkeydown === null)), true);

  // Opsi filter Scene diisi saat dropdown dibuka (atlas-combo-open dari combo.js), bukan saat halaman dibuka.
  assert.ok(await page.eval(() => document.querySelector('#linkScene').options.length) <= 2, 'opsi Scene belum diisi sebelum dibuka');
  assert.equal(await page.eval(() => { const s = document.querySelector('#linkScene'); const i = s.nextElementSibling.querySelector('.combo-input'); i.focus(); i.click(); const n = s.options.length; i.blur(); return n; }), total + 1);

  // Klik dan Enter pada baris: hanya aria-current dua baris yang berubah; tabel dan kalimat pembuka tetap.
  const touched = await page.eval(() => {
    const tbody = document.querySelector('#linkTable tbody');
    const sub = document.querySelector('.page-head .sub');
    const records = [];
    const mo = new MutationObserver((list) => records.push(...list));
    mo.observe(tbody, { attributes: true, childList: true, subtree: true, characterData: true });
    mo.observe(sub, { childList: true, subtree: true, characterData: true });
    const rows = [...tbody.rows].filter((tr) => tr.getAttribute('aria-current') !== 'true');
    rows[300].click();
    rows[350].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    records.push(...mo.takeRecords());
    mo.disconnect();
    return {
      records: records.map((r) => `${r.type}:${r.attributeName || ''}`),
      selected: rows[350].getAttribute('aria-current'),
      heading: document.querySelector('#h-tl').textContent,
      expected: rows[350].cells[0].querySelector('span:not(.plate)').textContent,
    };
  });
  assert.deepEqual(touched.records, ['attributes:aria-current', 'attributes:aria-current', 'attributes:aria-current', 'attributes:aria-current']);
  assert.equal(touched.selected, 'true');
  assert.equal(touched.heading, touched.expected);

  // Cari tersimpan antar-kunjungan: baris yang menyusul bertahap ikut tersaring, hitungan dari data.
  await page.eval(() => { const i = document.querySelector('#linkQ'); i.value = 'syn_1'; i.dispatchEvent(new Event('input')); });
  await route('akun');
  await route('tautan');
  await page.waitFor((n) => document.querySelectorAll('#linkTable tbody tr').length === n, { timeout: 20000 }, total);
  const filtered = await page.eval(() => ({
    visible: [...document.querySelectorAll('#linkTable tbody tr')].filter((tr) => !tr.hidden).map((tr) => tr.dataset.q),
    count: document.querySelector('#linkCount').textContent,
  }));
  // syn_1, syn_10..19, syn_100..199
  assert.equal(filtered.visible.length, 111);
  assert.ok(filtered.visible.every((q) => q.toLowerCase().includes('syn_1')));
  assert.equal(filtered.count, `111 of ${total} scenes`);
  await page.eval(() => { const i = document.querySelector('#linkQ'); i.value = ''; i.dispatchEvent(new Event('input')); });
  assert.deepEqual(errors(), []);
});

test('PERF-TAG: daftar tag panjang tanpa baris detail eager atau listener per sel, filter dan Discard tanpa parse ulang, PI hanya menulis sel yang berubah', async () => {
  // Data demo diperbanyak di browser (database tidak disentuh): 21 tag demo + 300 tag sintetis.
  // Dulu setiap buka, cari, filter, dan Discard mem-parse ulang seluruh halaman (sekitar 1,4 MB HTML pada
  // 288 tag nyata, 70% di baris detail tersembunyi) dan memasang ulang hampir 5 ribu listener: halaman terasa macet.
  const EXTRA = 300;
  await page.eval((extraCount) => {
    const original = window.atlasApi;
    window.piBatches = 0;
    window.tagIds = null;
    window.atlasApi = async (url, ...rest) => {
      const u = String(url);
      if (u.startsWith('piController.php?action=settings')) return { status: 'success', data: { pollInterval: 5, staleMinutes: 5 } };
      if (u.startsWith('piController.php?action=batch')) {
        window.piBatches++;
        return { status: 'success', data: rest[0].json.paths.map((p) => ({ piTag: p, value: null, timestamp: null, uom: '', status: 'Error', code: 'E-511', error: 'PI batch failed: uji' })) };
      }
      if (u === 'getScenes.php') window.sceneParams = rest[0] && rest[0].params;
      const r = await original(url, ...rest);
      if (u === 'tagController.php?all=1' && r.status === 'success') {
        const base = r.data[0];
        const extra = Array.from({ length: extraCount }, (_, i) => ({ ...base, id: 900000 + i, label: `SYN-${i}`, description: `Synthetic ${i}`, pi_tag: null, datasheet_url: null }));
        // Label nyata berupa nama peralatan beberapa kata (data live: "Emergency Push Button").
        extra[0].label = 'Emergency Push Button';
        const data = [...r.data, ...extra];
        window.tagIds = data.map((t) => t.id);
        return { ...r, data };
      }
      return r;
    };
    // Jumlah baris pada render pertama tabel (sebelum potongan berikutnya ditambahkan).
    window.tagFirstRows = null;
    const mo = new MutationObserver(() => {
      const tbody = document.querySelector('#tagTable tbody');
      if (tbody && window.tagFirstRows === null) { window.tagFirstRows = tbody.querySelectorAll(':scope > tr:not(.tag-more)').length; mo.disconnect(); }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }, EXTRA);
  await route('tag');
  const total = await page.eval(() => window.tagIds.length);
  assert.ok(total > 300, `jumlah tag ${total}`);
  assert.deepEqual(await page.eval(() => window.sceneParams), { fields: 'list' }, 'halaman tag hanya meminta kolom daftar scene');
  const mainRows = () => [...document.querySelectorAll('#tagTable tbody > tr:not(.tag-more)')];
  await page.waitFor((n) => document.querySelectorAll('#tagTable tbody > tr:not(.tag-more)').length === n, { timeout: 20000 }, total);
  const first = await page.eval(() => window.tagFirstRows);
  assert.ok(first > 0 && first < total, `render pertama ${first} dari ${total} baris`);
  assert.equal(await page.eval(() => document.querySelector('#appSheet .toolbar .count').textContent), `${total} of ${total} tags`);

  // Baris detail hanya kerangka kosong sampai chevron diklik; tidak ada kontrol tersembunyi.
  const dom = await page.eval(() => {
    const more = [...document.querySelectorAll('#tagTable tr.tag-more')];
    return {
      more: more.length,
      empty: more.every((tr) => tr.hidden && !tr.firstChild && tr.id === 'more-' + tr.previousElementSibling.querySelector('[data-more]').dataset.more),
      selects: document.querySelectorAll('#tagTable select').length,
      perTag: Math.round(document.querySelectorAll('#tagTable tbody *').length / more.length),
      order: [...document.querySelectorAll('#tagTable [data-more]')].map((b) => Number(b.dataset.more)).join() === window.tagIds.join(),
    };
  });
  assert.deepEqual({ ...dom, perTag: dom.perTag < 40 }, { more: total, empty: true, selects: 0, perTag: true, order: true }, `elemen per tag ${dom.perTag}`);

  // Tidak ada listener per sel/tombol (input, klik chevron, label tag lewat delegasi pada lembar kerja).
  const last = 900000 + EXTRA - 1;
  for (const selector of [`#d-${last}`, `[data-more="${last}"]`, `[data-open-tag="${last}"]`, `#ds-${last}`]) {
    const { result } = await page.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(selector)})` });
    const { listeners } = await page.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
    assert.deepEqual(listeners.map((l) => l.type), [], `${selector} tidak punya listener sendiri`);
  }

  // PI: siklus pertama langsung menulis sel (galat + kode).
  await page.waitFor(() => window.piBatches >= 1 && document.querySelectorAll('#tagTable td[data-pi] .neg').length >= 2, { timeout: 15000 });

  // Chevron membangun baris detail saat pertama dibuka (field dan label sama seperti dulu), lalu menutupnya lagi.
  const mid = 900150;
  await page.click(`[data-more="${mid}"]`);
  const opened = await page.eval((id) => {
    const b = document.querySelector(`[data-more="${id}"]`), row = document.querySelector(`#more-${id}`);
    return {
      expanded: b.getAttribute('aria-expanded'), controls: b.getAttribute('aria-controls'), hidden: row.hidden,
      fields: [...row.querySelectorAll('.field > label')].map((l) => l.getAttribute('for').replace(`-${id}`, '')).join(),
      icons: row.querySelectorAll(`#mi-${id} option`).length, label: row.querySelector(`#ml-${id}`).value,
      chevron: (() => { const d = document.createElement('span'); d.innerHTML = atlasIcon('chevron-down', 14); return b.innerHTML === d.innerHTML; })(),
    };
  }, mid);
  assert.deepEqual(opened, { expanded: 'true', controls: `more-${mid}`, hidden: false, fields: 'ml,mi,me,mt,ms,mlc,mp,mu,mv,mb,mk', icons: 24, label: `SYN-${mid - 900000}`, chevron: true });
  await page.click(`[data-more="${mid}"]`);
  assert.deepEqual(await page.eval((id) => [document.querySelector(`#more-${id}`).hidden, document.querySelector(`[data-more="${id}"]`).getAttribute('aria-expanded')], mid), [true, 'false']);

  // Draf di sel utama dan di baris detail.
  await page.type('#d-900010', 'Draft value');
  await page.click('[data-more="900020"]');
  await page.type('#ml-900020', 'SYN-X');
  assert.equal(await page.eval(() => document.querySelector('#stageCount').textContent), '2 unsaved changes');
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll('#tagTable .changed')].map((el) => el.id)), ['d-900010', 'ml-900020']);

  // Cari: tabel dan baris yang sama dipakai ulang, baris detail tertutup, hitungan dari data, draf tetap.
  const search = await page.eval(async () => {
    const refs = { table: document.querySelector('#tagTable'), results: document.querySelector('#tagResults'), row20: document.querySelector('[data-more="900020"]').closest('tr'), row10: document.querySelector('[data-more="900010"]').closest('tr') };
    const input = document.querySelector('#tagQ');
    input.focus(); input.value = 'syn-2'; input.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 400));
    const rows = [...document.querySelectorAll('#tagTable tbody > tr:not(.tag-more)')];
    return {
      same: refs.table === document.querySelector('#tagTable') && refs.results === document.querySelector('#tagResults') && refs.row20 === document.querySelector('[data-more="900020"]').closest('tr'),
      focus: document.activeElement === input,
      count: document.querySelector('#appSheet .toolbar .count').textContent,
      visible: rows.length,
      match: rows.every((tr) => /syn-2/i.test(tr.querySelector('.plate').textContent)),
      detailClosed: document.querySelector('#more-900020').hidden && document.querySelector('[data-more="900020"]').getAttribute('aria-expanded') === 'false',
      draftGone: !document.querySelector('#d-900010') && !refs.row10.isConnected,
    };
  });
  // SYN-2, SYN-20..29, SYN-200..299
  assert.deepEqual(search, { same: true, focus: true, count: `111 of ${total} tags`, visible: 111, match: true, detailClosed: true, draftGone: true });

  // Tidak ada yang cocok: empty state dan Clear filters dengan teks sama seperti dulu; Clear mengembalikan semua baris berurutan.
  const none = await page.eval(async () => {
    const input = document.querySelector('#tagQ');
    input.value = 'zzx-none'; input.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 400));
    return { text: document.querySelector('#tagResults .empty .grow').textContent, clear: document.querySelector('#tagClear').textContent, table: !!document.querySelector('#tagTable') };
  });
  assert.deepEqual(none, { text: 'No tags match "zzx-none".', clear: 'Clear filters', table: false });
  await page.click('#tagClear');
  // Semua baris kembali (bertahap bila banyak), elemen baris yang sama dipasang ulang.
  await page.waitFor((n) => document.querySelectorAll('#tagTable tbody > tr:not(.tag-more)').length === n, { timeout: 20000 }, total);
  const back = await page.eval(() => ({
    q: document.querySelector('#tagQ').value,
    count: document.querySelector('#appSheet .toolbar .count').textContent,
    order: [...document.querySelectorAll('#tagTable [data-more]')].map((b) => Number(b.dataset.more)).join() === window.tagIds.join(),
    draft: [document.querySelector('#d-900010').value, document.querySelector('#d-900010').classList.contains('changed'), document.querySelector('#ml-900020').value],
    stage: document.querySelector('#stageCount').textContent,
  }));
  assert.deepEqual(back, { q: '', count: `${total} of ${total} tags`, order: true, draft: ['Draft value', true, 'SYN-X'], stage: '2 unsaved changes' });

  // Discard: sel kembali ke nilai asli tanpa membangun ulang baris; stagebar hilang.
  const discard = await page.eval(() => {
    const tbody = document.querySelector('#tagTable tbody');
    const records = [];
    const mo = new MutationObserver((list) => records.push(...list));
    mo.observe(tbody, { childList: true });
    document.querySelector('#stageDiscard').click();
    records.push(...mo.takeRecords());
    mo.disconnect();
    return {
      added: records.reduce((a, r) => a + r.addedNodes.length + r.removedNodes.length, 0),
      values: [document.querySelector('#d-900010').value, document.querySelector('#ml-900020').value],
      changed: document.querySelectorAll('#tagTable .changed').length,
      bar: document.querySelector('#stageBar').hidden,
      closed: document.querySelector('#more-900020').hidden,
    };
  });
  assert.deepEqual(discard, { added: 0, values: ['Synthetic 10', 'SYN-20'], changed: 0, bar: true, closed: true });
  await page.waitFor(() => [...document.querySelectorAll('.atlas-toast, #atlasToastContainer > *')].some((t) => /Changes discarded\./.test(t.textContent)));

  // Siklus PI berikutnya (galat sama, semua baris terpasang) tidak menulis ulang sel.
  await page.eval(() => {
    window.piFrom = window.piBatches;
    window.piWrites = [];
    window.piMo = new MutationObserver((list) => window.piWrites.push(...list.filter((r) => r.target.nodeType === 1 && r.target.closest('td[data-pi]'))));
    window.piMo.observe(document.querySelector('#tagTable tbody'), { childList: true, characterData: true, subtree: true });
  });
  await page.waitFor(() => window.piBatches > window.piFrom, { timeout: 15000 });
  await page.eval(() => new Promise((r) => setTimeout(r, 100)));
  assert.equal(await page.eval(() => { window.piMo.disconnect(); return window.piWrites.length; }), 0);
  assert.ok(await page.eval(() => document.querySelectorAll('#tagTable td[data-pi] .neg').length) >= 2, 'sel PI tetap menampilkan galat');

  // Label beberapa kata patah di spasi sehingga tabel tetap muat di regionnya (dulu kolom Tag melebar
  // sepanjang label dan kolom kanan terpotong); nomor tag tanpa spasi tetap satu baris.
  try {
    for (const width of [375, 641]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      const fit = await page.eval(() => {
        const t = document.querySelector('#tagTable'), sheet = document.querySelector('#appSheet');
        const h = (id) => document.querySelector(`[data-open-tag="${id}"]`).getBoundingClientRect().height;
        return {
          fits: t.getBoundingClientRect().right <= t.parentElement.getBoundingClientRect().right + 1,
          noSideScroll: sheet.scrollWidth <= sheet.clientWidth,
          wraps: h(900000) > h(900001) * 1.5,
          idOneLine: h(900001) < 30,
        };
      });
      assert.deepEqual(fit, { fits: true, noSideScroll: true, wraps: true, idOneLine: true }, `${width}px`);
    }
  } finally {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  }
  assert.deepEqual(errors(), []);
});

test('BUG-24: Ringkasan tidak overflow pada empat lebar layar', async () => {
  for (const width of [1440, 1024, 768, 390]) {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    const widths = await page.eval(() => { const el = document.querySelector('#appSheet'); return { client: el.clientWidth, scroll: el.scrollWidth }; });
    assert.ok(widths.scroll <= widths.client, `${width}: ${JSON.stringify(widths)}`);
  }
});

test('AU-04: tautan lompat ke konten memfokuskan lembar kerja tanpa mengubah hash rute', async () => {
  await route('temuan');
  const result = await page.eval(() => {
    const link = document.querySelector('body > a.skip-link');
    const first = [...document.querySelectorAll('a[href], button, input, [tabindex="0"]')].find((el) => !el.closest('[hidden]'));
    const hiddenTop = link.getBoundingClientRect().bottom;
    link.focus();
    const shownTop = link.getBoundingClientRect().top;
    link.click();
    return { first: first === link, hiddenTop, shownTop, focus: document.activeElement.id, hash: location.hash, text: link.textContent.trim() };
  });
  assert.equal(result.first, true, 'tautan lompat harus elemen fokus pertama');
  assert.ok(result.hiddenTop <= 0, 'tersembunyi sebelum difokus');
  assert.ok(result.shownTop >= 0, 'tampil saat difokus');
  assert.equal(result.focus, 'appSheet');
  assert.equal(result.hash, '#temuan');
  assert.equal(result.text, 'Skip to main content');
  // Fokus tetap di lembar kerja setelah pindah rute (lembar diganti elemen baru).
  await route('tag');
  assert.equal(await page.eval(() => document.activeElement.id), 'appSheet');
});

test('AU-03: drawer ponsel menahan fokus dan mengembalikannya ke tombol menu', async () => {
  await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  try {
    const open = await page.eval(() => {
      document.getElementById('shellNavToggle').click();
      const a = document.activeElement;
      return {
        inSide: !!a.closest('.side'), current: a.getAttribute('aria-current'),
        top: document.querySelector('header.top').inert, sheet: document.getElementById('appSheet').inert,
        skip: document.querySelector('.skip-link').inert, side: document.querySelector('.side').inert,
        backdrop: document.getElementById('shellNavBackdrop').inert,
      };
    });
    assert.deepEqual(open, { inSide: true, current: 'page', top: true, sheet: true, skip: true, side: false, backdrop: false });
    await page.eval(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    assert.deepEqual(await page.eval(() => ({ id: document.activeElement.id, open: document.getElementById('appShell').classList.contains('nav-open'), inert: document.getElementById('appSheet').inert || document.querySelector('header.top').inert })),
      { id: 'shellNavToggle', open: false, inert: false });
    await page.eval(() => document.getElementById('shellNavToggle').click());
    await page.eval(() => document.getElementById('shellNavBackdrop').click());
    assert.equal(await page.eval(() => document.activeElement.id), 'shellNavToggle');
    await page.eval(() => document.getElementById('shellNavToggle').click());
    await page.eval(() => document.querySelector('.side .nav a[data-route="temuan"]').click());
    await page.waitFor(() => document.querySelector('#appSheet')?.dataset.route === 'temuan', { timeout: 20000 });
    assert.equal(await page.eval(() => document.activeElement.id), 'appSheet');
  } finally {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  }
});

test('AU-02/AU-16: kartu detail Observations langsung berisi data daftar, baris terpilih memakai aria-current', async () => {
  await page.eval(() => {
    const original = window.atlasApi;
    window.atlasApi = async (...args) => {
      if (/^observationController\.php\?id=/.test(args[0]) && !window.obsDetailRelease) await new Promise((resolve) => { window.obsDetailRelease = resolve; });
      return original(...args);
    };
  });
  // Rute belum selesai dirender selama detail ditahan, jadi tunggu kartunya saja.
  await page.eval(() => AtlasShell.go('temuan'));
  await page.waitFor(() => !!window.obsDetailRelease && !!document.querySelector('#obsDetail h2'), { timeout: 20000 });
  const early = await page.eval(() => ({
    title: document.querySelector('#obsDetail h2')?.textContent.trim() || '',
    busy: !!document.querySelector('#obsDetail [data-det="history"][aria-busy="true"]'),
    height: document.querySelector('#obsDetail').getBoundingClientRect().height,
    current: document.querySelectorAll('#obsTable tr[aria-current="true"]').length,
    selected: document.querySelectorAll('#obsTable tr[aria-selected]').length,
  }));
  await page.eval(() => window.obsDetailRelease());
  await page.waitFor(() => !document.querySelector('#obsDetail [aria-busy="true"]'));
  const late = await page.eval(() => ({ height: document.querySelector('#obsDetail').getBoundingClientRect().height, rows: document.querySelectorAll('#obsDetail .timeline li').length }));
  assert.ok(early.title.length > 0, 'judul tampil sebelum detail diambil');
  assert.equal(early.busy, true);
  assert.equal(early.current, 1);
  assert.equal(early.selected, 0);
  assert.ok(late.rows >= 1);
  // Tinggi kartu hanya bertambah sebanyak entri riwayat tambahan (sekitar 41 px per entri).
  assert.ok(late.height - early.height <= (late.rows - 1) * 48 + 2, JSON.stringify({ early, late }));
  assert.deepEqual(errors(), []);
});

test('CA-06/CA-08: ubah peran meminta konfirmasi, batal mengembalikan pilihan, istilah Approved accounts', async () => {
  await route('pengguna');
  await page.waitFor(() => !!document.querySelector('[data-role-of]'), { timeout: 20000 });
  const copy = await page.eval(() => ({
    title: [...document.querySelectorAll('.users-main .section-title')].map((h) => h.textContent.replace(/\s+\d+$/, '').trim()),
    option: document.querySelector('#userStatus option[value="approved"]').textContent.trim(),
    sub: document.querySelector('.title-row .sub').textContent,
  }));
  assert.ok(copy.title.includes('Approved accounts'));
  assert.equal(copy.option, 'Approved accounts');
  assert.match(copy.sub, /\d+ approved accounts?\b/);
  assert.doesNotMatch(copy.sub, /active account/);

  await page.eval(() => {
    window.roleCalls = [];
    const original = window.atlasApi;
    window.atlasApi = (...args) => { if (args[1]?.form?.action === 'update_user') window.roleCalls.push(args[1].form.role); return original(...args); };
    const s = document.querySelector('[data-role-of]');
    window.roleBefore = s.value;
    s.value = [...s.options].find((o) => o.value !== s.value).value;
    s.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitFor(() => !document.querySelector('.atlas-dialog-backdrop')?.hidden);
  const dialog = await page.eval(() => ({
    title: document.querySelector('#atlasDialogTitle').textContent,
    ok: document.querySelector('[data-dialog-ok]').textContent,
    msg: document.querySelector('.atlas-dialog-msg').textContent,
  }));
  assert.equal(dialog.title, 'Change role?');
  assert.equal(dialog.ok, 'Change role');
  assert.match(dialog.msg, /^Change ".+" from (Admin|Contributor|Visitor) to (Admin|Contributor|Visitor)\./);
  await page.click('[data-dialog-cancel]');
  assert.equal(await page.eval(() => document.querySelector('[data-role-of]').value === window.roleBefore), true, 'batal mengembalikan peran lama');
  assert.deepEqual(await page.eval(() => window.roleCalls), [], 'batal tidak mengirim perubahan');
  assert.deepEqual(errors(), []);
});

test('CA-11: banyak titik PI gagal memunculkan satu pemberitahuan di atas tabel, sel tetap berkode', async () => {
  await page.eval(() => {
    const original = window.atlasApi;
    window.atlasApi = (...args) => {
      if (String(args[0]).startsWith('piController.php?action=batch')) {
        return Promise.resolve({ status: 'success', data: args[1].json.paths.map((p) => ({ piTag: p, value: null, timestamp: null, uom: '', status: 'Error', code: 'E-511', error: 'PI batch failed: uji' })) });
      }
      if (String(args[0]).startsWith('piController.php?action=settings')) return Promise.resolve({ status: 'success', data: { pollInterval: 600, staleMinutes: 5 } });
      return original(...args);
    };
  });
  await route('tag');
  const linked = await page.eval(() => [...document.querySelectorAll('#tagTable .pi-cell code')].length);
  assert.ok(linked >= 2, 'fixture demo punya beberapa tag bertitik PI');
  await page.waitFor(() => !!document.querySelector('#tagPiNotice'), { timeout: 15000 });
  const notice = await page.eval(() => ({
    text: document.querySelector('#tagPiNotice .grow').textContent,
    role: document.querySelector('#tagPiNotice').getAttribute('role'),
    link: document.querySelector('#tagPiNotice a')?.getAttribute('href'),
    before: !!(document.querySelector('#tagPiNotice').compareDocumentPosition(document.querySelector('#tagResults')) & Node.DOCUMENT_POSITION_FOLLOWING),
    cells: [...document.querySelectorAll('#tagTable td[data-pi]')].filter((td) => /PI error/.test(td.textContent) && /E-511/.test(td.textContent)).length,
  }));
  assert.match(notice.text, /^PI Historian could not be read for \d+ tags \(Code E-511\)\. Check the PI point names and the PI connection in Settings\.$/);
  assert.equal(notice.role, 'status');
  assert.equal(notice.link, '#pengaturan');
  assert.equal(notice.before, true, 'pemberitahuan di atas tabel');
  assert.ok(notice.cells >= 2 && linked >= notice.cells, 'sel tetap menampilkan PI error dan kodenya');
  assert.deepEqual(errors(), []);
});

test('R2: tabel tidak lebih lebar dari regionnya di 641-1280 px, IP log tetap terbaca di rincian', async () => {
  // .sheet memakai overflow-x: clip, jadi tabel yang kelebaran terpotong diam-diam (tombol aksi hilang)
  // tanpa luapan di tingkat halaman. Ukur tiap tabel terhadap induknya.
  const setWidth = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
  try {
    for (const width of [641, 1000, 1280]) {
      await setWidth(width);
      for (const name of ['pengguna', 'prosedur', 'log', 'tag', 'temuan', 'tautan']) {
        await route(name);
        await page.waitFor(() => !!document.querySelector('#appSheet table.data tbody tr'), { timeout: 20000 });
        await page.eval(() => new Promise((resolve) => setTimeout(resolve, 300)));
        const wide = await page.eval(() => [...document.querySelectorAll('#appSheet table')].map((t) => {
          const over = Math.round(t.getBoundingClientRect().right - t.parentElement.getBoundingClientRect().right);
          return over > 1 ? `${t.id || t.className} +${over}px` : null;
        }).filter(Boolean));
        assert.deepEqual(wide, [], `${name} di ${width}px`);
      }
    }
    // Kolom IP disembunyikan di <=900 px; nilainya harus ada di rincian baris.
    await setWidth(800);
    await route('log');
    await page.waitFor(() => !!document.querySelector('[data-log-detail]'), { timeout: 20000 });
    await page.click('[data-log-detail]');
    await page.waitFor(() => !!document.querySelector('.log-detail-body'), { timeout: 10000 });
    assert.match(await page.eval(() => document.querySelector('.log-detail-body').textContent), /IP:\s*\S+/);
  } finally {
    await setWidth(1440);
  }
  assert.deepEqual(errors(), []);
});

test('R3: daftar temuan yang panjang di Viewer tidak menimpa Position in area', async () => {
  const setSize = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  try {
    for (const [width, height] of [[1440, 800], [1024, 600], [390, 844]]) {
      await setSize(width, height);
      await viewer();
      const m = await page.eval(async () => {
        const obs = AtlasViewer.state.obs;
        while (obs.length < 12) obs.push({ ...obs[0], id: 90000 + obs.length, title: `Temuan uji ${obs.length}` });
        AtlasViewer.renderInspector();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        const inspector = document.querySelector('#inspector'), sheet = document.querySelector('#appSheet');
        const result = {
          rows: document.querySelectorAll('.obs-mini li').length, listBottom: box('.obs-mini li:last-child').bottom, mapTop: box('#h-map').top,
          inspectorScrolls: inspector.scrollHeight > inspector.clientHeight, sheetScrolls: sheet.scrollHeight > sheet.clientHeight,
        };
        document.querySelector('#minimap').scrollIntoView({ block: 'end' });
        result.mapReachable = box('#minimap').bottom <= innerHeight + 1 && box('#minimap').height > 0;
        return result;
      });
      const at = `${width}x${height}`;
      assert.equal(m.rows, 12, at);
      assert.ok(m.listBottom <= m.mapTop, `${at}: temuan terakhir (${m.listBottom}) melewati judul peta (${m.mapTop})`);
      assert.ok(m.mapReachable, `${at}: peta harus tetap bisa dicapai dengan menggulir`);
      // Desktop: hanya panel kanan yang bergulir, panorama tetap di tempat.
      if (width === 1440) assert.deepEqual([m.inspectorScrolls, m.sheetScrolls], [true, false], at);
      await route('ringkasan');
    }
  } finally {
    await setSize(1440, 900);
  }
  assert.deepEqual(errors(), []);
});

test('R4: memilih temuan menampilkan detailnya dan menjaga fokus keyboard, tanpa melompatkan panel saat foto menyusul', async () => {
  const setSize = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  // Temuan pertama asli (detailnya dimuat menyusul), sisanya salinan yang sudah punya media.
  const fill = (count) => page.eval((n) => {
    const obs = AtlasViewer.state.obs;
    delete obs[0].media;
    while (obs.length < n) obs.push({ ...obs[0], id: 90000 + obs.length, title: `Temuan uji ${obs.length}`, media: [] });
    AtlasViewer.select(null);
    return obs.map((o) => o.id);
  }, count);
  const look = () => page.eval(() => {
    const title = document.querySelector('.sel-title').getBoundingClientRect(), inspector = document.querySelector('#inspector'), sheet = document.querySelector('#appSheet');
    const top = Math.max(sheet.getBoundingClientRect().top, inspector.getBoundingClientRect().top);
    return {
      title: document.querySelector('.sel-title').textContent, visible: title.top >= top && title.bottom <= innerHeight,
      focus: Number(document.activeElement?.dataset.pickObs) || null, ring: document.activeElement.matches(':focus-visible'), scroll: inspector.scrollTop, sheet: sheet.scrollTop,
    };
  });
  const focusRow = (id) => page.eval((x) => document.querySelector(`[data-pick-obs="${x}"]`).focus(), id);
  const enter = () => page.key('Enter', 'Enter', 13), tab = () => page.key('Tab', 'Tab', 9);
  try {
    await setSize(1440, 800);
    await viewer();
    const ids = await fill(12);

    // Keyboard, dekat ujung daftar: detail terlihat, Tab melanjutkan ke temuan berikutnya.
    await page.eval(() => AtlasViewer.select('obs', AtlasViewer.state.obs[1].id));
    await focusRow(ids[10]);
    assert.ok(await page.eval(() => document.querySelector('#inspector').scrollTop) > 0, 'panel harus tergulir dulu agar tes ini berarti');
    await enter();
    let now = await look();
    assert.deepEqual([now.title, now.visible, now.focus, now.ring], ['Temuan uji 10', true, ids[10], true]);
    await tab();
    assert.equal((await look()).focus, ids[11]);

    // Detail asli menyusul: fokus yang sudah pindah dan guliran pengguna tidak terganggu.
    await page.eval(() => {
      const original = window.atlasApi;
      window.atlasApi = async (...args) => {
        if (/observationController\.php\?id=/.test(String(args[0]))) await new Promise((resolve) => { window.releaseDetail = resolve; });
        return original(...args);
      };
    });
    await focusRow(ids[0]);
    await enter();
    await tab();
    await page.eval(() => { document.querySelector('#inspector').scrollTop = 120; });
    await page.eval(() => releaseDetail());
    await page.waitFor(() => Array.isArray(AtlasViewer.state.obs[0].media), { timeout: 10000 });
    now = await look();
    assert.deepEqual([now.focus, now.scroll], [ids[1], 120]);

    // Mouse: detail terlihat tanpa cincin fokus; penanda di panorama juga membawa panel ke detail.
    await page.eval(() => { document.querySelector('#inspector').scrollTop = 9999; });
    await page.click(`[data-pick-obs="${ids[11]}"]`);
    now = await look();
    assert.deepEqual([now.title, now.visible, now.ring], ['Temuan uji 11', true, false]);
    await page.eval(() => { document.querySelector('#inspector').scrollTop = 9999; document.querySelector('#panoView .hs-tag .hot').click(); });
    assert.equal((await look()).visible, true, 'klik penanda tag');

    // Ponsel: daftar membawa halaman ke detail, penanda panorama tidak menggeser halaman.
    await setSize(390, 844);
    await fill(40);
    await page.eval(() => { const rows = document.querySelectorAll('[data-pick-obs]'), last = rows[rows.length - 1]; last.scrollIntoView({ block: 'center' }); last.click(); });
    now = await look();
    assert.deepEqual([now.title, now.visible], ['Temuan uji 39', true]);
    await page.eval(() => { document.querySelector('#appSheet').scrollTop = 0; document.querySelector('#panoView .hs-tag .hot').click(); });
    assert.equal((await look()).sheet, 0, 'panorama tetap di layar');
  } finally {
    await setSize(1440, 900);
  }
  assert.deepEqual(errors(), []);
});

test('R5: ganti status di panel Viewer menjaga fokus dan guliran, tanpa membuka papan ketik di layar sentuh', async () => {
  const keys = { Enter: 13, Tab: 9, ArrowDown: 40, ArrowUp: 38 };
  const press = async (...names) => { for (const k of names) await page.key(k, k, keys[k]); };
  // Fokus di isian combobox dilaporkan sebagai id <select>-nya.
  const look = () => page.eval(() => {
    const a = document.activeElement, combo = a.closest('.combo');
    return { focus: combo ? combo.previousElementSibling.id : a.id, open: combo ? combo.querySelector('input').getAttribute('aria-expanded') : null, text: document.querySelector('#selStatus').nextElementSibling.querySelector('input').value, scroll: document.querySelector('#inspector').scrollTop };
  });
  const onStatus = () => page.eval(() => document.querySelector('#selStatus').nextElementSibling.querySelector('input').focus({ preventScroll: true }));
  const saved = (id, status) => page.waitFor((x, s) => {
    const o = AtlasViewer.state.obs.find((y) => y.id === x);
    return o.status === s && Array.isArray(o.media) && AtlasViewer.skipNextDataChanged === false;
  }, { timeout: 10000 }, id, status);
  try {
    // Layar pendek supaya panel punya guliran.
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 560, deviceScaleFactor: 1, mobile: false });
    await viewer();
    const id = await page.eval(() => { const o = AtlasViewer.state.obs.find((x) => x.status === 'Open'); AtlasViewer.select('obs', o.id); return o.id; });
    await page.waitFor((x) => Array.isArray(AtlasViewer.state.obs.find((y) => y.id === x).media), {}, id);
    await page.eval(() => { document.querySelector('#inspector').scrollTop = 60; });

    await onStatus();
    await press('ArrowDown', 'ArrowDown', 'Enter');
    await saved(id, 'In Progress');
    assert.deepEqual(await look(), { focus: 'selStatus', open: 'false', text: 'In progress', scroll: 60 });

    // Tab menyimpan pilihan lalu pindah ke Edit; fokus itu juga harus bertahan.
    await press('ArrowDown', 'ArrowDown', 'Tab');
    await saved(id, 'Closed');
    const now = await look();
    assert.deepEqual([now.focus, now.text, now.scroll], ['selEdit', 'Closed', 60]);

    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    assert.equal(await page.eval(() => matchMedia('(pointer: coarse)').matches), true);
    await onStatus();
    await press('ArrowUp', 'ArrowUp', 'Enter');
    await saved(id, 'In Progress');
    assert.equal((await look()).focus === 'selStatus', false, 'layar sentuh: isian tidak difokuskan lagi');
  } finally {
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  }
  assert.deepEqual(errors(), []);
});

test('R6: Save status di Observations mengembalikan fokus ke tombolnya, tanpa merebut fokus yang sudah pindah', async () => {
  await route('temuan');
  await page.waitFor(() => !!document.querySelector('#detSaveStatus'));
  const pick = (status) => page.eval((v) => {
    window.oldSave = document.querySelector('#detSaveStatus');
    document.querySelector('#detStatus').value = v; oldSave.focus();
  }, status);
  // Riwayat adalah bagian terakhir yang dimuat setelah halaman digambar ulang.
  const redrawn = () => page.waitFor(() => !oldSave.isConnected && !!document.querySelector('#detSaveStatus') && !document.querySelector('[data-det="history"][aria-busy]'));
  const look = () => page.eval(() => ({ focus: document.activeElement.id, ring: document.activeElement.matches(':focus-visible'), value: document.querySelector('#detStatus').value }));

  await pick('Closed');
  await page.key('Enter', 'Enter', 13);
  await redrawn();
  await page.waitFor(() => document.activeElement !== document.body, { timeout: 2000 }).catch(() => {});
  assert.deepEqual(await look(), { focus: 'detSaveStatus', ring: true, value: 'Closed' });

  // Pengguna sudah pindah ke pencarian sebelum riwayat selesai dimuat.
  await page.eval(() => {
    const original = window.atlasApi;
    window.atlasApi = async (...args) => {
      if (/observationController\.php\?id=/.test(String(args[0]))) await new Promise((resolve) => { window.releaseDetail = resolve; });
      return original(...args);
    };
  });
  await pick('Open');
  await page.key('Enter', 'Enter', 13);
  await page.waitFor(() => !!window.releaseDetail && !oldSave.isConnected);
  await page.eval(() => { document.querySelector('#obsQ').focus(); releaseDetail(); });
  await redrawn();
  await page.eval(() => new Promise((r) => setTimeout(r, 100)));
  assert.deepEqual([(await look()).focus, (await look()).value], ['obsQ', 'Open']);
  assert.deepEqual(errors(), []);
});

test('R7: status yang gagal disimpan di panel Viewer kembali ke status lama dan bisa dicoba lagi', async () => {
  await viewer();
  const id = await page.eval(() => { const o = AtlasViewer.state.obs.find((x) => x.status === 'Open'); AtlasViewer.select('obs', o.id); return o.id; });
  await page.waitFor((x) => Array.isArray(AtlasViewer.state.obs.find((y) => y.id === x).media), {}, id);
  // Hanya penyimpanan pertama yang gagal.
  await page.eval(() => {
    const original = window.atlasApi;
    window.sent = [];
    window.atlasApi = async (url, options) => {
      if (options?.form?.action !== 'set_status') return original(url, options);
      sent.push(options.form.status);
      return sent.length === 1 ? { status: 'error', message: 'Uji gagal simpan' } : original(url, options);
    };
  });
  const choose = async () => {
    await page.eval(() => document.querySelector('#selStatus').nextElementSibling.querySelector('input').focus());
    for (const [k, code] of [['ArrowDown', 40], ['ArrowDown', 40], ['Enter', 13]]) await page.key(k, k, code);
  };
  const look = () => page.eval(() => {
    const s = document.querySelector('#selStatus'), input = s.nextElementSibling.querySelector('input');
    return { value: s.value, text: input.value, label: document.querySelector('.sel-kind .status').textContent, focused: document.activeElement === input, sent };
  });

  await choose();
  await page.waitFor(() => /Uji gagal simpan/.test(document.body.textContent));
  assert.deepEqual(await look(), { value: 'Open', text: 'Open', label: 'Open', focused: true, sent: ['In Progress'] });

  await choose();
  await page.waitFor((x) => AtlasViewer.state.obs.find((y) => y.id === x).status === 'In Progress' && document.querySelector('#selStatus')?.value === 'In Progress', {}, id);
  assert.deepEqual((await look()).sent, ['In Progress', 'In Progress']);
  assert.deepEqual(errors(), []);
});
