// Используется релизным workflow:
// node scripts/release/make-release-files.mjs <dir с артефактами> <version> <repo> [previous-releases.json]
import fs from 'node:fs';
import path from 'node:path';
import { changelogSection, makeReleaseFiles } from './lib.mjs';

const [dir, version, repo, prevPath] = process.argv.slice(2);
if (!dir || !version || !repo) {
  console.error('usage: make-release-files.mjs <dir> <version> <owner/repo> [previous releases.json]');
  process.exit(2);
}
const manifests = fs
  .readdirSync(dir)
  .filter((n) => /^manifest-\w+\.json$/.test(n))
  .map((n) => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')));
if (manifests.length === 0) throw new Error('Нет manifest-*.json — сборки не найдены');

const changelog = changelogSection(fs.readFileSync('CHANGELOG.md', 'utf8'), version);
const previous = prevPath && fs.existsSync(prevPath) ? JSON.parse(fs.readFileSync(prevPath, 'utf8')) : null;
const date = new Date().toISOString().slice(0, 10);
const out = makeReleaseFiles({ manifests, version, date, changelog, repo, previous });

fs.writeFileSync(path.join(dir, 'SHA256SUMS'), out.sums);
fs.writeFileSync(path.join(dir, 'latest.json'), JSON.stringify(out.latest, null, 2));
fs.writeFileSync(path.join(dir, 'releases.json'), JSON.stringify(out.releases, null, 2));
// Заметки — вне каталога с файлами, чтобы не попасть в список скачиваемых
fs.writeFileSync('release-notes.md', changelog || `Версия ${version}`);
for (const m of manifests) fs.rmSync(path.join(dir, `manifest-${m.platform}.json`));
console.log(out.sums);
