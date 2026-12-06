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

/** Качество графики: высокое — всё; среднее — ближе трава и детальные деревья; низкое — без травы, мельче тени.
 *  «Авто» выбирает по видеокарте: встроенная — среднее, отдельная — высокое */
export const QUALITIES = ['auto', 'high', 'medium', 'low'] as const;
export type QualitySetting = (typeof QUALITIES)[number];
export type Quality = Exclude<QualitySetting, 'auto'>;
const QUALITY_KEY = 'ck.quality';

export function getQuality(): QualitySetting {
  const q = localStorage.getItem(QUALITY_KEY);
  return (QUALITIES as readonly string[]).includes(q ?? '') ? (q as QualitySetting) : 'auto';
}

/** Итоговое качество: для «авто» — по названию видеокарты */
export function resolveQuality(gl: WebGLRenderingContext | WebGL2RenderingContext): Quality {
  const q = getQuality();
  if (q !== 'auto') return q;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  if (/swiftshader|llvmpipe|software/i.test(name)) return 'low';
  if (/intel|uhd|iris|mali|adreno|powervr|apple/i.test(name)) return 'medium';
  return 'high';
}

export function setQuality(q: QualitySetting): void {
  localStorage.setItem(QUALITY_KEY, q);
}
