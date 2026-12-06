import { describe, expect, it } from 'vitest';
import { createRng, nextFloat, nextInt, shuffle, weightedIndex } from '../src';

describe('rng', () => {
  it('воспроизводим по seed', () => {
    const a = createRng('x');
    const b = createRng('x');
    for (let i = 0; i < 100; i++) expect(nextFloat(a)).toBe(nextFloat(b));
  });

  it('nextInt в диапазоне и примерно равномерен', () => {
    const r = createRng(42);
    const counts = [0, 0, 0, 0, 0];
    for (let i = 0; i < 50000; i++) counts[nextInt(r, 5)]!++;
    for (const c of counts) expect(c).toBeGreaterThan(9000);
  });

  it('shuffle сохраняет элементы', () => {
    const r = createRng(1);
    expect(shuffle(r, [1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('weightedIndex не выбирает нулевой вес', () => {
    const r = createRng(2);
    for (let i = 0; i < 1000; i++) expect(weightedIndex(r, [0, 1, 0])).toBe(1);
  });
});
