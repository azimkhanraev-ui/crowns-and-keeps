/**
 * Value-noise на целочисленном хэше. Только + − × ÷ и Math.floor/imul —
 * результат побитово одинаков во всех JS-движках.
 */

export function hash2(seed: number, x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

export function valueNoise(seed: number, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = smooth(x - x0);
  const sy = smooth(y - y0);
  const a = hash2(seed, x0, y0);
  const b = hash2(seed, x0 + 1, y0);
  const c = hash2(seed, x0, y0 + 1);
  const d = hash2(seed, x0 + 1, y0 + 1);
  const top = a + (b - a) * sx;
  const bottom = c + (d - c) * sx;
  return top + (bottom - top) * sy;
}

/** Фрактальный шум, результат в [0, 1]. */
export function fbm(seed: number, x: number, y: number, freq: number, octaves = 4): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let f = freq;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(seed + o * 1013, x * f, y * f) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

/** «Хребтовый» шум: пики там, где обычный шум пересекает 0.5. */
export function ridged(seed: number, x: number, y: number, freq: number, octaves = 3): number {
  const n = fbm(seed, x, y, freq, octaves);
  const r = 1 - Math.abs(2 * n - 1);
  return r * r;
}
