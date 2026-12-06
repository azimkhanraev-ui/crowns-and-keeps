import type { APIRoute } from 'astro';
import { loadReleases } from '../lib/load-releases';

/** Проверенная копия releases.json на сайте (только существующие файлы). */
export const GET: APIRoute = async () => {
  const { data, source } = await loadReleases();
  const body = source === 'sample' ? { schema: 1, releases: [] } : data;
  return new Response(JSON.stringify(body, null, 2), { headers: { 'Content-Type': 'application/json' } });
};
