/** Упакованный битсет ⇄ base64 (без зависимости от btoa/Buffer — работает везде одинаково). */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP: Record<string, number> = {};
for (let i = 0; i < ALPHABET.length; i++) LOOKUP[ALPHABET[i] as string] = i;

function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] as number;
    const b1 = i + 1 < bytes.length ? (bytes[i + 1] as number) : 0;
    const b2 = i + 2 < bytes.length ? (bytes[i + 2] as number) : 0;
    out += ALPHABET[b0 >> 2];
    out += ALPHABET[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? ALPHABET[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? ALPHABET[b2 & 63] : '=';
  }
  return out;
}

function base64ToBytes(str: string, byteLen: number): Uint8Array {
  const out = new Uint8Array(byteLen);
  let o = 0;
  for (let i = 0; i < str.length && o < byteLen; i += 4) {
    const c0 = LOOKUP[str[i] as string] ?? 0;
    const c1 = LOOKUP[str[i + 1] as string] ?? 0;
    const c2 = LOOKUP[str[i + 2] as string] ?? 0;
    const c3 = LOOKUP[str[i + 3] as string] ?? 0;
    out[o++] = (c0 << 2) | (c1 >> 4);
    if (o < byteLen) out[o++] = ((c1 & 15) << 4) | (c2 >> 2);
    if (o < byteLen) out[o++] = ((c2 & 3) << 6) | c3;
  }
  return out;
}

/** Битсет из n флагов (по одному байту на флаг: 0/1) → base64. */
export function encodeBits(flags: Uint8Array): string {
  const packed = new Uint8Array(Math.ceil(flags.length / 8));
  for (let i = 0; i < flags.length; i++) if (flags[i]) packed[i >> 3] |= 1 << (i & 7);
  return bytesToBase64(packed);
}

export function decodeBits(str: string, n: number): Uint8Array {
  const packed = base64ToBytes(str, Math.ceil(n / 8));
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = (packed[i >> 3] as number) & (1 << (i & 7)) ? 1 : 0;
  return out;
}

export function emptyBits(n: number): string {
  return encodeBits(new Uint8Array(n));
}
