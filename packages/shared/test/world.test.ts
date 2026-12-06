import { describe, expect, it } from 'vitest';
import {
  ANGLES,
  FX,
  MAP_SIZES,
  MAP_TYPES,
  START_KIT,
  TRIG_ONE,
  buildCosts,
  generateMap,
  groundAt,
  hashValue,
  iatan2,
  icos,
  ilen,
  isin,
  isqrt,
  reachable,
  startSpread,
  startValue,
} from '../src';

describe('целочисленная математика', () => {
  it('таблица синусов точна и симметрична', () => {
    expect(isin(0)).toBe(0);
    expect(isin(ANGLES / 4)).toBe(TRIG_ONE);
    expect(icos(ANGLES / 2)).toBe(-TRIG_ONE);
    for (let a = 0; a < ANGLES; a += 37) {
      const s = isin(a);
      const c = icos(a);
      // sin² + cos² ≈ 1 (в масштабе таблицы)
      expect(Math.abs(s * s + c * c - TRIG_ONE * TRIG_ONE)).toBeLessThan(TRIG_ONE * 4);
    }
  });

  it('atan2 обращает синус и косинус', () => {
    for (let a = 0; a < ANGLES; a += 41) {
      const back = iatan2(isin(a), icos(a));
      const d = Math.abs(((back - a + ANGLES / 2) % ANGLES) - ANGLES / 2);
      expect(d, `угол ${a}`).toBeLessThanOrEqual(1);
    }
  });

  it('корень и длина', () => {
    for (const n of [0, 1, 2, 3, 4, 99, 100, 101, 2 ** 40 + 7]) {
      const r = isqrt(n);
      expect(r * r <= n && (r + 1) * (r + 1) > n).toBe(true);
    }
    expect(ilen(3 * FX, 4 * FX)).toBe(5 * FX);
  });
});

describe('генератор карт', () => {
  it('размеры по заданию', () => {
    expect(Object.values(MAP_SIZES).map((s) => s.tiles)).toEqual([96, 160, 256, 384, 512]);
  });

  it('детерминирован по seed и различается между seed', () => {
    const a = generateMap({ seed: 'x', size: 'tiny', type: 'plains', players: 2 });
    const b = generateMap({ seed: 'x', size: 'tiny', type: 'plains', players: 2 });
    const c = generateMap({ seed: 'y', size: 'tiny', type: 'plains', players: 2 });
    expect(hashValue(Array.from(a.heights))).toBe(hashValue(Array.from(b.heights)));
    expect(Array.from(a.terrain)).toEqual(Array.from(b.terrain));
    expect(hashValue(Array.from(a.heights))).not.toBe(hashValue(Array.from(c.heights)));
  });

  it('каждый тип: старты связаны сушей и честны (±10%), набор ресурсов есть у всех', () => {
    for (const type of MAP_TYPES)
      for (const [size, players] of [
        ['tiny', 4],
        ['small', 6],
        ['medium', 8],
      ] as const)
        for (const seed of ['s1', 's2']) {
          const m = generateMap({ seed, size, type, players });
          const tag = `${size} ${type} ${seed}`;
          expect(m.starts, tag).toHaveLength(players);
          const seen = reachable(buildCosts(m), m.size, m.starts[0]!.x, m.starts[0]!.y);
          for (const s of m.starts) expect(seen[s.y * m.size + s.x], `${tag}: связность`).toBe(1);
          expect(startSpread(m), tag).toBeLessThanOrEqual(0.1);
          for (const s of m.starts) {
            const v = startValue(m, s.x, s.y);
            for (const k of Object.keys(START_KIT) as (keyof typeof START_KIT)[])
              expect(v[k], `${tag}: ${k}`).toBeGreaterThanOrEqual(START_KIT[k] * 0.9);
          }
        }
  });

  it('огромная карта на 12 игроков', () => {
    const m = generateMap({ seed: 'huge', size: 'huge', type: 'random', players: 12 });
    expect(m.size).toBe(512);
    expect(startSpread(m)).toBeLessThanOrEqual(0.1);
  });

  it('высота земли — билинейная и целая', () => {
    const m = generateMap({ seed: 'h', size: 'tiny', type: 'gorges', players: 2 });
    for (let k = 0; k < 200; k++) {
      const x = (k * 7919) % (m.size * FX);
      const y = (k * 104729) % (m.size * FX);
      const h = groundAt(m, x, y);
      expect(Number.isInteger(h)).toBe(true);
    }
    const s = m.starts[0]!;
    // Площадка замка ровная
    expect(groundAt(m, s.x * FX, s.y * FX)).toBe(groundAt(m, (s.x + 3) * FX, (s.y - 2) * FX));
  });
});
