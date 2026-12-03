// Uji statis kulit CSS (kartu, tab, aksen): token ada di ketiga blok token
// css/atlas-pages.css, kedua blok gelap sinkron, dan kartu tidak lagi memakai garis --card-edge.
// Tidak membutuhkan dependency eksternal: cukup Node.js (>=18).
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');

const cssPath = path.join(__dirname, '..', '..', 'css', 'atlas-pages.css');
const raw = fs.readFileSync(cssPath, 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

let pass = 0;
let fail = 0;

function test(name, fn) {
    try {
        fn();
        pass++;
        console.log('  ok    ' + name);
    } catch (err) {
        fail++;
        console.error('  FAIL  ' + name + ': ' + err.message);
    }
}

// Ambil isi satu blok (tanpa kurung kurawal bersarang) yang diawali header persis.
function blockAfter(header) {
    const at = css.indexOf(header);
    assert.ok(at >= 0, 'blok tidak ditemukan: ' + header);
    const open = css.indexOf('{', at);
    const close = css.indexOf('}', open);
    return css.slice(open + 1, close);
}

function declarations(body) {
    const map = {};
    for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) map[m[1]] = m[2].replace(/\s+/g, ' ').trim();
    return map;
}

const light = declarations(blockAfter(':root {'));
const darkMedia = declarations(blockAfter(':root:not([data-theme="light"])'));
const darkAttr = declarations(blockAfter(':root[data-theme="dark"]'));

// Token yang wajib ada di ketiga blok (kedua tema); diperluas per tugas.
const REQUIRED_TOKENS = [
    '--shadow-card', '--shadow-tab',
    '--accent', '--accent-hover', '--on-accent', '--accent-ink', '--accent-pale', '--accent-edge',
];

test('token kulit ada di ketiga blok token', () => {
    for (const name of REQUIRED_TOKENS) {
        assert.ok(name in light, name + ' tidak ada di :root');
        assert.ok(name in darkMedia, name + ' tidak ada di blok prefers-color-scheme: dark');
        assert.ok(name in darkAttr, name + ' tidak ada di :root[data-theme="dark"]');
    }
});

test('kedua blok gelap sinkron', () => {
    for (const name of Object.keys(darkMedia)) {
        if (name in darkAttr) assert.equal(darkMedia[name], darkAttr[name], name + ' berbeda antar blok gelap');
    }
    for (const name of REQUIRED_TOKENS) {
        assert.equal(darkMedia[name], darkAttr[name], name + ' berbeda antar blok gelap');
    }
});

test('kartu tidak lagi memakai garis --card-edge', () => {
    const hits = css.match(/border[\w-]*\s*:[^;{}]*var\(--card-edge\)/g) || [];
    assert.deepEqual(hits, [], 'masih ada border ber---card-edge: ' + hits.join(' | '));
});

test('radius sesuai spec', () => {
    assert.equal(light['--radius-card'], '12px');
    assert.equal(light['--radius-control'], '6px');
    assert.equal(light['--radius-chip'], '6px');
    assert.equal(light['--radius-sheet'], '0px');
});

test('warna status, pelat, dan --primary tidak berubah', () => {
    assert.equal(light['--primary'], '#1b1c1e');
    assert.equal(light['--status-open'], '#2563eb');
    assert.equal(light['--pill-negative-bg'], '#ffedea');
    assert.equal(light['--positive'], '#1e7b4f');
    assert.equal(light['--plate'], '#f2c230');
});

test('nilai aksen sesuai spec (terang dan gelap)', () => {
    const want = {
        '--accent': ['#0e6f7a', '#4db6c1'],
        '--accent-hover': ['#0b5a63', '#6cc6d0'],
        '--on-accent': ['#ffffff', '#0a1d20'],
        '--accent-ink': ['#0b5a63', '#7fd0d8'],
        '--accent-pale': ['#e2f1f2', '#12353a'],
        '--accent-edge': ['#b5dadd', '#1f555b'],
    };
    for (const [name, [l, d]] of Object.entries(want)) {
        assert.equal(light[name], l, name + ' terang');
        assert.equal(darkMedia[name], d, name + ' gelap (media)');
        assert.equal(darkAttr[name], d, name + ' gelap (atribut)');
    }
});

console.log('\n' + pass + ' lulus, ' + fail + ' gagal');
if (fail) process.exit(1);
