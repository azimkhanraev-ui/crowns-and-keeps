// Проверка собранного сайта: каждая внутренняя ссылка и ресурс (href, src, srcset) из dist/**/*.html
// указывает на существующий файл, а #якорь — на существующий id. Внешние ссылки не проверяются
// (файлы релизов проверяет load-releases.ts при сборке).
// node scripts/check-links.mjs [dist]   — учитывает SITE_BASE.
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] ?? 'dist');
const base = (process.env.SITE_BASE || '/').replace(/\/$/, '');
const htmlFiles = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (p === path.join(dist, 'play', 'app')) continue; // сборка клиента — отдельное приложение
      walk(p);
    } else if (e.name.endsWith('.html')) htmlFiles.push(p);
  }
})(dist);

const ids = new Map();
const idsOf = (file) => {
  if (!ids.has(file))
    ids.set(file, new Set([...fs.readFileSync(file, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  return ids.get(file);
};

function resolveTarget(fromFile, url) {
  const [pathPart] = url.split(/[?#]/);
  let p;
  if (!pathPart) return fromFile;
  if (pathPart.startsWith('/')) {
    if (base && !pathPart.startsWith(base + '/') && pathPart !== base)
      return { error: `нет базового пути ${base}` };
    p = path.join(dist, decodeURIComponent(pathPart.slice(base.length)));
  } else p = path.join(path.dirname(fromFile), decodeURIComponent(pathPart));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  return fs.existsSync(p) ? p : { error: 'файл не найден' };
}

const isLocal = (u) =>
  u &&
  !/^(https?:|mailto:|data:|javascript:|ipc:|wss?:)/.test(u) &&
  (u.startsWith('/') || u.startsWith('.') || u.startsWith('#'));

let checked = 0;
const problems = [];
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const urls = [
    ...[...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]),
    ...[...html.matchAll(/\ssrcset="([^"]+)"/g)].flatMap((m) =>
      m[1].split(',').map((s) => s.trim().split(/\s+/)[0]),
    ),
  ].filter(isLocal);
  const rel = path.relative(dist, file);
  for (const u of urls) {
    checked++;
    const target = resolveTarget(file, u.replace(/&amp;/g, '&'));
    if (typeof target !== 'string') {
      problems.push(`${rel}: ${u} — ${target.error}`);
      continue;
    }
    const hash = u.split('#')[1];
    if (hash && target.endsWith('.html') && !idsOf(target).has(decodeURIComponent(hash)))
      problems.push(`${rel}: ${u} — нет id="${hash}"`);
  }
}
if (problems.length) {
  console.error(`Битые ссылки (${problems.length}):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`check:links — ${htmlFiles.length} страниц, ${checked} ссылок, всё на месте`);
