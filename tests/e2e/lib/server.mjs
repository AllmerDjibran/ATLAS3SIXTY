// Server aplikasi terisolasi untuk uji e2e.
// Menyalin aplikasi ke folder sementara, memberi database SQLite sendiri, dan
// menjalankan `php -S ... router.php` sehingga database/uploads/port aplikasi
// live tidak pernah tersentuh.
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const FIXTURE_SEED = join(REPO_ROOT, 'tests/fixtures/seed_demo.php');
const APP_DIRS = ['partials', 'js', 'css', 'lib', 'assets'];

// Nama folder prototipe bisa berubah (dipakai untuk tile peta & data contoh).
export function findProtoDir(root = REPO_ROOT) {
  const candidates = ['.proto-review', '.prototype', 'prototype'];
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

  // Tile peta lokal agar uji tidak bergantung pada internet.
  const protoDir = findProtoDir();
  const tile = protoDir && join(protoDir, 'tests/fixtures/tile.png');
  if (tile && existsSync(tile)) {
    mkdirSync(join(appDir, 'tests', 'fixtures'), { recursive: true });
    copyFileSync(tile, join(appDir, 'tests', 'fixtures', 'tile.png'));
  }
}

function phpEnv(extra = {}) {
  return { ...process.env, ATLAS_DB_JOURNAL: 'delete', ...extra };
}

export async function startServer() {
  const tmp = mkdtempSync(join(tmpdir(), 'atlas-e2e-'));
  const appDir = join(tmp, 'app');
  const templateDb = join(tmp, 'template.sqlite');
  const dbPath = join(tmp, 'database.sqlite');
  let proc = null;

  const cleanup = () => {
    try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  };

  try {
    copyApp(appDir);
    const seed = spawnSync('php', [FIXTURE_SEED, appDir], {
      env: phpEnv({ ATLAS_DB_PATH: templateDb }),
      encoding: 'utf8',
    });
    if (seed.status !== 0) {
      throw new Error('Seed data contoh gagal:\n' + (seed.stderr || '') + (seed.stdout || ''));
    }
    copyFileSync(templateDb, dbPath);

    const port = await freePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    proc = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', appDir, join(appDir, 'router.php')], {
      env: phpEnv({ ATLAS_DB_PATH: dbPath }),
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });
    let stderr = '';
    proc.stderr.on('data', (chunk) => { stderr += chunk; });

    let ready = false;
    for (let i = 0; i < 100; i++) {
      try {
        const res = await fetch(baseUrl + '/index.php');
        if (res.ok) { ready = true; break; }
      } catch (e) { /* server belum siap */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!ready) {
      throw new Error('Server uji gagal dijalankan:\n' + stderr);
    }

    return {
      baseUrl,
      appDir,
      dbPath,
      templateDb,
      tileUrl: baseUrl + '/tests/fixtures/tile.png',
      async stop() {
        if (proc && proc.exitCode === null) {
          proc.kill();
          await new Promise((r) => setTimeout(r, 300));
        }
        cleanup();
      },
    };
  } catch (e) {
    if (proc) proc.kill();
    cleanup();
    throw e;
  }
}
