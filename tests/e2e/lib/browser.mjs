// Klien Chrome DevTools Protocol tanpa dependensi untuk uji e2e aplikasi.
// Menjalankan Chrome/Edge headless, satu tab per openPage(), lewat WebSocket bawaan Node 22+.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sleepUnref = (ms) => new Promise((r) => setTimeout(r, ms).unref());

export function findChrome() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const pf = process.env.PROGRAMFILES || 'C:\\Program Files';
  const pf86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
  const local = process.env.LOCALAPPDATA || '';
  const candidates = [
    join(pf, 'Google/Chrome/Application/chrome.exe'),
    join(pf86, 'Google/Chrome/Application/chrome.exe'),
    join(local, 'Google/Chrome/Application/chrome.exe'),
    join(pf86, 'Microsoft/Edge/Application/msedge.exe'),
    join(pf, 'Microsoft/Edge/Application/msedge.exe'),
    '/usr/bin/google-chrome', '/usr/bin/chromium',
  ];
  const hit = candidates.find((c) => existsSync(c));
  if (!hit) throw new Error('Chrome/Edge tidak ditemukan. Set CHROME_PATH.');
  return hit;
}

class Connection {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id); this.pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message + ' ' + (msg.error.data || ''))) : resolve(msg.result);
      } else if (msg.method) {
        const key = (msg.sessionId || '') + '|' + msg.method;
        (this.listeners.get(key) || []).forEach((fn) => fn(msg.params));
      }
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const t = setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); } }, 60000);
      t.unref?.();
    });
  }
  on(sessionId, method, fn) {
    const key = (sessionId || '') + '|' + method;
    if (!this.listeners.has(key)) this.listeners.set(key, []);
    this.listeners.get(key).push(fn);
  }
}

let shared = null; // satu proses browser untuk semua uji dalam satu file

async function launch() {
  if (shared) return shared;
  const dir = mkdtempSync(join(tmpdir(), 'atlas-e2e-chrome-'));
  // The browser does not need any database credentials or an inherited live DB name.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^ATLAS_(?:DB_|TEST_DB_)/i.test(key)));
  const proc = spawn(findChrome(), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required', 'about:blank',
  ], { stdio: 'ignore', env });
  let port = null;
  for (let i = 0; i < 100 && !port; i++) {
    await sleep(100);
    const f = join(dir, 'DevToolsActivePort');
    if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0].trim();
  }
  if (!port) throw new Error('Chrome tidak membuka port debugging.');
  const info = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  const conn = new Connection(ws);
  shared = {
    conn, dir, proc, pages: 0,
    async close() {
      try { ws.close(); } catch {}
      proc.kill();
      await sleep(300);
      try { rmSync(dir, { recursive: true, force: true }); } catch {}
      shared = null;
    },
  };
  return shared;
}

export class Page {
  constructor(browser, sessionId, targetId) {
    this.browser = browser; this.conn = browser.conn; this.sessionId = sessionId; this.targetId = targetId;
    this.errors = [];
    this.downloads = [];
  }
  send(method, params) { return this.conn.send(method, params, this.sessionId); }
  async init({ width, height, tileUrl }) {
    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('Log.enable');
    await this.send('DOM.enable');
    await this.send('Network.enable');
    if (tileUrl) {
      await this.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__atlasTileUrl = ${JSON.stringify(tileUrl)};` });
    }
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    this.conn.on(this.sessionId, 'Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error' || p.type === 'assert') this.errors.push(`console.${p.type}: ` + p.args.map((a) => a.value ?? a.description ?? '').join(' '));
    });
    this.conn.on(this.sessionId, 'Runtime.exceptionThrown', (p) => {
      const d = p.exceptionDetails; this.errors.push('exception: ' + (d.exception?.description || d.text) + ` @${d.url || ''}:${d.lineNumber}`);
    });
    this.conn.on(this.sessionId, 'Log.entryAdded', (p) => {
      if (p.entry.level === 'error') this.errors.push('log: ' + p.entry.text + ' ' + (p.entry.url || ''));
    });
  }
  async goto(url) {
    const loaded = new Promise((r) => this.conn.on(this.sessionId, 'Page.loadEventFired', r));
    await this.send('Page.navigate', { url });
    await Promise.race([loaded, sleepUnref(20000)]);
    await sleep(150);
  }
  async reload() {
    const loaded = new Promise((r) => this.conn.on(this.sessionId, 'Page.loadEventFired', r));
    await this.send('Page.reload', {});
    await Promise.race([loaded, sleepUnref(20000)]);
    await sleep(150);
  }
  // Menjalankan fn(...args) di halaman; hasilnya dikembalikan by value (Promise ditunggu).
  // Hanya kode uji milik kita, di browser headless sekali pakai.
  async eval(fn, ...args) {
    const expression = `(${fn.toString()})(...${JSON.stringify(args)})`;
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  // Menunggu sampai fn(...args) bernilai truthy; melempar bila habis waktu.
  async waitFor(fn, { timeout = 10000, interval = 50 } = {}, ...args) {
    const end = Date.now() + timeout;
    let last;
    while (Date.now() < end) {
      try { last = await this.eval(fn, ...args); if (last) return last; } catch (e) { last = e.message; }
      await sleep(interval);
    }
    throw new Error('waitFor habis waktu: ' + fn.toString().slice(0, 160) + ' terakhir=' + JSON.stringify(last));
  }
  async center(selector) {
    const box = await this.eval((s) => {
      const el = document.querySelector(s); if (!el) return null;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    }, selector);
    if (!box) throw new Error('Elemen tidak ditemukan: ' + selector);
    return box;
  }
  async mouse(type, x, y, button = 'left', clickCount = 1) {
    await this.send('Input.dispatchMouseEvent', { type, x, y, button, clickCount, buttons: type === 'mouseReleased' ? 0 : 1 });
  }
  // Klik dengan event mouse sungguhan di tengah elemen.
  async click(selector) {
    const { x, y } = await this.center(selector);
    await this.mouse('mouseMoved', x, y, 'none', 0);
    await this.mouse('mousePressed', x, y);
    await this.mouse('mouseReleased', x, y);
    await sleep(60);
  }
  async clickAt(x, y) {
    await this.mouse('mouseMoved', x, y, 'none', 0);
    await this.mouse('mousePressed', x, y);
    await this.mouse('mouseReleased', x, y);
    await sleep(60);
  }
  async drag(x1, y1, x2, y2, steps = 12) {
    await this.mouse('mouseMoved', x1, y1, 'none', 0);
    await this.mouse('mousePressed', x1, y1);
    for (let i = 1; i <= steps; i++) {
      await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1 + (x2 - x1) * i / steps, y: y1 + (y2 - y1) * i / steps, button: 'left', buttons: 1 });
      await sleep(16);
    }
    await this.mouse('mouseReleased', x2, y2);
    await sleep(100);
  }
  async type(selector, text, { clear = true } = {}) {
    await this.eval((s, c) => { const el = document.querySelector(s); el.focus(); if (c) { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); } }, selector, clear);
    await this.send('Input.insertText', { text });
    await this.eval((s) => { const el = document.querySelector(s); el.dispatchEvent(new Event('change', { bubbles: true })); }, selector);
  }
  async key(key, code = key, keyCode = 0, modifiers = 0) {
    // Enter perlu text carriage return supaya formulir tersubmit seperti tombol fisik.
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, modifiers, ...(key === 'Enter' ? { text: String.fromCharCode(13) } : {}) });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, modifiers });
    await sleep(40);
  }
  async setFiles(selector, paths) {
    const { root } = await this.send('DOM.getDocument', { depth: 1 });
    const { nodeId } = await this.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error('Input file tidak ditemukan: ' + selector);
    await this.send('DOM.setFileInputFiles', { nodeId, files: paths });
  }
  // Menghapus semua cookie, dipakai fresh() agar sesi uji sebelumnya tidak terbawa.
  async clearCookies() {
    await this.send('Network.clearBrowserCookies');
  }
  // Mengarahkan unduhan ke folder; daftar berkas dibaca dengan fs oleh uji.
  async allowDownloads(dir) {
    await this.conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir, eventsEnabled: true });
  }
  async screenshot(path) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const { writeFileSync } = await import('node:fs');
    writeFileSync(path, Buffer.from(data, 'base64'));
  }
  consoleErrors() { return this.errors.slice(); }
  clearErrors() { this.errors.length = 0; }
  async close() {
    await this.conn.send('Target.closeTarget', { targetId: this.targetId }).catch(() => {});
    this.browser.pages--;
    if (this.browser.pages <= 0) await this.browser.close();
  }
}

export async function openPage(url, { width = 1440, height = 900, tileUrl = null } = {}) {
  const browser = await launch();
  const { targetId } = await browser.conn.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.conn.send('Target.attachToTarget', { targetId, flatten: true });
  browser.pages++;
  const page = new Page(browser, sessionId, targetId);
  await page.init({ width, height, tileUrl });
  if (url) await page.goto(url);
  return page;
}
