// Скриншоты клиента через установленный Edge/Chrome (playwright-core, без скачивания браузеров).
// Использование: node scripts/screenshot.mjs [url] [outDir]   (dev-сервер должен быть запущен)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3] ?? 'screenshots';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL ?? 'msedge',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

await page.goto(url);
await page.screenshot({ path: path.join(out, '1-menu.png') });
await page.getByText(/Одиночная игра|Single player/).click();
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, '2-setup.png') });
await page.getByRole('button', { name: /^(Начать|Start)$/ }).click();
await page.waitForSelector('.topbar', { timeout: 20000 });
await page.waitForTimeout(1500);
await page.mouse.move(640, 400);
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, '3-game.png') });
await page.keyboard.press('Space');
await page.waitForTimeout(300);
await page.mouse.move(760, 330);
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, '4-selected.png') });
await page.mouse.click(760, 330);
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(out, '5-moved.png') });
for (let k = 0; k < 6; k++) await page.mouse.wheel(0, 300);
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, '6-zoomed-out.png') });
await page.keyboard.press('Enter');
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(out, '7-next-turn.png') });

console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors');
await browser.close();
