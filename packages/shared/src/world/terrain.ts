import { FX } from '../sim/fixed';

/** Тип тайла. Порядок — часть формата сохранения, не менять. */
export const T = {
  grass: 0,
  forest: 1,
  rock: 2,
  water: 3,
  river: 4,
  ford: 5,
  bridge: 6,
  swamp: 7,
  sand: 8,
  snow: 9,
  /** Горная тропа: проложена генератором через обрыв, проходима при любом уклоне */
  road: 10,
} as const;
export type TerrainId = (typeof T)[keyof typeof T];
export const TERRAIN_KEYS = Object.keys(T) as (keyof typeof T)[];

/** Залежи на тайле: камень и железо — непроходимые выходы породы */
export const DEPOSIT = { none: 0, stone: 1, iron: 2 } as const;

export const MAP_SIZE_IDS = ['tiny', 'small', 'medium', 'large', 'huge'] as const;
export type MapSizeId = (typeof MAP_SIZE_IDS)[number];
export const MAP_SIZES: Record<MapSizeId, { tiles: number; maxPlayers: number }> = {
  tiny: { tiles: 96, maxPlayers: 4 },
  small: { tiles: 160, maxPlayers: 6 },
  medium: { tiles: 256, maxPlayers: 8 },
  large: { tiles: 384, maxPlayers: 8 },
  huge: { tiles: 512, maxPlayers: 12 },
};

export const MAP_TYPES = ['plains', 'gorges', 'islands', 'forest', 'desert', 'winter', 'random'] as const;
export type MapType = (typeof MAP_TYPES)[number];

/**
 * Базовая стоимость прохода тайла (10 — равнина); 0 — непроходим.
 * Брод и болото замедляют, лес немного мешает строю.
 */
export const MOVE_COST: Record<TerrainId, number> = {
  [T.grass]: 10,
  [T.forest]: 14,
  [T.rock]: 0,
  [T.water]: 0,
  [T.river]: 0,
  [T.ford]: 20,
  [T.bridge]: 10,
  [T.swamp]: 22,
  [T.sand]: 11,
  [T.snow]: 13,
  [T.road]: 12,
};

/** Разница высот соседних углов тайла, после которой склон — непроходимый обрыв */
export const CLIFF = Math.round(FX * 0.9);
