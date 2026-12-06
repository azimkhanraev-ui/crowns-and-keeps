/** Параметры настройки партии (раздел 2 ТЗ). */
export type MapSizeId = 'tiny' | 'small' | 'medium' | 'large' | 'huge' | 'custom';

export const MAP_SIZES: Record<
  Exclude<MapSizeId, 'custom'>,
  { width: number; height: number; recommendedPlayers: number }
> = {
  tiny: { width: 20, height: 20, recommendedPlayers: 2 },
  small: { width: 32, height: 32, recommendedPlayers: 4 },
  medium: { width: 48, height: 48, recommendedPlayers: 6 },
  large: { width: 72, height: 72, recommendedPlayers: 9 },
  huge: { width: 96, height: 96, recommendedPlayers: 13 },
};

export const CUSTOM_MAP_LIMITS = { min: 16, max: 128 } as const;

export type WorldType = 'continents' | 'archipelago' | 'plains' | 'highlands' | 'random';
export const WORLD_TYPES: readonly WorldType[] = [
  'continents',
  'archipelago',
  'plains',
  'highlands',
  'random',
];

export type Difficulty = 'peasant' | 'knight' | 'king';
export const DIFFICULTIES: readonly Difficulty[] = ['peasant', 'knight', 'king'];

export type Personality = 'conqueror' | 'builder' | 'merchant' | 'scholar' | 'diplomat' | 'zealot';
export const PERSONALITIES: readonly Personality[] = [
  'conqueror',
  'builder',
  'merchant',
  'scholar',
  'diplomat',
  'zealot',
];

export type VictoryType = 'conquest' | 'domination' | 'culture' | 'science' | 'diplomacy' | 'score';
export const VICTORY_TYPES: readonly VictoryType[] = [
  'conquest',
  'domination',
  'culture',
  'science',
  'diplomacy',
  'score',
];

export type EventFrequency = 'off' | 'rare' | 'normal' | 'frequent';

export const BOT_LIMITS = { min: 1, max: 12 } as const;

/** Порог «тяжело для слабого ПК»: число тайлов × число игроков. */
export const HEAVY_GAME_THRESHOLD = 72 * 72 * 8;

/** Палитра цветов игроков (геральдические тинктуры). */
export const PLAYER_COLORS: readonly number[] = [
  0xb22222, 0x1f4e9c, 0x2e7d32, 0xd4a017, 0x6a1b9a, 0xe65100, 0x00838f, 0x5d4037, 0xc2185b, 0x37474f,
  0x9e9d24, 0x283593, 0xf5f5f5,
];
