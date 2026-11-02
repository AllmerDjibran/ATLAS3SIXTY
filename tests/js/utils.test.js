// Unit test untuk fungsi murni di js/frontend/utils.js.
// Tidak membutuhkan dependency eksternal: cukup Node.js (>=18).
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert/strict');

const utilsPath = path.join(__dirname, '..', '..', 'js', 'frontend', 'utils.js');
const source = fs.readFileSync(utilsPath, 'utf8');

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
    const fetchCalls = [];
    const controls = options.controls || [];

    const meta = options.csrfToken ? { content: options.csrfToken } : null;
    const document = {
        readyState: 'complete',
        documentElement: { dataset: {} },
        querySelector(selector) {
            return selector === 'meta[name="csrf-token"]' ? meta : null;
        },
        querySelectorAll() {
            return controls;
        },
        getElementById() {
            return null;
        },
        addEventListener() {},
        createElement() {
            return { appendChild() {}, addEventListener() {}, remove() {}, removeChild() {} };
        },
        body: { appendChild() {} },
    };

    const sandbox = {
        console,
        document,
        location: { href: 'http://atlas.local/index.php', origin: 'http://atlas.local' },
        localStorage: {
            _data: {},
            getItem(key) { return Object.prototype.hasOwnProperty.call(this._data, key) ? this._data[key] : null; },
            setItem(key, value) { this._data[key] = String(value); },
        },
        URL,
        Headers,
        Request,
        setTimeout,
        clearTimeout,
        fetch(input, init) {
            fetchCalls.push({ input, init });
            return options.fetchImpl
                ? options.fetchImpl(input, init)
                : Promise.resolve({ ok: true });
        },
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(source, sandbox, { filename: utilsPath });
    // Deklarasi const tidak menjadi properti global; ambil dari konteks.
    const configReturn = vm.runInContext('atlasConfigReturn', sandbox);
    return { sandbox, fetchCalls, configReturn };
}

function loadUtilsForToast() {
    let readCount = 0;

    function makeEl(tag) {
        const kids = [];
        const el = {
            tagName: tag,
            _class: new Set(),
            _parent: null,
            style: {},
            dataset: {},
            classList: {
                add: (c) => el._class.add(c),
                remove: (c) => el._class.delete(c),
                contains: (c) => el._class.has(c),
            },
            setAttribute() {},
            append(...nodes) { nodes.forEach((n) => el.appendChild(n)); },
            appendChild(child) { child._parent = el; kids.push(child); return child; },
            addEventListener() {},
            remove() {
                if (!el._parent) return;
                const i = el._parent.children.indexOf(el);
                if (i >= 0) el._parent.children.splice(i, 1);
                el._parent = null;
            },
            querySelectorAll() { return []; },
            textContent: '',
            className: '',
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
    };

    const sandbox = {
        console,
        document,
        location: { href: 'http://atlas.local/index.php', origin: 'http://atlas.local' },
        localStorage: { getItem() { return null; }, setItem() {} },
        URL,
        Headers,
        Request,
        setTimeout,
        clearTimeout,
        fetch: () => Promise.resolve({ ok: true }),
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(source, sandbox, { filename: utilsPath });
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

async function main() {
    const { sandbox, fetchCalls, configReturn } = loadUtils({ csrfToken: 'csrf-test-token' });

    console.log('\n=== escapeHtml ===');
    test('mengosongkan nilai kosong', () => {
        assert.equal(sandbox.escapeHtml(''), '');
        assert.equal(sandbox.escapeHtml(null), '');
        assert.equal(sandbox.escapeHtml(undefined), '');
    });
    test('meng-escape karakter HTML', () => {
        assert.equal(
            sandbox.escapeHtml('<a href="x">Tom & Jerry\'s</a>'),
            '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#039;s&lt;/a&gt;'
        );
    });

    console.log('\n=== atlasCsvCell ===');
    test('teks biasa tidak diubah', () => {
        assert.equal(sandbox.atlasCsvCell('Hello'), 'Hello');
        assert.equal(sandbox.atlasCsvCell(''), '');
    });
    test('angka tetap numerik', () => {
        assert.equal(sandbox.atlasCsvCell('-1.5'), '-1.5');
        assert.equal(sandbox.atlasCsvCell('+62'), '+62');
        assert.equal(sandbox.atlasCsvCell('1e-3'), '1e-3');
    });
    test('awalan formula diberi apostrof', () => {
        assert.equal(sandbox.atlasCsvCell('=SUM(A1)'), "'=SUM(A1)");
        assert.equal(sandbox.atlasCsvCell('+cmd'), "'+cmd");
        assert.equal(sandbox.atlasCsvCell('-cmd'), "'-cmd");
        assert.equal(sandbox.atlasCsvCell('@cmd'), "'@cmd");
        assert.equal(sandbox.atlasCsvCell('\tx'), "'\tx");
    });

    console.log('\n=== atlasParseDate / atlasLocalDateTime ===');
    test('timestamp UTC naive dibaca sebagai UTC', () => {
        assert.equal(sandbox.atlasParseDate('2026-01-02 03:04:05').toISOString(), '2026-01-02T03:04:05.000Z');
    });
    test('zona waktu eksplisit dihormati', () => {
        assert.equal(sandbox.atlasParseDate('2026-01-02T03:04:05+07:00').toISOString(), '2026-01-01T20:04:05.000Z');
        assert.equal(sandbox.atlasParseDate('2026-01-02T03:04:05Z').toISOString(), '2026-01-02T03:04:05.000Z');
    });
    test('nilai tidak valid menjadi null', () => {
        assert.equal(sandbox.atlasParseDate(''), null);
        assert.equal(sandbox.atlasParseDate('bukan tanggal'), null);
    });
    test('nilai kosong/tidak valid dikembalikan apa adanya', () => {
        assert.equal(sandbox.atlasLocalDateTime(''), '');
        assert.equal(sandbox.atlasLocalDateTime('bukan tanggal'), 'bukan tanggal');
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

    console.log('\n=== atlasConfigReturn ===');
    test('remember lalu consume mengosongkan target', () => {
        assert.equal(configReturn.targetId, null);
        configReturn.remember('formScene');
        assert.equal(configReturn.targetId, 'formScene');
        configReturn.consume();
        assert.equal(configReturn.targetId, null);
    });

    console.log('\n=== atlasLoadScenes ===');
    await testAsync('panggilan bersamaan berbagi satu request', async () => {
        let release;
        const response = new Promise(resolve => { release = resolve; });
        const { sandbox, fetchCalls } = loadUtils({ fetchImpl: () => response });

        const first = sandbox.atlasLoadScenes();
        const second = sandbox.atlasLoadScenes();
        assert.equal(fetchCalls.length, 1);

        release({ json: async () => ({ status: 'success', data: [{ id: 1 }] }) });
        const [a, b] = await Promise.all([first, second]);
        assert.equal(a, b);
        assert.deepEqual(JSON.parse(JSON.stringify(a)), { status: 'success', data: [{ id: 1 }] });

        // Hasil sukses di-cache sebentar: panggilan berikutnya tidak memicu request baru.
        await sandbox.atlasLoadScenes();
        assert.equal(fetchCalls.length, 1);
    });
    await testAsync('force melewati cache hasil', async () => {
        const { sandbox, fetchCalls } = loadUtils({
            fetchImpl: () => Promise.resolve({ json: async () => ({ status: 'success', data: [] }) }),
        });
        await sandbox.atlasLoadScenes();
        await sandbox.atlasLoadScenes();
        assert.equal(fetchCalls.length, 1);
        await sandbox.atlasLoadScenes(true);
        assert.equal(fetchCalls.length, 2);
    });
    await testAsync('force memulai request baru', async () => {
        const { sandbox, fetchCalls } = loadUtils({
            fetchImpl: () => new Promise(() => {}),
        });
        sandbox.atlasLoadScenes();
        sandbox.atlasLoadScenes(true);
        assert.equal(fetchCalls.length, 2);
    });
    await testAsync('kegagalan tidak menyisakan request berjalan', async () => {
        let calls = 0;
        const { sandbox, fetchCalls } = loadUtils({
            fetchImpl: () => {
                calls++;
                return calls === 1
                    ? Promise.reject(new Error('jaringan'))
                    : Promise.resolve({ json: async () => ({ status: 'success', data: [] }) });
            },
        });
        await assert.rejects(sandbox.atlasLoadScenes(), /jaringan/);
        const result = await sandbox.atlasLoadScenes();
        assert.equal(result.status, 'success');
        assert.equal(fetchCalls.length, 2);
    });

    console.log('\n=== CSRF fetch wrapper ===');
    await testAsync('POST ke origin sendiri membawa token', async () => {
        await sandbox.fetch('/tagController.php', { method: 'POST' });
        const call = fetchCalls[fetchCalls.length - 1];
        assert.equal(call.init.headers.get('X-CSRF-Token'), 'csrf-test-token');
    });
    await testAsync('GET tidak membawa token', async () => {
        await sandbox.fetch('/getScenes.php', { method: 'GET' });
        const call = fetchCalls[fetchCalls.length - 1];
        assert.equal(call.init.headers, undefined);
    });
    await testAsync('POST ke origin lain tidak membawa token', async () => {
        await sandbox.fetch('https://other.example/api', { method: 'POST' });
        const call = fetchCalls[fetchCalls.length - 1];
        assert.equal(call.init.headers, undefined);
    });

    console.log('\n=== atlasToast batas tampil ===');
    test('toast melebihi batas tidak membuat loop tak berujung', () => {
        const { containerEl, toast } = loadUtilsForToast();
        for (let i = 0; i < 8; i++) toast.error('Kesalahan ' + i);
        const wrap = containerEl();
        assert.ok(wrap, 'kontainer toast dibuat');
        const active = wrap.children.filter((el) => !el.classList.contains('atlas-toast-out'));
        assert.equal(active.length, 5);
    });

    console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
    if (fail > 0) process.exitCode = 1;
}

main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});