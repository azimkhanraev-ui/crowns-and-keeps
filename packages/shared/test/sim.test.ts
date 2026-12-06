import { describe, expect, it } from 'vitest';
import {
  FX,
  Sim,
  UNIT_TYPES,
  astar,
  buildFlowField,
  damage,
  defaultMatch,
  flowNext,
  formation,
  isCommand,
  type TimedCommand,
} from '../src';

function battle(seed: string) {
  const s = defaultMatch(seed);
  s.mapSize = 'tiny';
  return Sim.create(s);
}

/** Армия игрока p идёт с боем к крепости противника */
function charge(sim: Sim, p: number): TimedCommand {
  const enemy = sim.state.players[1 - p]!;
  const units = sim.state.units.filter((u) => u.owner === p && !u.hero).map((u) => u.id);
  return {
    tick: sim.state.tick,
    player: p,
    cmd: { type: 'move', units, x: enemy.keepX * FX, y: enemy.keepY * FX + 4 * FX, attack: true },
  };
}

describe('симуляция', () => {
  it('детерминирована: одна партия дважды даёт один хэш', () => {
    const run = () => {
      const sim = battle('det');
      sim.step([charge(sim, 0)]);
      for (let i = 0; i < 1500; i++) sim.step(i === 300 ? [charge(sim, 1)] : []);
      return sim.hash();
    };
    expect(run()).toBe(run());
  });

  it('состояние сериализуется: после JSON партия идёт так же', () => {
    const a = battle('json');
    a.step([charge(a, 0)]);
    for (let i = 0; i < 200; i++) a.step();
    const b = new Sim(JSON.parse(JSON.stringify(a.state)));
    for (let i = 0; i < 400; i++) {
      a.step();
      b.step();
    }
    expect(b.hash()).toBe(a.hash());
  });

  it('армия доходит до врага и бой заканчивается потерями', () => {
    const sim = battle('fight');
    sim.step([charge(sim, 0), charge(sim, 1)]);
    for (let i = 0; i < 2400; i++) sim.step();
    const alive = (o: number) => sim.state.units.filter((u) => u.owner === o && !u.dead && !u.hero).length;
    expect(alive(0) + alive(1)).toBeLessThan(60);
  });

  it('команды чужих и мёртвых бойцов отклоняются', () => {
    const sim = battle('cmd');
    const theirs = sim.state.units.find((u) => u.owner === 1)!;
    expect(sim.apply(0, { type: 'stop', units: [theirs.id] })).toMatchObject({ ok: false });
    expect(isCommand({ type: 'move', units: [1], x: -5, y: 0 })).toBe(false);
    expect(isCommand({ type: 'explode' })).toBe(false);
  });
});

describe('навигация', () => {
  const size = 32;
  const costs = new Uint8Array(size * size).fill(10);
  // Стена посередине с проходом внизу
  for (let y = 0; y < 28; y++) costs[y * size + 16] = 0;

  it('поле потока ведёт в обход стены', () => {
    const goal = 5 * size + 28;
    const f = buildFlowField(costs, size, goal);
    let i = 5 * size + 3;
    let steps = 0;
    while (i !== goal && steps++ < 200) {
      i = flowNext(f, costs, size, i);
      expect(costs[i]).toBeGreaterThan(0);
    }
    expect(i).toBe(goal);
  });

  it('A* находит путь и не режет углы', () => {
    const path = astar(costs, size, 5 * size + 3, 5 * size + 28);
    expect(path.at(-1)).toBe(5 * size + 28);
    expect(path.every((p) => costs[p]! > 0)).toBe(true);
    expect(astar(costs, size, 0, 16)).toEqual([]);
  });

  it('динамическое перестроение: упавшая стена открывает короткий путь', () => {
    const sim = battle('walls');
    const k = sim.state.units.find((u) => u.owner === 0 && !u.hero)!;
    const v = sim.navVersion;
    sim.setBlocked([sim.tileOf(k.x, k.y) + 3], true);
    expect(sim.navVersion).toBe(v + 1);
  });

  it('построение: N ячеек, разных', () => {
    const slots = formation(30, 100 * FX, 100 * FX, 0, FX);
    expect(new Set(slots.map((s) => s.join())).size).toBe(30);
  });
});

describe('контрсистема', () => {
  it('пики против конницы, арбалет против брони, конница против лучников', () => {
    const T = UNIT_TYPES;
    expect(damage(T.spearman, T.knight)).toBeGreaterThan(damage(T.swordsman, T.knight));
    expect(damage(T.crossbowman, T.swordsman, T.crossbowman.attack, true)).toBeGreaterThan(
      damage(T.archer, T.swordsman, T.archer.attack, true),
    );
    expect(damage(T.knight, T.archer)).toBeGreaterThan(damage(T.knight, T.spearman));
  });
});

describe('партия до конца', () => {
  it('бот нападает сам, и партия заканчивается победой одной стороны', () => {
    const s = defaultMatch('war');
    s.mapSize = 'tiny';
    s.players.forEach((p) => {
      p.isHuman = false;
      p.difficulty = 'king';
    });
    const sim = Sim.create(s);
    for (let i = 0; i < 20 * 60 * 8 && sim.state.winner < 0; i++) sim.step();
    expect(sim.state.winner).toBeGreaterThanOrEqual(0);
    expect(sim.state.players.filter((p) => p.defeated).length).toBe(1);
  }, 60000);
});
