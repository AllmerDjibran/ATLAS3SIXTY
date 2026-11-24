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
    const selected = rows[1].getAttribute('aria-selected');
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

test('BUG-24: Ringkasan tidak overflow pada empat lebar layar', async () => {
  for (const width of [1440, 1024, 768, 390]) {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    const widths = await page.eval(() => { const el = document.querySelector('#appSheet'); return { client: el.clientWidth, scroll: el.scrollWidth }; });
    assert.ok(widths.scroll <= widths.client, `${width}: ${JSON.stringify(widths)}`);
  }
});
