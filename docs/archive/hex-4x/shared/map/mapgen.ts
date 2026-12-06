import type { GameSettings, MapData } from '../core/state';
import { nextU32, rangeInt, nextFloat, pick, shuffle, weightedIndex, type RngState } from '../core/rng';
import { indexDistance, neighbors } from '../core/hex';
import { fbm, ridged } from './noise';
import { MAPGEN, WORLD_PROFILES, type WorldProfile } from '../data/mapgen';
import { WORLD_TYPES, type WorldType } from '../data/settings';
import {
  FEATURES,
  Feature,
  NO_RESOURCE,
  RELIEFS,
  RESOURCES,
  Relief,
  TERRAINS,
  Terrain,
  type Yields,
} from '../data/terrain';

export interface GeneratedMap {
  map: MapData;
  /** Стартовые тайлы игроков (длина = числу игроков) */
  starts: number[];
  /** Фактический тип мира (если был «случайный») */
  worldType: Exclude<WorldType, 'random'>;
}

/** Порог, ниже которого лежит заданная доля значений (квантиль). */
function quantile(values: number[], fraction: number): number {
  if (values.length === 0) return Infinity;
  const sorted = values.slice().sort((a, b) => a - b);
  const i = Math.min(sorted.length - 1, Math.max(0, Math.floor(fraction * sorted.length)));
  return sorted[i] as number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Координаты центра гекса в «нормализованном» пространстве (ряды сдвинуты на полгекса). */
function hexX(x: number, y: number): number {
  return x + ((y & 1) === 1 ? 0.5 : 0);
}
function hexY(y: number): number {
  return y * 0.8660254037844386;
}

export function generateMap(settings: GameSettings, rng: RngState): GeneratedMap {
  const W = settings.width;
  const H = settings.height;
  const N = W * H;
  const worldType: Exclude<WorldType, 'random'> =
    settings.worldType === 'random'
      ? (pick(
          rng,
          WORLD_TYPES.filter((t) => t !== 'random'),
        ) as Exclude<WorldType, 'random'>)
      : settings.worldType;
  const prof: WorldProfile = WORLD_PROFILES[worldType];

  const seedElev = nextU32(rng);
  const seedRidge = nextU32(rng);
  const seedTemp = nextU32(rng);
  const seedMoist = nextU32(rng);
  const seedForest = nextU32(rng);

  // ---------- 1. Высота: ядра материков + шум ----------
  const minDim = Math.min(W, H);
  const coreCount = rangeInt(rng, prof.cores[0], prof.cores[1]);
  const cores: { x: number; y: number; r2: number }[] = [];
  const margin = MAPGEN.edgeOcean + 2;
  for (let i = 0; i < coreCount; i++) {
    const r = prof.coreRadius * minDim * (0.75 + nextFloat(rng) * 0.5);
    const cx = margin + nextFloat(rng) * Math.max(1, W - 2 * margin);
    const cy = margin + nextFloat(rng) * Math.max(1, H - 2 * margin);
    cores.push({ x: cx, y: hexY(cy), r2: r * r });
  }
  if (coreCount === 1) {
    // Единый материк — ближе к центру
    const c = cores[0] as { x: number; y: number; r2: number };
    c.x = W / 2 + (c.x - W / 2) * 0.3;
    c.y = hexY(H / 2) + (c.y - hexY(H / 2)) * 0.3;
  }

  const elevRaw: number[] = new Array<number>(N);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = hexX(x, y);
      const py = hexY(y);
      let core = 0;
      for (const c of cores) {
        const dx = px - c.x;
        const dy = py - c.y;
        const v = 1 - (dx * dx + dy * dy) / c.r2;
        if (v > core) core = v;
      }
      const n = fbm(seedElev, px, py, prof.noiseFreq, 5);
      let e = core * (1 - prof.noiseWeight) + n * prof.noiseWeight;
      // Кромка океана по краям карты
      const edge = Math.min(x, W - 1 - x, y, H - 1 - y);
      if (edge < MAPGEN.edgeOcean) e -= 1;
      else if (edge < MAPGEN.edgeOcean + 3) e -= (MAPGEN.edgeOcean + 3 - edge) * 0.08;
      elevRaw[y * W + x] = e;
    }
  }

  // ---------- 2. Вода/суша по квантилю ----------
  const landFraction = clamp(
    prof.landFraction + ((50 - settings.seaLevel) / 50) * MAPGEN.seaSliderRange,
    MAPGEN.landFractionClamp[0],
    MAPGEN.landFractionClamp[1],
  );
  const seaThreshold = quantile(elevRaw, 1 - landFraction);
  const isLand: boolean[] = elevRaw.map((e) => e > seaThreshold);

  // Нормализованная высота 0..255: вода 0..63, суша 64..255
  let maxE = -Infinity;
  let minE = Infinity;
  for (const e of elevRaw) {
    if (e > maxE) maxE = e;
    if (e < minE) minE = e;
  }
  const elevation: number[] = elevRaw.map((e, i) => {
    if (isLand[i]) return 64 + Math.floor(((e - seaThreshold) / Math.max(1e-9, maxE - seaThreshold)) * 191);
    return Math.floor(((e - minE) / Math.max(1e-9, seaThreshold - minE)) * 63);
  });

  const terrain: number[] = new Array<number>(N).fill(Terrain.Ocean);
  const relief: number[] = new Array<number>(N).fill(Relief.Flat);
  const feature: number[] = new Array<number>(N).fill(Feature.None);
  const river: number[] = new Array<number>(N).fill(0);
  const resource: number[] = new Array<number>(N).fill(NO_RESOURCE);

  // ---------- 3. Рельеф: горы и холмы ----------
  const landIdx: number[] = [];
  for (let i = 0; i < N; i++) if (isLand[i]) landIdx.push(i);

  const mountainScore: number[] = new Array<number>(N).fill(-1);
  for (const i of landIdx) {
    const x = i % W;
    const y = (i - x) / W;
    const r = ridged(seedRidge, hexX(x, y), hexY(y), prof.noiseFreq * 1.6, 3);
    mountainScore[i] = ((elevation[i] as number) / 255) * (1 - prof.ridge) + r * prof.ridge;
  }
  const slider = settings.mountains / 100;
  const mountainFrac = clamp(
    (MAPGEN.mountainBase + slider * MAPGEN.mountainPerSlider) * prof.mountainMul,
    0,
    0.4,
  );
  const hillFrac = clamp((MAPGEN.hillBase + slider * MAPGEN.hillPerSlider) * prof.hillMul, 0, 0.5);
  const landScores = landIdx.map((i) => mountainScore[i] as number);
  const mThresh = quantile(landScores, 1 - mountainFrac);
  const hThresh = quantile(landScores, 1 - mountainFrac - hillFrac);
  for (const i of landIdx) {
    const s = mountainScore[i] as number;
    if (mountainFrac > 0 && s >= mThresh) relief[i] = Relief.Mountains;
    else if (hillFrac > 0 && s >= hThresh) relief[i] = Relief.Hills;
  }

  // ---------- 4. Климат: север холодный, юг жаркий ----------
  const temp: number[] = new Array<number>(N).fill(0);
  const moist: number[] = new Array<number>(N).fill(0);
  for (const i of landIdx) {
    const x = i % W;
    const y = (i - x) / W;
    const lat = H > 1 ? y / (H - 1) : 0.5;
    const tn = fbm(seedTemp, hexX(x, y), hexY(y), 0.08, 3);
    const altitude = ((elevation[i] as number) - 64) / 191;
    temp[i] = lat * 0.85 + (tn - 0.5) * 0.3 - altitude * 0.12 + 0.08;
    moist[i] = fbm(seedMoist, hexX(x, y), hexY(y), 0.1, 4);
  }
  for (const i of landIdx) {
    const t = temp[i] as number;
    const m = moist[i] as number;
    if (t < MAPGEN.snowTemp) terrain[i] = Terrain.Snow;
    else if (t < MAPGEN.tundraTemp) terrain[i] = Terrain.Tundra;
    else if (t > MAPGEN.desertTemp && m < MAPGEN.desertMoisture) terrain[i] = Terrain.Desert;
    else if (m > 0.48) terrain[i] = Terrain.Grassland;
    else terrain[i] = Terrain.Plains;
  }

  // ---------- 5. Вода: океан, побережье, озёра ----------
  const region: number[] = new Array<number>(N).fill(-1);
  let regionCount = 0;
  const regionSizes: number[] = [];
  const regionTouchesEdge: boolean[] = [];
  const regionIsLand: boolean[] = [];
  for (let start = 0; start < N; start++) {
    if (region[start] !== -1) continue;
    const land = isLand[start] as boolean;
    const id = regionCount++;
    let size = 0;
    let touchesEdge = false;
    const stack = [start];
    region[start] = id;
    while (stack.length > 0) {
      const cur = stack.pop() as number;
      size++;
      const cx = cur % W;
      const cy = (cur - cx) / W;
      if (cx === 0 || cy === 0 || cx === W - 1 || cy === H - 1) touchesEdge = true;
      for (const nb of neighbors(cur, W, H)) {
        if (region[nb] === -1 && isLand[nb] === land) {
          region[nb] = id;
          stack.push(nb);
        }
      }
    }
    regionSizes.push(size);
    regionTouchesEdge.push(touchesEdge);
    regionIsLand.push(land);
  }
  const lakeMax = Math.max(MAPGEN.lakeMaxTiles, Math.floor(N / MAPGEN.lakeDivisor));
  for (let i = 0; i < N; i++) {
    if (isLand[i]) continue;
    const r = region[i] as number;
    if (!regionTouchesEdge[r] && (regionSizes[r] as number) <= lakeMax) {
      terrain[i] = Terrain.Lake;
    } else if (neighbors(i, W, H).some((nb) => isLand[nb])) {
      terrain[i] = Terrain.Coast;
    }
  }
  const isWater = (i: number): boolean => (TERRAINS[terrain[i] as number] as { water: boolean }).water;

  // ---------- 6. Реки ----------
  const riverCount = Math.floor(landIdx.length / MAPGEN.landPerRiver);
  const sources = shuffle(
    rng,
    landIdx.filter(
      (i) =>
        relief[i] === Relief.Hills ||
        (relief[i] === Relief.Flat && neighbors(i, W, H).some((nb) => relief[nb] === Relief.Mountains)),
    ),
  ).filter((i) => terrain[i] !== Terrain.Snow && !neighbors(i, W, H).some(isWater));
  let made = 0;
  for (const src of sources) {
    if (made >= riverCount) break;
    if (river[src] !== 0) continue;
    const path: number[] = [src];
    const dirs: number[] = [];
    const inPath = new Set<number>([src]);
    let ok = false;
    let cur = src;
    while (path.length <= MAPGEN.maxRiverLength) {
      const nbs = neighbors(cur, W, H);
      const cx = cur % W;
      const cy = (cur - cx) / W;
      // направление → индекс соседа (neighbors() пропускает края, поэтому считаем направление явно)
      const dirOf = (nb: number): number => dirFromTo(cx, cy, nb % W, Math.floor(nb / W));
      const water = nbs.find(isWater);
      if (water !== undefined) {
        dirs.push(dirOf(water));
        ok = true;
        break;
      }
      const joined = nbs.find((nb) => river[nb] !== 0 && !inPath.has(nb));
      if (joined !== undefined && path.length >= 2) {
        dirs.push(dirOf(joined));
        ok = true;
        break;
      }
      let best = -1;
      let bestE = Infinity;
      for (const nb of nbs) {
        if (inPath.has(nb) || relief[nb] === Relief.Mountains) continue;
        // предпочитаем спуск, но допускаем лёгкие подъёмы, чтобы река петляла
        const e = elevation[nb] as number;
        if (e < bestE) {
          bestE = e;
          best = nb;
        }
      }
      if (best === -1 || bestE > (elevation[cur] as number) + 6) break;
      dirs.push(dirOf(best));
      path.push(best);
      inPath.add(best);
      cur = best;
    }
    if (!ok || path.length < MAPGEN.minRiverLength) continue;
    for (let k = 0; k < path.length; k++) river[path[k] as number] = (dirs[k] as number) + 1;
    made++;
  }

  // ---------- 7. Особенности: леса, болота, оазисы, поймы ----------
  const forestSlider = settings.forests / 100;
  const forestCandidates = landIdx.filter(
    (i) =>
      relief[i] !== Relief.Mountains &&
      (terrain[i] === Terrain.Grassland || terrain[i] === Terrain.Plains || terrain[i] === Terrain.Tundra),
  );
  const forestNoise: number[] = new Array<number>(N).fill(0);
  for (const i of forestCandidates) {
    const x = i % W;
    const y = (i - x) / W;
    forestNoise[i] = fbm(seedForest, hexX(x, y), hexY(y), 0.18, 3) * 0.7 + (moist[i] as number) * 0.3;
  }
  const fThresh = quantile(
    forestCandidates.map((i) => forestNoise[i] as number),
    1 - forestSlider * MAPGEN.forestMax,
  );
  for (const i of forestCandidates) {
    if (forestSlider > 0 && (forestNoise[i] as number) >= fThresh) feature[i] = Feature.Forest;
  }
  const lowLand = quantile(
    landIdx.map((i) => elevation[i] as number),
    0.3,
  );
  for (const i of landIdx) {
    if (relief[i] !== Relief.Flat) continue;
    if (terrain[i] === Terrain.Desert) {
      if (river[i] !== 0) feature[i] = Feature.Floodplain;
      else if (nextFloat(rng) < MAPGEN.oasisChance) feature[i] = Feature.Oasis;
    } else if (
      terrain[i] === Terrain.Grassland &&
      feature[i] === Feature.None &&
      (moist[i] as number) > 0.6 &&
      (elevation[i] as number) <= lowLand &&
      nextFloat(rng) < MAPGEN.marshChance
    ) {
      feature[i] = Feature.Marsh;
    }
  }

  // ---------- 8. Ресурсы ----------
  const order = shuffle(
    rng,
    Array.from({ length: N }, (_, i) => i),
  );
  for (const i of order) {
    if (terrain[i] === Terrain.Ocean) continue;
    const water = isWater(i);
    if (nextFloat(rng) >= (water ? MAPGEN.resourceChanceWater : MAPGEN.resourceChanceLand)) continue;
    if (neighbors(i, W, H).some((nb) => resource[nb] !== NO_RESOURCE)) continue;
    const eligible: number[] = [];
    const weights: number[] = [];
    RESOURCES.forEach((r, ri) => {
      if (
        (r.terrains as readonly number[]).includes(terrain[i] as number) &&
        (r.reliefs as readonly number[]).includes(relief[i] as number) &&
        (r.features as readonly number[]).includes(feature[i] as number)
      ) {
        eligible.push(ri);
        weights.push(r.weight);
      }
    });
    if (eligible.length === 0) continue;
    resource[i] = eligible[weightedIndex(rng, weights)] as number;
  }

  const map: MapData = { width: W, height: H, terrain, relief, feature, river, resource, elevation, region };

  // ---------- 9. Стартовые позиции ----------
  const starts = chooseStarts(map, settings.players.length, regionSizes, regionIsLand, rng);
  return { map, starts, worldType };
}

/** Направление (0..5) от (x1,y1) к соседу (x2,y2) в odd-r. */
function dirFromTo(x1: number, y1: number, x2: number, y2: number): number {
  const odd = (y1 & 1) === 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dy === 0) return dx > 0 ? 0 : 3;
  if (dy < 0) {
    if (odd) return dx === 1 ? 1 : 2;
    return dx === 0 ? 1 : 2;
  }
  if (odd) return dx === 1 ? 5 : 4;
  return dx === 0 ? 5 : 4;
}

function yieldScore(y: Yields): number {
  return (
    (y.food ?? 0) * 1.0 +
    (y.wood ?? 0) * 0.5 +
    (y.stone ?? 0) * 0.4 +
    (y.iron ?? 0) * 0.5 +
    (y.gold ?? 0) * 0.6 +
    (y.science ?? 0) * 0.6 +
    (y.influence ?? 0) * 0.6
  );
}

/** Ценность тайла для оценки стартовой позиции. */
export function tileValue(map: MapData, i: number): number {
  const t = TERRAINS[map.terrain[i] as number];
  const r = RELIEFS[map.relief[i] as number];
  const f = FEATURES[map.feature[i] as number];
  if (!t || !r || !f) return 0;
  let v = yieldScore(t.yields) + yieldScore(r.yields) + yieldScore(f.yields);
  const res = map.resource[i] as number;
  if (res !== NO_RESOURCE) v += yieldScore((RESOURCES[res] as { yields: Yields }).yields) + 0.5;
  if (map.river[i] !== 0) v += 0.8;
  if (map.relief[i] === Relief.Mountains) v -= 0.5;
  return v;
}

/**
 * Ценность стартовой позиции: сам тайл и радиус 2 (будущие рабочие тайлы города), выход к морю и реке.
 * Ею же проверяется честность стартов (docs/CIVS.md, раздел 8).
 */
export function startValue(map: MapData, i: number): number {
  const { width: W, height: H } = map;
  const t = map.terrain[i] as number;
  const ring = neighbors(i, W, H);
  let score = tileValue(map, i);
  const seen = new Set<number>([i]);
  for (const n1 of ring) {
    for (const n2 of [n1, ...neighbors(n1, W, H)]) {
      if (seen.has(n2)) continue;
      seen.add(n2);
      score += tileValue(map, n2);
    }
  }
  if (ring.some((n) => map.terrain[n] === Terrain.Coast)) score += 3;
  if (map.river[i] !== 0) score += 3;
  if (t === Terrain.Desert || t === Terrain.Tundra) score -= 6;
  return score;
}

function chooseStarts(
  map: MapData,
  count: number,
  regionSizes: number[],
  regionIsLand: boolean[],
  rng: RngState,
): number[] {
  const { width: W, height: H } = map;
  const N = W * H;
  const largest = Math.max(...regionSizes.filter((_, r) => regionIsLand[r]), 0);
  const minRegion = Math.min(MAPGEN.minStartRegion, largest);
  const candidates: { i: number; score: number }[] = [];
  for (let i = 0; i < N; i++) {
    const t = map.terrain[i] as number;
    if ((TERRAINS[t] as { water: boolean }).water) continue;
    if (t === Terrain.Snow || map.relief[i] === Relief.Mountains || map.feature[i] === Feature.Marsh)
      continue;
    if ((regionSizes[map.region[i] as number] as number) < minRegion) continue;
    // небольшой разброс, чтобы при равенстве выбор зависел от seed
    const score = startValue(map, i) + nextFloat(rng) * 0.5;
    candidates.push({ i, score });
  }
  candidates.sort((a, b) => b.score - a.score || a.i - b.i);
  if (candidates.length < count) throw new Error('error.mapTooSmallForPlayers');

  const landTotal = candidates.length;
  let minDist = Math.max(3, Math.floor(Math.sqrt(landTotal / Math.max(1, count)) * 0.95));
  while (minDist >= 1) {
    const chosen: number[] = [];
    for (const c of candidates) {
      if (chosen.every((s) => indexDistance(s, c.i, W) >= minDist)) {
        chosen.push(c.i);
        if (chosen.length === count) {
          const once = balanceStarts(map, chosen, candidates, minDist);
          // Не выровнялось — ещё попытка с отступом на 1 меньше (но не ближе 3 клеток)
          if (minDist > 3 && startSpread(once.map((i) => startValue(map, i))) > START_FAIRNESS * 0.9)
            return balanceStarts(map, once, candidates, minDist - 1);
          return once;
        }
      }
    }
    minDist--;
  }
  throw new Error('error.mapTooSmallForPlayers');
}

/** Допуск честности стартов: каждый в пределах ±START_FAIRNESS от среднего */
export const START_FAIRNESS = 0.1;

/** Наибольшее относительное отклонение ценности стартов от среднего */
export function startSpread(values: readonly number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean <= 0) return 0;
  return Math.max(...values.map((v) => Math.abs(v - mean) / mean));
}

/**
 * Выравнивание стартов: один из стартов заменяется кандидатом (с тем же отступом от
 * соседей), при котором разброс меньше. Детерминировано, без случайности.
 */
function balanceStarts(
  map: MapData,
  chosen: number[],
  candidates: { i: number }[],
  minDist: number,
): number[] {
  const W = map.width;
  const value = new Map<number, number>();
  const val = (i: number) => {
    let v = value.get(i);
    if (v === undefined) value.set(i, (v = startValue(map, i)));
    return v;
  };
  const starts = [...chosen];
  for (let iter = 0; iter < 40; iter++) {
    const vals = starts.map(val);
    const spread = startSpread(vals);
    if (spread <= START_FAIRNESS * 0.8) break;
    let best = -1;
    let slot = -1;
    let bestSpread = spread;
    for (let k0 = 0; k0 < starts.length; k0++)
      for (const c of candidates) {
        if (starts.includes(c.i)) continue;
        const trial = vals.map((v, k) => (k === k0 ? val(c.i) : v));
        const sp = startSpread(trial);
        if (sp >= bestSpread - 1e-9) continue;
        if (!starts.every((s, k) => k === k0 || indexDistance(s, c.i, W) >= minDist)) continue;
        [best, slot, bestSpread] = [c.i, k0, sp];
      }
    if (best < 0) break;
    starts[slot] = best;
  }
  return starts;
}

/** Сколько игроков разумно помещается на карте (для подсказки в меню). */
export function suggestedMaxPlayers(width: number, height: number): number {
  return Math.max(2, Math.min(13, Math.floor((width * height) / 160)));
}
