import { createRng, nextFloat, nextInt, nextU32, pick, type RngState } from '../core/rng';
import { ANGLES, FX, icos, isin, TRIG_ONE } from '../sim/fixed';
import { buildCosts, cornerH, reachable, tileHeight, tileSlope, type Climate, type GameMap } from './map';
import { fbm, hash2, ridged } from './noise';
import { CLIFF, DEPOSIT, MAP_SIZES, MAP_TYPES, T, type MapSizeId, type MapType } from './terrain';

export interface MapOptions {
  seed: string;
  size: MapSizeId;
  type: MapType;
  players: number;
}

/** Самая высокая точка карты, в тайлах */
const RELIEF = 14;
/** Радиус площадки под замок вокруг старта (выравнивается и расчищается) */
export const KEEP_SITE = 6;
/** Радиус, в котором считаются ресурсы старта */
export const START_RADIUS = 14;
/**
 * «Набор» ресурсов, который должен быть у каждого старта (D7). Сверх набора ресурсы не считаются:
 * лишние деревья или поля в стороне не делают старт сильнее.
 */
export const START_KIT = { wood: 150, stone: 22, iron: 12, food: 140 } as const;
export type StartKit = Record<keyof typeof START_KIT, number>;

interface TypeParams {
  climate: Climate;
  /** Уровень моря в долях рельефа */
  sea: number;
  hills: number;
  mountains: number;
  forest: number;
  rivers: number;
  islands: boolean;
}

const PARAMS: Record<Exclude<MapType, 'random'>, TypeParams> = {
  plains: {
    climate: 'temperate',
    sea: 0.2,
    hills: 0.35,
    mountains: 0.15,
    forest: 0.32,
    rivers: 3,
    islands: false,
  },
  gorges: {
    climate: 'temperate',
    sea: 0.12,
    hills: 0.3,
    mountains: 0.85,
    forest: 0.3,
    rivers: 2,
    islands: false,
  },
  islands: {
    climate: 'temperate',
    sea: 0.42,
    hills: 0.4,
    mountains: 0.2,
    forest: 0.34,
    rivers: 0,
    islands: true,
  },
  forest: {
    climate: 'temperate',
    sea: 0.18,
    hills: 0.35,
    mountains: 0.2,
    forest: 0.6,
    rivers: 2,
    islands: false,
  },
  desert: {
    climate: 'desert',
    sea: 0.1,
    hills: 0.3,
    mountains: 0.35,
    forest: 0.08,
    rivers: 1,
    islands: false,
  },
  winter: {
    climate: 'winter',
    sea: 0.2,
    hills: 0.4,
    mountains: 0.35,
    forest: 0.4,
    rivers: 2,
    islands: false,
  },
};

/** Генератор карты: детерминирован по seed, размеру, типу и числу игроков. */
export function generateMap(opts: MapOptions): GameMap {
  const rng = createRng(`map:${opts.seed}:${opts.size}:${opts.type}:${opts.players}`);
  const type =
    opts.type === 'random'
      ? pick(
          rng,
          MAP_TYPES.filter((t) => t !== 'random'),
        )
      : opts.type;
  const p = PARAMS[type];
  const size = MAP_SIZES[opts.size].tiles;
  const n1 = size + 1;
  const seedN = nextU32(rng) | 0;
  const top = RELIEF * FX;

  const m: GameMap = {
    seed: opts.seed,
    size,
    type,
    climate: p.climate,
    heights: new Int32Array(n1 * n1),
    terrain: new Uint8Array(size * size),
    deposit: new Uint8Array(size * size),
    trees: new Uint8Array(size * size),
    waterSurface: new Int32Array(size * size),
    seaLevel: Math.round(p.sea * top),
    starts: [],
  };

  // ---- рельеф ----
  // Масштаб шума в тайлах не зависит от размера карты: крупная карта — больше холмов, а не крупнее
  for (let y = 0; y <= size; y++)
    for (let x = 0; x <= size; x++) {
      let e = 0.3 + p.hills * (fbm(seedN, x, y, 1 / 40, 5) - 0.5) * 2.2;
      e += p.hills * (fbm(seedN + 13, x, y, 1 / 12, 2) - 0.5) * 0.25; // мелкие бугры
      const r = ridged(seedN + 77, x, y, 1 / 90, 4);
      e += p.mountains * Math.max(0, r - 0.45) * 1.9;
      if (p.islands) {
        // Острова: крупные пятна суши, по краю карты — море
        const blob = fbm(seedN + 5, x, y, 1 / 55, 3);
        const edge = Math.min(x, y, size - x, size - y) / size;
        e = e * 0.6 + (blob - 0.5) * 0.9 + Math.min(0.2, edge) - 0.02;
      }
      if (type === 'desert') e += (fbm(seedN + 9, x, y, 1 / 14, 2) - 0.5) * 0.06; // дюны
      if (e > 0.8) e = 0.8 + (e - 0.8) * 0.35; // вершины сжимаются, без плоских «столов» под потолком
      m.heights[y * n1 + x] = Math.max(0, Math.min(top, Math.round(e * top)));
    }

  // ---- местность ----
  const moist = (x: number, y: number) => fbm(seedN + 31, x, y, 1 / 30, 4);
  const base = p.climate === 'desert' ? T.sand : T.grass;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const h = tileHeight(m, x, y);
      const s = tileSlope(m, x, y);
      const w = moist(x, y);
      let t: number = base;
      if (h < m.seaLevel) t = T.water;
      else if (s > CLIFF) t = T.rock;
      else if (h > top * 0.84) t = T.snow;
      else if (h < m.seaLevel + FX / 3 && p.climate !== 'winter') t = T.sand;
      else if (p.climate === 'desert') t = w > 0.66 ? T.grass : T.sand;
      else if (w < 0.3 && h < m.seaLevel + FX * 1.5) t = T.swamp;
      else if (w > 1 - p.forest) t = T.forest;
      m.terrain[i] = t;
      if (t === T.forest) m.trees[i] = (1 + hash2(seedN + 3, x, y) * 3) | 0;
      else if (t === base && w > 0.9 - p.forest * 0.6 && hash2(seedN + 4, x, y) < 0.08) m.trees[i] = 1; // одиночные деревья
    }

  // ---- залежи: камень на холмах у скал, железо реже ----
  for (let y = 1; y < size - 1; y++)
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      if (m.terrain[i] === T.water || m.terrain[i] === T.rock || m.trees[i]) continue;
      const h = tileHeight(m, x, y);
      const k = fbm(seedN + 51, x, y, 1 / 9, 2);
      if (h > top * 0.42 && k > 0.74) m.deposit[i] = DEPOSIT.stone;
      else if (h > top * 0.36 && k < 0.16 && hash2(seedN + 52, x, y) < 0.5) m.deposit[i] = DEPOSIT.iron;
    }

  // ---- реки ----
  const rivers = p.rivers + (size >= 256 ? 1 : 0) + (size >= 384 ? 1 : 0);
  for (let r = 0; r < rivers; r++) carveRiver(m, rng, r);

  // ---- старты ----
  placeStarts(m, rng, opts.players);
  if (p.islands) for (const s of m.starts) raiseHomeIsland(m, s.x, s.y);
  for (const s of m.starts) prepareSite(m, s.x, s.y, base);
  connectStarts(m);
  for (const [i, s] of m.starts.entries()) equalizeStart(m, s.x, s.y, seedN + i * 101, base);
  connectStarts(m); // залежи набора могли перекрыть узкий проход
  return m;
}

/** Река: блуждание от высокой точки к краю карты или к морю; русло углубляется и не поднимается */
function carveRiver(m: GameMap, rng: RngState, k: number) {
  const size = m.size;
  const n1 = size + 1;
  // Исток — самая высокая из нескольких случайных точек
  let sx = 0;
  let sy = 0;
  let best = -1;
  for (let t = 0; t < 24; t++) {
    const x = 8 + nextInt(rng, size - 16);
    const y = 8 + nextInt(rng, size - 16);
    const h = tileHeight(m, x, y);
    if (m.terrain[y * size + x] !== T.rock && h > best) {
      best = h;
      sx = x;
      sy = y;
    }
  }
  // Цель — сторона карты (по очереди разные), чтобы реки резали карту
  const side = (k + nextInt(rng, 4)) % 4;
  let x = sx;
  let y = sy;
  let level = tileHeight(m, x, y);
  const depth = Math.round(FX * 0.45);
  let sinceFord = 0;
  const fordEvery = 12 + nextInt(rng, 6);
  for (let step = 0; step < size * 3; step++) {
    const i = y * size + x;
    if (m.terrain[i] === T.water) break;
    level = Math.min(level, tileHeight(m, x, y));
    if (level < m.seaLevel) level = m.seaLevel;
    sinceFord++;
    const ford = sinceFord >= fordEvery;
    if (ford) sinceFord = 0;
    m.terrain[i] = ford ? T.ford : T.river;
    m.trees[i] = 0;
    m.deposit[i] = 0;
    m.waterSurface[i] = level;
    const bed = level - (ford ? Math.round(FX * 0.25) : depth);
    for (const [cx, cy] of [
      [x, y],
      [x + 1, y],
      [x, y + 1],
      [x + 1, y + 1],
    ] as const) {
      const j = cy * n1 + cx;
      if (m.heights[j]! > bed) m.heights[j] = bed;
    }
    // Шаг: к своей стороне, с извилинами
    const wiggle = nextFloat(rng);
    let dx: number;
    let dy: number;
    const toward = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ][side]!;
    if (wiggle < 0.55) [dx, dy] = toward;
    else if (wiggle < 0.775) [dx, dy] = [toward[1]!, toward[0]!];
    else [dx, dy] = [-toward[1]!, -toward[0]!];
    x += dx;
    y += dy;
    if (x < 0 || y < 0 || x >= size || y >= size) break;
  }
}

/** Старты по эллипсу вокруг центра с равным шагом; каждый — на ближайшей ровной суше */
function placeStarts(m: GameMap, rng: RngState, players: number) {
  const size = m.size;
  const c = size / 2;
  const radius = size * (players <= 2 ? 0.34 : 0.36);
  const turn = nextInt(rng, ANGLES);
  const costs = buildCosts(m);
  for (let i = 0; i < players; i++) {
    const a = turn + Math.trunc((ANGLES * i) / players);
    const tx = Math.round(c + (icos(a) * radius) / TRIG_ONE);
    const ty = Math.round(c + (isin(a) * radius) / TRIG_ONE);
    let bx = tx;
    let by = ty;
    let bestScore = -Infinity;
    const R = Math.max(8, Math.round(size / 10));
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const x = tx + dx;
        const y = ty + dy;
        const margin = KEEP_SITE + 4;
        if (x < margin || y < margin || x >= size - margin || y >= size - margin) continue;
        // Площадка: суша, малый перепад высот, нет воды и скал
        let land = 0;
        let lo = Infinity;
        let hi = -Infinity;
        for (let sy = -4; sy <= 4; sy += 2)
          for (let sx = -4; sx <= 4; sx += 2) {
            const j = (y + sy) * size + x + sx;
            if (costs[j]) land++;
            const h = tileHeight(m, x + sx, y + sy);
            lo = Math.min(lo, h);
            hi = Math.max(hi, h);
          }
        // Замок — в долине: высокие плато и горы хуже
        const alt = (lo - m.seaLevel) / FX;
        const score = land * 10 - (hi - lo) / 16 - (dx * dx + dy * dy) / 8 - alt * 6;
        if (score > bestScore) {
          bestScore = score;
          bx = x;
          by = y;
        }
      }
    m.starts.push({ x: bx, y: by });
  }
}

/** Острова: у каждого игрока свой остров не меньше радиуса старта */
function raiseHomeIsland(m: GameMap, sx: number, sy: number) {
  const size = m.size;
  const n1 = size + 1;
  const R = START_RADIUS + 2;
  const shore = m.seaLevel + Math.round(FX * 0.6);
  for (let y = sy - R - 4; y <= sy + R + 5; y++)
    for (let x = sx - R - 4; x <= sx + R + 5; x++) {
      if (x < 0 || y < 0 || x > size || y > size) continue;
      const d = Math.sqrt((x - sx) * (x - sx) + (y - sy) * (y - sy));
      const j = y * n1 + x;
      // Внутри R — не ниже берега, дальше — плавный спуск к морю
      const k = d <= R ? 1 : Math.max(0, 1 - (d - R) / 4);
      const want = Math.round(m.seaLevel + (shore - m.seaLevel) * k - (k < 1 ? FX * 0.4 * (1 - k) : 0));
      if (m.heights[j]! < want) m.heights[j] = want;
    }
  for (let y = sy - R - 4; y < sy + R + 5; y++)
    for (let x = sx - R - 4; x < sx + R + 5; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const i = y * size + x;
      if (m.terrain[i] === T.water && tileHeight(m, x, y) >= m.seaLevel)
        m.terrain[i] = tileHeight(m, x, y) < m.seaLevel + FX / 3 ? T.sand : T.grass;
    }
}

/** Площадка под замок: выровнять, расчистить, сделать проходимой */
function prepareSite(m: GameMap, sx: number, sy: number, base: number) {
  const size = m.size;
  const n1 = size + 1;
  let sum = 0;
  let cnt = 0;
  for (let y = sy - KEEP_SITE; y <= sy + KEEP_SITE; y++)
    for (let x = sx - KEEP_SITE; x <= sx + KEEP_SITE; x++) {
      sum += cornerH(m, x, y);
      cnt++;
    }
  const flat = Math.max(m.seaLevel + FX, Math.trunc(sum / cnt));
  const outer = KEEP_SITE + 4;
  for (let y = sy - outer; y <= sy + outer + 1; y++)
    for (let x = sx - outer; x <= sx + outer + 1; x++) {
      if (x < 0 || y < 0 || x > size || y > size) continue;
      const d2 = (x - sx) * (x - sx) + (y - sy) * (y - sy);
      const j = y * n1 + x;
      if (d2 <= KEEP_SITE * KEEP_SITE) m.heights[j] = flat;
      else if (d2 <= outer * outer) {
        // Плавный переход к рельефу
        const d = Math.sqrt(d2);
        const k = Math.round(((d - KEEP_SITE) / (outer - KEEP_SITE)) * 256);
        m.heights[j] = Math.trunc((flat * (256 - k) + m.heights[j]! * k) / 256);
      }
    }
  for (let y = sy - outer; y < sy + outer; y++)
    for (let x = sx - outer; x < sx + outer; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const i = y * size + x;
      const d2 = (x - sx) * (x - sx) + (y - sy) * (y - sy);
      const t = m.terrain[i]!;
      const wet = t === T.water || t === T.river || t === T.ford || t === T.bridge;
      if (d2 <= KEEP_SITE * KEEP_SITE || ((t === T.rock || wet) && tileSlope(m, x, y) <= CLIFF)) {
        if (d2 <= KEEP_SITE * KEEP_SITE || t === T.rock || tileHeight(m, x, y) >= m.seaLevel) {
          m.terrain[i] = base;
          m.waterSurface[i] = 0;
        }
      }
      if (d2 <= KEEP_SITE * KEEP_SITE) {
        m.trees[i] = 0;
        m.deposit[i] = 0;
      }
    }
}

/**
 * Все старты связаны сушей. Где пути нет, прокладывается дорога по самому дешёвому пути
 * (Дейкстра по 4 соседям): через воду — мост, через скалы и обрывы — горная тропа.
 */
function connectStarts(m: GameMap) {
  const size = m.size;
  const [s0] = m.starts;
  if (!s0) return;
  for (let pass = 0; pass < m.starts.length * 3; pass++) {
    const costs = buildCosts(m);
    const seen = reachable(costs, size, s0.x, s0.y);
    const lost = m.starts.find((s) => !seen[s.y * size + s.x]);
    if (!lost) return;
    for (const i of cheapestPath(m, costs, lost.x, lost.y, seen)) {
      if (costs[i]) continue;
      const t = m.terrain[i]!;
      m.deposit[i] = 0;
      m.trees[i] = 0;
      if (t === T.water || t === T.river || t === T.ford) {
        m.terrain[i] = T.bridge;
        if (!m.waterSurface[i]) m.waterSurface[i] = m.seaLevel;
      } else if (t !== T.bridge) m.terrain[i] = T.road;
    }
  }
}

/** Самый дешёвый 4-связный путь от (sx, sy) до любого тайла из target; непроходимое — дорого */
function cheapestPath(m: GameMap, costs: Uint8Array, sx: number, sy: number, target: Uint8Array): number[] {
  const size = m.size;
  const dist = new Float64Array(size * size).fill(Infinity);
  const prev = new Int32Array(size * size).fill(-1);
  const heap: [number, number][] = [];
  const push = (d: number, i: number) => {
    heap.push([d, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p]![0] <= d) break;
      [heap[p], heap[k]] = [heap[k]!, heap[p]!];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let mI = k;
        if (l < heap.length && heap[l]![0] < heap[mI]![0]) mI = l;
        if (r < heap.length && heap[r]![0] < heap[mI]![0]) mI = r;
        if (mI === k) break;
        [heap[mI], heap[k]] = [heap[k]!, heap[mI]!];
        k = mI;
      }
    }
    return top;
  };
  const start = sy * size + sx;
  dist[start] = 0;
  push(0, start);
  let end = -1;
  while (heap.length) {
    const [d, i] = pop();
    if (d > dist[i]!) continue;
    if (target[i]) {
      end = i;
      break;
    }
    const x = i % size;
    const y = (i / size) | 0;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 1 || ny < 1 || nx >= size - 1 || ny >= size - 1) continue;
      const j = ny * size + nx;
      const t = m.terrain[j];
      const c = costs[j] || (t === T.water || t === T.river ? 40 : 80);
      const nd = d + c;
      if (nd < dist[j]!) {
        dist[j] = nd;
        prev[j] = i;
        push(nd, j);
      }
    }
  }
  const path: number[] = [];
  for (let i = end; i >= 0; i = prev[i]!) path.push(i);
  return path.reverse();
}

/** Ресурсы старта в радиусе START_RADIUS (без ограничения набором) */
export function startResources(m: GameMap, sx: number, sy: number): StartKit {
  const r = { wood: 0, stone: 0, iron: 0, food: 0 };
  const size = m.size;
  for (let y = sy - START_RADIUS; y <= sy + START_RADIUS; y++)
    for (let x = sx - START_RADIUS; x <= sx + START_RADIUS; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      if ((x - sx) * (x - sx) + (y - sy) * (y - sy) > START_RADIUS * START_RADIUS) continue;
      const i = y * size + x;
      r.wood += m.trees[i]!;
      if (m.deposit[i] === DEPOSIT.stone) r.stone++;
      else if (m.deposit[i] === DEPOSIT.iron) r.iron++;
      else if (m.terrain[i] === T.grass && !m.trees[i] && tileSlope(m, x, y) <= CLIFF) r.food++;
    }
  return r;
}

/** Ценность старта: ресурсы, ограниченные набором START_KIT */
export function startValue(m: GameMap, sx: number, sy: number): StartKit {
  const r = startResources(m, sx, sy);
  return {
    wood: Math.min(r.wood, START_KIT.wood),
    stone: Math.min(r.stone, START_KIT.stone),
    iron: Math.min(r.iron, START_KIT.iron),
    food: Math.min(r.food, START_KIT.food),
  };
}

/** Добирает старту недостающие ресурсы до набора (D7) */
function equalizeStart(m: GameMap, sx: number, sy: number, seed: number, base: number) {
  const size = m.size;
  // Кандидаты — кольцо от площадки замка до радиуса старта, в детерминированном случайном порядке
  const ring: number[] = [];
  for (let y = sy - START_RADIUS + 1; y < sy + START_RADIUS; y++)
    for (let x = sx - START_RADIUS + 1; x < sx + START_RADIUS; x++) {
      if (x < 1 || y < 1 || x >= size - 1 || y >= size - 1) continue;
      const d2 = (x - sx) * (x - sx) + (y - sy) * (y - sy);
      if (d2 <= (KEEP_SITE + 1) * (KEEP_SITE + 1) || d2 > (START_RADIUS - 1) * (START_RADIUS - 1)) continue;
      ring.push(y * size + x);
    }
  ring.sort((p, q) => hash2(seed, p, 1) - hash2(seed, q, 1));
  const have = startResources(m, sx, sy);
  const flatLand = (i: number) => {
    const t = m.terrain[i];
    const land = t === T.grass || t === T.sand || t === T.snow || t === T.swamp || t === T.forest;
    return land && !m.deposit[i] && tileSlope(m, i % size, (i / size) | 0) <= CLIFF;
  };
  const isFood = (i: number) => m.terrain[i] === T.grass && !m.trees[i];
  const spareFood = () => have.food - START_KIT.food;
  const spareWood = () => have.wood - START_KIT.wood;
  /** Тайл можно отдать под другое: он не нужен ни полям, ни лесу набора */
  const canTake = (i: number) =>
    flatLand(i) && (!isFood(i) || spareFood() > 0) && m.trees[i]! <= Math.max(0, spareWood());
  const take = (i: number) => {
    if (isFood(i)) have.food--;
    have.wood -= m.trees[i]!;
    m.trees[i] = 0;
  };
  /** Кучками вокруг центров из кольца, пока need() > 0 */
  const cluster = (need: () => number, ok: (i: number) => boolean, put: (i: number) => void) => {
    for (const c of ring) {
      if (need() <= 0) return;
      if (!ok(c)) continue;
      const cx = c % size;
      const cy = (c / size) | 0;
      for (let dy = -2; dy <= 2 && need() > 0; dy++)
        for (let dx = -2; dx <= 2 && need() > 0; dx++) {
          if (dx * dx + dy * dy > 5) continue;
          const x = cx + dx;
          const y = cy + dy;
          const d2 = (x - sx) * (x - sx) + (y - sy) * (y - sy);
          if (d2 <= (KEEP_SITE + 1) * (KEEP_SITE + 1) || d2 > (START_RADIUS - 1) * (START_RADIUS - 1))
            continue;
          const i = y * size + x;
          if (ok(i)) put(i);
        }
    }
  };
  // Поля: из песка, снега и болота (оазис в пустыне), потом из лишнего леса
  for (const i of ring) {
    if (have.food >= START_KIT.food) break;
    const t = m.terrain[i];
    if (flatLand(i) && (t === T.sand || t === T.snow || t === T.swamp) && !m.trees[i]) {
      m.terrain[i] = T.grass;
      have.food++;
    }
  }
  for (const i of ring) {
    if (have.food >= START_KIT.food) break;
    if (flatLand(i) && m.terrain[i] === T.forest && m.trees[i]! <= spareWood()) {
      take(i);
      m.terrain[i] = T.grass;
      have.food++;
    }
  }
  // Камень и железо
  for (const [kind, key] of [
    [DEPOSIT.stone, 'stone'],
    [DEPOSIT.iron, 'iron'],
  ] as const)
    cluster(
      () => START_KIT[key] - have[key],
      canTake,
      (i) => {
        take(i);
        m.deposit[i] = kind;
        if (m.terrain[i] === T.forest) m.terrain[i] = base;
        have[key]++;
      },
    );
  // Лес
  cluster(
    () => START_KIT.wood - have.wood,
    (i) => flatLand(i) && m.trees[i]! < 3 && (!isFood(i) || spareFood() > 0),
    (i) => {
      if (isFood(i)) have.food--;
      have.wood += 3 - m.trees[i]!;
      m.terrain[i] = T.forest;
      m.trees[i] = 3;
    },
  );
}

/** Наибольшее отклонение ресурса старта от среднего по всем стартам (0.1 — ±10%) */
export function startSpread(m: GameMap): number {
  const vals = m.starts.map((s) => startValue(m, s.x, s.y));
  let worst = 0;
  for (const k of Object.keys(START_KIT) as (keyof StartKit)[]) {
    const v = vals.map((x) => x[k]);
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    if (mean > 0) for (const x of v) worst = Math.max(worst, Math.abs(x / mean - 1));
  }
  return worst;
}
