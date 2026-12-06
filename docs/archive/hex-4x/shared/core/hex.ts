/**
 * Гексы pointy-top, хранение odd-r offset (нечётные строки сдвинуты вправо на полгекса).
 * Индекс тайла = y * width + x. Карта не заворачивается.
 */

export interface Axial {
  q: number;
  r: number;
}

/** Порядок направлений: В, СВ, СЗ, З, ЮЗ, ЮВ. */
const ODD_R_DIRS: readonly (readonly [number, number])[][] = [
  // чётные строки
  [
    [1, 0],
    [0, -1],
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, 1],
  ],
  // нечётные строки
  [
    [1, 0],
    [1, -1],
    [0, -1],
    [-1, 0],
    [0, 1],
    [1, 1],
  ],
];

export function offsetToAxial(x: number, y: number): Axial {
  return { q: x - (y - (y & 1)) / 2, r: y };
}

export function axialToOffset(q: number, r: number): { x: number; y: number } {
  return { x: q + (r - (r & 1)) / 2, y: r };
}

export function hexDistanceAxial(a: Axial, b: Axial): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function hexDistance(x1: number, y1: number, x2: number, y2: number): number {
  return hexDistanceAxial(offsetToAxial(x1, y1), offsetToAxial(x2, y2));
}

export function indexDistance(a: number, b: number, width: number): number {
  return hexDistance(a % width, Math.floor(a / width), b % width, Math.floor(b / width));
}

/** Соседи тайла (только существующие на карте), в порядке направлений. */
export function neighbors(idx: number, width: number, height: number): number[] {
  const x = idx % width;
  const y = (idx - x) / width;
  const dirs = ODD_R_DIRS[y & 1] as (readonly [number, number])[];
  const out: number[] = [];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && nx < width && ny >= 0 && ny < height) out.push(ny * width + nx);
  }
  return out;
}

/** Сосед в направлении dir (0..5) или -1, если за краем карты. */
export function neighborInDir(idx: number, dir: number, width: number, height: number): number {
  const x = idx % width;
  const y = (idx - x) / width;
  const d = (ODD_R_DIRS[y & 1] as (readonly [number, number])[])[dir] as readonly [number, number];
  const nx = x + d[0];
  const ny = y + d[1];
  if (nx < 0 || nx >= width || ny < 0 || ny >= height) return -1;
  return ny * width + nx;
}

/** Все тайлы на расстоянии ≤ radius от центра (включая центр). */
export function tilesInRange(idx: number, radius: number, width: number, height: number): number[] {
  const cx = idx % width;
  const cy = (idx - cx) / width;
  const c = offsetToAxial(cx, cy);
  const out: number[] = [];
  for (let dq = -radius; dq <= radius; dq++) {
    const rMin = Math.max(-radius, -dq - radius);
    const rMax = Math.min(radius, -dq + radius);
    for (let dr = rMin; dr <= rMax; dr++) {
      const { x, y } = axialToOffset(c.q + dq, c.r + dr);
      if (x >= 0 && x < width && y >= 0 && y < height) out.push(y * width + x);
    }
  }
  return out;
}
