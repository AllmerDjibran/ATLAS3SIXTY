// Alat bantu sementara: screenshot rute aplikasi PHP untuk perbandingan dengan prototipe.
// node .proto-review/tests/lib/app-shot.mjs <folder> <rute,...> [baseUrl]
import { openPage } from './browser.mjs';
import { mkdirSync } from 'node:fs';

const [dir, routes, baseUrl = 'http://127.0.0.1:8100'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });

const page = await openPage(baseUrl + '/index.php');
await page.goto(baseUrl + '/index.php');
let loggedIn = await page.eval(() => !!document.getElementById('appShell'));
if (!loggedIn) {
    await page.eval(() => {
        document.getElementById('inputUser').value = 'admin';
        document.getElementById('inputPass').value = 'TestPass#2026';
    });
    const submit = await page.eval(() => {
        const btn = document.getElementById('loginBtn');
        if (btn) { btn.click(); return 'click'; }
        document.getElementById('loginForm').submit();
        return 'submit';
    });
    console.log('login via', submit);
    await new Promise((r) => setTimeout(r, 2500));
    const state = await page.eval(() => ({
        url: location.href,
        hasShell: !!document.getElementById('appShell'),
        err: document.getElementById('loginError') ? document.getElementById('loginError').textContent.trim() : null
    }));
    console.log('after login', JSON.stringify(state));
    await page.screenshot(`${dir}/_login.png`);
}
await page.goto(baseUrl + '/index.php');
loggedIn = await page.eval(() => !!document.getElementById('appShell'));
console.log('loggedIn before routes:', loggedIn);
if (!loggedIn) {
    await page.close();
    process.exit(1);
}
for (const r of routes.split(',')) {
    await page.eval((r) => { location.hash = '#' + r; }, r);
    await new Promise((res) => setTimeout(res, 1600));
    await page.screenshot(`${dir}/${r}.png`);
    console.log(r, page.consoleErrors().length ? page.consoleErrors() : 'ok');
    page.clearErrors();
}
await page.close();
