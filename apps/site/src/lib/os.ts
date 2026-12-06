/** Определение ОС и архитектуры посетителя. Чистые функции — тестируются без браузера. */
export type OS = 'windows' | 'macos' | 'linux' | 'android' | 'ios' | 'unknown';
export type Arch = 'x64' | 'arm64' | 'unknown';

export interface Platform {
  os: OS;
  arch: Arch;
}

/** Разбор строки User-Agent (запасной путь, когда нет navigator.userAgentData). */
export function parseUserAgent(ua: string): Platform {
  const s = ua.toLowerCase();
  let os: OS = 'unknown';
  if (/android/.test(s)) os = 'android';
  else if (/iphone|ipad|ipod/.test(s)) os = 'ios';
  else if (/windows nt|win64|win32/.test(s)) os = 'windows';
  else if (/mac os x|macintosh/.test(s)) os = 'macos';
  else if (/cros/.test(s)) os = 'linux';
  else if (/linux|x11/.test(s)) os = 'linux';

  let arch: Arch = 'unknown';
  if (/arm64|aarch64/.test(s)) arch = 'arm64';
  else if (/x86_64|x64|win64|wow64|amd64/.test(s)) arch = 'x64';
  return { os, arch };
}

/** Нормализация значений из navigator.userAgentData. */
export function fromClientHints(platform: string, architecture?: string, bitness?: string): Platform {
  const p = platform.toLowerCase();
  const os: OS =
    p === 'windows'
      ? 'windows'
      : p === 'macos'
        ? 'macos'
        : p === 'android'
          ? 'android'
          : p === 'ios'
            ? 'ios'
            : p === 'linux' || p === 'chrome os' || p === 'chromeos'
              ? 'linux'
              : 'unknown';
  const a = (architecture ?? '').toLowerCase();
  const arch: Arch =
    a === 'arm' && bitness === '64' ? 'arm64' : a === 'x86' && bitness !== '32' ? 'x64' : 'unknown';
  return { os, arch };
}

/** Для какой платформы предлагать настольную сборку (iOS и Android получают ссылку на браузерную версию). */
export function desktopTarget(p: Platform): 'windows' | 'macos' | 'linux' | null {
  return p.os === 'windows' || p.os === 'macos' || p.os === 'linux' ? p.os : null;
}
