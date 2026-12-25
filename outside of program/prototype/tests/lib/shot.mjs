// Alat bantu: screenshot rute prototipe. node .prototype/tests/lib/shot.mjs <folder> <as|-> <rute,...> [tema]
import { setup, fresh } from './app.mjs';
const [dir, as, routes, theme = 'light'] = process.argv.slice(2);
const { page, server } = await setup();
await fresh(page, { as: as === '-' ? null : as });
await page.eval((t) => { document.documentElement.dataset.theme = t; }, theme);
for (const r of routes.split(',')) {
  await page.eval((r) => { location.hash = '#' + r; }, r);
  await page.waitFor((r) => (document.getElementById('sheet') && document.getElementById('sheet').dataset.route === r) || (location.hash === '#' + r && document.querySelector('#authRoot > *')), { timeout: 15000 }, r).catch(() => {});
  await new Promise((res) => setTimeout(res, 1200));
  await page.screenshot(`${dir}/${r}-${theme}.png`);
  console.log(r, page.consoleErrors().length ? page.consoleErrors() : 'ok');
}
await page.close(); await server.stop();
