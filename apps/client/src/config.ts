/** Версия игры (из package.json при сборке). */
export const APP_VERSION: string = __APP_VERSION__;

/**
 * Адрес выделенного сервера. Пусто (по умолчанию) — сервер не нужен: сервером служит игра того,
 * кто создал комнату, игроки соединяются напрямую. Задаётся в настройках или VITE_SERVER_URL при сборке.
 */
export const DEFAULT_SERVER_URL: string = (import.meta.env.VITE_SERVER_URL as string | undefined) ?? '';

const SERVER_KEY = 'ck.serverUrl';

export function getServerUrl(): string {
  return localStorage.getItem(SERVER_KEY) || DEFAULT_SERVER_URL;
}

export function setServerUrl(url: string): void {
  const v = url.trim();
  if (!v || v === DEFAULT_SERVER_URL) localStorage.removeItem(SERVER_KEY);
  else localStorage.setItem(SERVER_KEY, v);
}

export function isValidServerUrl(url: string): boolean {
  if (url.trim() === '') return true; // без сервера — прямое соединение
  try {
    const u = new URL(url.trim());
    return u.protocol === 'ws:' || u.protocol === 'wss:';
  } catch {
    return false;
  }
}

/** Запущены ли мы внутри настольного приложения (Tauri). */
export const IS_DESKTOP: boolean = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
