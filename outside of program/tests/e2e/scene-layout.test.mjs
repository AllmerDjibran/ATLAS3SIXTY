import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, fresh } from './lib/app.mjs';

let server, page;

before(async () => {
  ({ server, page } = await setup({ width: 1440, height: 700 }));
});

beforeEach(async () => {
  await fresh(page, server, { as: 'admin', route: 'scene' });
});

after(async () => {
  await page?.close();
  await server?.stop();
});

const appErrors = () => page.consoleErrors().filter((e) => !/favicon\.ico/.test(e));
const scrollState = () => page.eval(() => {
  const state = (selector) => {
    const el = document.querySelector(selector);
    return { top: el.scrollTop, height: el.clientHeight, content: el.scrollHeight, width: el.clientWidth, contentWidth: el.scrollWidth };
  };
  return {
    list: state('.scene-list'), config: state('.scene-config'), sheet: state('#appSheet'),
    searchTop: document.querySelector('#sceneQ').getBoundingClientRect().top,
    sheetBox: (({ top, bottom }) => ({ top, bottom }))(document.querySelector('#appSheet').getBoundingClientRect()),
  };
});

async function wheel(selector, deltaY) {
  const point = await page.eval((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + 8, y: r.top + 40 };
  }, selector);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...point, deltaX: 0, deltaY });
  await page.eval(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

// Furrow v2 "satu gulir": #appSheet satu-satunya penggulir halaman. Form konfigurasi tidak bergulir sendiri.
// Pengecualian yang disengaja: daftar scene ada di kolom samping yang menempel (sticky), dan daftar itu bergulir
// di dalam kolomnya; di ujung daftar gulir diteruskan ke halaman (overscroll-behavior-y: auto).
for (const [width, height] of [[1440, 700], [1024, 600]]) {
  test(`satu gulir: form ikut lembar, daftar scene bergulir di kolom samping yang menempel pada ${width}x${height}`, async () => {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const initial = await scrollState();
    assert.ok(initial.list.content > initial.list.height, 'daftar scene harus memiliki area scroll di kolom samping');
    assert.equal(initial.config.content, initial.config.height, 'form tidak boleh bergulir sendiri');
    assert.ok(initial.sheet.content > initial.sheet.height, 'lembar luar (#appSheet) yang bergulir');
    assert.equal(initial.sheet.contentWidth, initial.sheet.width, 'lembar luar tidak boleh melebar');
    if (width === 1440) assert.equal(initial.config.contentWidth, initial.config.width, 'form desktop tidak perlu scroll horizontal');

    await wheel('.scene-list', 220);
    await page.waitFor(() => document.querySelector('.scene-list').scrollTop > 0);
    const listScrolled = await scrollState();
    assert.equal(listScrolled.sheet.top, 0, 'menggulir daftar tidak menggulir halaman sebelum ujung daftar');
    assert.equal(listScrolled.searchTop, initial.searchTop, 'pencarian tetap terlihat');

    await wheel('.scene-config', 300);
    await page.waitFor(() => document.querySelector('#appSheet').scrollTop > 0);
    const configScrolled = await scrollState();
    assert.equal(configScrolled.config.top, 0);
    assert.equal(configScrolled.list.top, listScrolled.list.top, 'menggulir halaman tidak menggeser daftar');
    assert.ok(configScrolled.searchTop >= configScrolled.sheetBox.top && configScrolled.searchTop + 30 <= configScrolled.sheetBox.bottom, 'pencarian di kolom yang menempel tetap terlihat');

    await page.eval(() => document.querySelector('#sceneForm button[type="submit"]').scrollIntoView({ block: 'center' }));
    assert.equal(await page.eval(() => {
      const pane = document.querySelector('#appSheet').getBoundingClientRect();
      const button = document.querySelector('#sceneForm button[type="submit"]').getBoundingClientRect();
      return button.top >= pane.top && button.bottom <= pane.bottom;
    }), true, 'tombol simpan harus terjangkau');

    await page.eval(() => {
      const list = document.querySelector('.scene-list'); list.scrollTop = list.scrollHeight;
      document.querySelector('#appSheet').scrollTop = 0;
    });
    await wheel('.scene-list', 300);
    await page.waitFor(() => document.querySelector('#appSheet').scrollTop > 0);
    const chained = await scrollState();
    assert.equal(chained.list.top, chained.list.content - chained.list.height, 'daftar tetap di ujungnya');
    assert.equal(chained.config.top, 0);
    assert.deepEqual(appErrors(), []);
  });
}

test('pencarian tidak mereset isian atau scroll konfigurasi', async () => {
  await page.type('#sf-title', 'Judul draft tetap utuh');
  const beforeSearch = await scrollState();
  await page.type('#sceneQ', 'scene-tidak-ada-xyz');
  await page.waitFor(() => !!document.querySelector('#sceneQClear'));
  assert.equal(await page.eval(() => document.querySelectorAll('.scene-list [data-pick]').length), 0);
  assert.equal((await scrollState()).config.top, beforeSearch.config.top);
  assert.equal(await page.eval(() => document.querySelector('#sf-title').value), 'Judul draft tetap utuh');
  await page.click('#sceneQClear');
  await page.waitFor(() => document.querySelectorAll('.scene-list [data-pick]').length > 0);
  assert.equal((await scrollState()).config.top, beforeSearch.config.top);
  assert.equal(await page.eval(() => document.querySelector('#sf-title').value), 'Judul draft tetap utuh');
  assert.deepEqual(appErrors(), []);
});

test('pemilihan scene, scene baru, dan scroll halaman lain tetap bekerja', async () => {
  const next = await page.eval(() => {
    const el = document.querySelector('.scene-list [data-pick][aria-current="false"]');
    return { id: el.dataset.pick, sceneId: el.querySelector('.t').firstChild.textContent };
  });
  await page.click(`[data-pick="${next.id}"]`);
  await page.waitFor((id) => document.querySelector('#sf-sceneId')?.value === id, {}, next.sceneId);
  assert.equal(await page.eval((id) => document.querySelector(`[data-pick="${id}"]`).getAttribute('aria-current'), next.id), 'true');
  assert.equal((await scrollState()).sheet.top, 0);

  await page.click('#sceneNew');
  await page.waitFor(() => !!document.querySelector('#seNote'));
  assert.equal(await page.eval(() => document.querySelector('#sf-sceneId').value), '');
  await wheel('.scene-config', 240);
  await page.waitFor(() => document.querySelector('#appSheet').scrollTop > 0);
  assert.deepEqual([(await scrollState()).list.top, (await scrollState()).config.top], [0, 0], 'yang bergulir lembar, bukan daftar atau form');

  await page.click('.shell-nav [data-route="ringkasan"]');
  await page.waitFor(() => document.querySelector('#appSheet').dataset.route === 'ringkasan');
  assert.equal(await page.eval(() => !!document.querySelector('.scene-view')), false);
  await wheel('#appSheet', 300);
  await page.waitFor(() => document.querySelector('#appSheet').scrollTop > 0);
  assert.deepEqual(appErrors(), []);
});

test('pilih scene, baru, dan batal mempertahankan daftar tanpa mengambil ulang data', async () => {
  await page.eval(() => {
    window.partialScene = { sheet: document.querySelector('#appSheet'), nav: document.querySelector('.scene-editor nav'), list: document.querySelector('.scene-list'), search: document.querySelector('#sceneQ'), config: document.querySelector('.scene-config'), calls: [] };
    const original = window.atlasApi;
    window.atlasApi = (...args) => { partialScene.calls.push(args[0]); return original(...args); };
    partialScene.list.scrollTop = 60;
    partialScene.sheet.scrollTop = 100;
    document.querySelector('[data-pick][aria-current="false"]').click();
  });
  assert.deepEqual(await page.eval(() => ({ sheet: partialScene.sheet === document.querySelector('#appSheet'), nav: partialScene.nav === document.querySelector('.scene-editor nav'), list: partialScene.list === document.querySelector('.scene-list'), search: partialScene.search === document.querySelector('#sceneQ'), config: partialScene.config === document.querySelector('.scene-config'), top: partialScene.list.scrollTop, sheetTop: partialScene.sheet.scrollTop, calls: partialScene.calls })), { sheet: true, nav: true, list: true, search: true, config: true, top: 60, sheetTop: 100, calls: [] });
  await page.click('#sceneNew');
  await page.waitFor(() => !!document.querySelector('#seNote'));
  await page.eval(() => document.querySelector('#sceneCancel').click());
  await page.waitFor(() => !!document.querySelector('#sceneDelete'));
  assert.deepEqual(await page.eval(() => ({ same: partialScene.sheet === document.querySelector('#appSheet') && partialScene.search === document.querySelector('#sceneQ'), calls: partialScene.calls })), { same: true, calls: [] });
  assert.deepEqual(appErrors(), []);
});

test('simpan scene mempertahankan form, peta, pencarian, dan draf ketikan berikutnya', async () => {
  await page.type('#sf-title', 'Judul tersimpan parsial');
  await page.eval(() => {
    window.sceneSave = { sheet: document.querySelector('#appSheet'), form: document.querySelector('#sceneForm'), map: document.querySelector('#sfMap'), search: document.querySelector('#sceneQ'), list: document.querySelector('.scene-list'), calls: [] };
    const original = window.atlasApi;
    window.atlasApi = async (...args) => {
      sceneSave.calls.push(args[0]);
      const result = await original(...args);
      if (args[0] === 'configFormController.php') await new Promise((resolve) => { window.releaseSceneSave = resolve; });
      return result;
    };
    sceneSave.list.scrollTop = 100;
    sceneSave.form.requestSubmit();
  });
  await page.waitFor(() => !!window.releaseSceneSave);
  await page.type('#sf-title', 'Draf sesudah simpan');
  await page.eval(() => window.releaseSceneSave());
  await page.waitFor(() => document.querySelector('#sceneForm h1').textContent.includes('Judul tersimpan parsial'));
  assert.deepEqual(await page.eval(() => ({ same: sceneSave.sheet === document.querySelector('#appSheet') && sceneSave.form === document.querySelector('#sceneForm') && sceneSave.map === document.querySelector('#sfMap') && sceneSave.search === document.querySelector('#sceneQ'), draft: document.querySelector('#sf-title').value, dirty: !document.querySelector('#sceneCancel').disabled, top: sceneSave.list.scrollTop, unrelated: sceneSave.calls.filter((url) => /^(tagController|navLinkController|observationController\.php$)/.test(url)) })), { same: true, draft: 'Draf sesudah simpan', dirty: true, top: 100, unrelated: [] });
  await page.eval(() => document.querySelector('#sceneCancel').click());
  assert.equal(await page.eval(() => document.querySelector('#sf-title').value), 'Judul tersimpan parsial');
  assert.deepEqual(appErrors(), []);
});

test('simpan tag hanya memperbarui seksi tag dan mempertahankan draf lainnya', async () => {
  await page.eval(() => document.querySelector('[data-se-edit^="tag:"]').click());
  await page.type('#tf-description', 'Keterangan tag parsial');
  await page.type('#sf-title', 'Draf scene tidak hilang');
  await page.eval(() => {
    window.entityRefs = ['#appSheet', '#sceneForm', '#seObs', '#seLinks', '.scene-list'].map((s) => document.querySelector(s));
    window.entityCalls = [];
    const original = window.atlasApi;
    window.atlasApi = async (...args) => {
      window.entityCalls.push(args[0]);
      const result = await original(...args);
      if (args[0] === 'tagController.php' && args[1]?.method === 'POST') await new Promise((resolve) => { window.releaseTagSave = resolve; });
      return result;
    };
    document.querySelector('#tagForm').requestSubmit();
  });
  await page.waitFor(() => !!window.releaseTagSave);
  await page.eval(() => document.querySelector('#seObsNew').click());
  await page.type('#of-title', 'Draf temuan baru');
  await page.eval(() => { window.obsDraftForm = document.querySelector('#obsForm'); window.releaseTagSave(); });
  await page.waitFor(() => document.querySelector('#seTags').textContent.includes('Keterangan tag parsial'));
  assert.equal(await page.eval(() => ['#appSheet', '#sceneForm', '#seObs', '#seLinks', '.scene-list'].every((s, i) => document.querySelector(s) === window.entityRefs[i])), true);
  assert.equal(await page.eval(() => document.querySelector('#obsForm') === window.obsDraftForm && document.querySelector('#of-title').value === 'Draf temuan baru' && document.querySelector('#sf-title').value === 'Draf scene tidak hilang'), true);
  assert.deepEqual(await page.eval(() => window.entityCalls.filter((url) => ['tagController.php?all=1', 'observationController.php', 'navLinkController.php?all=1'].includes(url))), ['tagController.php?all=1']);
  assert.deepEqual(appErrors(), []);
});

test('scene baru dan hapus memperbarui daftar setempat tanpa mengganti bingkai', async () => {
  await page.click('#sceneNew');
  await page.type('#sf-sceneId', 'SC-PARTIAL');
  await page.type('#sf-title', 'Scene parsial baru');
  await page.eval(async () => {
    window.createRefs = ['#appSheet', '.scene-editor nav', '#sceneQ', '.scene-list', '.scene-config'].map((s) => document.querySelector(s));
    const canvas = document.createElement('canvas'); canvas.width = 800; canvas.height = 400;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg'));
    const files = new DataTransfer(); files.items.add(new File([blob], 'partial.jpg', { type: 'image/jpeg' }));
    const input = document.querySelector('#sf-file'); input.files = files.files; input.dispatchEvent(new Event('change'));
  });
  await page.waitFor(() => document.querySelector('#sfPreviewImg')?.src.startsWith('blob:'));
  await page.eval(() => document.querySelector('#sceneForm').requestSubmit());
  await page.waitFor(() => !!document.querySelector('#sceneDelete') && document.querySelector('.scene-list').textContent.includes('SC-PARTIAL'));
  assert.equal(await page.eval(() => ['#appSheet', '.scene-editor nav', '#sceneQ', '.scene-list', '.scene-config'].every((s, i) => document.querySelector(s) === window.createRefs[i])), true);
  await page.eval(() => { atlasDialog.open = async () => true; document.querySelector('#sceneDelete').click(); });
  await page.waitFor(() => !document.querySelector('.scene-list').textContent.includes('SC-PARTIAL'));
  assert.equal(await page.eval(() => ['#appSheet', '.scene-editor nav', '#sceneQ', '.scene-list', '.scene-config'].every((s, i) => document.querySelector(s) === window.createRefs[i])), true);
  assert.notEqual(await page.eval(() => document.querySelector('#sf-sceneId').value), 'SC-PARTIAL');
  assert.deepEqual(appErrors(), []);
});

// Furrow v2 di ponsel (<=640px): kolom sekunder tabel disembunyikan sehingga tabel muat tanpa gulir samping.
test('scene ponsel tidak melebar dan tabel entitas muat tanpa gulir samping setelah pilihan berubah', async () => {
  for (const width of [390, 360]) {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false });
    const state = await page.eval(() => {
      const sheet = document.querySelector('#appSheet');
      document.querySelector('[data-pick][aria-current="false"]').click();
      const sections = [...document.querySelectorAll('.scene-config .se-sec')];
      return { same: sheet === document.querySelector('#appSheet'), width: sheet.clientWidth, content: sheet.scrollWidth, sections: sections.map((el) => ({ id: el.id, fits: el.scrollWidth <= el.clientWidth, rows: el.querySelectorAll('tbody tr').length })) };
    });
    assert.equal(state.same, true);
    assert.ok(state.content <= state.width, `${width}: ${JSON.stringify(state)}`);
    assert.ok(state.sections.length > 0 && state.sections.every((x) => x.fits), `tabel entitas muat tanpa gulir samping: ${JSON.stringify(state.sections)}`);
    assert.ok(state.sections.some((x) => x.rows > 0), 'baris tabel tetap tampil');
  }
  assert.deepEqual(appErrors(), []);
});

test('kegagalan simpan dan respons panorama lama tidak mengganti scene terpilih', async () => {
  await page.eval(() => {
    window.failedSceneForm = document.querySelector('#sceneForm');
    const original = window.atlasApi;
    window.atlasApi = (...args) => args[0] === 'configFormController.php' ? Promise.resolve({ status: 'error', message: 'Simpan ditolak untuk uji', code: 'E-399' }) : original(...args);
  });
  await page.type('#sf-title', 'Draf tetap ada');
  await page.eval(() => document.querySelector('#sceneForm').requestSubmit());
  await page.waitFor(() => !document.querySelector('#sceneForm-err').hidden);
  assert.equal(await page.eval(() => failedSceneForm === document.querySelector('#sceneForm') && document.querySelector('#sf-title').value === 'Draf tetap ada'), true);
  await page.eval(() => {
    const original = window.atlasFileUrl;
    window.atlasFileUrl = async (path) => {
      const url = await original(path);
      if (!window.releaseOldPreview) await new Promise((resolve) => { window.releaseOldPreview = resolve; });
      return url;
    };
    const rows = [...document.querySelectorAll('[data-pick]')];
    rows[1].click();
  });
  await page.waitFor(() => !!window.releaseOldPreview);
  await page.eval(() => document.querySelectorAll('[data-pick]')[2].click());
  await page.waitFor(() => !!document.querySelector('#sfPreviewImg')?.getAttribute('src'));
  const current = await page.eval(() => ({ src: document.querySelector('#sfPreviewImg').src, id: document.querySelector('#sf-sceneId').value }));
  await page.eval(() => window.releaseOldPreview());
  assert.deepEqual(await page.eval(() => ({ src: document.querySelector('#sfPreviewImg').src, id: document.querySelector('#sf-sceneId').value })), current);
  assert.deepEqual(appErrors(), []);
});
