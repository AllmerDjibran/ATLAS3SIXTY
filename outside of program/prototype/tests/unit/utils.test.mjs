import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadServer } from '../lib/load-server.mjs';

const withUtils = () => loadServer({ extraFiles: ['prototype/js/frontend/utils.js'] });

test('escapeHtmlEscapesAllFive', async () => {
  const { run } = await withUtils();
  assert.equal(run(`escapeHtml('<a href="x">\\'&\\'</a>')`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  assert.equal(run('escapeHtml(null)'), '');
});

test('headingNullWithoutNorth', async () => {
  const { run } = await withUtils();
  assert.equal(run('atlasHeading(30, null)'), null);
});

test('headingWraps', async () => {
  const { run } = await withUtils();
  assert.equal(run('atlasHeading(-30, 10)'), 340);
  assert.equal(run('atlasHeading(350, 20)'), 10);
});

test('csvEscapesQuotesAndFormula', async () => {
  const { run } = await withUtils();
  const csv = run(`atlasCsv([{ a: 'Pompa "A"', b: '=SUM(1)' }, { a: 'x,y', b: null }], [{ key: 'a', label: 'Nama' }, { key: 'b', label: 'Nilai' }])`);
  assert.equal(csv, '﻿Nama,Nilai\r\n"Pompa ""A""","\'=SUM(1)"\r\n"x,y",""');
});

test('relativeDueOverdue', async () => {
  const { run, AtlasClock } = await withUtils();
  AtlasClock.set('2026-10-29T14:32:00');
  assert.deepEqual({ ...run(`atlasFmt.relativeDue('2026-10-27')`) }, { text: 'Lewat 2 hari', overdue: true, days: -2 });
  assert.equal(run(`atlasFmt.relativeDue('2026-10-29').text`), 'Hari ini');
  assert.equal(run(`atlasFmt.relativeDue('2026-10-30').text`), 'Besok');
  assert.equal(run(`atlasFmt.relativeDue('2026-11-05').text`), '7 hari lagi');
  assert.equal(run(`atlasFmt.relativeDue(null)`), null);
});

test('formatDatesInIndonesian', async () => {
  const { run } = await withUtils();
  assert.equal(run(`atlasFmt.date('2026-10-27')`), '27 Okt 2026');
  assert.equal(run(`atlasFmt.dateShort('2026-10-27')`), '27 Okt');
  assert.equal(run(`atlasFmt.dateTime('2026-10-22 16:10:00')`), '22 Okt 2026 16:10');
  assert.equal(run(`atlasFmt.number(12.4, 1)`), '12,4');
  assert.equal(run(`atlasFmt.number(1260)`), '1.260');
});
