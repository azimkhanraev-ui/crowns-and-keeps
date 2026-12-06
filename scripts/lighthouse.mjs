// Lighthouse по ключевым страницам собранного сайта; падает, если любая категория ниже порога.
// Как Lighthouse CI: прогрев, затем RUNS прогонов на страницу и медиана — один прогон на CI-раннере слишком шумный.
// Использование: npm run lighthouse   (сначала npm run build -w @ck/site; браузер — CHROME_PATH или установленный Chrome)
import { spawn } from 'node:child_process';
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';

const MIN = Number(process.env.LH_MIN ?? 0.95);
const PAGES = ['/', '/en/', '/download/', '/play/', '/guide/', '/news/site-launch/', '/privacy/'];
const PORT = 4329;
const RUNS = Number(process.env.LH_RUNS ?? 3);
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

const server = spawn(`npx astro preview --root apps/site --port ${PORT}`, { shell: true, stdio: 'ignore' });
const origin = `http://localhost:${PORT}`;
for (let i = 0; i < 100; i++) {
  try {
    if ((await fetch(origin)).ok) break;
  } catch {
    // сервер ещё стартует
  }
  await new Promise((r) => setTimeout(r, 200));
}

const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-sandbox'] });
const failures = [];
try {
  const run = (url) =>
    lighthouse(url, {
      port: chrome.port,
      output: 'json',
      logLevel: 'error',
      onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
    });
  await run(`${origin}/`); // прогрев: сервер, кэш диска, JIT
  for (const p of PAGES) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push((await run(`${origin}${p}`)).lhr.categories);
    const scores = Object.keys(runs[0]).map((id) => [id, median(runs.map((c) => c[id].score ?? 0))]);
    console.log(p.padEnd(22), scores.map(([id, s]) => `${id} ${Math.round(s * 100)}`).join('  '));
    for (const [id, s] of scores) if (s < MIN) failures.push(`${p} ${id}: ${Math.round(s * 100)}`);
  }
} finally {
  await chrome.kill();
  server.kill();
}
if (failures.length) {
  console.error(`Ниже порога ${MIN * 100}:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`Lighthouse: все страницы ≥ ${MIN * 100}`);
process.exit(0);
