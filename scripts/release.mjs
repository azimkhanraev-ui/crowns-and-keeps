// Выпуск версии: npm run release -- 0.2.0 [--dry-run]
// Обновляет версии, переносит «Не выпущено» в CHANGELOG, коммитит, ставит тег vX.Y.Z и пушит.
// Дальше всё делает GitHub Actions (release.yml).
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { isSemver, promoteUnreleased } from './release/lib.mjs';

const args = process.argv.slice(2);
const version = args.find((a) => !a.startsWith('--'));
const dry = args.includes('--dry-run');
const sh = (cmd) => execSync(cmd, { encoding: 'utf8' }).trim();

if (!version || !isSemver(version)) {
  console.error('Использование: npm run release -- X.Y.Z [--dry-run]');
  process.exit(2);
}
if (!dry) {
  if (sh('git status --porcelain'))
    throw new Error('Есть незакоммиченные изменения — сначала закоммитьте их');
  if (sh('git rev-parse --abbrev-ref HEAD') !== 'main') throw new Error('Выпуск делается из ветки main');
  if (sh(`git tag -l v${version}`)) throw new Error(`Тег v${version} уже существует`);
}

const pkgFiles = [
  'package.json',
  ...['packages', 'apps'].flatMap((d) => fs.readdirSync(d).map((n) => `${d}/${n}/package.json`)),
].filter((f) => fs.existsSync(f));
const edits = [];
for (const f of pkgFiles) {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  j.version = version;
  edits.push([f, JSON.stringify(j, null, 2) + '\n']);
}
const tauriConf = 'apps/desktop/src-tauri/tauri.conf.json';
const tc = JSON.parse(fs.readFileSync(tauriConf, 'utf8'));
tc.version = version;
edits.push([tauriConf, JSON.stringify(tc, null, 2) + '\n']);
const cargo = 'apps/desktop/src-tauri/Cargo.toml';
edits.push([cargo, fs.readFileSync(cargo, 'utf8').replace(/^version = ".*"$/m, `version = "${version}"`)]);
const date = new Date().toISOString().slice(0, 10);
edits.push(['CHANGELOG.md', promoteUnreleased(fs.readFileSync('CHANGELOG.md', 'utf8'), version, date)]);

if (dry) {
  console.log(`[dry-run] изменятся файлы:\n  ${edits.map(([f]) => f).join('\n  ')}`);
  process.exit(0);
}
for (const [f, c] of edits) fs.writeFileSync(f, c);
execSync('npm install --package-lock-only --ignore-scripts', { stdio: 'inherit' });
execSync('npx prettier --write CHANGELOG.md apps/desktop/src-tauri/tauri.conf.json', { stdio: 'inherit' });
execSync('git add -A', { stdio: 'inherit' });
execSync(`git commit -m "Release v${version}"`, { stdio: 'inherit' });
execSync(`git tag -a v${version} -m "v${version}"`, { stdio: 'inherit' });
execSync('git push --follow-tags', { stdio: 'inherit' });
console.log(`\nТег v${version} отправлен. Сборка и публикация: GitHub → Actions → Release.`);
