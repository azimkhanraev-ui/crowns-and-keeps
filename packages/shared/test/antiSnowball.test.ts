import { describe, expect, it } from 'vitest';
import {
  CITY_NORM,
  catchUpCost,
  coalitionTarget,
  findCiv,
  overextension,
  simulate,
  warWeariness,
} from '../src';

describe('защита от «снежного кома»', () => {
  it('коалиция собирается против того, у кого больше 35% очков или 30% суши', () => {
    expect(coalitionTarget([30, 30, 30, 10])).toBe(-1);
    expect(coalitionTarget([40, 20, 20, 20])).toBe(0);
    expect(coalitionTarget([20, 25, 25, 30], [10, 10, 10, 40])).toBe(3);
    expect(coalitionTarget([0, 0])).toBe(-1);
  });

  it('усталость от войны растёт со временем и потерями; у Франции быстрее', () => {
    expect(warWeariness(5, 0)).toBe(0);
    expect(warWeariness(20, 8)).toBe(4);
    const france = findCiv('france')!;
    expect(warWeariness(20, 8, france.penalty.effects)).toBeGreaterThan(4);
  });

  it('перенапряжение — за города сверх нормы эпохи; у Рима сильнее', () => {
    expect(overextension(CITY_NORM[3], 3)).toBe(0);
    expect(overextension(CITY_NORM[3] + 2, 3)).toBe(2);
    const rome = findCiv('rome')!;
    expect(overextension(CITY_NORM[3] + 2, 3, rome.penalty.effects)).toBe(3);
  });

  it('догоняющая наука: скидка за знающих, не больше 25%', () => {
    expect(catchUpCost(0)).toBe(1);
    expect(catchUpCost(2)).toBeCloseTo(0.9);
    expect(catchUpCost(10)).toBeCloseTo(0.75);
  });

  it('коалиция в модели помогает отстающему при равных шансах', () => {
    const early = [16, 16, 8, 8, 6, 6];
    const late = [6, 6, 8, 8, 16, 16];
    let off = 0;
    let on = 0;
    for (let g = 0; g < 400; g++) {
      if (simulate(early, late, 'world', `c${g}`, 1, 1, false)) off++;
      if (simulate(early, late, 'world', `c${g}`, 1, 1, true)) on++;
    }
    expect(Math.abs(on - 200)).toBeLessThanOrEqual(Math.abs(off - 200) + 20);
  });
});
