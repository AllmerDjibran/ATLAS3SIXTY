import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadServer } from '../lib/load-server.mjs';
import { REPO_ROOT, PROTO_DIR } from '../lib/server.mjs';

const fixture = (n) => readFileSync(join(PROTO_DIR, 'tests/fixtures', n));
async function read(name) {
  const { ctx, run } = await loadServer({ extraFiles: ['prototype/js/frontend/exif.js'] });
  ctx.__blob = new Blob([fixture(name)]);
  return run('atlasReadExif(__blob)');
}

test('readsGpsAndDate', async () => {
  const r = await read('pano-exif.jpg');
  assert.ok(Math.abs(r.lat - -1.2401) < 0.0001, String(r.lat));
  assert.ok(Math.abs(r.lon - 116.8133) < 0.0001, String(r.lon));
  assert.match(r.captureDate, /^2026-10-28T09:15/);
});

test('returnsNullWithoutExif', async () => {
  assert.equal(await read('pano-4x3.jpg'), null);
});

test('returnsNullForNonJpeg', async () => {
  assert.equal(await read('not-image.jpg'), null);
});
