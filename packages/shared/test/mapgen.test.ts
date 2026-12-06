import { describe, expect, it } from 'vitest';
import {
  MAP_SIZES,
  Relief,
  TERRAINS,
  WORLD_TYPES,
  createRng,
  defaultSettings,
  generateMap,
  hashValue,
  indexDistance,
  isLandPassable,
  neighborInDir,
  type GameSettings,
} from '../src';

function settings(over: Partial<GameSettings> = {}): GameSettings {
  return { ...defaultSettings('map-test'), ...over };
}

function landShare(s: GameSettings): number {
  const { map } = generateMap(s, createRng(s.seed));
  const land = map.terrain.filter((t) => !TERRAINS[t]!.water).length;
  return land / map.terrain.length;
}

describe('генерация карты', () => {
  it('детерминирована по seed', () => {
    const a = generateMap(settings(), createRng('s1'));
    const b = generateMap(settings(), createRng('s1'));
    const c = generateMap(settings(), createRng('s2'));
    expect(hashValue(a)).toBe(hashValue(b));
    expect(hashValue(a)).not.toBe(hashValue(c));
  });

  for (const [id, size] of Object.entries(MAP_SIZES)) {
    for (const worldType of WORLD_TYPES) {
      it(`${id} / ${worldType}: корректна`, () => {
        const players = Array.from({ length: Math.min(size.recommendedPlayers, 13) }, (_, i) => ({
          name: `P${i}`,
          civId: 'random',
          leaderId: 'random',
          isHuman: i === 0,
          difficulty: 'knight' as const,
          personality: 'random' as const,
        }));
        const s = settings({
          mapSize: id as GameSettings['mapSize'],
          width: size.width,
          height: size.height,
          worldType,
          players,
        });
        const { map, starts } = generateMap(s, createRng(`${id}-${worldType}`));
        expect(map.terrain).toHaveLength(size.width * size.height);
        // старты различны, на проходимой суше
        expect(new Set(starts).size).toBe(players.length);
        for (const st of starts) expect(isLandPassable(map, st)).toBe(true);
        // реки текут в соседний тайл, не в горы
        for (let i = 0; i < map.river.length; i++) {
          const r = map.river[i]!;
          if (r === 0) continue;
          expect(map.relief[i]).not.toBe(Relief.Mountains);
          expect(neighborInDir(i, r - 1, map.width, map.height)).toBeGreaterThanOrEqual(0);
        }
        // кромка карты — вода
        for (let x = 0; x < map.width; x++) expect(TERRAINS[map.terrain[x]!]!.water).toBe(true);
      });
    }
  }

  it('ползунок моря меняет долю суши', () => {
    const wet = landShare(settings({ seaLevel: 90 }));
    const dry = landShare(settings({ seaLevel: 10 }));
    expect(dry).toBeGreaterThan(wet + 0.15);
  });

  it('ползунок гор меняет число гор', () => {
    const count = (m: number) => {
      const s = settings({ mountains: m });
      return generateMap(s, createRng(s.seed)).map.relief.filter((r) => r === Relief.Mountains).length;
    };
    expect(count(100)).toBeGreaterThan(count(0) * 2);
  });

  it('старты разнесены на средней карте', () => {
    const s = settings({ mapSize: 'medium', width: 48, height: 48 });
    const { map, starts } = generateMap(s, createRng('spread'));
    for (let i = 0; i < starts.length; i++)
      for (let j = i + 1; j < starts.length; j++)
        expect(indexDistance(starts[i]!, starts[j]!, map.width)).toBeGreaterThanOrEqual(4);
  });

  it('огромная карта генерируется быстро (< 1.5 с)', () => {
    const s = settings({ mapSize: 'huge', width: 96, height: 96 });
    const t0 = performance.now();
    generateMap(s, createRng('perf'));
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
