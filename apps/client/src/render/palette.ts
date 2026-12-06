import { T, type Climate } from '@ck/shared';

/** Цвета местности (линейные компоненты 0–1 задаются через Color в sRGB) */
type Rgb = [number, number, number];
const hex = (h: number): Rgb => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

const TEMPERATE: Record<number, Rgb> = {
  [T.grass]: hex(0x6f9140),
  [T.forest]: hex(0x4b6a2a),
  [T.rock]: hex(0x7f7b72),
  [T.water]: hex(0xb5a57a),
  [T.river]: hex(0x7a6a48),
  [T.ford]: hex(0x8f7d55),
  [T.bridge]: hex(0x7a6a48),
  [T.swamp]: hex(0x56633c),
  [T.sand]: hex(0xd5c08a),
  [T.snow]: hex(0xe9eef2),
  [T.road]: hex(0x9c845c),
};

const OVERRIDES: Record<Climate, Partial<Record<number, Rgb>>> = {
  temperate: {},
  desert: {
    [T.grass]: hex(0x8a9d48),
    [T.forest]: hex(0x6d7d38),
    [T.sand]: hex(0xdcc28a),
    [T.rock]: hex(0xa48b6a),
  },
  winter: {
    [T.grass]: hex(0xdfe6ea),
    [T.forest]: hex(0xc9d3d6),
    [T.swamp]: hex(0xb7c4c4),
    [T.sand]: hex(0xcfd2cc),
  },
};

export function terrainColor(climate: Climate, t: number): Rgb {
  return OVERRIDES[climate][t] ?? TEMPERATE[t] ?? TEMPERATE[T.grass]!;
}

export const ROCK_COLOR: Rgb = hex(0x8d887c);
export const SKY = { top: 0x4a80c0, horizon: 0xbfd4e4, fog: 0xbcd0dc } as const;

/** Цвета игроков: яркие и различимые, у каждого — светлый и тёмный тон */
export const PLAYER_COLORS = [
  0x2f6fd6, 0xc8322b, 0xe0b021, 0x2e9a4b, 0x8a3fc0, 0xe0731f, 0x1fb3b3, 0xd94f9a, 0xf2f2f2, 0x333333,
  0x8b5a2b, 0x7fbf3f,
] as const;
