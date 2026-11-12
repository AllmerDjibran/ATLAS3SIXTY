import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, PROTO_URL } from '../lib/server.mjs';
import { openPage } from '../lib/browser.mjs';

let server, page;
before(async () => { server = await startServer(); });
after(async () => { await page?.close(); await server?.stop(); });

test('pageLoadsWithoutErrors', async () => {
  page = await openPage(server.baseUrl + PROTO_URL);
  await page.eval(() => document.fonts.ready.then(() => true));
  const plexLoaded = await page.eval(() => [...document.fonts].some((f) => f.family.includes('IBM Plex Sans') && f.status === 'loaded'));
  assert.deepEqual(page.consoleErrors(), []);
  assert.equal(plexLoaded, true);
});
