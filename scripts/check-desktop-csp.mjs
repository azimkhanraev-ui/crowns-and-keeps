/* global document */
// Клиент под CSP настольной версии (из tauri.conf.json, без unsafe-eval): партия должна начаться без ошибок.
// npm run check:desktop-csp   (после npm run build -w @ck/client; PW_CHANNEL=chrome для Chrome)
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = 'apps/client/dist';
const csp = JSON.parse(fs.readFileSync('apps/desktop/src-tauri/tauri.conf.json', 'utf8')).app.security.csp;
const types = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
const srv = http
  .createServer((req, res) => {
    let f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, {
      'content-type': types[path.extname(f)] ?? 'application/octet-stream',
      'content-security-policy': csp,
    });
    fs.createReadStream(f).pipe(res);
  })
  .listen(4180);
const b = await chromium.launch({
  channel: process.env.PW_CHANNEL ?? 'msedge',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push('pageerror ' + e));
p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto('http://localhost:4180/?lang=ru');
await p.getByText(/^Скирмиш$/).click();
await p.getByRole('button', { name: /^Начать$/ }).click();
// Мир (WebGL) и симуляция (Web Worker) поднялись: карта получена, бойцы видны в панели после выделения
await p.waitForSelector('.hud-bottom', { timeout: 20000 });
await p.waitForFunction(() => !document.querySelector('.loading-card'), null, { timeout: 60000 });
await p.waitForTimeout(2000);
await p.keyboard.press('F5');
await p.waitForSelector('.king-hud', { timeout: 10000 });
await p.waitForTimeout(500);
if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
await b.close();
srv.close();
if (errs.length) {
  console.error('Ошибки под CSP настольной версии:\n' + errs.join('\n'));
  process.exit(1);
}
console.log('клиент работает под CSP настольной версии');
