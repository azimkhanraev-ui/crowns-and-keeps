import { describe, expect, it } from 'vitest';
// @ts-expect-error — JS-модуль без типов
import { changelogSection, isSemver, makeReleaseFiles, promoteUnreleased } from '../release/lib.mjs';
import { parseReleases, buildDownloadModel } from '../../apps/site/src/lib/releases';

const CL = `# Журнал\n\n## Не выпущено\n\n- Новое\n\n## 0.1.0 — 2027-01-01\n\n- Старое\n`;

describe('релизный конвейер', () => {
  it('changelog: раздел версии и перенос «Не выпущено»', () => {
    expect(changelogSection(CL, '0.1.0')).toBe('- Старое');
    const next = promoteUnreleased(CL, '0.2.0', '2027-02-02');
    expect(changelogSection(next, '0.2.0')).toBe('- Новое');
    expect(next).toContain('## Не выпущено\n\n## 0.2.0 — 2027-02-02');
    expect(() => promoteUnreleased(next, '0.3.0', 'x')).toThrow();
  });

  it('semver', () => {
    expect(isSemver('1.2.3')).toBe(true);
    expect(isSemver('v1.2')).toBe(false);
  });

  it('releases.json, SHA256SUMS и latest.json совместимы с сайтом и Tauri', () => {
    const sha = 'a'.repeat(64);
    const manifests = [
      {
        version: '0.2.0',
        platform: 'windows',
        files: [
          {
            platform: 'windows',
            arch: 'x64',
            kind: 'nsis',
            name: 'CK_0.2.0_windows_x64-setup.exe',
            size: 10,
            sha256: sha,
          },
        ],
        updater: [{ name: 'CK_0.2.0_windows_x64-setup.exe', targets: ['windows-x86_64'], signature: 'SIG' }],
      },
      {
        version: '0.2.0',
        platform: 'macos',
        files: [
          {
            platform: 'macos',
            arch: 'universal',
            kind: 'dmg',
            name: 'CK_0.2.0_macos_universal.dmg',
            size: 20,
            sha256: sha,
          },
        ],
        updater: [{ name: 'CK.app.tar.gz', targets: ['darwin-x86_64', 'darwin-aarch64'], signature: 'MSIG' }],
      },
    ];
    const previous = {
      schema: 1,
      releases: [{ version: '0.1.0', date: '2027-01-01', changelog: '', files: [] }],
    };
    const out = makeReleaseFiles({
      manifests,
      version: '0.2.0',
      date: '2027-02-02',
      changelog: '- x',
      repo: 'o/r',
      previous,
    });
    expect(out.sums.trim().split('\n')).toHaveLength(2);
    expect(Object.keys(out.latest.platforms).sort()).toEqual([
      'darwin-aarch64',
      'darwin-x86_64',
      'windows-x86_64',
    ]);
    expect(out.latest.platforms['windows-x86_64'].url).toBe(
      'https://github.com/o/r/releases/download/v0.2.0/CK_0.2.0_windows_x64-setup.exe',
    );
    const model = buildDownloadModel(parseReleases(out.releases));
    expect(model.latest?.version).toBe('0.2.0');
    expect(model.groups.map((g) => g.platform)).toEqual(['windows', 'macos']);
    expect(parseReleases(out.releases).releases.map((r) => r.version)).toEqual(['0.2.0', '0.1.0']);
  });

  it('несовпадение версии сборки останавливает релиз', () => {
    expect(() =>
      makeReleaseFiles({
        manifests: [{ version: '0.1.9', platform: 'linux', files: [] }],
        version: '0.2.0',
        date: 'd',
        changelog: '',
        repo: 'o/r',
      }),
    ).toThrow();
  });
});
