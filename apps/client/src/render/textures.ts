import * as THREE from 'three';

/**
 * Процедурные текстуры (всё рисуется в коде, без чужих картинок): трава, сухая трава, земля, скала,
 * песок, снег, грязь, каменная кладка, черепица и пучки травы. Все бесшовные — шум периодический.
 */

/** Детерминированный хэш решётки → [0, 1) */
function h(seed: number, x: number, y: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 982451653) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Периодический value-шум: период p клеток решётки */
function vnoise(seed: number, x: number, y: number, p: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = smooth(x - xi);
  const fy = smooth(y - yi);
  const m = (v: number) => ((v % p) + p) % p;
  const a = h(seed, m(xi), m(yi));
  const b = h(seed, m(xi + 1), m(yi));
  const c = h(seed, m(xi), m(yi + 1));
  const d = h(seed, m(xi + 1), m(yi + 1));
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Бесшовный fbm: u, v в [0, 1), base — число клеток на текстуру на первой октаве */
export function fbmT(seed: number, u: number, v: number, base: number, oct = 4): number {
  let s = 0;
  let a = 0.5;
  let f = base;
  let n = 0;
  for (let o = 0; o < oct; o++) {
    s += a * vnoise(seed + o * 17, u * f, v * f, f);
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return s / n;
}

/** Бесшовный клеточный шум: расстояния до ближайшей и второй точки (для трещин и камней) */
function worley(seed: number, u: number, v: number, cells: number): [number, number, number] {
  const x = u * cells;
  const y = v * cells;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let d1 = 9;
  let d2 = 9;
  let id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i;
      const cy = yi + j;
      const wx = ((cx % cells) + cells) % cells;
      const wy = ((cy % cells) + cells) % cells;
      const px = cx + h(seed, wx, wy);
      const py = cy + h(seed + 1, wx, wy);
      const d = Math.hypot(px - x, py - y);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = h(seed + 2, wx, wy);
      } else if (d < d2) d2 = d;
    }
  return [d1, d2, id];
}

type Rgb = [number, number, number];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const hex = (v: number): Rgb => [(v >> 16) & 255, (v >> 8) & 255, v & 255];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

function paint(
  size: number,
  fn: (u: number, v: number, x: number, y: number) => Rgb | [number, number, number, number],
) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const p = fn(x / size, y / size, x, y);
      const i = (y * size + x) * 4;
      img.data[i] = p[0];
      img.data[i + 1] = p[1];
      img.data[i + 2] = p[2];
      img.data[i + 3] = p.length === 4 ? p[3] : 255;
    }
  g.putImageData(img, 0, 0);
  return c;
}

function toTexture(c: HTMLCanvasElement, srgb = true): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Травинки: штрихи вдоль случайных направлений поверх пятен разной зелени */
function grassColor(u: number, v: number, palette: Rgb[], seed: number): Rgb {
  const big = fbmT(seed, u, v, 4, 4);
  const mid = fbmT(seed + 5, u, v, 16, 3);
  let c = mix(palette[0]!, palette[1]!, clamp(big * 1.6 - 0.3));
  c = mix(c, palette[2]!, clamp((mid - 0.55) * 3));
  // Штрихи травинок: шум, вытянутый по одной оси, с поворотом по клеткам
  const blades = vnoise(seed + 9, u * 220, v * 60, 220) * 0.6 + vnoise(seed + 10, u * 70, v * 240, 70) * 0.4;
  const k = 0.72 + blades * 0.5;
  // Тени у корней: тёмные провалы
  const gap = vnoise(seed + 12, u * 128, v * 128, 128);
  const shade = gap < 0.22 ? 0.65 : 1;
  return [c[0] * k * shade, c[1] * k * shade, c[2] * k * shade];
}

export interface TerrainTextures {
  grass: THREE.Texture;
  dry: THREE.Texture;
  dirt: THREE.Texture;
  rock: THREE.Texture;
  sand: THREE.Texture;
  snow: THREE.Texture;
  mud: THREE.Texture;
  macro: THREE.Texture;
}

const cache = new Map<string, TerrainTextures>();

export function terrainTextures(climate: 'temperate' | 'desert' | 'winter'): TerrainTextures {
  const hit = cache.get(climate);
  if (hit) return hit;
  const S = 512;
  const greens: Rgb[] =
    climate === 'desert'
      ? [hex(0x7d8a3c), hex(0x9a9a4a), hex(0x6b7a34)]
      : [hex(0x5f7f30), hex(0x84903f), hex(0x4d6c2a)];
  const grass = paint(S, (u, v) => {
    const c = grassColor(u, v, greens, 11);
    // Редкие цветы: жёлтые и белые точки
    const f = h(77, Math.floor(u * 180), Math.floor(v * 180));
    if (f > 0.9975) return hex(0xf3e27a);
    if (f < 0.0015) return hex(0xf4f1ea);
    return c;
  });
  const dry = paint(S, (u, v) => {
    const c = grassColor(u, v, [hex(0xa79a55), hex(0x8e8a45), hex(0xb9a462)], 21);
    // Проплешины земли
    const bare = fbmT(23, u, v, 8, 3);
    return mix(c, hex(0x8a7048), clamp((bare - 0.58) * 4));
  });
  const dirt = paint(S, (u, v) => {
    const n = fbmT(31, u, v, 8, 5);
    let c = mix(hex(0x7a5c3a), hex(0x9a7a50), n);
    // Камешки: светлые пятна с тенью снизу
    const [d1, , id] = worley(33, u, v, 48);
    if (d1 < 0.22 && id > 0.55) c = mix(c, hex(0xb0a48c), (0.22 - d1) * 4);
    const [d1b] = worley(33, u, v + 0.004, 48);
    if (d1b < 0.22 && id > 0.55 && d1 >= 0.22) c = mix(c, hex(0x4a3825), 0.5);
    const g = 0.85 + vnoise(35, u * 256, v * 256, 256) * 0.3;
    return [c[0] * g, c[1] * g, c[2] * g];
  });
  const rockBase = climate === 'desert' ? [hex(0xa58a68), hex(0xc4a985)] : [hex(0x7d7a73), hex(0xa9a59a)];
  const rock = paint(S, (u, v) => {
    const n = fbmT(41, u, v, 6, 5);
    let c = mix(rockBase[0]!, rockBase[1]!, n);
    // Трещины по границам клеток (плиты), внутри — сколы
    const [d1, d2, id] = worley(43, u, v, 9);
    const edge = d2 - d1;
    if (edge < 0.06) c = mix(c, hex(0x3b3833), clamp((0.06 - edge) * 22));
    c = mix(c, [c[0] * 1.12, c[1] * 1.12, c[2] * 1.1], id * 0.6);
    const [e1, e2] = worley(47, u, v, 31);
    if (e2 - e1 < 0.04) c = mix(c, hex(0x55514a), 0.45);
    // Лишайник
    const lich = fbmT(49, u, v, 12, 3);
    if (climate !== 'desert' && lich > 0.68) c = mix(c, hex(0x8c955a), clamp((lich - 0.68) * 4));
    const g = 0.9 + vnoise(51, u * 300, v * 300, 300) * 0.2;
    return [c[0] * g, c[1] * g, c[2] * g];
  });
  const sand = paint(S, (u, v) => {
    const n = fbmT(61, u, v, 6, 4);
    const ripple = Math.sin((v + fbmT(63, u, v, 4, 2) * 0.15) * Math.PI * 2 * 40) * 0.5 + 0.5;
    const c = mix(hex(0xcdb685), hex(0xe2d0a2), n);
    const g = 0.92 + ripple * 0.06 + vnoise(65, u * 256, v * 256, 256) * 0.08;
    return [c[0] * g, c[1] * g, c[2] * g];
  });
  const snow = paint(S, (u, v) => {
    const n = fbmT(71, u, v, 5, 4);
    const c = mix(hex(0xd9e3ec), hex(0xf6f9fb), n);
    const sp = h(73, Math.floor(u * 400), Math.floor(v * 400)) > 0.996 ? 1.05 : 1;
    return [Math.min(255, c[0] * sp), Math.min(255, c[1] * sp), Math.min(255, c[2] * sp)];
  });
  const mud = paint(S, (u, v) => {
    const n = fbmT(81, u, v, 6, 4);
    const wet = fbmT(83, u, v, 10, 3);
    let c = mix(hex(0x4f4630), hex(0x6a5c3c), n);
    if (wet > 0.6) c = mix(c, hex(0x3a3a2c), clamp((wet - 0.6) * 4));
    return c;
  });
  // Крупная вариация против заметного повтора текстур
  const macro = paint(256, (u, v) => {
    const n = fbmT(91, u, v, 3, 5);
    const k = Math.round(n * 255);
    return [k, Math.round(fbmT(93, u, v, 5, 4) * 255), Math.round(fbmT(95, u, v, 2, 3) * 255)];
  });
  const set: TerrainTextures = {
    grass: toTexture(grass),
    dry: toTexture(dry),
    dirt: toTexture(dirt),
    rock: toTexture(rock),
    sand: toTexture(sand),
    snow: toTexture(snow),
    mud: toTexture(mud),
    macro: toTexture(macro, false),
  };
  cache.set(climate, set);
  return set;
}

let masonryTex: THREE.Texture | null = null;
/** Каменная кладка: ряды блоков разной длины, швы раствора, свой оттенок у каждого камня */
export function masonryTexture(): THREE.Texture {
  if (masonryTex) return masonryTex;
  const S = 512;
  const rows = 8;
  const c = paint(S, (u, v) => {
    const row = Math.floor(v * rows);
    const rv = v * rows - row;
    // Длина блоков в ряду: 3–5 на ширину, сдвиг через ряд
    const per = 3 + Math.floor(h(5, row, 0) * 3);
    const shift = h(6, row, 0);
    const cu = (u * per + shift) % per;
    const col = Math.floor(cu);
    const ru = cu - col;
    const id = h(7, row, col);
    const mortar = Math.min(rv, 1 - rv) * 2 < 0.09 || Math.min(ru, 1 - ru) * 2 < 0.06 / (per / 4);
    const n = fbmT(9, u, v, 16, 4);
    if (mortar) {
      const m = 0.75 + n * 0.25;
      return [120 * m, 112 * m, 100 * m];
    }
    let base = mix(hex(0x9d968a), hex(0xbdb6a6), id);
    base = mix(base, hex(0x8a8476), clamp(n * 1.5 - 0.5));
    // Скос к краю камня: светлее сверху, темнее снизу
    const bevel = rv < 0.12 ? 1.08 : rv > 0.88 ? 0.82 : 1;
    const g = (0.85 + vnoise(11, u * 200, v * 200, 200) * 0.25) * bevel;
    return [base[0] * g, base[1] * g, base[2] * g];
  });
  masonryTex = toTexture(c);
  return masonryTex;
}

let shingleTex: THREE.Texture | null = null;
/** Черепица/дранка крыши */
export function shingleTexture(): THREE.Texture {
  if (shingleTex) return shingleTex;
  const S = 256;
  const rows = 10;
  const c = paint(S, (u, v) => {
    const row = Math.floor(v * rows);
    const rv = v * rows - row;
    const cu = u * 8 + (row % 2) * 0.5;
    const ru = cu - Math.floor(cu);
    const id = h(3, row, Math.floor(cu) % 8);
    let base = mix(hex(0x7a3f26), hex(0x9c5a35), id);
    if (rv > 0.85 || ru < 0.05) base = mix(base, hex(0x3a1e12), 0.6);
    const g = 0.75 + rv * 0.3 + vnoise(4, u * 120, v * 120, 120) * 0.15;
    return [base[0] * g, base[1] * g, base[2] * g];
  });
  shingleTex = toTexture(c);
  return shingleTex;
}

let tuftTex: THREE.Texture | null = null;
/** Пучок травы для карточек: травинки с прозрачностью (альфа-тест) */
export function tuftTexture(): THREE.Texture {
  if (tuftTex) return tuftTex;
  const W = 128;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 46; i++) {
    const x0 = 14 + h(1, i, 0) * (W - 28);
    const lean = (h(2, i, 0) - 0.5) * 50;
    const top = 10 + h(3, i, 0) * 60;
    const w = 2 + h(4, i, 0) * 3;
    const k = h(5, i, 0);
    const r = Math.round(70 + k * 70);
    const gg = Math.round(110 + k * 70);
    const b = Math.round(30 + k * 20);
    const grad = g.createLinearGradient(0, H, 0, top);
    grad.addColorStop(0, `rgb(${r * 0.45},${gg * 0.5},${b * 0.5})`);
    grad.addColorStop(1, `rgb(${r},${gg},${b})`);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x0 - w, H);
    g.quadraticCurveTo(x0 + lean * 0.3, (H + top) / 2, x0 + lean, top);
    g.quadraticCurveTo(x0 + lean * 0.3 + w * 0.5, (H + top) / 2, x0 + w, H);
    g.closePath();
    g.fill();
  }
  tuftTex = new THREE.CanvasTexture(c);
  tuftTex.colorSpace = THREE.SRGBColorSpace;
  tuftTex.anisotropy = 4;
  return tuftTex;
}

let leafTex: THREE.Texture | null = null;
/** Листва для крон и кустов: множество мелких листьев разной зелени с тёмными просветами */
export function leafTexture(): THREE.Texture {
  if (leafTex) return leafTex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(105,112,88)';
  g.fillRect(0, 0, S, S);
  // Листья рисуются с повтором по краям — текстура бесшовная
  for (let i = 0; i < 1500; i++) {
    const x = h(1, i, 0) * S;
    const y = h(2, i, 0) * S;
    const r = 3 + h(3, i, 0) * 5;
    const a = h(4, i, 0) * Math.PI;
    const k = 0.7 + h(5, i, 0) * 0.5 + (i / 1500) * 0.3;
    const col = `rgb(${Math.round(150 * k)},${Math.round(165 * k)},${Math.round(120 * k)})`;
    for (const ox of [-S, 0, S])
      for (const oy of [-S, 0, S]) {
        if (x + ox < -10 || x + ox > S + 10 || y + oy < -10 || y + oy > S + 10) continue;
        g.fillStyle = col;
        g.beginPath();
        g.ellipse(x + ox, y + oy, r, r * 0.55, a, 0, Math.PI * 2);
        g.fill();
      }
  }
  leafTex = toTexture(c);
  return leafTex;
}

let waterTex: THREE.Texture | null = null;
/** Карта нормалей ряби на воде (из бесшовного шума) */
export function waterNormals(): THREE.Texture {
  if (waterTex) return waterTex;
  const S = 256;
  const hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++)
      hgt[y * S + x] = fbmT(301, x / S, y / S, 6, 4) + 0.5 * fbmT(303, x / S, y / S, 14, 3);
  const c = paint(S, (_u, _v, x, y) => {
    const l = hgt[y * S + ((x + S - 1) % S)]!;
    const r = hgt[y * S + ((x + 1) % S)]!;
    const d = hgt[((y + S - 1) % S) * S + x]!;
    const u = hgt[((y + 1) % S) * S + x]!;
    const nx = (l - r) * 6;
    const ny = (d - u) * 6;
    const len = Math.hypot(nx, ny, 1);
    return [((nx / len) * 0.5 + 0.5) * 255, ((ny / len) * 0.5 + 0.5) * 255, ((1 / len) * 0.5 + 0.5) * 255];
  });
  waterTex = toTexture(c, false);
  return waterTex;
}

let cloudTex: THREE.Texture | null = null;
/** Облачная маска (альфа) — бесшовная в обе стороны: слой облаков повторяется по небу */
export function cloudTexture(): THREE.Texture {
  if (cloudTex) return cloudTex;
  const S = 512;
  const c = paint(S, (u, v) => {
    const n = fbmT(501, u, v, 4, 6);
    const a = Math.max(0, Math.min(1, (n - 0.4) * 3.2));
    return [255, 255, 255, Math.round(a * 255)];
  });
  cloudTex = new THREE.CanvasTexture(c);
  cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
  cloudTex.generateMipmaps = true;
  return cloudTex;
}
