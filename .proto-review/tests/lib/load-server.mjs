// Memuat fake server prototipe di node:vm dengan penyimpanan memori, untuk unit test.
// File dimuat dengan urutan yang sama seperti <script> di index.html prototipe.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { PROTO_DIR } from './server.mjs';

export const FAKE_SERVER_FILES = [
  'clock.js', 'store.js', 'seed.js', 'router.js', 'auth.js', 'users.js', 'scenes.js', 'tags.js',
  'nav-links.js', 'observations.js', 'pi.js', 'procedures.js', 'reports.js', 'dashboard.js',
];
const DIR = join(PROTO_DIR, 'js/fake-server');

export async function loadServer({ session = null, seed = undefined, extraFiles = [] } = {}) {
  const ctx = {
    console, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask,
    Blob, File, URL, URLSearchParams, crypto, structuredClone, FormData, TextEncoder, TextDecoder, DOMException,
    Promise, Date, Math, JSON, Intl,
  };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  for (const f of FAKE_SERVER_FILES) {
    const p = join(DIR, f);
    if (existsSync(p)) vm.runInContext(readFileSync(p, 'utf8'), ctx, { filename: p });
  }
  for (const p of extraFiles) vm.runInContext(readFileSync(join(PROTO_DIR, p.replace(/^prototype\//, '')), 'utf8'), ctx, { filename: p });
  const run = (code) => vm.runInContext(code, ctx);
  const AtlasStore = run('typeof AtlasStore !== "undefined" ? AtlasStore : undefined');
  const seedData = seed !== undefined ? seed : run('typeof ATLAS_SEED !== "undefined" ? ATLAS_SEED : {}');
  if (AtlasStore) await AtlasStore.open({ backend: 'memory', seed: seedData });
  const AtlasSession = run('typeof AtlasSession !== "undefined" ? AtlasSession : undefined');
  if (session && AtlasSession) AtlasSession.login(session);
  return {
    ctx, run,
    store: AtlasStore,
    AtlasSession,
    AtlasClock: run('typeof AtlasClock !== "undefined" ? AtlasClock : undefined'),
    atlasApi: run('typeof atlasApi !== "undefined" ? atlasApi : undefined'),
    seed: seedData,
  };
}
