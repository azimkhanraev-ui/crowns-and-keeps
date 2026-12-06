// Чистые функции релизного конвейера (тестируются в scripts/test/release.test.ts).

export const UNRELEASED = '## Не выпущено';

/** Текст раздела версии из CHANGELOG.md (без заголовка). */
export function changelogSection(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^## ${version.replace(/\./g, '\\.')}(\\s|$)`).test(l));
  if (start < 0) return '';
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (end < 0) end = lines.length;
  return lines
    .slice(start + 1, end)
    .join('\n')
    .trim();
}

/** Переносит «Не выпущено» в раздел версии и добавляет пустой «Не выпущено» сверху. */
export function promoteUnreleased(changelog, version, date) {
  if (!changelog.includes(UNRELEASED)) throw new Error('В CHANGELOG.md нет раздела «## Не выпущено»');
  const body = changelogSection(changelog.replace(UNRELEASED, '## __unreleased__'), '__unreleased__');
  if (!body) throw new Error('Раздел «Не выпущено» пуст — опишите изменения перед выпуском');
  return changelog.replace(UNRELEASED, `${UNRELEASED}\n\n## ${version} — ${date}`);
}

export function isSemver(v) {
  return /^\d+\.\d+\.\d+$/.test(v);
}

/**
 * Из описаний файлов сборок (manifest-<платформа>.json) делает:
 * SHA256SUMS, latest.json (для автообновления Tauri) и releases.json (история для сайта).
 */
export function makeReleaseFiles({ manifests, version, date, changelog, repo, previous }) {
  const tag = `v${version}`;
  const url = (name) => `https://github.com/${repo}/releases/download/${tag}/${name}`;
  for (const m of manifests) {
    if (m.version !== version)
      throw new Error(`Версия сборки ${m.platform} (${m.version}) не совпадает с ${version}`);
  }
  const files = manifests.flatMap((m) => m.files.map((f) => ({ ...f, url: url(f.name) })));
  const sums = files
    .map((f) => `${f.sha256}  ${f.name}`)
    .sort((a, b) => a.slice(66).localeCompare(b.slice(66)))
    .join('\n');

  const platforms = {};
  for (const m of manifests)
    for (const u of m.updater ?? [])
      for (const target of u.targets) platforms[target] = { signature: u.signature, url: url(u.name) };
  const latest = { version, notes: changelog, pub_date: `${date}T00:00:00Z`, platforms };

  const prevReleases = (previous?.releases ?? []).filter((r) => r.version !== version);
  const releases = {
    schema: 1,
    releases: [{ version, date, changelog, files }, ...prevReleases],
  };
  return { sums: sums + '\n', latest, releases };
}
