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

for (const [width, height] of [[1440, 700], [1024, 600]]) {
  test(`daftar dan konfigurasi bergulir terpisah pada ${width}x${height}`, async () => {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const initial = await scrollState();
    assert.ok(initial.list.content > initial.list.height, 'daftar harus memiliki area scroll');
    assert.ok(initial.config.content > initial.config.height, 'form harus memiliki area scroll');
    assert.equal(initial.sheet.content, initial.sheet.height, 'lembar luar tidak boleh bergulir');
    assert.equal(initial.sheet.contentWidth, initial.sheet.width, 'lembar luar tidak boleh melebar');
    if (width === 1440) assert.equal(initial.config.contentWidth, initial.config.width, 'form desktop tidak perlu scroll horizontal');

    await wheel('.scene-list', 220);
    await page.waitFor(() => document.querySelector('.scene-list').scrollTop > 0);
    const listScrolled = await scrollState();
    assert.equal(listScrolled.config.top, 0);
    assert.equal(listScrolled.sheet.top, 0);
    assert.equal(listScrolled.searchTop, initial.searchTop, 'pencarian tetap terlihat');

    await wheel('.scene-config', 300);
    await page.waitFor(() => document.querySelector('.scene-config').scrollTop > 0);
    const configScrolled = await scrollState();
    assert.equal(configScrolled.list.top, listScrolled.list.top);
    assert.equal(configScrolled.sheet.top, 0);
    assert.equal(configScrolled.searchTop, initial.searchTop);

    await page.eval(() => document.querySelector('#sceneForm button[type="submit"]').scrollIntoView({ block: 'center' }));
    assert.equal(await page.eval(() => {
      const pane = document.querySelector('.scene-config').getBoundingClientRect();
      const button = document.querySelector('#sceneForm button[type="submit"]').getBoundingClientRect();
      return button.top >= pane.top && button.bottom <= pane.bottom;
    }), true, 'tombol simpan harus terjangkau');

    await page.eval(() => {
      for (const s of ['.scene-list', '.scene-config']) {
        const el = document.querySelector(s); el.scrollTop = el.scrollHeight;
      }
    });
    const atEnd = await scrollState();
    await wheel('.scene-list', 500);
    await wheel('.scene-config', 500);
    assert.deepEqual(await scrollState(), atEnd, 'scroll di ujung panel tidak merambat ke panel lain');
    assert.equal(atEnd.sheet.top, 0);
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
  await page.waitFor(() => document.querySelector('.scene-config').scrollTop > 0);
  assert.equal((await scrollState()).list.top, 0);

  await page.click('.shell-nav [data-route="ringkasan"]');
  await page.waitFor(() => document.querySelector('#appSheet').dataset.route === 'ringkasan');
  assert.equal(await page.eval(() => !!document.querySelector('.scene-view')), false);
  await wheel('#appSheet', 300);
  await page.waitFor(() => document.querySelector('#appSheet').scrollTop > 0);
  assert.deepEqual(appErrors(), []);
});
