import { describe, expect, it } from 'vitest';
import { desktopTarget, fromClientHints, parseUserAgent } from '../src/lib/os';

describe('определение ОС', () => {
  it.each([
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36',
      'windows',
      'x64',
    ],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17 Safari/605.1.15',
      'macos',
      'unknown',
    ],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0', 'linux', 'x64'],
    ['Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/537.36 Chrome/130 Safari/537.36', 'linux', 'arm64'],
    [
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36',
      'android',
      'unknown',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      'ios',
      'unknown',
    ],
    ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/130 Safari/537.36', 'linux', 'x64'],
    ['curl/8.0', 'unknown', 'unknown'],
  ])('%s', (ua, os, arch) => {
    expect(parseUserAgent(ua)).toEqual({ os, arch });
  });

  it('client hints', () => {
    expect(fromClientHints('Windows', 'x86', '64')).toEqual({ os: 'windows', arch: 'x64' });
    expect(fromClientHints('macOS', 'arm', '64')).toEqual({ os: 'macos', arch: 'arm64' });
    expect(fromClientHints('Linux')).toEqual({ os: 'linux', arch: 'unknown' });
    expect(fromClientHints('Unknown').os).toBe('unknown');
  });

  it('мобильные ОС не получают настольную сборку', () => {
    expect(desktopTarget({ os: 'android', arch: 'arm64' })).toBeNull();
    expect(desktopTarget({ os: 'ios', arch: 'unknown' })).toBeNull();
    expect(desktopTarget({ os: 'macos', arch: 'arm64' })).toBe('macos');
  });
});
