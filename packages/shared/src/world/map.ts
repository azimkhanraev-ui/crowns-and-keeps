import { FX } from '../sim/fixed';
import { CLIFF, MOVE_COST, T, type MapType } from './terrain';

export type Climate = 'temperate' | 'desert' | 'winter';

/** Карта партии. Целиком восстанавливается из seed и настроек, поэтому в хэш состояния не входит. */
export interface GameMap {
  seed: string;
  /** Сторона карты в тайлах (карта квадратная) */
  size: number;
  type: Exclude<MapType, 'random'>;
  climate: Climate;
  /** Высоты углов тайлов, (size+1)², в 1/FX тайла */
  heights: Int32Array;
  /** Тип тайла, size² */
  terrain: Uint8Array;
  /** Залежи: 0 — нет, 1 — камень, 2 — железо */
  deposit: Uint8Array;
  /** Деревья на тайле, 0–3 */
  trees: Uint8Array;
  /** Уровень воды рек, бродов и мостов (для прочих тайлов 0), в 1/FX тайла */
  waterSurface: Int32Array;
  /** Уровень моря и озёр */
  seaLevel: number;
  /** Стартовые тайлы игроков */
  starts: { x: number; y: number }[];
}

export const tileIndex = (m: GameMap, x: number, y: number) => y * m.size + x;
export const inMap = (m: GameMap, x: number, y: number) => x >= 0 && y >= 0 && x < m.size && y < m.size;
export const cornerH = (m: GameMap, x: number, y: number) => m.heights[y * (m.size + 1) + x]!;

/** Наибольшая разница высот углов тайла */
export function tileSlope(m: GameMap, x: number, y: number): number {
  const a = cornerH(m, x, y);
  const b = cornerH(m, x + 1, y);
  const c = cornerH(m, x, y + 1);
  const d = cornerH(m, x + 1, y + 1);
  return Math.max(a, b, c, d) - Math.min(a, b, c, d);
}

/** Средняя высота тайла */
export function tileHeight(m: GameMap, x: number, y: number): number {
  return Math.trunc(
    (cornerH(m, x, y) + cornerH(m, x + 1, y) + cornerH(m, x, y + 1) + cornerH(m, x + 1, y + 1)) / 4,
  );
}

/** Настил моста над водой */
export const BRIDGE_DECK = Math.round(FX * 0.35);

/**
 * Высота земли в точке (x, y) в 1/FX тайла: билинейная интерполяция углов тайла в целых числах.
 * На мосту — высота настила.
 */
export function groundAt(m: GameMap, x: number, y: number): number {
  const max = m.size * FX - 1;
  const cx = x < 0 ? 0 : x > max ? max : x;
  const cy = y < 0 ? 0 : y > max ? max : y;
  const tx = (cx / FX) | 0;
  const ty = (cy / FX) | 0;
  if (m.terrain[ty * m.size + tx] === T.bridge) return m.waterSurface[ty * m.size + tx]! + BRIDGE_DECK;
  const fx = cx - tx * FX;
  const fy = cy - ty * FX;
  const a = cornerH(m, tx, ty);
  const b = cornerH(m, tx + 1, ty);
  const c = cornerH(m, tx, ty + 1);
  const d = cornerH(m, tx + 1, ty + 1);
  const top = a * FX + (b - a) * fx;
  const bottom = c * FX + (d - c) * fx;
  return Math.trunc((top * FX + (bottom - top) * fy) / (FX * FX));
}

/**
 * Стоимость прохода каждого тайла (0 — непроходим): местность, залежи, деревья, уклон.
 * Обрыв (уклон больше CLIFF) непроходим везде, кроме моста и тропы.
 */
export function buildCosts(m: GameMap): Uint8Array {
  const n = m.size;
  const out = new Uint8Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const t = m.terrain[i]! as keyof typeof MOVE_COST;
      let c = MOVE_COST[t];
      if (c === 0 || m.deposit[i]) continue;
      if (t !== T.bridge && t !== T.road) {
        const s = tileSlope(m, x, y);
        if (s > CLIFF) continue;
        c += Math.trunc((s * 12) / CLIFF); // крутой склон — медленнее
        c += m.trees[i]! * 2;
      }
      out[i] = Math.min(255, c);
    }
  return out;
}

/** Тайлы, достижимые от (sx, sy) по 8 направлениям без срезания углов */
export function reachable(costs: Uint8Array, size: number, sx: number, sy: number): Uint8Array {
  const seen = new Uint8Array(size * size);
  const start = sy * size + sx;
  if (!costs[start]) return seen;
  const queue = new Int32Array(size * size);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  seen[start] = 1;
  while (head < tail) {
    const i = queue[head++]!;
    const x = i % size;
    const y = (i / size) | 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const j = ny * size + nx;
        if (seen[j] || !costs[j]) continue;
        if (dx && dy && (!costs[y * size + nx] || !costs[ny * size + x])) continue;
        seen[j] = 1;
        queue[tail++] = j;
      }
  }
  return seen;
}
