import type { MapData } from '../core/state';
import {
  FEATURES,
  NO_RESOURCE,
  RELIEFS,
  RESOURCES,
  RIVER_YIELDS,
  TERRAINS,
  YIELD_KEYS,
  type Yields,
} from '../data/terrain';

export function isWaterTile(map: MapData, i: number): boolean {
  return TERRAINS[map.terrain[i] as number]?.water ?? false;
}

/** Может ли наземный юнит находиться на тайле. */
export function isLandPassable(map: MapData, i: number): boolean {
  const t = TERRAINS[map.terrain[i] as number];
  const r = RELIEFS[map.relief[i] as number];
  return !!t && !!r && !t.water && r.passable;
}

/** Стоимость входа на тайл для наземного юнита. */
export function landMoveCost(map: MapData, i: number): number {
  const r = RELIEFS[map.relief[i] as number];
  const f = FEATURES[map.feature[i] as number];
  return Math.max(r?.moveCost ?? 1, f?.moveCost ?? 1);
}

export function addYields(into: Required<Yields>, y: Yields): void {
  for (const k of YIELD_KEYS) into[k] += y[k] ?? 0;
}

export function zeroYields(): Required<Yields> {
  return { food: 0, wood: 0, stone: 0, iron: 0, gold: 0, science: 0, influence: 0 };
}

/** Базовый доход тайла (без построек и бонусов королевства). */
export function tileYields(map: MapData, i: number): Required<Yields> {
  const y = zeroYields();
  const t = TERRAINS[map.terrain[i] as number];
  if (!t) return y;
  addYields(y, t.yields);
  addYields(y, RELIEFS[map.relief[i] as number]?.yields ?? {});
  addYields(y, FEATURES[map.feature[i] as number]?.yields ?? {});
  const res = map.resource[i] as number;
  if (res !== NO_RESOURCE) addYields(y, RESOURCES[res]?.yields ?? {});
  if (map.river[i] !== 0) addYields(y, RIVER_YIELDS);
  for (const k of YIELD_KEYS) if (y[k] < 0) y[k] = 0;
  return y;
}

/** Бонус к защите тайла в процентах. */
export function tileDefense(map: MapData, i: number): number {
  return (
    (TERRAINS[map.terrain[i] as number]?.defense ?? 0) +
    (RELIEFS[map.relief[i] as number]?.defense ?? 0) +
    (FEATURES[map.feature[i] as number]?.defense ?? 0)
  );
}
