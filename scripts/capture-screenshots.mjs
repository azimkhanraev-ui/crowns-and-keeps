// Скриншоты игры для сайта: apps/site/src/assets/screenshots/<n>-<ключ>.png (подписи — shot.<ключ> в словарях сайта).
// Использование: node scripts/capture-screenshots.mjs [url клиента]   (по умолчанию — vite preview клиента)
// Нужен установленный Edge или Chrome (PW_CHANNEL=chrome).
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const out = 'apps/site/src/assets/screenshots';
let url = process.argv[2];
let server;
if (!url) {
  // Программный запуск: сервер гарантированно закрывается вместе со скриптом
  server = await preview({ root: 'apps/client', preview: { port: 4174, strictPort: true } });
  url = 'http://localhost:4174/?lang=ru';
}

fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(out)) if (f.endsWith('.png')) fs.rmSync(path.join(out, f));

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL ?? 'msedge',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const shot = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });

await page.goto(url);
await page.evaluate(() => localStorage.setItem('ck.lang', 'ru'));
await page.waitForTimeout(300);
await shot('1-menu');
await page.getByText(/Одиночная игра/).click();
await page.waitForTimeout(300);
await shot('2-setup');
await page.getByRole('button', { name: /^Начать$/ }).click();
await page.waitForSelector('.topbar', { timeout: 20000 });
await page.waitForTimeout(1500);
await page.mouse.move(1150, 640); // над миникартой — без всплывающей подсказки клетки
await page.waitForTimeout(300);
await shot('3-game');

await browser.close();
await server?.close();
if (errors.length) {
  console.error('Ошибки на странице:\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`скриншоты: ${fs.readdirSync(out).join(', ')}`);
process.exit(0);
