// Server statis untuk uji: PHP built-in server di root repo, supaya ../lib dan ../uploads ikut tersaji.
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';
import { basename, dirname, resolve } from 'node:path';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
// Folder prototipe dicari dari lokasi file ini, jadi uji tetap jalan walau foldernya diganti nama (mis. .prototype).
export const PROTO_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const PROTO_URL = '/' + basename(PROTO_DIR) + '/index.html';
const PORT = 8793;

const portOpen = () => new Promise((res) => {
  const s = connect(PORT, '127.0.0.1');
  s.once('connect', () => { s.destroy(); res(true); });
  s.once('error', () => res(false));
});

export async function startServer() {
  const baseUrl = `http://127.0.0.1:${PORT}`;
  if (await portOpen()) return { baseUrl, stop: async () => {} }; // sudah berjalan (mis. dari file uji lain)
  const proc = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', REPO_ROOT], { stdio: 'ignore', windowsHide: true });
  for (let i = 0; i < 100; i++) {
    if (await portOpen()) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!(await portOpen())) throw new Error('php -S tidak bisa dijalankan di port ' + PORT);
  return { baseUrl, stop: async () => { proc.kill(); } };
}
