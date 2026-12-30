// Unit test untuk fungsi murni di js/atlas/utils.js dan js/atlas/bridge.js.
// Tidak membutuhkan dependency eksternal: cukup Node.js (>=18).
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert/strict');

const utilsPath = path.join(__dirname, '..', '..', '..', 'js', 'atlas', 'utils.js');
const bridgePath = path.join(__dirname, '..', '..', '..', 'js', 'atlas', 'bridge.js');
const utilsSource = fs.readFileSync(utilsPath, 'utf8');
const bridgeSource = fs.readFileSync(bridgePath, 'utf8');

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

async function testAsync(name, fn) {
    try {
        await fn();
        pass++;
        console.log('  ok    ' + name);
    } catch (err) {
        fail++;
        console.error('  FAIL  ' + name + ': ' + err.message);
    }
}

function loadUtils(options = {}) {
    const controls = options.controls || [];
    const document = {
        readyState: 'complete',
        documentElement: { dataset: {} },
        querySelector() { return null; },
        querySelectorAll() { return controls; },
        getElementById() { return null; },
        addEventListener() {},
        createElement() {
            return { appendChild() {}, addEventListener() {}, remove() {}, removeChild() {}, setAttribute() {} };
        },
        body: { appendChild() {} },
        contains() { return false; },
    };

    const sandbox = {
        console,
        document,
        location: { href: 'http://atlas.local/index.php', origin: 'http://atlas.local' },
        localStorage: { getItem() { return null; }, setItem() {} },
        addEventListener() {},
        URL,
        Headers,
        Request,
        setTimeout,
        clearTimeout,
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(utilsSource, sandbox, { filename: utilsPath });
    return { sandbox };
}

function loadBridge(options = {}) {
    const fetchCalls = [];
    const meta = options.csrfToken ? { content: options.csrfToken } : null;
    const document = {
        querySelector(selector) {
            return selector === 'meta[name="csrf-token"]' ? meta : null;
        },
        baseURI: 'http://atlas.local/index.php',
    };

    const     sandbox = {
        console,
        document,
        location: { href: 'http://atlas.local/index.php', origin: 'http://atlas.local' },
        URL,
        Headers,
        Request,
        setTimeout,
        clearTimeout,
    };
    const respond = options.fetch || (() => Promise.resolve({ ok: true, text: async () => '{}' }));
    const fetch = (input, init) => {
        fetchCalls.push({ input, init });
        return respond(input, init);
    };
    sandbox.fetch = fetch;

    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(bridgeSource, sandbox, { filename: bridgePath });
    return { sandbox, fetchCalls };
}

function loadUtilsForToast() {
    let readCount = 0;

    function makeEl(tag) {
        const kids = [];
        const el = {
            tagName: tag,
            _class: new Set(),
            _parent: null,
            parentNode: null,
            style: {},
            dataset: {},
            classList: {
                add: (c) => el._class.add(c),
                remove: (c) => el._class.delete(c),
                contains: (c) => el._class.has(c),
            },
            setAttribute() {},
            append(...nodes) { nodes.forEach((n) => el.appendChild(n)); },
            appendChild(child) { child._parent = el; child.parentNode = el; kids.push(child); return child; },
            addEventListener() {},
            remove() {
                if (!el._parent) return;
                const i = el._parent.children.indexOf(el);
                if (i >= 0) el._parent.children.splice(i, 1);
                el._parent = null;
                el.parentNode = null;
            },
            querySelectorAll() { return []; },
            textContent: '',
            className: '',
            innerHTML: '',
        };
        // Getter berhitung: kode lama yang berputar pada children.length akan
        // melempar error di sini, bukan menggantung proses tes.
        Object.defineProperty(el, 'children', {
            get() {
                readCount++;
                if (readCount > 500) throw new Error('loop tak berujung pada children.length');
                return kids;
            },
        });
        Object.defineProperty(el, 'firstElementChild', { get() { return kids[0] || null; } });
        return el;
    }

    let containerEl = null;
    const bodyEl = makeEl('body');
    bodyEl.appendChild = (child) => { containerEl = child; return child; };

    const document = {
        readyState: 'complete',
        documentElement: { dataset: {} },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        getElementById(id) { return id === 'atlasToastContainer' ? containerEl : null; },
        addEventListener() {},
        createElement: makeEl,
        body: bodyEl,
        contains() { return false; },
    };

    const sandbox = {
        console,
        document,
        location: { href: 'http://atlas.local/index.php', origin: 'http://atlas.local' },
        localStorage: { getItem() { return null; }, setItem() {} },
        addEventListener() {},
        URL,
        Headers,
        Request,
        setTimeout,
        clearTimeout,
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(utilsSource, sandbox, { filename: utilsPath });
    return { sandbox, containerEl: () => containerEl, toast: vm.runInContext('atlasToast', sandbox) };
}

function control(props) {
    return Object.assign({
        disabled: false,
        name: '',
        id: '',
        type: 'text',
        value: '',
        checked: false,
        dataset: {},
    }, props);
}

const localOf = (d) => {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

async function main() {
    const { sandbox } = loadUtils();

    console.log('\n=== escapeHtml ===');
    test('mengosongkan nilai kosong', () => {
        assert.equal(sandbox.escapeHtml(''), '');
        assert.equal(sandbox.escapeHtml(null), '');
        assert.equal(sandbox.escapeHtml(undefined), '');
    });
    test('meng-escape karakter HTML', () => {
        assert.equal(
            sandbox.escapeHtml('<a href="x">Tom & Jerry\'s</a>'),
            '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;'
        );
    });

    console.log('\n=== atlasCsv ===');
    test('header apa adanya, sel dikutip dan tanda kutip digandakan', () => {
        const csv = sandbox.atlasCsv(
            [{ a: 'Halo', b: 'x"y' }],
            [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]
        );
        assert.equal(csv, '\uFEFFA,B\r\n"Halo","x""y"');
    });
    test('awalan formula diberi apostrof, angka murni tetap numerik', () => {
        const out = (v) => sandbox.atlasCsv([{ a: v }], [{ key: 'a', label: 'A' }]).split('\r\n')[1];
        assert.equal(out('=SUM(A1)'), '"\'=SUM(A1)"');
        assert.equal(out('+cmd'), '"\'+cmd"');
        assert.equal(out('-cmd'), '"\'-cmd"');
        assert.equal(out('@cmd'), '"\'@cmd"');
        assert.equal(out('\tx'), '"\'\tx"');
        assert.equal(out('-1.5'), '"-1.5"');
        assert.equal(out('+62'), '"+62"');
        assert.equal(out('1e-3'), '"1e-3"');
        assert.equal(out(''), '""');
    });

    console.log('\n=== atlasSafeUrl ===');
    test('http(s) dan path relatif diterima', () => {
        assert.equal(sandbox.atlasSafeUrl('https://example.com/dokumen.pdf'), 'https://example.com/dokumen.pdf');
        assert.equal(sandbox.atlasSafeUrl('http://example.com'), 'http://example.com');
        assert.equal(sandbox.atlasSafeUrl('/uploads/file.pdf'), '/uploads/file.pdf');
        assert.equal(sandbox.atlasSafeUrl('#bagian'), '#bagian');
        assert.equal(sandbox.atlasSafeUrl('  https://example.com  '), 'https://example.com');
    });
    test('skema berbahaya dan karakter kontrol ditolak', () => {
        assert.equal(sandbox.atlasSafeUrl('javascript:alert(1)'), '');
        assert.equal(sandbox.atlasSafeUrl('JavaScript:alert(1)'), '');
        assert.equal(sandbox.atlasSafeUrl('data:text/html,<script>'), '');
        assert.equal(sandbox.atlasSafeUrl('vbscript:msgbox(1)'), '');
        assert.equal(sandbox.atlasSafeUrl('mailto:a@example.com'), '');
        assert.equal(sandbox.atlasSafeUrl('https://example.com/\u0001x'), '');
        assert.equal(sandbox.atlasSafeUrl(''), '');
    });

    console.log('\n=== atlasSnapshot / atlasIsDirty ===');
    test('snapshot membaca nilai kontrol', () => {
        const controls = [
            control({ id: 'judul', value: 'Halo' }),
            control({ id: 'aktif', type: 'checkbox', checked: true }),
            control({ name: 'radio', type: 'radio', value: 'a', checked: true }),
            control({ name: 'radio', type: 'radio', value: 'b', checked: false }),
            control({ id: 'dokumen', type: 'file', dataset: { prevFile: 'uploads/a.pdf' } }),
            control({ id: 'nonaktif', disabled: true, value: 'x' }),
        ];
        const root = { querySelectorAll: () => controls };
        // Salin ke objek realm host: objek hasil vm memiliki prototype berbeda.
        const snapshot = JSON.parse(JSON.stringify(sandbox.atlasSnapshot(root)));
        assert.deepEqual(snapshot, {
            judul: 'Halo',
            aktif: '1',
            radio: 'a',
            dokumen: 'uploads/a.pdf',
        });
    });
    test('deteksi perubahan form', () => {
        const control1 = control({ id: 'judul', value: 'Halo' });
        const root = { querySelectorAll: () => [control1] };
        const baseline = sandbox.atlasSnapshot(root);
        assert.equal(sandbox.atlasIsDirty(root, baseline), false);
        control1.value = 'Berubah';
        assert.equal(sandbox.atlasIsDirty(root, baseline), true);
    });

    console.log('\n=== atlasParsePages / atlasPageRanges ===');
    test('pilihan halaman laporan diparsing dan dibatasi', () => {
        const P = (t, n) => JSON.parse(JSON.stringify(sandbox.atlasParsePages(t, n)));
        assert.deepEqual(P('', 5), { pages: null });
        assert.deepEqual(P(' All ', 5), { pages: null });
        assert.deepEqual(P(' 4 , 1-2 ', 5), { pages: [1, 2, 4] });
        assert.deepEqual(P('2-2', 5), { pages: [2] });
        assert.deepEqual(P('1-5', 5), { pages: null });
        assert.deepEqual(P('0', 5), { error: 'Page numbers start at 1.' });
        assert.deepEqual(P('6', 5), { error: 'The report has only 5 pages.' });
        assert.deepEqual(P('2', 1), { error: 'The report has only 1 page.' });
        assert.deepEqual(P('3-1', 5), { error: 'Write ranges from low to high, like 1-3.' });
        for (const bad of ['abc', '1-', '1,,2', '1.5']) assert.deepEqual(P(bad, 5), { error: 'Enter pages like 1-2, 4.' });
        // Batas dicek sebelum rentang dijabarkan: tidak membangun satu miliar elemen.
        assert.deepEqual(P('1-999999999', 5), { error: 'The report has only 5 pages.' });
    });
    test('rentang halaman ditulis ringkas', () => {
        assert.equal(sandbox.atlasPageRanges([1, 2, 4]), '1-2, 4');
        assert.equal(sandbox.atlasPageRanges([2, 3]), '2-3');
        assert.equal(sandbox.atlasPageRanges([5]), '5');
    });

    console.log('\n=== atlasMediaUrl ===');
    test('berkas unggahan lewat serveUpload.php, alamat lain apa adanya', () => {
        const { sandbox: bridge } = loadBridge();
        assert.equal(bridge.atlasMediaUrl('uploads/panos/a b.jpg'), 'serveUpload.php?f=panos%2Fa%20b.jpg');
        assert.equal(bridge.atlasMediaUrl('/uploads/avatars/x.png'), 'serveUpload.php?f=avatars%2Fx.png');
        assert.equal(bridge.atlasMediaUrl('https://contoh.id/uploads/a.pdf'), 'https://contoh.id/uploads/a.pdf');
        assert.equal(bridge.atlasMediaUrl('reportController.php?id=1'), 'reportController.php?id=1');
        assert.equal(bridge.atlasMediaUrl(null), '');
    });

    console.log('\n=== atlasUtcLocal ===');
    test('timestamp UTC naive dikonversi ke jam lokal', () => {
        const { sandbox: bridge } = loadBridge();
        assert.equal(bridge.atlasUtcLocal('2026-01-02 03:04:05'), localOf(new Date('2026-01-02T03:04:05Z')));
    });
    test('zona waktu eksplisit dihormati', () => {
        const { sandbox: bridge } = loadBridge();
        assert.equal(
            bridge.atlasUtcLocal('2026-01-02T03:04:05+07:00'),
            localOf(new Date('2026-01-02T03:04:05+07:00'))
        );
        assert.equal(bridge.atlasUtcLocal('2026-01-02T03:04:05Z'), localOf(new Date('2026-01-02T03:04:05Z')));
    });
    test('nilai kosong/tidak valid dikembalikan apa adanya', () => {
        const { sandbox: bridge } = loadBridge();
        assert.equal(bridge.atlasUtcLocal(''), '');
        assert.equal(bridge.atlasUtcLocal('bukan tanggal'), 'bukan tanggal');
    });

    console.log('\n=== atlasUtcToLocalInput / atlasLocalInputToUtc (waktu temuan) ===');
    test('waktu temuan bolak-balik UTC <-> datetime-local tetap jam yang sama', () => {
        const { sandbox: bridge } = loadBridge();
        assert.equal(bridge.atlasUtcToLocalInput('2026-12-28 15:30:00'), localOf(new Date('2026-12-28T15:30:00Z')).replace(' ', 'T'));
        assert.equal(bridge.atlasLocalInputToUtc(bridge.atlasUtcToLocalInput('2026-12-28 15:30:00')), '2026-12-28 15:30:00');
    });
    test('waktu temuan kosong/tidak valid menjadi kosong', () => {
        const { sandbox: bridge } = loadBridge();
        assert.equal(bridge.atlasUtcToLocalInput(''), '');
        assert.equal(bridge.atlasUtcToLocalInput('bukan tanggal'), '');
        assert.equal(bridge.atlasLocalInputToUtc(''), '');
        assert.equal(bridge.atlasLocalInputToUtc('bukan tanggal'), '');
        assert.equal(bridge.atlasLocalInputToUtc('2026-02-30T10:00'), '');
    });

    console.log('\n=== CSRF fetch wrapper ===');
    const { sandbox: bridge, fetchCalls } = loadBridge({ csrfToken: 'csrf-test-token' });

    await testAsync('POST ke origin sendiri membawa token', async () => {
        await bridge.fetch('/tagController.php', { method: 'POST' });
        const call = fetchCalls[fetchCalls.length - 1];
        assert.equal(call.init.headers.get('X-CSRF-Token'), 'csrf-test-token');
    });
    await testAsync('GET tidak membawa token', async () => {
        await bridge.fetch('/getScenes.php', { method: 'GET' });
        const call = fetchCalls[fetchCalls.length - 1];
        assert.equal(call.init.headers, undefined);
    });
      await testAsync('POST ke origin lain tidak membawa token', async () => {
    await bridge.fetch('https://other.example/api', { method: 'POST' });
    const call = fetchCalls[fetchCalls.length - 1];
    assert.equal(call.init.headers, undefined);
  });

  console.log('\n=== Cache GET atlasApi ===');
  {
    const { sandbox: cached, fetchCalls: cachedCalls } = loadBridge();
    await testAsync('GET yang sama dalam 15 detik hanya satu request', async () => {
      const before = cachedCalls.length;
      await cached.atlasApi('getScenes.php');
      await cached.atlasApi('getScenes.php');
      assert.equal(cachedCalls.length - before, 1);
    });
    await testAsync('request tulis mengosongkan cache', async () => {
      const before = cachedCalls.length;
      await cached.atlasApi('tagController.php', { method: 'POST', json: { action: 'x' } });
      await cached.atlasApi('getScenes.php');
      assert.equal(cachedCalls.length - before, 2);
    });
    await testAsync('PI dan auth tidak pernah di-cache', async () => {
      const before = cachedCalls.length;
      await cached.atlasApi('piController.php?action=settings');
      await cached.atlasApi('piController.php?action=settings');
      await cached.atlasApi('auth.php?action=session_check');
      await cached.atlasApi('auth.php?action=session_check');
      assert.equal(cachedCalls.length - before, 4);
    });
  }

  console.log('\n=== Batas permintaan (429) atlasApi ===');
  {
    let throttle = true;
    const { sandbox: limited, fetchCalls: limitedCalls } = loadBridge({
      fetch: () => Promise.resolve(throttle
        ? { ok: false, status: 429, headers: new Headers({ 'Retry-After': '1' }), text: async () => '{"status":"error","code":"E-104","message":"Too many requests. Please wait a moment.","retry_after":1}' }
        : { ok: true, status: 200, headers: new Headers(), text: async () => '{"status":"success","data":[]}' }),
    });
    await testAsync('429 menyimpan waktu tunggu dan menyebut sisa detik', async () => {
      const res = await limited.atlasApi('observationController.php');
      assert.equal(res.status, 'error');
      assert.equal(res.code, 'E-104');
      assert.equal(res.retryAfter, 1);
      assert.equal(res.message, 'Too many request. Please wait for 1 second');
      const before = limitedCalls.length;
      const again = await limited.atlasApi('observationController.php');
      assert.equal(limitedCalls.length, before, 'tidak mengirim request selama menunggu');
      assert.equal(again.message, 'Too many request. Please wait for 1 second');
    });
    await testAsync('request data lain juga menunggu tanpa dikirim', async () => {
      const before = limitedCalls.length;
      const res = await limited.atlasApi('getScenes.php');
      assert.equal(limitedCalls.length, before, 'request data tidak dikirim selama menunggu');
      assert.equal(res.code, 'E-104');
      assert.match(res.message, /^Too many request\. Please wait for \d+ seconds?$/);
    });
    await testAsync('PI dan auth tetap dikirim selama menunggu', async () => {
      const before = limitedCalls.length;
      await limited.atlasApi('piController.php?action=settings');
      await limited.atlasApi('auth.php?action=session_check');
      assert.equal(limitedCalls.length - before, 2);
    });
    await testAsync('setelah waktu tunggu habis request dikirim lagi', async () => {
      await new Promise((resolve) => setTimeout(resolve, 1100));
      throttle = false;
      const res = await limited.atlasApi('observationController.php');
      assert.equal(res.status, 'success');
    });
  }
  {
    const { sandbox: dedup, fetchCalls: dedupCalls } = loadBridge();
    await testAsync('GET identik bersamaan hanya satu request', async () => {
      const before = dedupCalls.length;
      await Promise.all([dedup.atlasApi('getScenes.php'), dedup.atlasApi('getScenes.php')]);
      assert.equal(dedupCalls.length - before, 1);
    });
  }

    console.log('\n=== atlasToast batas tampil ===');
    test('toast melebihi batas tidak membuat loop tak berujung', () => {
        const { containerEl, toast } = loadUtilsForToast();
        for (let i = 0; i < 8; i++) toast.error('Kesalahan ' + i);
        const wrap = containerEl();
        assert.ok(wrap, 'kontainer toast dibuat');
        const active = wrap.children.filter((el) => !el.classList.contains('atlas-toast-out'));
        assert.equal(active.length, 5);
    });

    console.log('\n=== Kode galat ===');
    test('atlasErrText menambahkan kode dari balasan server', () => {
        assert.equal(sandbox.atlasErrText({ message: 'Scene could not be saved.', code: 'E-306' }), 'Scene could not be saved. (Code E-306)');
    });
    test('atlasErrText memakai pesan cadangan tanpa kode', () => {
        assert.equal(sandbox.atlasErrText({}, 'Try again.'), 'Try again.');
        assert.equal(sandbox.atlasErrText(null, 'Try again.'), 'Try again.');
    });
    test('atlasErrCode membaca code, error_code, dan atlasCode', () => {
        assert.equal(sandbox.atlasErrCode({ code: 'E-101' }), 'E-101');
        assert.equal(sandbox.atlasErrCode({ error_code: 'E-202' }), 'E-202');
        const error = new Error('x');
        error.atlasCode = 'E-004';
        assert.equal(sandbox.atlasErrCode(error), 'E-004');
    });
    test('atlasItemErr memakai error + code per item', () => {
        assert.equal(sandbox.atlasItemErr({ error: 'Batch status 400', code: 'E-511' }), 'Batch status 400 (Code E-511)');
        assert.equal(sandbox.atlasItemErr({ error: 'PI error' }), 'PI error');
    });
    test('atlasRequire melempar pesan berkode dan menyimpan atlasCode', () => {
        let thrown = null;
        try { sandbox.atlasRequire({ status: 'error', message: 'Access denied.', code: 'E-102' }); } catch (e) { thrown = e; }
        assert.ok(thrown && typeof thrown.message === 'string');
        assert.equal(thrown.message, 'Access denied. (Code E-102)');
        assert.equal(thrown.atlasCode, 'E-102');
    });

    console.log('\n=== Format bahasa Inggris ===');
    {
        const { sandbox } = loadUtils();
        // Jam dipatok: Selasa 17 Nov 2026 10:00 waktu lokal.
        sandbox.AtlasClock = { now: () => new Date(2026, 10, 17, 10, 0, 0) };
        test('atlasPlural memilih bentuk tunggal/jamak', () => {
            assert.equal(sandbox.atlasPlural(1, 'day', 'days'), '1 day');
            assert.equal(sandbox.atlasPlural(2, 'day', 'days'), '2 days');
            assert.equal(sandbox.atlasPlural(0, 'row', 'rows'), '0 rows');
        });
        test('tanggal memakai nama bulan Inggris', () => {
            assert.equal(sandbox.atlasFmt.date('2026-11-17'), '17 Nov 2026');
            assert.equal(sandbox.atlasFmt.dateShort('2026-05-03'), '3 May');
            assert.equal(sandbox.atlasFmt.dateTime('2026-08-05 09:07'), '5 Aug 2026 09:07');
            assert.equal(sandbox.atlasFmt.date('2026-10-01'), '1 Oct 2026');
            assert.equal(sandbox.atlasFmt.date('2026-12-24'), '24 Dec 2026');
        });
        test('angka memakai pemisah Inggris', () => {
            assert.equal(sandbox.atlasFmt.number(1234.5, 1), '1,234.5');
        });
        test('tenggat relatif berbahasa Inggris', () => {
            assert.equal(sandbox.atlasFmt.relativeDue('2026-11-17').text, 'Today');
            assert.equal(sandbox.atlasFmt.relativeDue('2026-11-18').text, 'Tomorrow');
            assert.equal(sandbox.atlasFmt.relativeDue('2026-11-20').text, 'In 3 days');
            assert.equal(sandbox.atlasFmt.relativeDue('2026-11-16').text, '1 day overdue');
            assert.equal(sandbox.atlasFmt.relativeDue('2026-11-15').text, '2 days overdue');
        });
        test('waktu terakhir berbahasa Inggris', () => {
            assert.ok(sandbox.atlasFmt.recent('2026-11-17 08:15').startsWith('Today'));
            assert.ok(sandbox.atlasFmt.recent('2026-11-16 08:15').startsWith('Yesterday'));
        });
        test('label status dan jenis temuan berbahasa Inggris', () => {
            assert.equal(sandbox.ATLAS_OBS_TYPE_LABEL['Leak / Spill'], 'Leak / Spill');
            assert.equal(sandbox.ATLAS_OBS_TYPE_LABEL['Asset Integrity Issue'], 'Asset Integrity Issue');
        });
    }

    console.log('\n=== Penilaian simulasi prosedur ===');
    const scoreSource = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'js', 'atlas', 'procedure-score.js'), 'utf8');
    const scoreSandbox = { window: {}, console };
    vm.createContext(scoreSandbox);
    vm.runInContext(scoreSource, scoreSandbox);
    const psScore = scoreSandbox.window.psScore;
    const psFirstProblem = scoreSandbox.window.psFirstProblem;

    test('BUG-05: langkah opsional tidak menurunkan skor langkah wajib', () => {
        const sc = { steps: [{ id: 'a', required: false }, { id: 'b' }, { id: 'c' }], grading: { passingScore: 80, sequencePenalty: 20 } };
        const results = [
            { completed: false, wrongAttempts: 0, inOrder: null },
            { completed: true, wrongAttempts: 0, inOrder: true },
            { completed: true, wrongAttempts: 0, inOrder: true },
        ];
        const out = psScore(sc, results, false);
        assert.equal(out.score, 100);
        assert.equal(out.passed, true);
        assert.equal(out.outOfOrder, 0);
    });
    test('BUG-05: langkah opsional yang dilewati bukan masalah pertama', () => {
        const steps = [{ required: false }, { required: true }, { required: true }];
        const results = [
            { completed: false, wrongAttempts: 0, inOrder: null },
            { completed: true, wrongAttempts: 1, inOrder: true },
            { completed: true, wrongAttempts: 0, inOrder: true },
        ];
        assert.equal(psFirstProblem(results, steps), 1);
        results[1].wrongAttempts = 0;
        assert.equal(psFirstProblem(results, steps), -1);
    });
    test('langkah wajib yang belum selesai tetap dianggap masalah', () => {
        const steps = [{ required: true }, { required: true }];
        const results = [
            { completed: false, wrongAttempts: 0, inOrder: null },
            { completed: true, wrongAttempts: 0, inOrder: true },
        ];
        assert.equal(psFirstProblem(results, steps), 0);
    });

    console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
    if (fail > 0) process.exitCode = 1;
}

main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
