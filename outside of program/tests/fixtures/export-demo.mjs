// Mengekspor ATLAS_SEED dari fake-server prototipe ke demo-data.json.
// Jalankan sekali (hasilnya di-commit): node "outside of program/tests/fixtures/export-demo.mjs"
// seed_demo.php memakai JSON ini untuk mengisi database uji.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../..');

// Nama folder prototipe bisa berubah (.proto-review/.prototype/prototype).
export function findProtoDir(root) {
  const candidates = ['outside of program/prototype', '.proto-review', '.prototype', 'prototype'];
  for (const name of candidates) {
    if (existsSync(join(root, name, 'js/fake-server/seed.js'))) return join(root, name);
  }
  for (const name of readdirSync(root)) {
    if (existsSync(join(root, name, 'js/fake-server/seed.js'))) return join(root, name);
  }
  throw new Error('Folder prototipe dengan js/fake-server/seed.js tidak ditemukan.');
}

const protoDir = findProtoDir(repoRoot);
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(readFileSync(join(protoDir, 'js/fake-server/seed.js'), 'utf8'), ctx, { filename: 'seed.js' });
const seed = ctx.window.ATLAS_SEED;
if (!seed || typeof seed !== 'object') throw new Error('ATLAS_SEED tidak ditemukan di seed.js.');

// Tabel khusus fake server (tidak ada di skema PHP).
for (const table of ['rp_docs', 'rp_outbox', 'login_attempts']) delete seed[table];

const out = join(here, 'demo-data.json');
writeFileSync(out, JSON.stringify(seed, null, 1) + '\n');
console.log(`demo-data.json ditulis dari ${protoDir}: ${Object.keys(seed).length} tabel.`);
