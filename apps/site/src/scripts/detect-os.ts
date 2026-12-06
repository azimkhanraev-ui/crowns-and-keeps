import { fromClientHints, parseUserAgent, type Platform } from '../lib/os';

interface UAData {
  platform: string;
  getHighEntropyValues?: (
    hints: string[],
  ) => Promise<{ architecture?: string; bitness?: string; platform?: string }>;
}

/** Определяет платформу через userAgentData, при неудаче — по строке User-Agent. */
export async function detectPlatform(): Promise<Platform> {
  const uad = (navigator as Navigator & { userAgentData?: UAData }).userAgentData;
  if (uad?.platform) {
    try {
      const hv = uad.getHighEntropyValues ? await uad.getHighEntropyValues(['architecture', 'bitness']) : {};
      const p = fromClientHints(uad.platform, hv.architecture, hv.bitness);
      if (p.os !== 'unknown') return p;
    } catch {
      /* браузер отказал в подсказках — используем User-Agent */
    }
  }
  return parseUserAgent(navigator.userAgent);
}
