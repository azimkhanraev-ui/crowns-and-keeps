import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  buildDownloadModel,
  compareVersions,
  keepExisting,
  parseReleases,
  primaryFile,
} from '../src/lib/releases';

const full = parseReleases(
  JSON.parse(fs.readFileSync(new URL('./fixtures/releases-full.json', import.meta.url), 'utf8')),
);

describe('releases.json → страница скачивания', () => {
  it('все платформы: группировка и порядок форматов', () => {
    const m = buildDownloadModel(full);
    expect(m.latest?.version).toBe('0.2.0');
    expect(m.groups.map((g) => g.platform)).toEqual(['windows', 'macos', 'linux']);
    expect(m.groups[0]!.files.map((f) => f.kind)).toEqual(['nsis', 'msi', 'portable']);
    expect(m.groups[2]!.files.map((f) => f.kind)).toEqual(['appimage', 'deb']);
    expect(primaryFile(m, 'macos')?.kind).toBe('dmg');
    expect(m.archive.map((r) => r.version)).toEqual(['0.1.0']);
    expect(m.totalDownloads).toBe(18);
  });

  it('некорректные записи файлов отбрасываются', () => {
    const linux = full.releases[0]!.files.filter((f) => f.platform === 'linux');
    expect(linux).toHaveLength(2);
    expect(linux.every((f) => f.url.startsWith('https://'))).toBe(true);
  });

  it('пустой релиз: ничего не предлагается скачать', () => {
    const m = buildDownloadModel(parseReleases({ schema: 1, releases: [] }));
    expect(m.latest).toBeNull();
    expect(m.groups).toEqual([]);
    expect(primaryFile(m, 'windows')).toBeNull();
    const garbage = buildDownloadModel(parseReleases({ nope: true }));
    expect(garbage.latest).toBeNull();
  });

  it('отсутствующий файл не попадает на страницу', () => {
    const missing = new Set([
      'https://example.test/ck_0.2.0_universal.dmg',
      'https://example.test/ck_0.2.0_x64-setup.exe',
    ]);
    const m = buildDownloadModel(keepExisting(full, (u) => !missing.has(u)));
    expect(m.groups.map((g) => g.platform)).toEqual(['windows', 'linux']);
    expect(primaryFile(m, 'windows')?.kind).toBe('msi');
    expect(primaryFile(m, 'macos')).toBeNull();
    const urls = m.groups.flatMap((g) => g.files.map((f) => f.url));
    for (const u of missing) expect(urls).not.toContain(u);
  });

  it('если у последнего релиза не осталось файлов — предлагается предыдущий', () => {
    const m = buildDownloadModel(keepExisting(full, (u) => u.includes('0.1.0')));
    expect(m.latest?.version).toBe('0.1.0');
    expect(m.archive).toEqual([]);
  });

  it('сравнение версий', () => {
    expect(compareVersions('0.10.0', '0.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
  });
});
