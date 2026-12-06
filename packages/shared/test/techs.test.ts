import { describe, expect, it } from 'vitest';
import {
  BUILDINGS,
  ERAS,
  TECHS,
  TECH_BY_ID,
  TECH_FOR,
  UNITS,
  WONDERS,
  baseUnit,
  canResearch,
  createGame,
  defaultSettings,
  effectRate,
  eraOf,
  startingTechs,
  yearOf,
  type UnitSlot,
} from '../src';

const SLOTS: UnitSlot[] = ['infantry', 'cavalry', 'ranged', 'siege', 'naval'];

describe('дерево технологий', () => {
  it('6 эпох по 10 технологий, в каждой эпохе все 4 ветви', () => {
    for (const era of ERAS) {
      const techs = TECHS.filter((t) => t.era === era);
      expect(techs.length, `эпоха ${era}`).toBe(10);
      expect(new Set(techs.map((t) => t.branch)).size, `эпоха ${era}`).toBe(4);
    }
    expect(new Set(TECHS.map((t) => t.id)).size).toBe(TECHS.length);
  });

  it('предпосылки существуют, не позже самой технологии; с эпохи II есть связь с прошлой эпохой', () => {
    for (const t of TECHS) {
      for (const r of t.requires) {
        expect(TECH_BY_ID[r], `${t.id} ← ${r}`).toBeDefined();
        expect(TECH_BY_ID[r]!.era).toBeLessThanOrEqual(t.era);
      }
      if (t.era > 1) {
        // Хотя бы одна цепочка ведёт в предыдущую эпоху
        const chain = (id: string): boolean => {
          const x = TECH_BY_ID[id]!;
          return x.requires.some((r) => TECH_BY_ID[r]!.era < t.era || chain(r));
        };
        expect(chain(t.id), t.id).toBe(true);
      }
    }
  });

  it('нет циклов: всё дерево изучается по порядку', () => {
    const known: string[] = [];
    for (let guard = 0; known.length < TECHS.length && guard < 1000; guard++) {
      const next = TECHS.find((t) => canResearch(known, t.id));
      if (!next) break;
      known.push(next.id);
    }
    expect(known.length).toBe(TECHS.length);
  });

  it('технологии дорожают от эпохи к эпохе', () => {
    for (const era of ERAS.slice(1)) {
      const prevMax = Math.max(...TECHS.filter((t) => t.era === era - 1).map((t) => t.cost));
      const min = Math.min(...TECHS.filter((t) => t.era === era).map((t) => t.cost));
      expect(min, `эпоха ${era}`).toBeGreaterThan(prevMax);
    }
  });

  it('каждый базовый юнит, здание и чудо открывается одной технологией своей эпохи', () => {
    const unlocks = TECHS.flatMap((t) => t.unlocks);
    expect(new Set(unlocks).size).toBe(unlocks.length);
    const start = new Set(['settler', 'scout', 'militia']);
    const all = [
      ...Object.values(UNITS).filter((u) => !start.has(u.id)),
      ...Object.values(BUILDINGS),
      ...WONDERS,
    ];
    for (const x of all) {
      const tech = TECH_FOR[x.id];
      expect(tech, x.id).toBeDefined();
      expect(TECH_BY_ID[tech!]!.era, x.id).toBe(x.era);
    }
    for (const id of unlocks)
      expect(
        all.some((x) => x.id === id),
        id,
      ).toBe(true);
  });

  it('в каждой эпохе есть базовый юнит каждого слота', () => {
    for (const era of ERAS)
      for (const slot of SLOTS) expect(baseUnit(slot, era), `${slot} ${era}`).toBeDefined();
  });

  it('старт «Средневековья» — все технологии эпох I–II, эпоха III', () => {
    const t = startingTechs('medieval');
    expect(t.length).toBe(20);
    expect(t.every((id) => TECH_BY_ID[id]!.era <= 2)).toBe(true);
    expect(startingTechs('world')).toEqual([]);
    expect(eraOf(t, 'medieval')).toBe(3);
    expect(eraOf([], 'world')).toBe(1);
  });

  it('в партии «Средневековье» все стартуют одинаково: технологии I–II и мечник', () => {
    const s = { ...defaultSettings('med'), gameLength: 'medieval' as const };
    const g = createGame(s);
    for (const p of g.players) {
      expect(p.techs).toEqual(startingTechs('medieval'));
      expect(g.units.filter((u) => u.owner === p.id).map((u) => u.type)).toContain('swordsman');
    }
  });
});

describe('чудеса света', () => {
  it('3–4 чуда на эпоху, цена растёт, ценность чудес одной эпохи сравнима (±25%)', () => {
    for (const era of ERAS) {
      const ws = WONDERS.filter((w) => w.era === era);
      expect(ws.length, `эпоха ${era}`).toBeGreaterThanOrEqual(3);
      expect(ws.length).toBeLessThanOrEqual(4);
      const values = ws.map((w) => w.effects.reduce((a, e) => a + effectRate(e).cost, 0));
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      for (const [i, v] of values.entries())
        expect(Math.abs(v / mean - 1), ws[i]!.id).toBeLessThanOrEqual(0.25);
    }
    for (const era of ERAS.slice(1))
      expect(WONDERS.find((w) => w.era === era)!.cost).toBeGreaterThan(
        WONDERS.find((w) => w.era === era - 1)!.cost,
      );
  });
});

describe('календарь', () => {
  it('«Всемирная история» — с 3000 до н. э., годы только растут, нулевого года нет', () => {
    expect(yearOf(0, 'world')).toBe(-3000);
    let prev = -Infinity;
    for (let turn = 0; turn < 800; turn += 4) {
      const y = yearOf(turn, 'world');
      expect(y).toBeGreaterThan(prev);
      expect(y).not.toBe(0);
      prev = y;
    }
    expect(yearOf(4 * 140, 'world')).toBeGreaterThanOrEqual(1700);
  });

  it('«Средневековье» — с 500 года, к 1400 году за 50 «лет» партии', () => {
    expect(yearOf(0, 'medieval')).toBe(500);
    expect(yearOf(4 * 50, 'medieval')).toBe(1400);
    expect(yearOf(3, 'medieval')).toBe(500);
  });
});
