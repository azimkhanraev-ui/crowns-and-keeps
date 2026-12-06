/**
 * releases.json — единый источник сведений о выпусках для сайта.
 * Файл создаёт релизный workflow (scripts/make-releases-json.mjs) и прикладывает к каждому GitHub Release.
 */
export type ReleasePlatform = 'windows' | 'macos' | 'linux' | 'android';
export type ReleaseKind = 'nsis' | 'msi' | 'portable' | 'dmg' | 'appimage' | 'deb' | 'apk';

export interface ReleaseFile {
  platform: ReleasePlatform;
  arch: 'x64' | 'arm64' | 'universal';
  kind: ReleaseKind;
  name: string;
  size: number;
  sha256: string;
  url: string;
  downloads?: number;
}

export interface Release {
  version: string;
  date: string;
  changelog: string;
  files: ReleaseFile[];
}

export interface ReleasesJson {
  schema: 1;
  releases: Release[];
}

const PLATFORMS: readonly ReleasePlatform[] = ['windows', 'macos', 'linux', 'android'];
const KINDS: readonly ReleaseKind[] = ['nsis', 'msi', 'portable', 'dmg', 'appimage', 'deb', 'apk'];

/** Порядок форматов внутри платформы (первый — рекомендуемый). */
export const KIND_ORDER: Record<ReleasePlatform, readonly ReleaseKind[]> = {
  windows: ['nsis', 'msi', 'portable'],
  macos: ['dmg'],
  linux: ['appimage', 'deb'],
  android: ['apk'],
};

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** Строгая проверка формата. Некорректные файлы отбрасываются, а не ломают сборку. */
export function parseReleases(raw: unknown): ReleasesJson {
  if (!isObj(raw) || raw.schema !== 1 || !Array.isArray(raw.releases)) return { schema: 1, releases: [] };
  const releases: Release[] = [];
  for (const r of raw.releases) {
    if (!isObj(r) || typeof r.version !== 'string' || !/^\d+\.\d+\.\d+/.test(r.version)) continue;
    const files: ReleaseFile[] = [];
    for (const f of Array.isArray(r.files) ? r.files : []) {
      if (
        isObj(f) &&
        PLATFORMS.includes(f.platform as ReleasePlatform) &&
        KINDS.includes(f.kind as ReleaseKind) &&
        (f.arch === 'x64' || f.arch === 'arm64' || f.arch === 'universal') &&
        typeof f.name === 'string' &&
        typeof f.size === 'number' &&
        f.size > 0 &&
        typeof f.sha256 === 'string' &&
        /^[a-f0-9]{64}$/.test(f.sha256) &&
        typeof f.url === 'string' &&
        f.url.startsWith('https://')
      ) {
        files.push({
          platform: f.platform as ReleasePlatform,
          arch: f.arch,
          kind: f.kind as ReleaseKind,
          name: f.name,
          size: f.size,
          sha256: f.sha256,
          url: f.url,
          ...(typeof f.downloads === 'number' ? { downloads: f.downloads } : {}),
        });
      }
    }
    releases.push({
      version: r.version,
      date: typeof r.date === 'string' ? r.date : '',
      changelog: typeof r.changelog === 'string' ? r.changelog : '',
      files,
    });
  }
  releases.sort((a, b) => compareVersions(b.version, a.version));
  return { schema: 1, releases };
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = b.split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Оставляет только файлы, существование которых подтверждено. Релизы без файлов остаются (для истории). */
export function keepExisting(data: ReleasesJson, exists: (url: string) => boolean): ReleasesJson {
  return {
    schema: 1,
    releases: data.releases.map((r) => ({ ...r, files: r.files.filter((f) => exists(f.url)) })),
  };
}

export interface PlatformGroup {
  platform: ReleasePlatform;
  files: ReleaseFile[];
}

export interface DownloadModel {
  latest: Release | null;
  groups: PlatformGroup[];
  /** Прошлые версии, у которых остались файлы */
  archive: Release[];
  totalDownloads: number;
}

/** Модель страницы скачивания: последний релиз с файлами, сгруппированный по платформам. */
export function buildDownloadModel(data: ReleasesJson): DownloadModel {
  const withFiles = data.releases.filter((r) => r.files.length > 0);
  const latest = withFiles[0] ?? null;
  const groups: PlatformGroup[] = [];
  if (latest) {
    for (const platform of PLATFORMS) {
      const order = KIND_ORDER[platform];
      const files = latest.files
        .filter((f) => f.platform === platform)
        .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.arch.localeCompare(b.arch));
      if (files.length > 0) groups.push({ platform, files });
    }
  }
  let totalDownloads = 0;
  for (const r of data.releases) for (const f of r.files) totalDownloads += f.downloads ?? 0;
  return { latest, groups, archive: withFiles.slice(1), totalDownloads };
}

/** Рекомендуемый файл для платформы (первый по порядку форматов). */
export function primaryFile(model: DownloadModel, platform: ReleasePlatform): ReleaseFile | null {
  return model.groups.find((g) => g.platform === platform)?.files[0] ?? null;
}

export function formatSize(bytes: number, locale: string): string {
  const mb = bytes / (1024 * 1024);
  const fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: mb < 10 ? 1 : 0 });
  return locale.startsWith('ru') ? `${fmt.format(mb)} МБ` : `${fmt.format(mb)} MB`;
}
