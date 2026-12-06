import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ARCHETYPES,
  BUDGET_TOTAL,
  CIVS,
  LEGACY_KINGDOMS,
  UNITS,
  allIssues,
  findLeader,
  leaderInLength,
  pickIssues,
  pickReport,
  picksFor,
  resolveChoices,
  unitIssues,
  unitScore,
  type CivDef,
} from '../src';
import { CivSchema } from '../src/data/civSchema';

const DIR = path.join(import.meta.dirname, '../src/data/civs');
const files = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith('.json') && !f.startsWith('_') && f !== 'civ.schema.json');
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('данные держав', () => {
  it.each(files)('%s соответствует схеме', (f) => {
    const r = CivSchema.safeParse(JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));
    expect(r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)).toEqual([]);
  });

  it('все файлы подключены в civs/index.ts, имя файла = id', () => {
    expect(CIVS.map((c) => `${c.id}.json`).sort()).toEqual([...files].sort());
  });

  it('бюджет, формулы юнитов и зданий, пики и длины партий в порядке', () => {
    expect(allIssues(CIVS)).toEqual([]);
  });

  it('у каждой пары бюджет в пределах ±2%', () => {
    for (const civ of CIVS)
      for (const leader of civ.leaders) {
        const r = pickReport({ civ, leader });
        expect(Math.abs(r.total - BUDGET_TOTAL), `${civ.id}/${leader.id}`).toBeLessThanOrEqual(
          BUDGET_TOTAL * 0.02,
        );
      }
  });

  it('лишние очки ломают проверку и объясняют, сколько лишнего', () => {
    const civ = clone(CIVS[0]!) as CivDef;
    civ.bonuses[0].effects.push({ k: 'yield', res: 'science', pct: 50 });
    const errs = pickIssues({ civ, leader: civ.leaders[0]! });
    expect(errs.some((e) => e.includes('бюджет') && e.includes('лишних'))).toBe(true);
  });

  it('штраф державы обязателен и заметен', () => {
    const civ = clone(CIVS[0]!) as CivDef;
    civ.penalty.effects = [{ k: 'yield', res: 'wood', pct: -5 }];
    expect(pickIssues({ civ, leader: civ.leaders[0]! }).some((e) => e.includes('штраф'))).toBe(true);
  });
});

describe('состав держав', () => {
  it('не меньше 18 правителей, каждый архетип — минимум у трёх', () => {
    const leaders = CIVS.flatMap((c) => c.leaders);
    expect(leaders.length).toBeGreaterThanOrEqual(18);
    for (const a of ARCHETYPES)
      expect(leaders.filter((l) => l.archetypes.includes(a)).length, a).toBeGreaterThanOrEqual(3);
  });

  it('у каждой длины партии есть ранние, средние и поздние правители в её пределах', () => {
    for (const len of ['medieval', 'antiquity', 'world'] as const)
      expect(picksFor(len).length, len).toBeGreaterThanOrEqual(8);
  });

  it('у правителей одной державы разные стили, но одинаковый бюджет (±2%)', () => {
    for (const civ of CIVS.filter((c) => c.leaders.length > 1)) {
      const [a, b] = civ.leaders.map((leader) => pickReport({ civ, leader }).total);
      expect(Math.abs(a! - b!), civ.id).toBeLessThanOrEqual(BUDGET_TOTAL * 0.04);
      expect(civ.leaders[0]!.bonus.id).not.toBe(civ.leaders[1]!.bonus.id);
    }
  });
});

describe('формула уникальных юнитов', () => {
  const uniques = CIVS.flatMap((c) => [
    c.uniqueUnit,
    ...c.leaders.flatMap((l) => (l.uniqueUnit ? [l.uniqueUnit] : [])),
  ]);
  it.each(uniques.map((u) => [u.id, u] as const))(
    '%s: ±5% от заменяемого, лучше в одном и хуже в другом',
    (_id, u) => {
      expect(unitIssues(u)).toEqual([]);
      const base = UNITS[u.replaces]!;
      expect(
        Math.abs(unitScore(u.stats, u.abilities) / unitScore(base, base.abilities) - 1),
      ).toBeLessThanOrEqual(0.05);
    },
  );

  it('юнит «сильнее во всём» не проходит', () => {
    const u = clone(CIVS[0]!.uniqueUnit);
    const base = UNITS[u.replaces]!;
    u.stats = { ...base, attack: base.attack + 1 };
    u.abilities = [];
    expect(unitIssues(u).some((e) => e.includes('слабостью'))).toBe(true);
  });
});

describe('выбор державы', () => {
  it('доступность правителя по длине партии', () => {
    expect(leaderInLength([2, 2], 'medieval')).toBe(false);
    expect(leaderInLength([2, 2], 'antiquity')).toBe(true);
    expect(leaderInLength([6, 6], 'antiquity')).toBe(false);
    expect(leaderInLength([5, 6], 'medieval')).toBe(true);
    for (const p of picksFor('medieval')) expect(p.leader.peak[1]).toBeGreaterThanOrEqual(3);
  });

  it('случайный выбор детерминирован и без повторов, пока есть свободные державы', () => {
    const choices = Array.from({ length: 6 }, () => ({ civId: 'random', leaderId: 'random' }));
    choices[0] = { civId: 'franks', leaderId: 'random' };
    const a = resolveChoices(choices, 'seed-1', 'world');
    expect(resolveChoices(choices, 'seed-1', 'world')).toEqual(a);
    expect(new Set(a.map((c) => c.civId)).size).toBe(6);
    expect(a[0]).toEqual({ civId: 'franks', leaderId: 'charlemagne' });
    for (const c of a) expect(findLeader(c.civId, c.leaderId)).toBeDefined();
  });
});

describe('прежние королевства', () => {
  it('каждое прежнее королевство становится державой с правителем', () => {
    for (const [old, to] of Object.entries(LEGACY_KINGDOMS))
      expect(findLeader(to.civId, to.leaderId), old).toBeDefined();
  });
});
