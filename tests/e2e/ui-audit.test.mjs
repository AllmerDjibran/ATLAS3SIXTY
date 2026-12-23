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
