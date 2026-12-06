// Сквозная проверка онлайна «напрямую» (WebRTC + поиск по коду через PeerJS):
// два игрока в разных браузерных профилях, клиент отдаётся с CSP настольной версии.
// Нужны интернет и Edge/Chrome. Использование: npm run build -w @ck/client && node scripts/e2e-online.mjs [папка для скриншотов]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';

const out = process.argv[2];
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
  .listen(4181);

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL ?? 'msedge',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const errs = [];
const shot = (p, name) => out && p.screenshot({ path: `${out}/${name}.png` });

async function player(name) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  p.on('pageerror', (e) => errs.push(`${name}: ${e}`));
  p.on('console', (m) => m.type() === 'error' && errs.push(`${name}: ${m.text()}`));
  await p.goto('http://localhost:4181/?lang=ru');
  await p.getByRole('button', { name: 'Онлайн' }).click();
  await p.getByPlaceholder('Как вас назвать').fill(name);
  return p;
}

let ok = false;
try {
  const host = await player('Алиса');
  await host.getByRole('button', { name: 'Создать комнату' }).click();
  const code = (await host.locator('.room-code').textContent({ timeout: 20000 })).trim();
  console.log('комната', code);
  await shot(host, 'p2p-lobby-host');

  const guest = await player('Боб');
  await guest.locator('.code-input').fill(code);
  await guest.getByRole('button', { name: 'Войти', exact: true }).click();
  await host.getByText('Боб').waitFor({ timeout: 30000 });
  console.log('гость подключился напрямую');

  // Свободный выбор держав: каждый выбирает в окне выбора
  for (const p of [host, guest]) {
    await p.getByRole('button', { name: 'Выбрать державу…' }).click();
    await p.locator('.picker').waitFor();
    if (p === host) await shot(p, 'civ-picker');
    await p.getByRole('button', { name: 'Выбрать', exact: true }).click();
  }
  await host.getByText('Все выбрали').waitFor({ timeout: 10000 });
  await shot(host, 'p2p-lobby-picked');

  await host.getByRole('button', { name: 'Начать партию' }).click();
  await host.waitForSelector('.topbar', { timeout: 20000 });
  await guest.waitForSelector('.topbar', { timeout: 20000 });
  await host.getByRole('button', { name: 'Конец хода' }).click();
  await guest.getByText('готовы 1 из 2').waitFor({ timeout: 10000 });
  await guest.getByRole('button', { name: 'Конец хода' }).click();
  await host.getByText('ход 2', { exact: true }).waitFor({ timeout: 10000 });
  await guest.getByText('ход 2', { exact: true }).waitFor({ timeout: 10000 });
  await guest.waitForTimeout(800);
  await shot(guest, 'p2p-game-guest');
  console.log('ход сменился у обоих');

  // Гость с неверным кодом получает понятную ошибку
  const lost = await player('Кэрол');
  await lost.locator('.code-input').fill('ZZZZZ');
  await lost.getByRole('button', { name: 'Войти', exact: true }).click();
  await lost.getByText('Комната не найдена').first().waitFor({ timeout: 30000 });
  console.log('неверный код: «Комната не найдена»');
  ok = errs.length === 0;
} catch (e) {
  console.error('ОШИБКА:', String(e).split('\n')[0]);
}
await browser.close();
srv.close();
if (errs.length) console.error('Ошибки на странице:\n' + errs.join('\n'));
console.log(ok ? 'онлайн напрямую работает' : 'онлайн напрямую НЕ работает');
process.exit(ok ? 0 : 1);
