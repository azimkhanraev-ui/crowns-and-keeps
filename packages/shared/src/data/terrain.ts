/**
 * Местность, рельеф, особенности и ресурсы. Индекс в массиве = числовой id в MapData.
 * Цвета — для миникарты и процедурной отрисовки по умолчанию.
 */

export interface Yields {
  food?: number;
  wood?: number;
  stone?: number;
  iron?: number;
  gold?: number;
  science?: number;
  influence?: number;
}

export const YIELD_KEYS = ['food', 'wood', 'stone', 'iron', 'gold', 'science', 'influence'] as const;
export type YieldKey = (typeof YIELD_KEYS)[number];

/** Значение «неизвестно» в маскированном виде карты (туман). */
export const UNKNOWN = -1;

export const Terrain = {
  Ocean: 0,
  Coast: 1,
  Lake: 2,
  Grassland: 3,
  Plains: 4,
  Desert: 5,
  Tundra: 6,
  Snow: 7,
} as const;
export type TerrainId = (typeof Terrain)[keyof typeof Terrain];

export interface TerrainDef {
  id: string;
  water: boolean;
  yields: Yields;
  moveCost: number;
  /** Бонус к защите в процентах */
  defense: number;
  color: number;
}

export const TERRAINS: readonly TerrainDef[] = [
  { id: 'ocean', water: true, yields: { food: 1 }, moveCost: 1, defense: 0, color: 0x2b4f73 },
  { id: 'coast', water: true, yields: { food: 2, gold: 1 }, moveCost: 1, defense: 0, color: 0x4b7ea3 },
  { id: 'lake', water: true, yields: { food: 2, gold: 1 }, moveCost: 1, defense: 0, color: 0x5a8fb0 },
  { id: 'grassland', water: false, yields: { food: 2 }, moveCost: 1, defense: 0, color: 0x7c9b48 },
  { id: 'plains', water: false, yields: { food: 1, wood: 1 }, moveCost: 1, defense: 0, color: 0xb3a45a },
  { id: 'desert', water: false, yields: {}, moveCost: 1, defense: 0, color: 0xd9c38a },
  { id: 'tundra', water: false, yields: { food: 1 }, moveCost: 1, defense: 0, color: 0x9a9a7e },
  { id: 'snow', water: false, yields: {}, moveCost: 1, defense: 0, color: 0xe8ecef },
];

export const Relief = { Flat: 0, Hills: 1, Mountains: 2 } as const;
export type ReliefId = (typeof Relief)[keyof typeof Relief];

export interface ReliefDef {
  id: string;
  yields: Yields;
  moveCost: number;
  passable: boolean;
  defense: number;
  visionBonus: number;
}

export const RELIEFS: readonly ReliefDef[] = [
  { id: 'flat', yields: {}, moveCost: 1, passable: true, defense: 0, visionBonus: 0 },
  { id: 'hills', yields: { food: -1, stone: 1 }, moveCost: 2, passable: true, defense: 25, visionBonus: 1 },
  { id: 'mountains', yields: { stone: 1 }, moveCost: 3, passable: false, defense: 50, visionBonus: 2 },
];

export const Feature = { None: 0, Forest: 1, Marsh: 2, Oasis: 3, Floodplain: 4 } as const;
export type FeatureId = (typeof Feature)[keyof typeof Feature];

export interface FeatureDef {
  id: string;
  yields: Yields;
  moveCost: number;
  defense: number;
}

export const FEATURES: readonly FeatureDef[] = [
  { id: 'none', yields: {}, moveCost: 1, defense: 0 },
  { id: 'forest', yields: { wood: 2, food: -1 }, moveCost: 2, defense: 25 },
  { id: 'marsh', yields: { food: -1 }, moveCost: 2, defense: -10 },
  { id: 'oasis', yields: { food: 3, gold: 1 }, moveCost: 1, defense: 0 },
  { id: 'floodplain', yields: { food: 2 }, moveCost: 1, defense: -10 },
];

/** Тайл с рекой: бонус к доходу. */
export const RIVER_YIELDS: Yields = { gold: 1 };

export type ResourceKind = 'bonus' | 'strategic' | 'luxury';

export interface ResourceDef {
  id: string;
  kind: ResourceKind;
  terrains: readonly TerrainId[];
  reliefs: readonly ReliefId[];
  features: readonly FeatureId[];
  weight: number;
  yields: Yields;
  color: number;
}

const T = Terrain;
const R = Relief;
const F = Feature;

export const RESOURCES: readonly ResourceDef[] = [
  {
    id: 'wheat',
    kind: 'bonus',
    terrains: [T.Grassland, T.Plains],
    reliefs: [R.Flat],
    features: [F.None, F.Floodplain],
    weight: 10,
    yields: { food: 2 },
    color: 0xe3c04a,
  },
  {
    id: 'cattle',
    kind: 'bonus',
    terrains: [T.Grassland],
    reliefs: [R.Flat, R.Hills],
    features: [F.None],
    weight: 8,
    yields: { food: 1, gold: 1 },
    color: 0x8a5a3a,
  },
  {
    id: 'sheep',
    kind: 'luxury',
    terrains: [T.Grassland, T.Plains, T.Tundra],
    reliefs: [R.Hills, R.Flat],
    features: [F.None],
    weight: 8,
    yields: { food: 1, gold: 1 },
    color: 0xf2efe6,
  },
  {
    id: 'deer',
    kind: 'bonus',
    terrains: [T.Grassland, T.Plains, T.Tundra],
    reliefs: [R.Flat, R.Hills],
    features: [F.Forest],
    weight: 7,
    yields: { food: 1, wood: 1 },
    color: 0xa0632d,
  },
  {
    id: 'fish',
    kind: 'bonus',
    terrains: [T.Coast, T.Lake],
    reliefs: [R.Flat],
    features: [F.None],
    weight: 10,
    yields: { food: 2 },
    color: 0x9fc7e0,
  },
  {
    id: 'horses',
    kind: 'strategic',
    terrains: [T.Grassland, T.Plains],
    reliefs: [R.Flat],
    features: [F.None],
    weight: 6,
    yields: { food: 1 },
    color: 0x6b4423,
  },
  {
    id: 'iron',
    kind: 'strategic',
    terrains: [T.Grassland, T.Plains, T.Tundra, T.Desert],
    reliefs: [R.Hills, R.Flat],
    features: [F.None, F.Forest],
    weight: 6,
    yields: { iron: 2 },
    color: 0x5d6470,
  },
  {
    id: 'marble',
    kind: 'strategic',
    terrains: [T.Grassland, T.Plains, T.Desert, T.Tundra],
    reliefs: [R.Hills],
    features: [F.None],
    weight: 5,
    yields: { stone: 2 },
    color: 0xdedad2,
  },
  {
    id: 'furs',
    kind: 'luxury',
    terrains: [T.Tundra, T.Snow],
    reliefs: [R.Flat, R.Hills],
    features: [F.Forest, F.None],
    weight: 6,
    yields: { gold: 2 },
    color: 0x7a4b2a,
  },
  {
    id: 'wine',
    kind: 'luxury',
    terrains: [T.Plains, T.Grassland],
    reliefs: [R.Hills, R.Flat],
    features: [F.None],
    weight: 5,
    yields: { gold: 2, food: 1 },
    color: 0x7b1e45,
  },
  {
    id: 'salt',
    kind: 'luxury',
    terrains: [T.Desert, T.Plains, T.Tundra],
    reliefs: [R.Flat, R.Hills],
    features: [F.None],
    weight: 4,
    yields: { gold: 2, food: 1 },
    color: 0xf7f7f7,
  },
  {
    id: 'gold',
    kind: 'luxury',
    terrains: [T.Desert, T.Plains, T.Grassland, T.Tundra],
    reliefs: [R.Hills],
    features: [F.None],
    weight: 3,
    yields: { gold: 4 },
    color: 0xf0c419,
  },
  {
    id: 'silver',
    kind: 'luxury',
    terrains: [T.Tundra, T.Plains, T.Desert],
    reliefs: [R.Hills],
    features: [F.None],
    weight: 3,
    yields: { gold: 3 },
    color: 0xc4ccd4,
  },
  {
    id: 'incense',
    kind: 'luxury',
    terrains: [T.Desert, T.Plains],
    reliefs: [R.Flat],
    features: [F.None, F.Floodplain, F.Oasis],
    weight: 4,
    yields: { gold: 2, influence: 1 },
    color: 0xc9a27c,
  },
  {
    id: 'honey',
    kind: 'bonus',
    terrains: [T.Grassland, T.Plains],
    reliefs: [R.Flat],
    features: [F.Forest, F.None],
    weight: 4,
    yields: { food: 1, gold: 1 },
    color: 0xe8a317,
  },
  {
    id: 'amber',
    kind: 'luxury',
    terrains: [T.Coast],
    reliefs: [R.Flat],
    features: [F.None],
    weight: 2,
    yields: { gold: 3 },
    color: 0xe09b2d,
  },
];

export const NO_RESOURCE = -1;
