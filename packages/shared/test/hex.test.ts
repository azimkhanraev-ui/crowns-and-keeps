import { describe, expect, it } from 'vitest';
import { hexDistance, neighbors, offsetToAxial, axialToOffset, tilesInRange } from '../src';

describe('hex', () => {
  it('offset ↔ axial туда-обратно', () => {
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 10; x++) {
        const a = offsetToAxial(x, y);
        expect(axialToOffset(a.q, a.r)).toEqual({ x, y });
      }
  });

  it('у внутреннего тайла 6 соседей на расстоянии 1', () => {
    for (const idx of [5 * 10 + 5, 4 * 10 + 4]) {
      const n = neighbors(idx, 10, 10);
      expect(n).toHaveLength(6);
      for (const m of n)
        expect(hexDistance(idx % 10, Math.floor(idx / 10), m % 10, Math.floor(m / 10))).toBe(1);
    }
  });

  it('у углового тайла меньше соседей', () => {
    expect(neighbors(0, 10, 10).length).toBeLessThan(6);
  });

  it('tilesInRange радиус 2 = 19 тайлов внутри карты', () => {
    expect(tilesInRange(5 * 20 + 10, 2, 20, 20)).toHaveLength(19);
  });
});
