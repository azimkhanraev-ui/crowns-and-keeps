import fs from 'node:fs';
import path from 'node:path';
import { SITE } from '../data/site';
import { keepExisting, parseReleases, type ReleasesJson } from './releases';

/**
 * Загрузка releases.json при сборке сайта. Источники по порядку:
 *  1. RELEASES_JSON_PATH — локальный файл (используется релизным workflow и тестами);
 *  2. RELEASES_JSON_URL — произвольный адрес;
 *  3. releases.json из GitHub Release: при сборке из тега (релизный workflow) — именно этого тега
 *     с повторами (сразу после публикации «latest» может ещё указывать на старое), иначе — последнего.
 * Каждая ссылка на файл проверяется запросом HEAD: несуществующие файлы на сайт не попадают.
 * RELEASES_SAMPLE=1 — демонстрационные данные для локальной вёрстки (с баннером, без проверки ссылок).
 */
export interface LoadedReleases {
  data: ReleasesJson;
  source: 'file' | 'url' | 'github' | 'sample' | 'none';
  /** Не удалось связаться с источником или проверить ссылки */
  offline: boolean;
}

let cache: Promise<LoadedReleases> | null = null;

async function fetchJson(url: string, attempts = 1): Promise<unknown | null> {
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 5000));
    const v = await fetchOnce(url);
    if (v !== null) return v;
  }
  return null;
}

async function fetchOnce(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: { Accept: 'application/octet-stream, application/json' },
    });
    if (!res.ok) return null;
    return JSON.parse(await res.text());
  } catch {
    return null;
  }
}

async function urlExists(url: string): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { method: 'HEAD', redirect: 'follow' });
      if (res.ok) return true;
      if (res.status === 404 || res.status === 410) return false;
    } catch {
      /* повторим один раз */
    }
  }
  return false;
}

/** Реальные счётчики скачиваний из GitHub API (если доступен). */
async function attachDownloadCounts(data: ReleasesJson): Promise<void> {
  if (!SITE.repo) return;
  try {
    const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const res = await fetch(`https://api.github.com/repos/${SITE.repo}/releases?per_page=50`, { headers });
    if (!res.ok) return;
    const list = (await res.json()) as {
      assets: { browser_download_url: string; download_count: number }[];
    }[];
    const counts = new Map<string, number>();
    for (const r of list) for (const a of r.assets) counts.set(a.browser_download_url, a.download_count);
    for (const r of data.releases)
      for (const f of r.files) if (counts.has(f.url)) f.downloads = counts.get(f.url);
  } catch {
    /* счётчики необязательны */
  }
}

async function load(): Promise<LoadedReleases> {
  if (process.env.RELEASES_SAMPLE === '1') {
    // сборка запускается из apps/site (npm -w), import.meta.url после бандлинга указывает в dist
    const raw = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'test/fixtures/releases-full.json'), 'utf8'),
    );
    return { data: parseReleases(raw), source: 'sample', offline: false };
  }

  let raw: unknown = null;
  let source: LoadedReleases['source'] = 'none';
  if (process.env.RELEASES_JSON_PATH) {
    raw = JSON.parse(fs.readFileSync(process.env.RELEASES_JSON_PATH, 'utf8'));
    source = 'file';
  } else if (process.env.RELEASES_JSON_URL) {
    raw = await fetchJson(process.env.RELEASES_JSON_URL);
    source = 'url';
  } else if (SITE.repo) {
    const tag = process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : undefined;
    const url = tag
      ? `https://github.com/${SITE.repo}/releases/download/${tag}/releases.json`
      : `https://github.com/${SITE.repo}/releases/latest/download/releases.json`;
    raw = await fetchJson(url, tag ? 6 : 2);
    if (raw === null)
      console.warn(`[releases] не удалось получить ${url} — страница скачивания будет без файлов`);
    source = 'github';
  }
  if (raw === null)
    return {
      data: { schema: 1, releases: [] },
      source: 'none',
      offline: source !== 'none' && source !== 'github',
    };

  const parsed = parseReleases(raw);
  const urls = [...new Set(parsed.releases.flatMap((r) => r.files.map((f) => f.url)))];
  const checks = await Promise.all(urls.map(async (u) => [u, await urlExists(u)] as const));
  const ok = new Set(checks.filter(([, e]) => e).map(([u]) => u));
  const missing = checks.filter(([, e]) => !e).map(([u]) => u);
  if (missing.length > 0)
    console.warn(
      `[releases] скрыто файлов, которых нет по ссылке: ${missing.length}\n  ${missing.join('\n  ')}`,
    );
  const data = keepExisting(parsed, (u) => ok.has(u));
  await attachDownloadCounts(data);
  return { data, source, offline: urls.length > 0 && ok.size === 0 };
}

export function loadReleases(): Promise<LoadedReleases> {
  if (!cache) cache = load();
  return cache;
}
