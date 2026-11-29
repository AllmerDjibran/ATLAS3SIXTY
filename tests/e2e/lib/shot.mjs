// Alat bantu: screenshot rute aplikasi pada server uji terisolasi.
// node tests/e2e/lib/shot.mjs <folder> <as|-> <rute,...> [tema] [lebar]
import { mkdirSync } from 'node:fs';
import { setup, fresh } from './app.mjs';

const [dir, as, routes, theme = 'light', widthArg = '1440'] = process.argv.slice(2);
const width = Number(widthArg) || 1440;
if (!dir || !as || !routes) {
  console.error('Usage: node tests/e2e/lib/shot.mjs <folder> <as|-> <rute,...> [light|dark] [lebar]');
  process.exit(2);
}

mkdirSync(dir, { recursive: true });
const { page, server } = await setup({ width });
try {
  await fresh(page, server, { as: as === '-' ? null : as, route: null });
  await page.eval((t) => { document.documentElement.dataset.theme = t; }, theme);
  for (const r of routes.split(',')) {
    await page.eval((r) => { location.hash = '#' + r; }, r);
    await page.waitFor((r) => {
      const sheet = document.getElementById('appSheet');
      return sheet && sheet.dataset.route === r;
    }, { timeout: 15000 }, r);
    await new Promise((res) => setTimeout(res, 1200));
    await page.screenshot(`${dir}/${r}-${theme}-${width}.png`);
    console.log(r, page.consoleErrors().length ? page.consoleErrors() : 'ok');
  }
} finally {
  await page.close();
  await server.stop();
}
