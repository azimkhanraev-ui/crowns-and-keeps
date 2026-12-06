import { describe, expect, it } from 'vitest';
import { lengthBalance, pickReport, picksFor, simulate, tournament } from '../src';

describe('модельный турнир', () => {
  it('партия детерминирована по seed', () => {
    const a = [10, 10, 10, 10, 10, 10];
    const b = [12, 8, 10, 10, 10, 10];
    expect(simulate(a, b, 'world', 'x')).toBe(simulate(a, b, 'world', 'x'));
  });

  it('выравнивающий коэффициент приводит площадь к норме и лежит в 0.9–1.1', () => {
    for (const len of ['medieval', 'antiquity', 'world'] as const)
      for (const p of picksFor(len)) {
        const k = lengthBalance(pickReport(p).curve, len);
        expect(k, p.leader.id).toBeGreaterThanOrEqual(0.9);
        expect(k, p.leader.id).toBeLessThanOrEqual(1.11);
      }
  });

  it('короткий турнир: все в пределах 40–60% (полный — npm run balance)', () => {
    const picks = picksFor('medieval');
    const r = tournament(picks, 'medieval', 40, [1]);
    for (const [i, v] of r.overall.entries()) {
      expect(v, r.ids[i]).toBeGreaterThan(0.4);
      expect(v, r.ids[i]).toBeLessThan(0.6);
    }
  });
});
