/** Публичные серверы (src/data/servers.json) и их проверка при сборке. */
export interface ServerDef {
  name: string;
  /** Адрес для игры: wss://… */
  url: string;
  region: string;
  lang: string;
}

export interface ServerStatus extends ServerDef {
  online: boolean;
}

/** wss://host/path → https://host/health */
export function healthUrl(wsUrl: string): string {
  const u = new URL(wsUrl);
  u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
  u.pathname = '/health';
  u.search = '';
  return u.toString();
}

export async function checkServers(
  list: ServerDef[],
  fetchImpl: typeof fetch = fetch,
): Promise<ServerStatus[]> {
  if (process.env.SITE_OFFLINE === '1') return list.map((s) => ({ ...s, online: false }));
  return Promise.all(
    list.map(async (s) => {
      try {
        const r = await fetchImpl(healthUrl(s.url), { signal: AbortSignal.timeout(5000) });
        return { ...s, online: r.ok };
      } catch {
        return { ...s, online: false };
      }
    }),
  );
}
