// Server aplikasi terisolasi untuk uji e2e.
// Menyalin aplikasi ke folder sementara, memberi skema MySQL sendiri, dan
// menjalankan `php -S ... router.php` sehingga database/uploads/port aplikasi
// live tidak pernah tersentuh.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const TEST_DIR = join(REPO_ROOT, 'outside of program/tests');
const FIXTURE_SEED = join(TEST_DIR, 'fixtures/seed_demo.php');
const DB_HELPER = join(TEST_DIR, 'fixtures/mysql_test_database.php');
const APP_DIRS = ['app', 'config', 'routes', 'views', 'js', 'css', 'lib', 'assets', 'docs'];

// Folder prototipe dipakai untuk data contoh (export/seed demo).
export function findProtoDir(root = REPO_ROOT) {
  const candidates = ['outside of program/prototype', '.proto-review', '.prototype', 'prototype'];
  for (const name of candidates) {
    if (existsSync(join(root, name, 'js/fake-server/seed.js'))) return join(root, name);
  }
  for (const name of readdirSync(root)) {
    if (existsSync(join(root, name, 'js/fake-server/seed.js'))) return join(root, name);
  }
  return null;
}

async function freePort() {
  return await new Promise((res, rej) => {
    const s = createServer();
    s.once('error', rej);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });
}

function copyApp(appDir) {
  mkdirSync(appDir, { recursive: true });
  for (const entry of readdirSync(REPO_ROOT, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.php')) {
      copyFileSync(join(REPO_ROOT, entry.name), join(appDir, entry.name));
    }
  }
  for (const dir of APP_DIRS) {
    cpSync(join(REPO_ROOT, dir), join(appDir, dir), { recursive: true });
  }
  for (const sub of ['panos', 'observations', 'datasheets']) {
    mkdirSync(join(appDir, 'uploads', sub), { recursive: true });
  }
  mkdirSync(join(appDir, 'data', 'reports'), { recursive: true });
  // Copy DDL only, never the original database directory/data.
  mkdirSync(join(appDir, 'database'), { recursive: true });
  copyFileSync(join(REPO_ROOT, 'database/schema_mysql.sql'), join(appDir, 'database/schema_mysql.sql'));

  // Tile peta lokal agar uji tidak bergantung pada internet.
  const localTile = join(TEST_DIR, 'fixtures/tile.png');
  const protoDir = findProtoDir();
  const tile = existsSync(localTile) ? localTile : (protoDir && join(protoDir, 'tests/fixtures/tile.png'));
  if (tile && existsSync(tile)) {
    mkdirSync(join(appDir, 'tests', 'fixtures'), { recursive: true });
    copyFileSync(tile, join(appDir, 'tests', 'fixtures', 'tile.png'));
  }
}

function phpEnv(dbName, ownerFile) {
  if (!/^atlas_test_[a-f0-9]{32}$/.test(dbName)) throw new Error('Invalid test database name');
  // Remove case variants too: Windows environment variable names are case-insensitive.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^ATLAS_(?:DB_(?:NAME|PATH|JOURNAL)|TEST_DB_OWNER_FILE)$/i.test(key)));
  // Uji e2e mengirim banyak request beruntun dari satu sesi dalam < 1 menit;
  // batas throttle default tetap diuji terpisah oleh api.sh.
  return Object.freeze({
    ...env,
    ATLAS_DB_NAME: dbName,
    ATLAS_TEST_DB_OWNER_FILE: ownerFile,
    ATLAS_RATE_LIMIT_PER_MINUTE: '100000',
    ATLAS_RATE_LIMIT_ANON_PER_MINUTE: '100000',
    ATLAS_RATE_LIMIT_MUTATE_PER_MINUTE: '100000',
  });
}

export async function startServer() {
  const tmp = mkdtempSync(join(tmpdir(), 'atlas-e2e-'));
  const appDir = join(tmp, 'app');
  const dbName = 'atlas_test_' + randomBytes(16).toString('hex');
  const ownerFile = join(tmp, 'mysql-owner.json');
  const env = phpEnv(dbName, ownerFile);
  let proc = null;
  let closed = null;
  let stopped = false;

  const php = (args) => {
    const result = spawnSync('php', args, { cwd: appDir, env, encoding: 'utf8', windowsHide: true });
    if (result.error || result.status !== 0) {
      throw new Error('PHP test harness failed:\n' + (result.error?.message || '') + (result.stderr || '') + (result.stdout || ''));
    }
    return result.stdout;
  };
  const cleanup = () => {
    if (stopped) return;
    // The helper requires a receipt written only after CREATE DATABASE succeeded.
    // If DROP fails, retain that receipt and scratch app for safe, explicit recovery.
    if (existsSync(ownerFile)) {
      try { php([DB_HELPER, 'drop']); }
      catch (e) { throw new Error(`Cleanup failed for ${dbName}; scratch retained at ${tmp}`, { cause: e }); }
    }
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    stopped = true;
  };
  const onExit = () => {
    if (proc && proc.exitCode === null && proc.signalCode === null) proc.kill();
    try { cleanup(); }
    catch (e) { console.error(e); process.exitCode = 1; }
  };
  const onInterrupt = () => { void stop().then(() => process.exit(130), (e) => { console.error(e); process.exit(1); }); };
  const onTerminate = () => { void stop().then(() => process.exit(143), (e) => { console.error(e); process.exit(1); }); };
  const removeHooks = () => {
    process.off('exit', onExit);
    process.off('SIGINT', onInterrupt);
    process.off('SIGTERM', onTerminate);
  };
  async function stop() {
    if (proc && proc.exitCode === null && proc.signalCode === null) proc.kill();
    if (closed) await closed;
    removeHooks();
    cleanup();
  }
  const seed = () => php([FIXTURE_SEED, appDir]);
  const reset = () => {
    if (stopped) throw new Error('Cannot reset a stopped test server');
    php([DB_HELPER, 'reset']);
    seed(); // Resets AUTO_INCREMENT, settings, and any fixture files removed by a test.
  };

  try {
    copyApp(appDir);
    process.on('exit', onExit);
    process.on('SIGINT', onInterrupt);
    process.on('SIGTERM', onTerminate);
    php([DB_HELPER, 'create', appDir]);
    seed();

    const port = await freePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    proc = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', appDir, join(appDir, 'router.php')], {
      env,
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });
    closed = new Promise((resolve) => proc.once('close', resolve));
    let stderr = '';
    let spawnError = null;
    proc.on('error', (error) => { spawnError = error; });
    proc.stderr.on('data', (chunk) => { stderr += chunk; });

    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (spawnError || proc.exitCode !== null || proc.signalCode !== null) break;
      try {
        const res = await fetch(baseUrl + '/index.php', { signal: AbortSignal.timeout(1000) });
        if (res.ok) { ready = true; break; }
      } catch (e) { /* server belum siap */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!ready) {
      throw new Error('Server uji gagal dijalankan:\n' + (spawnError?.message || '') + stderr);
    }

    return { baseUrl, appDir, dbName, env, reset, stop, tileUrl: baseUrl + '/tests/fixtures/tile.png' };
  } catch (e) {
    try { await stop(); }
    catch (cleanupError) { throw new AggregateError([e, cleanupError], 'Test server setup and cleanup failed'); }
    throw e;
  }
}
